#!/usr/bin/env bash
set -e

PORT="${TEST_PORT:-3011}"
BASE_URL="http://localhost:${PORT}"
COOKIE_JAR_ADMIN="/tmp/cookies_admin.txt"
COOKIE_JAR_USER="/tmp/cookies_user.txt"
rm -f "$COOKIE_JAR_ADMIN" "$COOKIE_JAR_USER"

echo "========================================================"
echo "TEST 1: Mutace bez cookie -> 401 Unauthorized"
echo "========================================================"

STATUS_POST=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/api/recipes" \
  -H "Origin: ${BASE_URL}")
echo "POST /api/recipes bez cookie: HTTP $STATUS_POST"
if [ "$STATUS_POST" -ne 401 ]; then
  echo "FAIL: Očekáván kód 401, obdrženo $STATUS_POST"
  exit 1
fi

STATUS_PATCH=$(curl -s -o /dev/null -w "%{http_code}" -X PATCH "${BASE_URL}/api/recipes/13" \
  -H "Content-Type: application/json" -d '{"title":"Hacked"}' \
  -H "Origin: ${BASE_URL}")
echo "PATCH /api/recipes/13 bez cookie: HTTP $STATUS_PATCH"
if [ "$STATUS_PATCH" -ne 401 ]; then
  echo "FAIL: Očekáván kód 401, obdrženo $STATUS_PATCH"
  exit 1
fi

STATUS_DELETE=$(curl -s -o /dev/null -w "%{http_code}" -X DELETE "${BASE_URL}/api/recipes/13" \
  -H "Origin: ${BASE_URL}")
echo "DELETE /api/recipes/13 bez cookie: HTTP $STATUS_DELETE"
if [ "$STATUS_DELETE" -ne 401 ]; then
  echo "FAIL: Očekáván kód 401, obdrženo $STATUS_DELETE"
  exit 1
fi
echo "✓ TEST 1 PASSED: Anonymní mutace jsou správně blokovány (401)"

echo ""
echo "========================================================"
echo "TEST 2: Login BAD (chybné přihlašovací údaje)"
echo "========================================================"

BAD_LOGIN_RESP=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X POST "${BASE_URL}/api/auth/sign-in/username" \
  -H "Content-Type: application/json" \
  -H "Origin: ${BASE_URL}" \
  -d '{"username":"admin","password":"wrongpassword"}')

BAD_STATUS=$(echo "$BAD_LOGIN_RESP" | grep "HTTP_STATUS" | cut -d: -f2)
echo "Login s chybným heslem: HTTP $BAD_STATUS"
if [ "$BAD_STATUS" -eq 200 ]; then
  echo "FAIL: Špatné heslo nemělo projít!"
  exit 1
fi
echo "✓ TEST 2 PASSED: Chybné přihlášení správně zamítnuto ($BAD_STATUS)"

echo ""
echo "========================================================"
echo "TEST 3: Login OK (admin)"
echo "========================================================"

ADMIN_LOGIN_RESP=$(curl -s -c "$COOKIE_JAR_ADMIN" -w "\nHTTP_STATUS:%{http_code}" -X POST "${BASE_URL}/api/auth/sign-in/username" \
  -H "Content-Type: application/json" \
  -H "Origin: ${BASE_URL}" \
  -d '{"username":"admin","password":"admin"}')

ADMIN_STATUS=$(echo "$ADMIN_LOGIN_RESP" | grep "HTTP_STATUS" | cut -d: -f2)
echo "Login admin: HTTP $ADMIN_STATUS"
if [ "$ADMIN_STATUS" -ne 200 ]; then
  echo "FAIL: Admin login selhal! Odpověď:"
  echo "$ADMIN_LOGIN_RESP"
  exit 1
fi
echo "✓ TEST 3 PASSED: Přihlášení admina úspěšné (cookie uložena)"

echo ""
echo "========================================================"
echo "TEST 4: Vytvoření běžného uživatele (non-admin) & test 403"
echo "========================================================"

# Vytvoříme uživatele přes node script
USER_TEST="kuchar1"
USER_PWD="password123"

npx tsx --env-file=.env -e "
import { db } from './src/db';
import { user as userTable, account as accountTable } from './src/db/schema';
import { hashPassword } from '@better-auth/utils/password';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'crypto';

