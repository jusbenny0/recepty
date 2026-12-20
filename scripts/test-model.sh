#!/usr/bin/env bash
# D1 přes API proti `next dev` ($TEST_PORT) a testovací DB (po migrate-appka: Rodina existuje).
#   scripts/test-server.sh start && scripts/test-model.sh
# Účet A se přidá do Rodiny (jako by ho založil admin), B členem není.
#   - nový recept A (s fotkou i bez) dostane group_id Rodiny, visibility beze změny; recept B group_id NULL;
#   - kopie receptu u A dostane group_id Rodiny a zůstane soukromá;
#   - každá nová fotka (nahraná, zástupná, kopie) má řádek v uploads s vlastníkem a velikostí; po smazání receptu z Koše řádek zmizí.
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
set +e
command -v jq >/dev/null || { echo "Chybí jq."; exit 1; }

SET=model
FIX() { node --env-file=.env.test --import tsx scripts/test-fixtures.ts "$@"; }
SQL() { FIX sql "$1"; }
TMP="$(mktemp -d)"
cleanup() { FIX cleanup "$SET" 2>/dev/null; rm -rf -- "$TMP"; }
trap cleanup EXIT

PASS=0; FAIL=0
ok()  { PASS=$((PASS+1)); echo "  ok   $1"; }
bad() { FAIL=$((FAIL+1)); echo "  FAIL $1"; }
check() { if [[ "$2" == "$3" ]]; then ok "$1 ($2)"; else bad "$1: čekáno $3, je $2 · $(head -c 200 "$TMP/out" 2>/dev/null)"; fi; }

FAM=$(SQL "SELECT id FROM groups WHERE legacy_family" | jq -r '.[0].id // empty')
[[ -n "$FAM" ]] || { echo "Rodina v testovací DB není: nejdřív migrate-appka (node --env-file=.env.test --import tsx src/scripts/migrate-appka.ts)."; exit 1; }

FIXJSON="$(FIX setup "$SET" bez-skupiny)" || { echo "Fixture selhala"; exit 1; }
U() { jq -r ".users.$1.$2" <<<"$FIXJSON"; }
ID_A=$(U a id); ID_B=$(U b id); SVICKOVA=$(jq -r '.recipes.svickova.id' <<<"$FIXJSON")
SQL "INSERT INTO group_members (group_id, user_id, role) VALUES ($FAM, '$ID_A', 'member')" >/dev/null

login() {
  curl -s -D "$TMP/h" -o /dev/null -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg u "$1" --arg p "$2" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username"
  grep -i '^set-auth-token:' "$TMP/h" | head -1 | cut -d' ' -f2- | tr -d '\r\n'
}
A=(-H "Authorization: Bearer $(login "$(U a username)" "$(U a password)")")
B=(-H "Authorization: Bearer $(login "$(U b username)" "$(U b password)")")
post_recipe() { curl -s -o "$TMP/out" -w '%{http_code}' "$@" -F 'instructions=Uvařit.' -F 'ingredients=500 g hovězí' "$BASE_URL/api/recipes"; }
row() { SQL "SELECT r.group_id, r.visibility, u.user_id, u.bytes, u.placeholder FROM recipes r LEFT JOIN uploads u ON u.key = r.photo_key WHERE r.id = $1" | jq -c '.[0]'; }
FIX img "$TMP/foto.jpg"

echo "== Nový recept člena Rodiny"
check "A: POST s fotkou, veřejný" "$(post_recipe "${A[@]}" -F 'title=Test model: s fotkou' -F visibility=public -F "photo=@$TMP/foto.jpg;type=image/jpeg")" 201
R1=$(jq -r .id "$TMP/out"); K1=$(jq -r .photo_key "$TMP/out")
check "group_id Rodiny, visibility group (D2: public → group), uploads A, ne zástupná" "$(row "$R1" | jq -c '[.group_id, .visibility, .user_id, .placeholder]')" "[$FAM,\"group\",\"$ID_A\",false]"
FILES=$(( $(stat -c %s "data/uploads/$K1") + $(stat -c %s "data/uploads/thumb/$K1") ))
check "uploads.bytes = plná + náhled" "$(row "$R1" | jq -r .bytes)" "$FILES"
check "A: POST bez fotky, soukromý" "$(post_recipe "${A[@]}" -F 'title=Test model: bez fotky' -F visibility=private)" 201
R2=$(jq -r .id "$TMP/out")
check "group_id Rodiny, visibility private, zástupná" "$(row "$R2" | jq -c '[.group_id, .visibility, .placeholder]')" "[$FAM,\"private\",true]"

echo "== Nečlen"
check "B: POST bez fotky" "$(post_recipe "${B[@]}" -F 'title=Test model: B' -F visibility=public)" 201
R3=$(jq -r .id "$TMP/out")
check "group_id NULL, D2: bez skupiny soukromý, uploads B" "$(row "$R3" | jq -c '[.group_id, .visibility, .user_id]')" "[null,\"private\",\"$ID_B\"]"

echo "== Kopie"
check "A: kopie vlastního veřejného receptu" "$(curl -s -o "$TMP/out" -w '%{http_code}' -X POST "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA/copy")" 201
COPY=$(jq -r '.id' "$TMP/out")
check "kopie: group_id Rodiny, soukromá, uploads A" "$(row "$COPY" | jq -c '[.group_id, .visibility, .user_id]')" "[$FAM,\"private\",\"$ID_A\"]"

echo "== Smazání natrvalo uklidí uploads"
check "A: odstranit recept" "$(curl -s -o "$TMP/out" -w '%{http_code}' -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$R1")" 200
check "A: smazat natrvalo z Koše" "$(curl -s -o "$TMP/out" -w '%{http_code}' -X DELETE "${A[@]}" "$BASE_URL/api/kos/$R1")" 200
check "uploads řádek pryč" "$(SQL "SELECT count(*)::int n FROM uploads WHERE key = '$K1'" | jq -r '.[0].n')" 0

echo
echo "$PASS ok, $FAIL chyb"
[[ $FAIL -eq 0 ]]
