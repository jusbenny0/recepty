#!/usr/bin/env bash
# Úprava receptu na webu nesmí nic smazat: formulář ukáže oblíbené přihlášeného a po „Uložit změny“
# (pošle zpět, co ukázal) zůstane jeho oblíbené, cizí oblíbené, poznámky, variace i datum vaření.
#   scripts/test-server.sh start && scripts/test-uprava.sh
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
set +e
command -v jq >/dev/null || { echo "Chybí jq."; exit 1; }

SET=uprava
FIX() { node --env-file=.env.test --import tsx scripts/test-fixtures.ts "$@"; }
TMP="$(mktemp -d)"
cleanup() { FIX cleanup "$SET" 2>/dev/null; rm -rf -- "$TMP"; }
trap cleanup EXIT

PASS=0; FAIL=0
ok()  { PASS=$((PASS+1)); echo "  ok   $1"; }
bad() { FAIL=$((FAIL+1)); echo "  FAIL $1"; }
check() { if [[ "$2" == "$3" ]]; then ok "$1 ($2)"; else bad "$1: čekáno $3, je $2 · $(head -c 300 "$TMP/out" 2>/dev/null)"; fi; }

FIXJSON="$(FIX setup "$SET")" || { echo "Fixture selhala"; exit 1; }
U() { jq -r ".users.$1.$2" <<<"$FIXJSON"; }
RID=$(jq -r ".recipes.svickova.id" <<<"$FIXJSON")

login() { # login <uživatel a|b>: cookie jar
  curl -s -o /dev/null -c "$TMP/$1" -H 'Content-Type: application/json' -H "Origin: $BASE_URL" \
    -d "$(jq -nc --arg u "$(U "$1" username)" --arg p "$(U "$1" password)" '{username:$u,password:$p}')" \
    "$BASE_URL/api/auth/sign-in/username"
}
login a; login b
A=(-b "$TMP/a" -H "Origin: $BASE_URL"); B=(-b "$TMP/b" -H "Origin: $BASE_URL")
post() { curl -s -o "$TMP/out" -w '%{http_code}' "$@" -H 'Content-Type: application/json'; }
stav() {
  FIX sql "SELECT (SELECT count(*) FROM user_favorites WHERE recipe_id=$RID AND user_id='$(U a id)')::int AS fav_a,
    (SELECT count(*) FROM user_favorites WHERE recipe_id=$RID AND user_id='$(U b id)')::int AS fav_b,
    (SELECT count(*) FROM sticky_notes WHERE recipe_id=$RID)::int AS poznamky,
    (SELECT count(*) FROM recipe_variations WHERE recipe_id=$RID)::int AS variace,
    (SELECT string_agg(created_at::text, ',') FROM recipe_decisions WHERE recipe_id=$RID) AS vareno" | jq -c '.[0]'
}
# Co formulář úpravy ukazuje (a při uložení pošle): tlačítko „Oblíbené“ / „Do oblíbených“
formular() {
  curl -s -o "$TMP/page" "${!1}" "$BASE_URL/recepty/$RID/upravit"
  if grep -qF 'title="Odebrat z oblíbených"' "$TMP/page"; then echo true
  elif grep -qF 'title="Přidat do oblíbených"' "$TMP/page"; then echo false
  else echo "formulář chybí"; fi
}
ulozit() { curl -s -o "$TMP/out" -w '%{http_code}' -X PATCH "${A[@]}" -F title='Test: svíčková' -F "is_favorite=$1" "$BASE_URL/api/recipes/$RID"; }

echo "== Příprava: oblíbené A i B, poznámka, variace, vaření"
check "oblíbené A" "$(post "${A[@]}" -d '{"is_favorite":true}' "$BASE_URL/api/recipes/$RID/favorite")" 200
check "oblíbené B" "$(post "${B[@]}" -d '{"is_favorite":true}' "$BASE_URL/api/recipes/$RID/favorite")" 200
check "poznámka" "$(post "${A[@]}" -d '{"text":"Méně soli","color":"yellow"}' "$BASE_URL/api/recipes/$RID/notes")" 201
check "variace" "$(curl -s -o "$TMP/out" -w '%{http_code}' "${A[@]}" -F 'name=Bez masa' -F 'description=Místo masa houby' "$BASE_URL/api/recipes/$RID/variations")" 201
check "vaření" "$(post "${A[@]}" -d '{"decision":"cook"}' "$BASE_URL/api/recipes/$RID/decision")" 200
PRED="$(stav)"

echo "== Uložit změny beze změn"
FAV="$(formular 'A[@]')"
check "formulář ukazuje oblíbené" "$FAV" true
check "uložení" "$(ulozit "$FAV")" 200
check "nic se nesmazalo" "$(stav)" "$PRED"

echo "== Kdo nemá v oblíbených, uložením cizí oblíbené nezmění"
check "A odebere" "$(post "${A[@]}" -d '{"is_favorite":false}' "$BASE_URL/api/recipes/$RID/favorite")" 200
FAV="$(formular 'A[@]')"
check "formulář neukazuje cizí oblíbené" "$FAV" false
check "uložení" "$(ulozit "$FAV")" 200
check "B má oblíbené dál" "$(stav | jq -r '"\(.fav_a) \(.fav_b)"')" "0 1"

echo
echo "test-uprava: prošlo $PASS, selhalo $FAIL"
[[ $FAIL -eq 0 ]]
