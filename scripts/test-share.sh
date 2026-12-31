#!/usr/bin/env bash
# S6: sdílecí odkazy /s/<token> proti `next dev` na 3011 a testovací DB.
#   scripts/test-server.sh start && scripts/test-share.sh
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
set +e
command -v jq >/dev/null || { echo "Chybí jq."; exit 1; }

SET=share
FIX() { node --env-file=.env.test --import tsx scripts/test-fixtures.ts "$@"; }
TMP="$(mktemp -d)"
cleanup() { FIX cleanup "$SET" 2>/dev/null; rm -rf -- "$TMP"; }
trap cleanup EXIT

PASS=0; FAIL=0
ok()  { PASS=$((PASS+1)); echo "  ok   $1"; }
bad() { FAIL=$((FAIL+1)); echo "  FAIL $1"; }
check() { if [[ "$2" == "$3" ]]; then ok "$1 ($2)"; else bad "$1: čekáno $3, je $2 · $(head -c 200 "$TMP/out" 2>/dev/null)"; fi; }
jqok() { if jq -e "$2" "$TMP/out" >/dev/null 2>&1; then ok "$1"; else bad "$1 · $(head -c 300 "$TMP/out")"; fi; }

FIXJSON="$(FIX setup "$SET")" || { echo "Fixture selhala"; exit 1; }
U() { jq -r ".users.$1.$2" <<<"$FIXJSON"; }
RID() { jq -r ".recipes.$1.id" <<<"$FIXJSON"; }
PKEY() { jq -r ".recipes.$1.photo_key" <<<"$FIXJSON"; }
SVICKOVA=$(RID svickova); GULAS=$(RID gulas); PRIV_B=$(RID soukromy_b)

login() {
  curl -s -D "$TMP/h" -o /dev/null -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg u "$1" --arg p "$2" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username"
  grep -i '^set-auth-token:' "$TMP/h" | head -1 | cut -d' ' -f2- | tr -d '\r\n'
}
TA=$(login "$(U a username)" "$(U a password)")
TB=$(login "$(U b username)" "$(U b password)")
A=(-H "Authorization: Bearer $TA"); B=(-H "Authorization: Bearer $TB")
req() { curl -s -o "$TMP/out" -w '%{http_code}' "$@"; }
anon() { curl -s -o "$TMP/out" -D "$TMP/hdr" -w '%{http_code}' "$BASE_URL$1"; }
token_of() { jq -r '.url' "$TMP/out" | sed 's#.*/s/##'; }

echo "== Vytvoření odkazu"
check "POST share (veřejný recept s fotkou)" "$(req -X POST "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA/share")" 200
jqok "url /s/<22 znaků>, created true, qr_svg" '(.url|test("/s/[A-Za-z0-9_-]{22}$")) and .created==true and (.qr_svg|startswith("<svg"))'
T1=$(token_of)
check "POST share znovu" "$(req -X POST "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA/share")" 200
jqok "existující odkaz, created false" ".created==false and (.url|endswith(\"/s/$T1\"))"
check "detail receptu ukazuje share" "$(req "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "share.url a can_revoke" ".share.can_revoke==true and (.share.url|endswith(\"/s/$T1\"))"

echo "== Bez přihlášení je dostupné jen /s/*"
check "GET /s/<platný>" "$(anon "/s/$T1")" 200
grep -q "Test: svíčková" "$TMP/out" && ok "stránka obsahuje název receptu" || bad "chybí název receptu"
grep -qi '^x-robots-tag: noindex' "$TMP/hdr" && ok "hlavička X-Robots-Tag: noindex" || bad "chybí X-Robots-Tag"
grep -qi '^referrer-policy: no-referrer' "$TMP/hdr" && ok "hlavička Referrer-Policy: no-referrer" || bad "chybí Referrer-Policy"
grep -q 'name="robots" content="noindex, nofollow"' "$TMP/out" && ok "meta robots noindex, nofollow" || bad "chybí meta robots"
grep -q "$(U a username)" "$TMP/out" && bad "stránka ukazuje autora" || ok "stránka neukazuje autora"
grep -q 'href="/recepty' "$TMP/out" && bad "stránka odkazuje do zbytku webu" || ok "žádný odkaz do zbytku webu"
check "GET /s/<platný>/foto" "$(anon "/s/$T1/foto")" 200
check "foto: Content-Type" "$(grep -i '^content-type:' "$TMP/hdr" | cut -d' ' -f2 | tr -d '\r\n')" "image/webp"
cp "$TMP/out" "$TMP/foto-share"
curl -s -o "$TMP/foto-api" "${A[@]}" "$BASE_URL/api/photos/$(PKEY svickova)?thumb"
cmp -s "$TMP/foto-share" "$TMP/foto-api" && ok "foto je právě fotka tohoto receptu" || bad "foto se liší od fotky receptu"
for path in "/" "/recepty" "/recepty/$SVICKOVA" "/admin"; do
  CODE=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$BASE_URL$path")
  [[ "$CODE" == 307*"/login"* ]] && ok "GET $path bez přihlášení → /login" || bad "GET $path bez přihlášení: $CODE"
done
for path in "/api/recipes" "/api/recipes/$SVICKOVA" "/api/photos/$(PKEY svickova)" "/api/photos/$(PKEY svickova)?thumb" "/api/recipes/random"; do
  check "GET $path bez přihlášení" "$(anon "$path")" 401
done
check "POST share bez přihlášení" "$(req -X POST "$BASE_URL/api/recipes/$SVICKOVA/share")" 401
check "GET /s (bez tokenu)" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL/s")" 307

