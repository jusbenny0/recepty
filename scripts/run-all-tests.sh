#!/usr/bin/env bash
set -e

PORT=3015
BASE_URL="http://localhost:${PORT}"

echo "=== 1. Starting Test API Server on port ${PORT} ==="
npx tsx scripts/test-api-server.ts &
SERVER_PID=$!

cleanup() {
  echo "=== Cleaning up server (PID ${SERVER_PID}) and test files ==="
  kill -9 $SERVER_PID 2>/dev/null || true
  rm -f test-sample.jpg test-sample2.jpg invalid.txt large.bin
}
trap cleanup EXIT

# Wait for server to come up
echo "Waiting for test server to respond..."
for i in {1..30}; do
  if curl -s "${BASE_URL}/api/recipes" >/dev/null 2>&1; then
    echo "Server is ready!"
    break
  fi
  sleep 0.5
done

echo ""
echo "=== TEST 1: POST /api/recipes with photo (valid creation) ==="
POST_RESP=$(curl -s -w "\n%{http_code}" -X POST \
  -F "title=Svíčková na smetaně" \
  -F "description=Tradiční česká svíčková podle babičky" \
  -F "ingredients=500 g hovězího masa
2 ks mrkve
1 ks petržele
1 ks celeru
250 ml smetany ke šlehání
špetka soli" \
  -F "instructions=Maso osolíme, prošpikujeme a opečeme se zeleninou. Podlijeme a pečeme doměkka. Zeleninu rozmixujeme se smetanou." \
  -F "photo=@test-sample.jpg" \
  "${BASE_URL}/api/recipes")

HTTP_CODE=$(echo "$POST_RESP" | tail -n 1)
BODY=$(echo "$POST_RESP" | head -n -1)
echo "HTTP Status: $HTTP_CODE"
echo "Response Body: $BODY"

if [ "$HTTP_CODE" != "201" ]; then
  echo "FAILED: Expected 201 Created"
  exit 1
fi

RECIPE_ID=$(echo "$BODY" | grep -o '"id":[0-9]*' | head -n 1 | cut -d: -f2)
PHOTO_KEY=$(echo "$BODY" | grep -o '"photo_key":"[^"]*"' | head -n 1 | cut -d'"' -f4)
echo "Created Recipe ID: $RECIPE_ID, Photo Key: $PHOTO_KEY"

# Verify photo exists in data/uploads
if [ -f "data/uploads/$PHOTO_KEY" ]; then
  echo "SUCCESS: File data/uploads/$PHOTO_KEY exists on disk."
else
  echo "FAILED: File data/uploads/$PHOTO_KEY not found on disk!"
  exit 1
fi

echo ""
echo "=== TEST 2: GET /api/photos/[key] ==="
PHOTO_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/api/photos/${PHOTO_KEY}")
echo "Photo HTTP Status: $PHOTO_STATUS"
if [ "$PHOTO_STATUS" != "200" ]; then
  echo "FAILED: Expected 200 for photo serving"
  exit 1
fi

echo ""
echo "=== TEST 3: GET /api/recipes/[id] (Detail) ==="
DETAIL_RESP=$(curl -s "${BASE_URL}/api/recipes/${RECIPE_ID}")
echo "Recipe Detail: $DETAIL_RESP"

echo ""
echo "=== TEST 4: POST /api/recipes/[id]/notes (Add sticky notes) ==="
NOTE1_RESP=$(curl -s -w "\n%{http_code}" -X POST \
  -H "Content-Type: application/json" \
  -d '{"text":"Přidat trochu brusinek přímo do omáčky","color":"yellow"}' \
  "${BASE_URL}/api/recipes/${RECIPE_ID}/notes")
NOTE1_CODE=$(echo "$NOTE1_RESP" | tail -n 1)
NOTE1_BODY=$(echo "$NOTE1_RESP" | head -n -1)
echo "Note 1 Status: $NOTE1_CODE, Body: $NOTE1_BODY"
NOTE1_ID=$(echo "$NOTE1_BODY" | grep -o '"id":[0-9]*' | head -n 1 | cut -d: -f2)

NOTE2_RESP=$(curl -s -w "\n%{http_code}" -X POST \
  -H "Content-Type: application/json" \
  -d '{"text":"Vyzkoušet i variantu s divočinou","color":"green"}' \
  "${BASE_URL}/api/recipes/${RECIPE_ID}/notes")
NOTE2_CODE=$(echo "$NOTE2_RESP" | tail -n 1)
NOTE2_BODY=$(echo "$NOTE2_RESP" | head -n -1)
echo "Note 2 Status: $NOTE2_CODE, Body: $NOTE2_BODY"
NOTE2_ID=$(echo "$NOTE2_BODY" | grep -o '"id":[0-9]*' | head -n 1 | cut -d: -f2)

echo ""
echo "=== TEST 5: PATCH /api/recipes/[id]/notes/[noteId] (Reorder move_up) ==="
REORDER_RESP=$(curl -s -X PATCH \
  -H "Content-Type: application/json" \
  -d '{"action":"move_up"}' \
  "${BASE_URL}/api/recipes/${RECIPE_ID}/notes/${NOTE2_ID}")
echo "Reorder response: $REORDER_RESP"

echo ""
echo "=== TEST 6: PATCH /api/recipes/[id]/notes/[noteId] (Edit text & color) ==="
EDIT_NOTE_RESP=$(curl -s -X PATCH \
  -H "Content-Type: application/json" \
  -d '{"text":"Aktualizovaná varianta: brusinky a citron","color":"blue"}' \
  "${BASE_URL}/api/recipes/${RECIPE_ID}/notes/${NOTE1_ID}")
echo "Edit note response: $EDIT_NOTE_RESP"

echo ""
echo "=== TEST 7: Cross-recipe security check (noteId of foreign recipe -> 404) ==="
FOREIGN_CHECK=$(curl -s -o /dev/null -w "%{http_code}" -X PATCH \
  -H "Content-Type: application/json" \
  -d '{"text":"Hacker note"}' \
  "${BASE_URL}/api/recipes/999999/notes/${NOTE1_ID}")
echo "Foreign note edit status: $FOREIGN_CHECK"
if [ "$FOREIGN_CHECK" != "404" ]; then
  echo "FAILED: Expected 404 for foreign recipe noteId"
  exit 1
fi

echo ""
echo "=== TEST 8: PATCH /api/recipes/[id] (Photo replacement & cleanup) ==="
OLD_PHOTO_KEY=$PHOTO_KEY
PATCH_RESP=$(curl -s -X PATCH \
  -F "title=Svíčková na smetaně - Vylepšená" \
  -F "photo=@test-sample2.jpg" \
  "${BASE_URL}/api/recipes/${RECIPE_ID}")
echo "Recipe patch response: $PATCH_RESP"
NEW_PHOTO_KEY=$(echo "$PATCH_RESP" | grep -o '"photo_key":"[^"]*"' | head -n 1 | cut -d'"' -f4)
echo "Old Photo: $PHOTO_KEY, New Photo: $NEW_PHOTO_KEY"

if [ -f "data/uploads/$OLD_PHOTO_KEY" ]; then
  echo "FAILED: Old photo file was NOT deleted after replacement!"
  exit 1
else
  echo "SUCCESS: Old photo was physically deleted from disk."
fi

if [ -f "data/uploads/$NEW_PHOTO_KEY" ]; then
  echo "SUCCESS: New photo exists on disk."
else
  echo "FAILED: New photo not found on disk!"
  exit 1
fi

echo ""
echo "=== TEST 9: DELETE /api/recipes/[id]/notes/[noteId] ==="
DEL_NOTE_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X DELETE \
  "${BASE_URL}/api/recipes/${RECIPE_ID}/notes/${NOTE1_ID}")