async function main() {
  await db.delete(userTable).where(eq(userTable.username, '$USER_TEST'));
  const id = randomUUID();
  const hash = await hashPassword('$USER_PWD');
  await db.insert(userTable).values({
    id,
    name: '$USER_TEST',
    username: '$USER_TEST',
    displayUsername: '$USER_TEST',
    email: '$USER_TEST@recepty.local',
    emailVerified: true,
    isAdmin: false,
    mustChangePassword: false,
  });
  await db.insert(accountTable).values({
    id: randomUUID(),
    accountId: id,
    providerId: 'credential',
    userId: id,
    password: hash,
  });
  console.log('User created');
}
main().then(() => process.exit(0));
"

# Přihlásíme se jako kuchar1
USER_LOGIN_RESP=$(curl -s -c "$COOKIE_JAR_USER" -w "\nHTTP_STATUS:%{http_code}" -X POST "${BASE_URL}/api/auth/sign-in/username" \
  -H "Content-Type: application/json" \
  -H "Origin: ${BASE_URL}" \
  -d "{\"username\":\"$USER_TEST\",\"password\":\"$USER_PWD\"}")

USER_STATUS=$(echo "$USER_LOGIN_RESP" | grep "HTTP_STATUS" | cut -d: -f2)
echo "Login běžného uživatele: HTTP $USER_STATUS"
if [ "$USER_STATUS" -ne 200 ]; then
  echo "FAIL: Login běžného uživatele selhal!"
  exit 1
fi

# Volání admin endpointu jako non-admin -> musí vrátit 403
NON_ADMIN_RESP=$(curl -s -b "$COOKIE_JAR_USER" -w "\nHTTP_STATUS:%{http_code}" \
  -H "Origin: ${BASE_URL}" \
  "${BASE_URL}/api/admin/users")

NON_ADMIN_STATUS=$(echo "$NON_ADMIN_RESP" | grep "HTTP_STATUS" | cut -d: -f2)
echo "GET /api/admin/users jako non-admin: HTTP $NON_ADMIN_STATUS"
if [ "$NON_ADMIN_STATUS" -ne 403 ]; then
  echo "FAIL: Očekáván kód 403 pro non-admin, obdrženo $NON_ADMIN_STATUS"
  exit 1
fi

# Volání admin endpointu jako admin -> musí vrátit 200
ADMIN_ACCESS_RESP=$(curl -s -b "$COOKIE_JAR_ADMIN" -w "\nHTTP_STATUS:%{http_code}" \
  -H "Origin: ${BASE_URL}" \
  "${BASE_URL}/api/admin/users")

ADMIN_ACCESS_STATUS=$(echo "$ADMIN_ACCESS_RESP" | grep "HTTP_STATUS" | cut -d: -f2)
echo "GET /api/admin/users jako admin: HTTP $ADMIN_ACCESS_STATUS"
if [ "$ADMIN_ACCESS_STATUS" -ne 200 ]; then
  echo "FAIL: Očekáván kód 200 pro admina, obdrženo $ADMIN_ACCESS_STATUS"
  exit 1
fi
echo "✓ TEST 4 PASSED: Admin endpoint správně vrací 403 pro non-admin a 200 pro admina"

echo ""
echo "========================================================"
echo "TEST 5: Private recept cizího uživatele -> 404 Not Found"
echo "========================================================"