echo "== Neznámý a zrušený token"
check "neznámý token" "$(anon "/s/AAAAAAAAAAAAAAAAAAAAAA")" 404
cp "$TMP/out" "$TMP/unknown.html"
check "neznámý token /foto" "$(anon "/s/AAAAAAAAAAAAAAAAAAAAAA/foto")" 404
check "DELETE share (autor)" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA/share")" 200
jqok "ok: true" '.ok==true'
check "DELETE share znovu (nic nezbylo)" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA/share")" 200
check "zrušený token" "$(anon "/s/$T1")" 404
cp "$TMP/out" "$TMP/revoked.html"
# tělo se smí lišit jen v nonce/ID buildu: porovnat bez skriptů a hodnot atributů id
norm() { sed -E 's#<script[^>]*>[^<]*</script>##g; s#(nonce|id|data-[a-z-]+)="[^"]*"##g' "$1" | tr -s ' '; }
if [[ "$(norm "$TMP/unknown.html")" == "$(norm "$TMP/revoked.html")" ]]; then ok "neznámý a zrušený token: stejné tělo"; else bad "těla 404 se liší"; fi
grep -q "Odkaz neplatí" "$TMP/revoked.html" && ok "404 stránka „Odkaz neplatí“" || bad "404 bez textu"
check "zrušený token /foto" "$(anon "/s/$T1/foto")" 404
check "nový odkaz po zrušení" "$(req -X POST "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA/share")" 200
T2=$(token_of)
[[ -n "$T2" && "$T2" != "$T1" ]] && ok "nový token je jiný" || bad "token se nezměnil"
jqok "created true" '.created==true'
check "nový token platí" "$(anon "/s/$T2")" 200
check "DELETE share cizí (B není autor ani vlastník)" "$(req -X DELETE "${B[@]}" "$BASE_URL/api/recipes/$SVICKOVA/share")" 403
jqok "code forbidden" '.code=="forbidden"'
check "odkaz po pokusu B dál platí" "$(anon "/s/$T2")" 200

echo "== Soukromý recept a zástupná fotka"
check "A nesdílí cizí soukromý recept" "$(req -X POST "${A[@]}" "$BASE_URL/api/recipes/$PRIV_B/share")" 404
jqok "code not_found" '.code=="not_found"'
check "A neruší odkaz cizího soukromého" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$PRIV_B/share")" 404
check "soukromý recept nelze sdílet" "$(req -X POST "${B[@]}" "$BASE_URL/api/recipes/$PRIV_B/share")" 403
curl -s -o "$TMP/out" -w '' "${A[@]}" -F 'title=Test: bez fotky sdílený' -F 'instructions=Uvařit.' -F 'ingredients=1 ks cibule' -F 'visibility=public' -F 'tags=obed' "$BASE_URL/api/recipes"
PH=$(jq -r .id "$TMP/out")
jqok "recept se zástupnou fotkou založen (D2: public → group)" '.photo_placeholder==true and .visibility=="group"'
check "share receptu se zástupnou fotkou" "$(req -X POST "${A[@]}" "$BASE_URL/api/recipes/$PH/share")" 200
TPH=$(token_of)
check "zástupná fotka: /s/<token>/foto" "$(anon "/s/$TPH/foto")" 404
check "zástupná fotka: stránka" "$(anon "/s/$TPH")" 200
grep -q "/s/$TPH/foto" "$TMP/out" && bad "stránka ukazuje zástupnou fotku" || ok "stránka bez zástupné fotky"
check "přepnutí na soukromý" "$(req -X PATCH "${A[@]}" -H 'Content-Type: application/json' -d '{"visibility":"private"}' "$BASE_URL/api/recipes/$PH")" 200
check "odkaz po přepnutí" "$(anon "/s/$TPH")" 404
check "B (člen skupiny) sdílí skupinový recept A" "$(req -X POST "${B[@]}" "$BASE_URL/api/recipes/$GULAS/share")" 200
check "B ruší odkaz, který vytvořil" "$(req -X DELETE "${B[@]}" "$BASE_URL/api/recipes/$GULAS/share")" 200

echo "== Jen já odkaz zruší natrvalo, neplatný jde zrušit"
check "přepnutí zpět na skupinu" "$(req -X PATCH "${A[@]}" -H 'Content-Type: application/json' -d '{"visibility":"group"}' "$BASE_URL/api/recipes/$PH")" 200
check "starý odkaz se neprobudí" "$(anon "/s/$TPH")" 404
check "nový odkaz člena" "$(req -X POST "${B[@]}" "$BASE_URL/api/recipes/$GULAS/share")" 200
TG=$(token_of)
ADB() { FIX sql "$1"; }
ZBYVA() { ADB "SELECT count(*)::int AS n FROM recipe_shares WHERE token = '$TG' AND revoked_at IS NULL" | jq -r '.[0].n'; }
node --env-file=.env.test --import tsx -e "import('./src/db').then(async ({pool}) => { await pool.query('DELETE FROM group_members WHERE user_id = \$1', ['$(U b id)']); await pool.end(); })"
check "odkaz odebraného člena neplatí" "$(anon "/s/$TG")" 404
check "v databázi zatím nezrušený" "$(ZBYVA)" 1
check "vlastník ho zruší" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$GULAS/share")" 200
check "je zrušený" "$(ZBYVA)" 0

echo
echo "Výsledek: $PASS ok, $FAIL chyb"
[[ $FAIL -eq 0 ]]
