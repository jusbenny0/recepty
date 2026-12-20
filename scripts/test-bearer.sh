#!/usr/bin/env bash
# S1: přihlášení tokenem (Better Auth plugin bearer) proti `next dev` na 3011 a testovací DB.
#   scripts/test-server.sh start && scripts/test-bearer.sh
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
set +e

SET=bearer
FIX() { node --env-file=.env.test --import tsx scripts/test-fixtures.ts "$@"; }
TMP="$(mktemp -d)"
cleanup() { FIX cleanup "$SET" 2>/dev/null; rm -rf -- "$TMP"; }
trap cleanup EXIT

PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); echo "  ok   $1"; }
bad()  { FAIL=$((FAIL+1)); echo "  FAIL $1"; }
check() { if [[ "$2" == "$3" ]]; then ok "$1 ($2)"; else bad "$1: čekáno $3, je $2"; fi; }

FIXJSON="$(FIX setup "$SET")" || { echo "Fixture selhala"; exit 1; }
A_USER=$(jq -r .users.a.username <<<"$FIXJSON");   A_PASS=$(jq -r .users.a.password <<<"$FIXJSON")
Z_USER=$(jq -r .users.zmena.username <<<"$FIXJSON"); Z_PASS=$(jq -r .users.zmena.password <<<"$FIXJSON")
PHOTO=$(jq -r .recipes.svickova.photo_key <<<"$FIXJSON")

# login <user> <pass> → do $TMP/h (hlavičky) a $TMP/b (tělo), vrací HTTP kód; bez cookie a bez Origin
login() {
  curl -s -D "$TMP/h" -o "$TMP/b" -w '%{http_code}' -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg u "$1" --arg p "$2" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username"
}
hdr() { grep -i "^$1:" "$TMP/h" | head -1 | cut -d' ' -f2- | tr -d '\r\n'; }
code() { curl -s -o "$TMP/out" -w '%{http_code}' "$@"; }

echo "== Přihlášení tokenem"
check "sign-in bez cookie a bez Origin" "$(login "$A_USER" "$A_PASS")" 200
TOKEN="$(hdr set-auth-token)"
RAW="$(jq -r .token "$TMP/b")"
if [[ -n "$TOKEN" ]]; then ok "hlavička set-auth-token je v odpovědi"; else bad "chybí hlavička set-auth-token"; fi
if jq -e '.user.id and .user.username' "$TMP/b" >/dev/null; then ok "tělo má token a user {id, username}"; else bad "tělo přihlášení: $(cat "$TMP/b")"; fi
if [[ "$TOKEN" == "$RAW."* ]]; then ok "set-auth-token = <token z těla>.<podpis>"; else bad "set-auth-token není podepsaný token z těla"; fi
AUTH=(-H "Authorization: Bearer $TOKEN")

echo "== API s tokenem"
check "GET /api/recipes s tokenem" "$(code "${AUTH[@]}" "$BASE_URL/api/recipes")" 200
check "GET /api/recipes bez tokenu" "$(code "$BASE_URL/api/recipes")" 401
BROKEN="${TOKEN%?}"; [[ "${TOKEN: -1}" == "A" ]] && BROKEN+="B" || BROKEN+="A"
check "GET /api/recipes s poškozeným podpisem" "$(code -H "Authorization: Bearer $BROKEN" "$BASE_URL/api/recipes")" 401
check "GET /api/recipes s nepodepsaným tokenem" "$(code -H "Authorization: Bearer $RAW" "$BASE_URL/api/recipes")" 401
check "GET /api/auth/get-session s tokenem" "$(code "${AUTH[@]}" "$BASE_URL/api/auth/get-session")" 200
if jq -e '.session.expiresAt and .user.id and (.user | has("mustChangePassword"))' "$TMP/out" >/dev/null; then ok "get-session: session.expiresAt, user.id, user.mustChangePassword"; else bad "get-session tvar: $(head -c 300 "$TMP/out")"; fi

echo "== Stránka jen s tokenem"
PAGE=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "${AUTH[@]}" "$BASE_URL/recepty")
if [[ "$PAGE" == 307*"/login"* || "$PAGE" == 302*"/login"* ]]; then ok "GET /recepty s tokenem → přesměrování na /login ($PAGE)"; else bad "GET /recepty s tokenem: $PAGE"; fi

