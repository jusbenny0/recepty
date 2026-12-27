#!/usr/bin/env bash
# „Začít vařit“ na webu: zápis vaření přes cookie (jako klepnutí v prohlížeči), žádný dvojitý zápis
# za den ani při souběžném klepnutí, detail pak ukáže „Otevřít postup“, „Dnes vaříte · vrátit“ a
# „ano“ ve faktu „Vařeno“; po vrácení zase „Začít vařit“ a „ne“. Malé „Dnes vařím“ už v detailu není.
#   scripts/test-server.sh start && scripts/test-vareni.sh
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
set +e
command -v jq >/dev/null || { echo "Chybí jq."; exit 1; }

SET=vareni
FIX() { node --env-file=.env.test --import tsx scripts/test-fixtures.ts "$@"; }
TMP="$(mktemp -d)"
cleanup() { FIX cleanup "$SET" 2>/dev/null; rm -rf -- "$TMP"; }
trap cleanup EXIT

PASS=0; FAIL=0
ok()  { PASS=$((PASS+1)); echo "  ok   $1"; }
bad() { FAIL=$((FAIL+1)); echo "  FAIL $1"; }
check() { if [[ "$2" == "$3" ]]; then ok "$1 ($2)"; else bad "$1: čekáno $3, je $2 · $(head -c 300 "$TMP/out" 2>/dev/null)"; fi; }
has()   { if grep -qF -- "$2" "$TMP/page"; then ok "$1"; else bad "$1: v HTML chybí „$2“"; fi; }
hasnt() { if grep -qF -- "$2" "$TMP/page"; then bad "$1: v HTML je „$2“"; else ok "$1"; fi; }
fakt()  { if grep -qE -- ">Vařeno</dt><dd[^>]*>$2</dd>" "$TMP/page"; then ok "$1"; else bad "$1: fakt „Vařeno“ není „$2“"; fi; }

FIXJSON="$(FIX setup "$SET")" || { echo "Fixture selhala"; exit 1; }
U() { jq -r ".users.$1.$2" <<<"$FIXJSON"; }
RID=$(jq -r ".recipes.svickova.id" <<<"$FIXJSON")
UID_A=$(U a id)

JAR="$TMP/jar"
curl -s -o /dev/null -c "$JAR" -H 'Content-Type: application/json' -H "Origin: $BASE_URL" \
  -d "$(jq -nc --arg u "$(U a username)" --arg p "$(U a password)" '{username:$u,password:$p}')" \
  "$BASE_URL/api/auth/sign-in/username"
C=(-b "$JAR" -H "Origin: $BASE_URL")
page() { curl -s -o "$TMP/page" -w '%{http_code}' "${C[@]}" "$BASE_URL/recepty/$RID"; }
cook() { curl -s -o "$1" -w '%{http_code}' "${C[@]}" -H 'Content-Type: application/json' -d '{"decision":"cook"}' "$BASE_URL/api/recipes/$RID/decision"; }
count() { FIX sql "SELECT count(*)::int AS n FROM recipe_decisions WHERE user_id = '$UID_A' AND recipe_id = $RID AND decision = 'cook'" | jq -r '.[0].n'; }

echo "== Detail před vařením"
check "GET detail" "$(page)" 200
has   "tlačítko „Začít vařit“" ">Začít vařit<"
hasnt "bez malého „Dnes vařím“" "Dnes vařím"
hasnt "bez „Dnes vaříte · vrátit“" "Dnes vaříte · vrátit"
fakt  "fakt Vařeno: ne" "ne"
has   "u postupu vlastního receptu cesta k úpravě" "/recepty/$RID/upravit#postup"
check "v DB žádné vaření" "$(count)" 0

echo "== Začít vařit: dvě souběžná klepnutí (cookie)"
cook "$TMP/c1" > "$TMP/s1" & cook "$TMP/c2" > "$TMP/s2" & wait
check "1. POST" "$(cat "$TMP/s1")" 200
check "2. POST" "$(cat "$TMP/s2")" 200
ID1=$(jq -r .id "$TMP/c1"); ID2=$(jq -r .id "$TMP/c2")
check "obě klepnutí vrátí týž záznam" "$ID1" "$ID2"
check "právě jedno created:true" "$(jq -s '[.[].created] | sort | tostring' "$TMP/c1" "$TMP/c2" -r)" '[false,true]'
check "v DB právě jedno vaření" "$(count)" 1
cp "$TMP/c1" "$TMP/out"
if jq -e '.cooking.last_cooked_by_me == true and .cooking.cook_count == 1' "$TMP/c1" >/dev/null; then ok "odpověď nese nová fakta o vaření"; else bad "cooking v odpovědi: $(head -c 300 "$TMP/c1")"; fi

echo "== Znovu týž den (např. po Hotovo a novém otevření)"
check "3. POST" "$(cook "$TMP/c3")" 200
check "3. POST: created false, stejné id" "$(jq -r '"\(.created) \(.id)"' "$TMP/c3")" "false $ID1"
check "v DB pořád jedno vaření" "$(count)" 1

echo "== Detail po zápisu"
check "GET detail" "$(page)" 200
has   "tlačítko „Otevřít postup“" ">Otevřít postup<"
hasnt "už ne „Začít vařit“" ">Začít vařit<"
has   "zůstává „Dnes vaříte · vrátit“" "Dnes vaříte · vrátit"
fakt  "fakt Vařeno: ano (bez data a jména)" "ano"
hasnt "bez „V losování znovu od“" "V losování znovu"

echo "== Vrátit"
check "DELETE /api/decisions/$ID1" "$(curl -s -o "$TMP/out" -w '%{http_code}' -X DELETE "${C[@]}" "$BASE_URL/api/decisions/$ID1")" 200
check "v DB žádné vaření" "$(count)" 0
check "GET detail" "$(page)" 200
has   "zase „Začít vařit“" ">Začít vařit<"
fakt  "zase „ne“" "ne"

echo
echo "Výsledek: $PASS ok, $FAIL chyb"
[[ $FAIL -eq 0 ]]