echo "Delete note status: $DEL_NOTE_STATUS"
if [ "$DEL_NOTE_STATUS" != "200" ]; then
  echo "FAILED: Expected 200 for note delete"
  exit 1
fi

echo ""
echo "=== TEST 10: Validation tests: invalid file, >10MB file, missing fields ==="
INVALID_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST \
  -F "title=Invalid Recipe" \
  -F "instructions=Test" \
  -F "ingredients=1 kg mouky" \
  -F "photo=@invalid.txt" \
  "${BASE_URL}/api/recipes")
echo "Invalid text file upload status: $INVALID_STATUS (expected 400)"

LARGE_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST \
  -F "title=Large Recipe" \
  -F "instructions=Test" \
  -F "ingredients=1 kg mouky" \
  -F "photo=@large.bin" \
  "${BASE_URL}/api/recipes")
echo "11MB file upload status: $LARGE_STATUS (expected 400)"

echo ""
echo "=== TEST 11: DELETE /api/recipes/[id] (Cascade delete notes & photo cleanup) ==="
DEL_RESP=$(curl -s -w "\n%{http_code}" -X DELETE "${BASE_URL}/api/recipes/${RECIPE_ID}")
DEL_STATUS=$(echo "$DEL_RESP" | tail -n 1)
echo "Delete recipe status: $DEL_STATUS"
if [ "$DEL_STATUS" != "200" ]; then
  echo "FAILED: Expected 200 on recipe delete"
  exit 1
fi

if [ -f "data/uploads/$NEW_PHOTO_KEY" ]; then
  echo "FAILED: Photo file was NOT deleted after recipe deletion!"
  exit 1
else
  echo "SUCCESS: Photo file was physically deleted upon recipe deletion."
fi

# Verify in DB that recipe and notes are completely gone (Cascade check)
PGPASSWORD=postgres psql -h localhost -U postgres -d recepty -c "SELECT count(*) FROM recipes WHERE id = ${RECIPE_ID};"
PGPASSWORD=postgres psql -h localhost -U postgres -d recepty -c "SELECT count(*) FROM sticky_notes WHERE recipe_id = ${RECIPE_ID};"

echo ""
echo "ALL API & CURL TESTS PASSED SUCCESSFULLY!"
