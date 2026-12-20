#!/usr/bin/env bash
# Fotky z webu: zápis místo kartičky (bez sítě) a řádek „Foto: autor, licence“ na webu, v API, u kopie
# a po nahrání vlastní fotky (oba sloupce pryč).
#   scripts/test-server.sh start && scripts/test-fotky.sh
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
set +e
command -v jq >/dev/null || { echo "Chybí jq."; exit 1; }

SET=fotky
FIX() { node --env-file=.env.test --import tsx scripts/test-fixtures.ts "$@"; }
SQL() { FIX sql "$1"; }
TMP="$(mktemp -d)"
STARY=""
cleanup() {
  FIX cleanup "$SET" 2>/dev/null
  # stará kartička zůstává na disku jako po skutečném zápisu: uklidit soubor i řádek uploads
  if [[ -n "$STARY" ]]; then
    rm -f -- "data/uploads/$STARY" "data/uploads/thumb/$STARY"
    SQL "DELETE FROM uploads WHERE key = '$STARY'" >/dev/null 2>&1
  fi
  rm -rf -- "$TMP"
}
trap cleanup EXIT

PASS=0; FAIL=0
ok()  { PASS=$((PASS+1)); echo "  ok   $1"; }
bad() { FAIL=$((FAIL+1)); echo "  FAIL $1"; }
check() { if [[ "$2" == "$3" ]]; then ok "$1 ($2)"; else bad "$1: čekáno $3, je $2 · $(head -c 200 "$TMP/out" 2>/dev/null)"; fi; }
jqok() { if jq -e "$2" "$TMP/out" >/dev/null 2>&1; then ok "$1"; else bad "$1 · $(head -c 300 "$TMP/out")"; fi; }
has() { if grep -qF -- "$2" "$TMP/out"; then ok "$1"; else bad "$1 (chybí: $2)"; fi; }
hasnt() { if grep -qF -- "$2" "$TMP/out"; then bad "$1 (je tam: $2)"; else ok "$1"; fi; }

FIXJSON="$(FIX setup "$SET")" || { echo "Fixture selhala"; exit 1; }
U() { jq -r ".users.$1.$2" <<<"$FIXJSON"; }
RID() { jq -r ".recipes.$1.id" <<<"$FIXJSON"; }
SVICKOVA=$(RID svickova); GULAS=$(RID gulas)

echo "== Zápis fotky místo kartičky (bez sítě)"
OUT="$(node --env-file=.env.test --import tsx scripts/test-fotky-zapis.ts "$SVICKOVA" "$GULAS" 2>"$TMP/zapis.log")"; RC=$?
sed 's/^/  /' "$TMP/zapis.log" | grep -E 'ok|FAIL|Error' ; PASS=$((PASS+$(grep -c '^  ok' "$TMP/zapis.log"))); FAIL=$((FAIL+$(grep -c 'FAIL' "$TMP/zapis.log")))
[[ $RC -eq 0 ]] || bad "test-fotky-zapis.ts skončil $RC"
STARY=$(jq -r .stary <<<"$OUT" 2>/dev/null)
NOVY=$(jq -r .novy <<<"$OUT" 2>/dev/null)

login() {
  curl -s -D "$TMP/h" -o /dev/null -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg u "$1" --arg p "$2" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username"
  grep -i '^set-auth-token:' "$TMP/h" | head -1 | cut -d' ' -f2- | tr -d '\r\n'
}
TA=$(login "$(U a username)" "$(U a password)")
TB=$(login "$(U b username)" "$(U b password)")
A=(-H "Authorization: Bearer $TA"); B=(-H "Authorization: Bearer $TB")
curl -s -o /dev/null -c "$TMP/jar-a" -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg u "$(U a username)" --arg p "$(U a password)" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username"
CA=(-b "$TMP/jar-a")
req() { curl -s -o "$TMP/out" -w '%{http_code}' "$@"; }

echo "== API a web"
check "A: detail receptu" "$(req "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "API vrací photo_source a photo_credit" ".photo_key==\"$NOVY\" and .photo_placeholder==false and .photo_source==\"https://commons.wikimedia.org/wiki/File:Test_jidlo.jpg\" and .photo_credit==\"Test Autor, CC BY-SA 4.0\""
check "A: stránka receptu" "$(req "${CA[@]}" "$BASE_URL/recepty/$SVICKOVA")" 200
has "web: řádek Foto s autorem a licencí" "Foto: <!-- -->Test Autor, CC BY-SA 4.0"
has "web: odkaz na stránku souboru, nové okno" 'href="https://commons.wikimedia.org/wiki/File:Test_jidlo.jpg" target="_blank" rel="noopener"'
check "A: stránka receptu bez zdroje (guláš)" "$(req "${CA[@]}" "$BASE_URL/recepty/$GULAS")" 200
hasnt "web: bez zdroje žádný řádek Foto" "Foto: "

echo "== Sdílený odkaz (veřejný recept)"
check "A sdílí" "$(req -X POST "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA/share")" 200
SURL=$(jq -r .url "$TMP/out"); TOKEN=${SURL##*/}
check "stránka /s/<token> bez přihlášení" "$(req "$BASE_URL/s/$TOKEN")" 200
has "/s: řádek Foto" "Foto: <!-- -->Test Autor, CC BY-SA 4.0"

echo "== Kopie převezme zdroj a kredit"
check "B: kopie" "$(req -X POST "${B[@]}" "$BASE_URL/api/recipes/$SVICKOVA/copy")" 201
COPY=$(jq -r .id "$TMP/out")
check "B: detail kopie" "$(req "${B[@]}" "$BASE_URL/api/recipes/$COPY")" 200
jqok "kopie má photo_source a photo_credit" '.photo_source=="https://commons.wikimedia.org/wiki/File:Test_jidlo.jpg" and .photo_credit=="Test Autor, CC BY-SA 4.0" and .photo_placeholder==false'

echo "== Vlastní fotka smaže zdroj i kredit"
FIX img "$TMP/foto.jpg" >/dev/null
check "A: PATCH s fotkou" "$(req -X PATCH "${A[@]}" -F "photo=@$TMP/foto.jpg;type=image/jpeg" "$BASE_URL/api/recipes/$SVICKOVA")" 200
check "A: detail" "$(req "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "photo_source a photo_credit jsou null" '.photo_source==null and .photo_credit==null and .photo_placeholder==false'
check "A: stránka receptu" "$(req "${CA[@]}" "$BASE_URL/recepty/$SVICKOVA")" 200
hasnt "web: po vlastní fotce bez řádku Foto" "Foto: "

echo
echo "test-fotky: prošlo $PASS, selhalo $FAIL"
[[ $FAIL -eq 0 ]]
