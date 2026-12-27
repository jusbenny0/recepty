#!/usr/bin/env bash
# Víc fotek k receptu: přidání, pořadí, hlavní fotka, odebrání, limit 10, cizí klíče, starší appka,
# práva, sdílený odkaz, kopie, export, kvóta, koš, smazání účtu.
#   scripts/test-server.sh start && scripts/test-vic-fotek.sh
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
set +e

SET=vicfotek
FIX() { node --env-file=.env.test --import tsx scripts/test-fixtures.ts "$@"; }
SQL() { FIX sql "$1"; }
TMP="$(mktemp -d)"
# J '<výraz>': JSON ze stdin je `d`, vypíše výsledek výrazu
J() { node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(eval(process.argv[1]))' "$1"; }
cleanup() {
  # schované tabulky (test selhání úklidu) vrátit i po přerušení
  FIX sql "ALTER TABLE IF EXISTS recipe_variations_schovana RENAME TO recipe_variations" >/dev/null 2>&1
  FIX sql "ALTER TABLE IF EXISTS user_favorites_schovana RENAME TO user_favorites" >/dev/null 2>&1
  touch "$TMP"/*.go 2>/dev/null; wait
  FIX cleanup "$SET" 2>/dev/null
  rm -rf -- "$TMP"
}
trap cleanup EXIT

PASS=0; FAIL=0
ok()  { PASS=$((PASS+1)); echo "  ok   $1"; }
bad() { FAIL=$((FAIL+1)); echo "  FAIL $1"; }
check() { if [[ "$2" == "$3" ]]; then ok "$1 ($2)"; else bad "$1: čekáno $3, je $2 · $(head -c 200 "$TMP/out" 2>/dev/null)"; fi; }
jqok() { if [[ "$(J "Boolean($2)" <"$TMP/out" 2>/dev/null)" == true ]]; then ok "$1"; else bad "$1 · $(head -c 300 "$TMP/out")"; fi; }
req() { curl -s -o "$TMP/out" -w '%{http_code}' "$@"; }
# soubor i náhled / řádek v uploads
disk() { if [[ -f "data/uploads/$1" && -f "data/uploads/thumb/$1" ]]; then echo ano; elif [[ -f "data/uploads/$1" || -f "data/uploads/thumb/$1" ]]; then echo napul; else echo ne; fi; }
evidovano() { SQL "SELECT count(*)::int AS n FROM uploads WHERE key = '$1'" | J 'd[0].n'; }
pryc() { check "$1: soubor smazaný" "$(disk "$2")" ne; check "$1: bez řádku v uploads" "$(evidovano "$2")" 0; }

echo "== Migrace je opakovatelná"
node --env-file=.env.test --import tsx src/scripts/migrate-appka.ts >"$TMP/m1" 2>&1; check "migrace podruhé" $? 0
node --env-file=.env.test --import tsx src/scripts/migrate-appka.ts >"$TMP/m2" 2>&1; check "migrace potřetí" $? 0

FIXJSON="$(FIX setup "$SET")" || { echo "Fixture selhala"; exit 1; }
U() { J "d.users.$1.$2" <<<"$FIXJSON"; }
RID() { J "d.recipes.$1.id" <<<"$FIXJSON"; }
PKEY() { J "d.recipes.$1.photo_key" <<<"$FIXJSON"; }
SVICKOVA=$(RID svickova); GULAS=$(RID gulas); BRAMBORAK=$(RID bramborak); KURE=$(RID kure); SOUKR=$(RID soukromy_b)
FIX img "$TMP/foto.jpg" >/dev/null
printf 'tohle neni obrazek' >"$TMP/spatna.jpg"

login() {
  curl -s -D "$TMP/h" -o /dev/null -H 'Content-Type: application/json' \
    -d "{\"username\":\"$1\",\"password\":\"$2\"}" "$BASE_URL/api/auth/sign-in/username"
  grep -i '^set-auth-token:' "$TMP/h" | head -1 | cut -d' ' -f2- | tr -d '\r\n'
}
A=(-H "Authorization: Bearer $(login "$(U a username)" "$(U a password)")")
B=(-H "Authorization: Bearer $(login "$(U b username)" "$(U b password)")")
C=(-H "Authorization: Bearer $(login "$(U c username)" "$(U c password)")")
X=(-H "Authorization: Bearer $(login "$(U cizi username)" "$(U cizi password)")")

add() { local rid=$1; shift; req -X POST "$@" -F "photo=@$TMP/foto.jpg;type=image/jpeg" "$BASE_URL/api/recipes/$rid/photos"; }
patch() { local rid=$1 body=$2; shift 2; req -X PATCH "$@" -H 'Content-Type: application/json' -d "$body" "$BASE_URL/api/recipes/$rid"; }
keys() { req "${A[@]}" "$BASE_URL/api/recipes/$1" >/dev/null; J 'd.photos.map((f) => f.photo_key).join(" ")' <"$TMP/out"; }
hlavni() { SQL "SELECT photo_key FROM recipes WHERE id = $1" | J 'd[0].photo_key'; }
arr() { node -e 'console.log(JSON.stringify(process.argv.slice(1)))' -- "$@"; }

echo "== Přidání fotek"
M=$(PKEY svickova)
check "detail před" "$(req "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "jedna fotka: photos = hlavní" "d.photos.length === 1 && d.photos[0].photo_key === '$M'"
for i in 1 2 3; do check "A přidá fotku $i" "$(add "$SVICKOVA" "${A[@]}")" 201; eval "K$i=$(J d.photo_key <"$TMP/out")"; done
check "hlavní fotka zůstala" "$(hlavni "$SVICKOVA")" "$M"
check "pořadí podle přidání" "$(keys "$SVICKOVA")" "$M $K1 $K2 $K3"
check "soubor i náhled" "$(disk "$K1")" ano
check "evidence v uploads na účet A" "$(SQL "SELECT count(*)::int AS n FROM uploads WHERE key IN ('$K1','$K2','$K3') AND user_id = '$(U a id)' AND bytes > 0" | J 'd[0].n')" 3

echo "== Práva"
check "A čte další fotku" "$(req "${A[@]}" "$BASE_URL/api/photos/$K1")" 200
check "člen skupiny čte další fotku" "$(req "${C[@]}" "$BASE_URL/api/photos/$K1")" 200
check "cizí účet nečte" "$(req "${X[@]}" "$BASE_URL/api/photos/$K1")" 404
check "bez přihlášení nečte" "$(req "$BASE_URL/api/photos/$K1")" 401
check "člen bez práva úprav nepřidá" "$(add "$SVICKOVA" "${C[@]}")" 403
check "cizí účet nepřidá" "$(add "$SVICKOVA" "${X[@]}")" 404
check "bez přihlášení nepřidá" "$(add "$SVICKOVA")" 401
check "editor: přidání práva" "$(req -X POST "${A[@]}" -H 'Content-Type: application/json' -d "{\"user_id\":\"$(U c id)\"}" "$BASE_URL/api/recipes/$SVICKOVA/editors")" 200
check "editor přidá fotku" "$(add "$SVICKOVA" "${C[@]}")" 201
K4=$(J d.photo_key <"$TMP/out")

echo "== Cizí a neexistující klíče"
CIZI=$(PKEY soukromy_b); PRED=$(keys "$SVICKOVA")
check "cizí klíč v pořadí" "$(patch "$SVICKOVA" "{\"photos\":$(arr "$CIZI" "$M")}" "${A[@]}")" 400
check "neexistující klíč v pořadí" "$(patch "$SVICKOVA" "{\"photos\":$(arr nic.webp)}" "${A[@]}")" 400
check "cizí klíč k odebrání" "$(patch "$SVICKOVA" "{\"remove_photos\":$(arr "$CIZI")}" "${A[@]}")" 400
check "klíč z jiného vlastního receptu" "$(patch "$SVICKOVA" "{\"photos\":$(arr "$(PKEY gulas)")}" "${A[@]}")" 400
check "dvakrát stejný klíč" "$(patch "$SVICKOVA" "{\"photos\":$(arr "$K1" "$K1")}" "${A[@]}")" 400
check "špatný tvar" "$(patch "$SVICKOVA" '{"photos":"x"}' "${A[@]}")" 400
check "špatný tvar s názvem" "$(patch "$SVICKOVA" '{"title":"Nesmí se uložit","photos":["nic.webp"]}' "${A[@]}")" 400
check "nic se nezměnilo" "$(keys "$SVICKOVA")" "$PRED"
jqok "ani název" 'd.title === "Test: svíčková"'
check "cizí soubor zůstal" "$(disk "$CIZI")" ano
check "nový recept s cizím klíčem" "$(req -X POST "${A[@]}" -F title=x -F ingredients=voda -F instructions=vařit -F "photos=$(arr "$CIZI")" "$BASE_URL/api/recipes")" 400

echo "== Pořadí a hlavní fotka (autor a licence jdou s fotkou)"
SQL "UPDATE recipes SET photo_source = 'https://example.org/f', photo_credit = 'Test Autor, CC0' WHERE id = $SVICKOVA" >/dev/null
check "K2 jako hlavní" "$(patch "$SVICKOVA" "{\"photos\":$(arr "$K2" "$M" "$K1" "$K3" "$K4")}" "${A[@]}")" 200
check "nové pořadí" "$(keys "$SVICKOVA")" "$K2 $M $K1 $K3 $K4"
check "hlavní v recipes.photo_key" "$(hlavni "$SVICKOVA")" "$K2"
req "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA" >/dev/null
jqok "nová hlavní bez autora" 'd.photo_credit === null && d.photo_source === null'
jqok "autor zůstal u své fotky" 'd.photos[1].photo_credit === "Test Autor, CC0" && d.photos[1].photo_source === "https://example.org/f"'
check "zpátky" "$(patch "$SVICKOVA" "{\"photos\":$(arr "$M")}" "${A[@]}")" 200
check "neuvedené zůstanou za uvedenými" "$(keys "$SVICKOVA")" "$M $K2 $K1 $K3 $K4"
req "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA" >/dev/null
jqok "autor se vrátil k hlavní" 'd.photo_credit === "Test Autor, CC0"'
for k in "$M" "$K1" "$K2" "$K3" "$K4"; do check "soubor po přeskládání $k" "$(disk "$k")" ano; done

echo "== Starší appka"
check "PATCH bez nových polí" "$(patch "$SVICKOVA" '{"title":"Test: svíčková"}' "${A[@]}")" 200
check "další fotky zůstaly" "$(keys "$SVICKOVA")" "$M $K2 $K1 $K3 $K4"
check "PATCH jen s hlavní fotkou" "$(req -X PATCH "${A[@]}" -F "photo=@$TMP/foto.jpg;type=image/jpeg" "$BASE_URL/api/recipes/$SVICKOVA")" 200
N=$(hlavni "$SVICKOVA")
check "nahrazená jen hlavní" "$(keys "$SVICKOVA")" "$N $K2 $K1 $K3 $K4"
pryc "stará hlavní" "$M"
for k in "$K1" "$K2" "$K3" "$K4"; do check "další fotka $k zůstala" "$(disk "$k")" ano; done

echo "== Limit 10 a chyba jedné fotky"
for i in 6 7 8 9 10; do check "fotka $i" "$(add "$SVICKOVA" "${A[@]}")" 201; done
nahrane() { SQL "SELECT count(*)::int AS n FROM uploads WHERE user_id = '$(U a id)'" | J 'd[0].n'; }
PRED=$(nahrane)
check "jedenáctá odmítnuta" "$(add "$SVICKOVA" "${A[@]}")" 400
check "stále 10" "$(keys "$SVICKOVA" | wc -w)" 10
check "odmítnutá nezůstala v uploads" "$(nahrane)" "$PRED"
check "11 klíčů v pořadí" "$(patch "$SVICKOVA" "{\"photos\":$(arr $(keys "$SVICKOVA") nic.webp)}" "${A[@]}")" 400
check "poškozený soubor" "$(req -X POST "${A[@]}" -F "photo=@$TMP/spatna.jpg;type=image/jpeg" "$BASE_URL/api/recipes/$GULAS/photos")" 400
check "bez souboru" "$(req -X POST "${A[@]}" -F x=1 "$BASE_URL/api/recipes/$GULAS/photos")" 400
check "guláš beze změny" "$(keys "$GULAS")" "$(PKEY gulas)"

echo "== Odebrání"
read -r -a VSE <<<"$(keys "$SVICKOVA")"
check "odebrat jednu další" "$(patch "$SVICKOVA" "{\"remove_photos\":$(arr "$K1")}" "${A[@]}")" 200
check "zbývá 9" "$(keys "$SVICKOVA" | wc -w)" 9
pryc "odebraná" "$K1"
check "odebrat hlavní" "$(patch "$SVICKOVA" "{\"remove_photos\":$(arr "$N")}" "${A[@]}")" 200
check "hlavní je další v pořadí" "$(hlavni "$SVICKOVA")" "$K2"
pryc "bývalá hlavní" "$N"
check "odebrat všechny" "$(patch "$SVICKOVA" "{\"remove_photos\":$(arr $(keys "$SVICKOVA"))}" "${A[@]}")" 200
req "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA" >/dev/null
jqok "zástupná fotka, žádné další" 'd.photo_placeholder === true && d.photos.length === 0 && d.photo_credit === null'
Z=$(hlavni "$SVICKOVA"); check "zástupný obrázek existuje" "$(disk "$Z")" ano
for k in "${VSE[@]}"; do [[ -z "$k" || "$(disk "$k")" == ne ]] || bad "po odebrání zůstal soubor $k"; done
check "v recipe_photos nic" "$(SQL "SELECT count(*)::int AS n FROM recipe_photos WHERE recipe_id = $SVICKOVA" | J 'd[0].n')" 0
check "první fotka k zástupné" "$(add "$SVICKOVA" "${A[@]}")" 201
P1=$(J d.photo_key <"$TMP/out")
check "stala se hlavní" "$(hlavni "$SVICKOVA")" "$P1"
jqok "a jediná" "d.photos.length === 1"
pryc "zástupný obrázek" "$Z"

echo "== Sdílený odkaz"
add "$SVICKOVA" "${A[@]}" >/dev/null; P2=$(J d.photo_key <"$TMP/out")
check "A sdílí" "$(req -X POST "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA/share")" 200
TOKEN=$(J 'd.url.split("/").pop()' <"$TMP/out")
check "hlavní přes odkaz" "$(req "$BASE_URL/s/$TOKEN/foto")" 200
check "druhá přes odkaz" "$(req "$BASE_URL/s/$TOKEN/foto?n=1")" 200
check "neexistující pořadí" "$(req "$BASE_URL/s/$TOKEN/foto?n=2")" 404
check "nesmysl v pořadí" "$(req "$BASE_URL/s/$TOKEN/foto?n=-1")" 404
check "stránka /s" "$(req "$BASE_URL/s/$TOKEN")" 200
check "stránka odkazuje na druhou fotku" "$(grep -c "foto?n=1" "$TMP/out" | awk '{print ($1>0)?"ano":"ne"}')" ano
check "bez přihlášení klíč přímo nejde" "$(req "$BASE_URL/api/photos/$P2")" 401

echo "== Kopie"
check "B zkopíruje" "$(req -X POST "${B[@]}" "$BASE_URL/api/recipes/$SVICKOVA/copy")" 201
KOPIE=$(J d.id <"$TMP/out")
check "kopie má 2 fotky" "$(req "${B[@]}" "$BASE_URL/api/recipes/$KOPIE")" 200
jqok "vlastní klíče" "d.photos.length === 2 && !d.photos.some((f) => ['$P1', '$P2'].includes(f.photo_key))"
read -r Q1 Q2 <<<"$(J 'd.photos.map((f) => f.photo_key).join(" ")' <"$TMP/out")"
check "soubor kopie" "$(disk "$Q2")" ano
check "evidence kopie na účet B" "$(SQL "SELECT count(*)::int AS n FROM uploads WHERE key IN ('$Q1','$Q2') AND user_id = '$(U b id)'" | J 'd[0].n')" 2

echo "== Export"
check "export A" "$(req "${A[@]}" "$BASE_URL/api/ucet/export")" 200
cp "$TMP/out" "$TMP/export.zip"
for k in "$P1" "$P2"; do check "v archivu je fotka $k" "$(unzip -l "$TMP/export.zip" | grep -c "fotky/$k")" 1; done
unzip -p "$TMP/export.zip" data.json >"$TMP/out"
jqok "data.json: další fotky u receptu" "d.recepty.filter((r) => r.id === $SVICKOVA).flatMap((r) => r.dalsi_fotky.map((f) => f.soubor)).join() === 'fotky/$P2'"

echo "== Kvóta 200 MB"
SQL "INSERT INTO uploads (key, user_id, bytes) VALUES ('test-vicfotek-kvota', '$(U a id)', 209715200)" >/dev/null
check "plný účet nepřidá" "$(add "$GULAS" "${A[@]}")" 413
SQL "DELETE FROM uploads WHERE key = 'test-vicfotek-kvota'" >/dev/null
SQL "INSERT INTO uploads (key, user_id, bytes) SELECT 'test-vicfotek-kvota', '$(U a id)', 209715200 - sum(bytes) FROM uploads WHERE user_id = '$(U a id)'" >/dev/null
check "do kvóty se počítají i další fotky" "$(add "$GULAS" "${A[@]}")" 413
SQL "DELETE FROM uploads WHERE key = 'test-vicfotek-kvota'" >/dev/null

echo "== Koš"
check "do koše" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
check "v koši: skupina fotku nevidí" "$(req "${C[@]}" "$BASE_URL/api/photos/$P2")" 404
check "v koši: přes odkaz nic" "$(req "$BASE_URL/s/$TOKEN/foto?n=1")" 404
check "v koši: nejde přidat" "$(add "$SVICKOVA" "${A[@]}")" 404
check "soubor v koši zůstává" "$(disk "$P2")" ano
check "obnovit" "$(req -X POST "${A[@]}" "$BASE_URL/api/kos/$SVICKOVA")" 200
check "po obnovení obě" "$(keys "$SVICKOVA")" "$P1 $P2"
check "znovu do koše" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
check "smazat natrvalo" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/kos/$SVICKOVA")" 200
pryc "trvale: hlavní" "$P1"
pryc "trvale: další" "$P2"
check "kopie žije dál" "$(disk "$Q2")" ano

echo "== Smazání účtu"
# B: soukromý recept (smaže se) a skupinový (zůstane skupině)
add "$SOUKR" "${B[@]}" >/dev/null; S2=$(J d.photo_key <"$TMP/out")
check "B: skupinový recept" "$(req -X POST "${B[@]}" -F title='Test: skupinový B' -F ingredients=voda -F instructions=vařit -F visibility=group -F "group_id=$(J d.group_id <<<"$FIXJSON")" -F "photo=@$TMP/foto.jpg;type=image/jpeg" "$BASE_URL/api/recipes")" 201
SKUP=$(J d.id <"$TMP/out"); G1=$(hlavni "$SKUP")
add "$SKUP" "${B[@]}" >/dev/null; G2=$(J d.photo_key <"$TMP/out")
add "$BRAMBORAK" "${A[@]}" >/dev/null; A2=$(J d.photo_key <"$TMP/out")
check "B smaže účet" "$(req -X POST "${B[@]}" -H 'Content-Type: application/json' -d "{\"heslo\":\"$(U b password)\"}" "$BASE_URL/api/ucet/smazat")" 200
pryc "soukromý recept: další fotka" "$S2"
pryc "soukromá kopie: další fotka" "$Q2"
check "skupinový zůstal s oběma fotkami" "$(keys "$SKUP")" "$G1 $G2"
check "jeho soubor zůstal" "$(disk "$G2")" ano
check "cizí fotka nedotčena" "$(disk "$A2")" ano

echo "== Smazání receptu starší verzí webu (bez znalosti nové tabulky)"
SQL "DELETE FROM recipes WHERE id = $BRAMBORAK" >/dev/null
check "kaskáda uklidí řádky" "$(SQL "SELECT count(*)::int AS n FROM recipe_photos WHERE recipe_id = $BRAMBORAK" | J 'd[0].n')" 0
rm -f -- "data/uploads/$A2" "data/uploads/thumb/$A2"; SQL "DELETE FROM uploads WHERE key = '$A2'" >/dev/null

# Nálezy nezávislé kontroly: čisté účty, souběh se vyrábí transakcí, která drží zámek.
FIXJSON="$(FIX setup "$SET")" || { echo "Fixture selhala"; exit 1; }
SVICKOVA=$(RID svickova); GULAS=$(RID gulas); BRAMBORAK=$(RID bramborak); KURE=$(RID kure); CESNECKA=$(RID cesnecka)
A=(-H "Authorization: Bearer $(login "$(U a username)" "$(U a password)")")
B=(-H "Authorization: Bearer $(login "$(U b username)" "$(U b password)")")
C=(-H "Authorization: Bearer $(login "$(U c username)" "$(U c password)")")
editor() { req -X POST "${A[@]}" -H 'Content-Type: application/json' -d "{\"user_id\":\"$(U "$2" id)\"}" "$BASE_URL/api/recipes/$1/editors"; }
POCET() { SQL "SELECT count(*)::int AS n FROM $1" | J 'd[0].n'; }
# každá fotka receptu musí mít soubor
vse_na_disku() {
  local chybi=0 k
  for k in $(SQL "SELECT photo_key AS k FROM recipes WHERE id = $1 UNION SELECT photo_key FROM recipe_photos WHERE recipe_id = $1" | J 'd.map((r) => r.k).join(" ")'); do
    [[ -f "data/uploads/$k" ]] || chybi=$((chybi+1))
  done
  check "$2: žádný odkaz na chybějící soubor" "$chybi" 0
}
zamkni() { rm -f "$TMP/z.ready" "$TMP/z.go"; FIX drz "$TMP/z" "$@" & DRZ=$!; for _ in $(seq 100); do [[ -f "$TMP/z.ready" ]] && break; sleep 0.1; done; }
# počká, až na zámek čeká aspoň $1 spojení (nebo požadavek $2 už doběhl)
cekej() { for _ in $(seq 15); do [[ -n "${2:-}" && -s "$2" ]] && return; [[ "$(SQL "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'" | J 'd[0].n')" -ge $1 ]] && return; sleep 0.2; done; }
pust() { touch "$TMP/z.go"; wait "$DRZ"; }
bg() { local out=$1; shift; curl -s -o "$TMP/$out.body" -w '%{http_code}' "$@" >"$TMP/$out" & BG=$!; }

echo "== Chyba úklidu nesmí smazat uloženou fotku"
SQL "ALTER TABLE recipe_variations RENAME TO recipe_variations_schovana" >/dev/null
SQL "UPDATE recipes SET photo_placeholder = true WHERE id = $GULAS" >/dev/null
S1=$(add "$GULAS" "${A[@]}")
S2=$(req -X PATCH "${A[@]}" -F "photo=@$TMP/foto.jpg;type=image/jpeg" "$BASE_URL/api/recipes/$BRAMBORAK")
SQL "ALTER TABLE recipe_variations_schovana RENAME TO recipe_variations" >/dev/null
check "nahrání projde i s rozbitým úklidem" "$S1" 201
check "PATCH s fotkou projde" "$S2" 200
check "guláš: soubor hlavní fotky" "$(disk "$(hlavni "$GULAS")")" ano
check "bramboráky: soubor hlavní fotky" "$(disk "$(hlavni "$BRAMBORAK")")" ano
SQL "ALTER TABLE user_favorites RENAME TO user_favorites_schovana" >/dev/null
req -X POST "${A[@]}" -F title='Test: oblíbený' -F ingredients=voda -F instructions=vařit -F is_favorite=true -F "photo=@$TMP/foto.jpg;type=image/jpeg" "$BASE_URL/api/recipes" >/dev/null
SQL "ALTER TABLE user_favorites_schovana RENAME TO user_favorites" >/dev/null
OBL=$(SQL "SELECT id FROM recipes WHERE title = 'Test: oblíbený' AND user_id = '$(U a id)'" | J 'd[0]?.id')
check "nový recept: soubor po chybě za zápisem" "$(disk "$(hlavni "$OBL")")" ano

echo "== Výměna v plném receptu"
for i in $(seq 9); do add "$SVICKOVA" "${A[@]}" >/dev/null; done
read -r -a VSE <<<"$(keys "$SVICKOVA")"
check "recept je plný" "${#VSE[@]}" 10
check "vadná náhrada" "$(req -X POST "${A[@]}" -F "replace=${VSE[3]}" -F "photo=@$TMP/spatna.jpg;type=image/jpeg" "$BASE_URL/api/recipes/$SVICKOVA/photos")" 400
check "původní zůstala" "$(disk "${VSE[3]}")" ano
check "náhrada cizí fotky" "$(add "$SVICKOVA" "${A[@]}" -F "replace=$(PKEY soukromy_b)")" 400
check "výměna další fotky" "$(add "$SVICKOVA" "${A[@]}" -F "replace=${VSE[3]}")" 201
R=$(J d.photo_key <"$TMP/out"); pryc "vyměněná" "${VSE[3]}"
read -r -a PO <<<"$(keys "$SVICKOVA")"
check "stále 10, náhrada na stejném místě" "${#PO[@]} ${PO[3]}" "10 $R"
check "výměna hlavní" "$(add "$SVICKOVA" "${A[@]}" -F "replace=${VSE[0]}")" 201
R=$(J d.photo_key <"$TMP/out"); check "nová je hlavní" "$(hlavni "$SVICKOVA")" "$R"; pryc "vyměněná hlavní" "${VSE[0]}"

echo "== Opakování po ztracené odpovědi"
check "nahrání s pokusem" "$(add "$KURE" "${A[@]}" -F pokus=test-pokus-fotka-1)" 201
R=$(J d.photo_key <"$TMP/out"); PRED=$(keys "$KURE")
check "totéž znovu" "$(add "$KURE" "${A[@]}" -F pokus=test-pokus-fotka-1)" 201
check "vrátí stejný klíč" "$(J d.photo_key <"$TMP/out")" "$R"
check "fotka není dvakrát" "$(keys "$KURE")" "$PRED"
novy() { req -X POST "${A[@]}" -F title='Test: pokus' -F ingredients=voda -F instructions=vařit -F pokus=test-pokus-recept-1 "$BASE_URL/api/recipes"; }
check "nový recept" "$(novy)" 201; ID1=$(J d.id <"$TMP/out")
check "totéž znovu: už je" "$(novy)" 200
check "stejné id" "$(J d.id <"$TMP/out")" "$ID1"
check "jen jeden recept" "$(POCET "recipes WHERE title = 'Test: pokus' AND user_id = '$(U a id)'")" 1

echo "== Souběh: starší appka mění hlavní fotku během přeskládání"
add "$CESNECKA" "${A[@]}" >/dev/null; K=$(J d.photo_key <"$TMP/out"); M=$(PKEY cesnecka)
zamkni "SELECT 1 FROM recipes WHERE id = $CESNECKA FOR UPDATE" "UPDATE recipe_photos SET photo_key = '$M' WHERE photo_key = '$K'; UPDATE recipes SET photo_key = '$K' WHERE id = $CESNECKA"
bg p -X PATCH "${A[@]}" -F "photo=@$TMP/foto.jpg;type=image/jpeg" "$BASE_URL/api/recipes/$CESNECKA"
cekej 1; pust; wait "$BG"
check "PATCH prošel" "$(cat "$TMP/p")" 200
read -r -a PO <<<"$(keys "$CESNECKA")"
check "druhá fotka zůstala" "${PO[1]:-}" "$M"
pryc "nahrazená (mezitím hlavní)" "$K"

echo "== Právo odebrané během čekání na zámek"
check "C je editor" "$(editor "$GULAS" c)" 200
add "$GULAS" "${A[@]}" >/dev/null; PRED=$(keys "$GULAS"); read -r G1 G2 <<<"$PRED"
for akce in nahrani razeni odebrani text; do
  editor "$GULAS" c >/dev/null
  zamkni "SELECT 1 FROM recipes WHERE id = $GULAS FOR UPDATE" "DELETE FROM recipe_editors WHERE recipe_id = $GULAS AND user_id = '$(U c id)'"
  case $akce in
    nahrani) bg p -X POST "${C[@]}" -F "photo=@$TMP/foto.jpg;type=image/jpeg" "$BASE_URL/api/recipes/$GULAS/photos" ;;
    razeni) bg p -X PATCH "${C[@]}" -H 'Content-Type: application/json' -d "{\"photos\":$(arr "$G2" "$G1")}" "$BASE_URL/api/recipes/$GULAS" ;;
    odebrani) bg p -X PATCH "${C[@]}" -H 'Content-Type: application/json' -d "{\"remove_photos\":$(arr "$G2")}" "$BASE_URL/api/recipes/$GULAS" ;;
    text) bg p -X PATCH "${C[@]}" -H 'Content-Type: application/json' -d '{"title":"Nesmí se uložit"}' "$BASE_URL/api/recipes/$GULAS" ;;
  esac
  cekej 1; pust; wait "$BG"
  check "$akce po odebrání práva" "$(cat "$TMP/p")" 403
  check "$akce: fotky beze změny" "$(keys "$GULAS")" "$PRED"
done

echo "== Kopie během přeskládání originálu"
add "$KURE" "${A[@]}" >/dev/null
read -r M K _ <<<"$(keys "$KURE")"
SQL "DELETE FROM recipe_photos WHERE recipe_id = $KURE AND photo_key NOT IN ('$K')" >/dev/null
MD() { md5sum <"data/uploads/$1"; }
zamkni "LOCK TABLE recipe_variations IN ACCESS EXCLUSIVE MODE" "UPDATE recipe_photos SET photo_key = '$M' WHERE photo_key = '$K'; UPDATE recipes SET photo_key = '$K' WHERE id = $KURE"
bg p -X POST "${B[@]}" "$BASE_URL/api/recipes/$KURE/copy"
cekej 1; pust; wait "$BG"
check "kopie vznikla" "$(cat "$TMP/p")" 201
req "${B[@]}" "$BASE_URL/api/recipes/$(J d.id <"$TMP/p.body")" >/dev/null
read -r Q1 Q2 <<<"$(J 'd.photos.map((f) => f.photo_key).join(" ")' <"$TMP/out")"
check "kopie má obě různé fotky" "$(MD "$Q1") $(MD "${Q2:-nic}")" "$(MD "$K") $(MD "$M")"

echo "== Kvóta včetně právě přidávaného"
dopln() { SQL "DELETE FROM uploads WHERE key = 'test-$SET-kvota'" >/dev/null; SQL "INSERT INTO uploads (key, user_id, bytes) SELECT 'test-$SET-kvota', '$(U "$1" id)', 209715200 - 10 - coalesce(sum(bytes) FILTER (WHERE NOT coalesce(placeholder, false)), 0) FROM uploads WHERE user_id = '$(U "$1" id)'" >/dev/null; }
# dosavadní hlavní fotka nepatří A, takže její nahrazení žádné místo neuvolní
G=$(hlavni "$GULAS"); SQL "UPDATE uploads SET user_id = NULL WHERE key = '$G'" >/dev/null
dopln a
PRED=$(POCET uploads)
check "fotka by přetekla" "$(add "$GULAS" "${A[@]}")" 413
check "PATCH by přetekl" "$(req -X PATCH "${A[@]}" -F "photo=@$TMP/foto.jpg;type=image/jpeg" "$BASE_URL/api/recipes/$GULAS")" 413
check "nový recept by přetekl" "$(req -X POST "${A[@]}" -F title='Test: přes limit' -F ingredients=voda -F instructions=vařit -F "photo=@$TMP/foto.jpg;type=image/jpeg" "$BASE_URL/api/recipes")" 413
check "po odmítnutí nic nezbylo" "$(POCET uploads)" "$PRED"
check "hlavní beze změny" "$(hlavni "$GULAS") $(disk "$G")" "$G ano"
dopln b
PRED=$(POCET uploads)
check "kopie by přetekla" "$(req -X POST "${B[@]}" "$BASE_URL/api/recipes/$SVICKOVA/copy")" 413
check "po odmítnuté kopii nic nezbylo" "$(POCET uploads)" "$PRED"
SQL "DELETE FROM uploads WHERE key = 'test-$SET-kvota'" >/dev/null

echo "== Smazání účtu během nahrávání"
check "B je editor" "$(editor "$CESNECKA" b)" 200
PRED=$(POCET uploads)
zamkni "SELECT 1 FROM recipes WHERE id = $CESNECKA FOR UPDATE"
bg p -X POST "${B[@]}" -F "photo=@$TMP/foto.jpg;type=image/jpeg" "$BASE_URL/api/recipes/$CESNECKA/photos"; NAHRANI=$BG
cekej 1
bg s -X POST "${B[@]}" -H 'Content-Type: application/json' -d "{\"heslo\":\"$(U b password)\"}" "$BASE_URL/api/ucet/smazat"; SMAZANI=$BG
cekej 2 "$TMP/s"; pust; wait "$NAHRANI" "$SMAZANI"
check "účet smazán" "$(cat "$TMP/s")" 200
vse_na_disku "$CESNECKA" "po smazání účtu"

echo
echo "test-vic-fotek: prošlo $PASS, selhalo $FAIL"
[[ $FAIL -eq 0 ]]