echo "== Účet se změnou hesla"
check "sign-in účtu s mustChangePassword" "$(login "$Z_USER" "$Z_PASS")" 200
ZTOKEN="$(hdr set-auth-token)"
check "GET /api/recipes → 403" "$(code -H "Authorization: Bearer $ZTOKEN" "$BASE_URL/api/recipes")" 403
check "tělo 403" "$(jq -r .error "$TMP/out")" "Vyžadována změna hesla"

echo "== Fotka"
check "GET /api/photos/<key>?thumb s tokenem" "$(curl -s -o "$TMP/img" -D "$TMP/ph" -w '%{http_code}' "${AUTH[@]}" "$BASE_URL/api/photos/$PHOTO?thumb")" 200
check "Content-Type fotky" "$(grep -i '^content-type:' "$TMP/ph" | cut -d' ' -f2 | tr -d '\r\n')" "image/webp"
check "fotka bez tokenu" "$(code "$BASE_URL/api/photos/$PHOTO?thumb")" 401

echo "== Prodloužení session při volání tokenem"
SQLTOKEN="${RAW//\'/}"
check "relace po přihlášení platí rok (365 dní)" "$(FIX sql "SELECT (expires_at BETWEEN now() + interval '364 days' AND now() + interval '366 days') AS ok FROM session WHERE token = '$SQLTOKEN'" | jq -r '.[0].ok')" true
BEFORE=$(FIX sql "UPDATE session SET updated_at = updated_at - interval '2 days', expires_at = expires_at - interval '2 days' WHERE token = '$SQLTOKEN' RETURNING expires_at" | jq -r '.[0].expires_at')
code "${AUTH[@]}" "$BASE_URL/api/recipes" >/dev/null
sleep 1
AFTER=$(FIX sql "SELECT expires_at FROM session WHERE token = '$SQLTOKEN'" | jq -r '.[0].expires_at')
echo "     expires_at po posunu: $BEFORE, po volání: $AFTER"
if [[ -n "$BEFORE" && "$BEFORE" != "null" && "$AFTER" > "$BEFORE" ]]; then ok "expires_at se voláním s tokenem prodloužil"; else bad "expires_at se neprodloužil"; fi
# relace na rok (auth.ts session.expiresIn): po prodloužení zase rok dopředu
check "po prodloužení platí ještě aspoň 364 dní" "$(FIX sql "SELECT (expires_at > now() + interval '364 days') AS ok FROM session WHERE token = '$SQLTOKEN'" | jq -r '.[0].ok')" true

echo "== Odhlášení"
check "POST /api/auth/sign-out s tokenem" "$(code -X POST "${AUTH[@]}" -H 'Content-Type: application/json' -d '{}' "$BASE_URL/api/auth/sign-out")" 200
check "token po odhlášení" "$(code "${AUTH[@]}" "$BASE_URL/api/recipes")" 401

echo "== Web s cookie (regrese)"
JAR="$TMP/jar"
check "sign-in s Origin a cookie" "$(curl -s -c "$JAR" -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' -H "Origin: $BASE_URL" \
  -d "$(jq -nc --arg u "$A_USER" --arg p "$A_PASS" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username")" 200
MAXAGE=$(curl -s -D - -o /dev/null -H 'Content-Type: application/json' -H "Origin: $BASE_URL" \
  -d "$(jq -nc --arg u "$A_USER" --arg p "$A_PASS" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username" \
  | grep -i '^set-cookie:.*session_token=' | grep -o -i 'max-age=[0-9]*' | head -1 | cut -d= -f2)
check "cookie session_token Max-Age = rok" "$MAXAGE" 31536000
check "GET /api/recipes s cookie" "$(code -b "$JAR" "$BASE_URL/api/recipes")" 200
check "GET /recepty s cookie" "$(code -b "$JAR" "$BASE_URL/recepty")" 200
check "sign-in s cookie a cizím Origin" "$(curl -s -b "$JAR" -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' -H "Origin: https://zly.example" \
  -d "$(jq -nc --arg u "$A_USER" --arg p "$A_PASS" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username")" 403

echo
echo "Výsledek: $PASS ok, $FAIL chyb"
[[ $FAIL -eq 0 ]]