# Vytvoříme soukromý recept patřící kuchar1
PRIVATE_RECIPE_ID=$(npx tsx --env-file=.env -e "
import { db } from './src/db';
import { recipes, user as userTable } from './src/db/schema';
import { eq } from 'drizzle-orm';

async function main() {
  const [u] = await db.select({ id: userTable.id }).from(userTable).where(eq(userTable.username, '$USER_TEST'));
  const [r] = await db.insert(recipes).values({
    title: 'Tajný soukromý recept',
    instructions: 'Přísně tajný postup',
    ingredients: [{ name: 'tajemství', amount: '1', unit: 'ks' }],
    photo_key: 'test.webp',
    visibility: 'private',
    user_id: u.id,
  }).returning({ id: recipes.id });
  console.log(r.id);
}
main().then(() => process.exit(0));
")

echo "Vytvořen soukromý recept ID: $PRIVATE_RECIPE_ID pro uživatele $USER_TEST"

# 1. Anonymní přístup k soukromému receptu -> 404
ANON_RECIPE_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/api/recipes/${PRIVATE_RECIPE_ID}")
echo "Anonymní GET /api/recipes/$PRIVATE_RECIPE_ID (private): HTTP $ANON_RECIPE_STATUS"
if [ "$ANON_RECIPE_STATUS" -ne 404 ]; then
  echo "FAIL: Anonymní přístup k privátnímu receptu měl vrátit 404, vrátil $ANON_RECIPE_STATUS"
  exit 1
fi

# 2. Vlastník receptu -> 200
OWNER_RECIPE_STATUS=$(curl -s -b "$COOKIE_JAR_USER" -o /dev/null -w "%{http_code}" "${BASE_URL}/api/recipes/${PRIVATE_RECIPE_ID}")
echo "Vlastník GET /api/recipes/$PRIVATE_RECIPE_ID: HTTP $OWNER_RECIPE_STATUS"
if [ "$OWNER_RECIPE_STATUS" -ne 200 ]; then
  echo "FAIL: Vlastník měl recept vidět (200), vráceno $OWNER_RECIPE_STATUS"
  exit 1
fi

# 3. Admin -> 200 (admin vidí detail i private receptu)
ADMIN_RECIPE_STATUS=$(curl -s -b "$COOKIE_JAR_ADMIN" -o /dev/null -w "%{http_code}" "${BASE_URL}/api/recipes/${PRIVATE_RECIPE_ID}")
echo "Admin GET /api/recipes/$PRIVATE_RECIPE_ID: HTTP $ADMIN_RECIPE_STATUS"
if [ "$ADMIN_RECIPE_STATUS" -ne 200 ]; then
  echo "FAIL: Admin měl mít přístup k detailu (200), vráceno $ADMIN_RECIPE_STATUS"
  exit 1
fi

# 4. Jiný cizí běžný uživatel -> 404
USER2_TEST="kuchar2"
npx tsx --env-file=.env -e "
import { db } from './src/db';
import { user as userTable, account as accountTable } from './src/db/schema';
import { hashPassword } from '@better-auth/utils/password';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'crypto';

async function main() {
  await db.delete(userTable).where(eq(userTable.username, '$USER2_TEST'));
  const id = randomUUID();
  const hash = await hashPassword('heslo123');
  await db.insert(userTable).values({
    id,
    name: '$USER2_TEST',
    username: '$USER2_TEST',
    displayUsername: '$USER2_TEST',
    email: '$USER2_TEST@recepty.local',
    emailVerified: true,
    isAdmin: false,
    mustChangePassword: false,
  });
  await db.insert(accountTable).values({
    id: randomUUID(),
    accountId: id,
    providerId: 'credential',
    userId: id,
    password: hash,
  });
}
main().then(() => process.exit(0));
"
COOKIE_JAR_USER2="/tmp/cookies_user2.txt"
curl -s -c "$COOKIE_JAR_USER2" -X POST "${BASE_URL}/api/auth/sign-in/username" \
  -H "Content-Type: application/json" \
  -H "Origin: ${BASE_URL}" \
  -d "{\"username\":\"$USER2_TEST\",\"password\":\"heslo123\"}" > /dev/null

STRANGER_RECIPE_STATUS=$(curl -s -b "$COOKIE_JAR_USER2" -o /dev/null -w "%{http_code}" "${BASE_URL}/api/recipes/${PRIVATE_RECIPE_ID}")
echo "Cizí přihlášený uživatel GET /api/recipes/$PRIVATE_RECIPE_ID (private): HTTP $STRANGER_RECIPE_STATUS"
if [ "$STRANGER_RECIPE_STATUS" -ne 404 ]; then
  echo "FAIL: Cizí uživatel měl dostat 404 pro soukromý recept, vráceno $STRANGER_RECIPE_STATUS"
  exit 1
fi

# Cleanup test recipe and test users
npx tsx --env-file=.env -e "
import { db } from './src/db';
import { recipes, user as userTable } from './src/db/schema';
import { eq, or } from 'drizzle-orm';

async function main() {
  await db.delete(recipes).where(eq(recipes.id, $PRIVATE_RECIPE_ID));
  await db.delete(userTable).where(or(eq(userTable.username, '$USER_TEST'), eq(userTable.username, '$USER2_TEST')));
}
main().then(() => process.exit(0));
"

rm -f "$COOKIE_JAR_ADMIN" "$COOKIE_JAR_USER" "$COOKIE_JAR_USER2"

echo "✓ TEST 5 PASSED: Private recept cizího je 404 pro anonym i jiného uživatele!"
echo ""
echo "🎉 VŠECHNY TESTY AUTH FLOW ÚSPĚŠNĚ PROBĚHLY!"
