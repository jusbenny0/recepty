#!/usr/bin/env bash
# Suroviny u kroků (issue 3): uložení ruční volby, přejmenování, starší appka, kopie, sdílení, export, API appky.
#   scripts/test-server.sh start && scripts/test-kroky.sh
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
set +e

SET=kroky
FIX() { node --env-file=.env.test --import tsx scripts/test-fixtures.ts "$@"; }
TMP="$(mktemp -d)"
J() { node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(eval(process.argv[1]))' "$1"; }
trap 'FIX cleanup "$SET" 2>/dev/null; rm -rf -- "$TMP"' EXIT

PASS=0; FAIL=0
ok()  { PASS=$((PASS+1)); echo "  ok   $1"; }
bad() { FAIL=$((FAIL+1)); echo "  FAIL $1"; }
check() { if [[ "$2" == "$3" ]]; then ok "$1 ($2)"; else bad "$1: čekáno $3, je $2 · $(head -c 200 "$TMP/out" 2>/dev/null)"; fi; }
jqok() { if [[ "$(J "Boolean($2)" <"$TMP/out" 2>/dev/null)" == true ]]; then ok "$1"; else bad "$1 · $(head -c 300 "$TMP/out")"; fi; }
req() { curl -s -o "$TMP/out" -w '%{http_code}' "$@"; }

FIXJSON="$(FIX setup "$SET")" || { echo "Fixture selhala"; exit 1; }
U() { J "d.users.$1.$2" <<<"$FIXJSON"; }
login() {
  curl -s -D "$TMP/h" -o /dev/null -H 'Content-Type: application/json' \
    -d "{\"username\":\"$1\",\"password\":\"$2\"}" "$BASE_URL/api/auth/sign-in/username"
  grep -i '^set-auth-token:' "$TMP/h" | head -1 | cut -d' ' -f2- | tr -d '\r\n'
}
A=(-H "Authorization: Bearer $(login "$(U a username)" "$(U a password)")")
B=(-H "Authorization: Bearer $(login "$(U b username)" "$(U b password)")")

patch() { local rid=$1 body=$2; req -X PATCH "${A[@]}" -H 'Content-Type: application/json' -d "$body" "$BASE_URL/api/recipes/$rid"; }
detail() { req "${A[@]}" "$BASE_URL/api/recipes/$1" >/dev/null; }
VAZBY='{"version":1,"steps":[{"step":"Peč na pánvi.","add":[{"name":"másla","amount":"50 g"}],"remove":[]}]}'
SUROVINY='200 g mouky\n2 vejce\n50 g másla'
POSTUP='Smíchej mouku s vejci.\nPeč na pánvi.'

echo "== Nový recept s ruční volbou"
check "vytvoření" "$(req -X POST "${A[@]}" -F 'title=Zkušební placky' -F "ingredients=$(printf "$SUROVINY")" \
  -F "instructions=$(printf "$POSTUP")" -F "step_ingredients=$VAZBY" -F visibility=group "$BASE_URL/api/recipes")" 201
R=$(J 'd.id ?? d.recipe.id' <"$TMP/out")
detail "$R"; jqok "volba uložená" "d.step_ingredients.steps[0].add[0].name === 'másla'"
check "nesmysl v poli → 400" "$(req -X POST "${A[@]}" -F title=X -F ingredients=mouka -F instructions=Peč -F 'step_ingredients={' "$BASE_URL/api/recipes")" 400

echo "== Úpravy"
check "starší appka: jen suroviny (přejmenované máslo)" "$(patch "$R" '{"ingredients":"200 g mouky\n2 vejce\n50 g rozpuštěného másla"}')" 200
detail "$R"; jqok "volba se přepsala na nový název" "d.step_ingredients.steps[0].add[0].name === 'rozpuštěného másla'"
check "starší appka: přeskládaný a upravený postup" "$(patch "$R" '{"title":"Placky","instructions":"Peč na pánvi dozlatova.\nSmíchej mouku s vejci."}')" 200
detail "$R"; jqok "API nevrací text změněného kroku" "!JSON.stringify(d.step_ingredients).includes('Peč na pánvi.')"
check "starší appka: postup zpět" "$(patch "$R" '{"instructions":"Peč na pánvi.\nSmíchej mouku s vejci."}')" 200
VOLBA='{"version":1,"steps":[{"step":"Peč na pánvi.","add":[{"name":"rozpuštěného másla","amount":"50 g"}]}]}'
check "volba znovu" "$(patch "$R" "{\"step_ingredients\":$VOLBA}")" 200
check "neplatná volba → 400" "$(patch "$R" '{"step_ingredients":{"version":2}}')" 400
for NTH in -1 1.5 '"1"' 1; do
  check "pořadí kroku $NTH → 400" "$(patch "$R" "{\"step_ingredients\":${VOLBA/\"add\"/\"nth\":$NTH,\"add\"}}")" 400
done
check "krok mimo recept → 400" "$(patch "$R" "{\"step_ingredients\":${VOLBA/Peč na pánvi./Neexistuje.}}")" 400
check "starší APK: multipart bez pole" "$(req -X PATCH "${A[@]}" -F title=Placky "$BASE_URL/api/recipes/$R")" 200
detail "$R"; jqok "volba po odmítnutí i bez pole nezměněná" "d.step_ingredients.steps[0].add[0].name === 'rozpuštěného másla'"

echo "== Appka, sdílení, kopie, export"
check "API appky" "$(req "${A[@]}" "$BASE_URL/api/swipe?limit=50&scope=all")" 200
jqok "API appky vrací volbu" "d.items.find((r) => r.id === $R)?.step_ingredients?.version === 1"
check "sdílení" "$(req -X POST "${A[@]}" "$BASE_URL/api/recipes/$R/share")" 200
TOKEN=$(J 'd.token ?? d.url.split("/s/")[1]' <"$TMP/out")
check "veřejná stránka" "$(req "$BASE_URL/s/$TOKEN")" 200
if sed 's/<!-- -->//g' "$TMP/out" | grep -q 'Potřebujeme:.\{0,200\}50 g rozpuštěného másla'; then ok "veřejná stránka: Potřebujeme u kroku"; else bad "veřejná stránka bez „Potřebujeme“"; fi
check "kopie" "$(req -X POST "${B[@]}" "$BASE_URL/api/recipes/$R/copy")" 201
K=$(J 'd.id ?? d.recipe.id' <"$TMP/out")
req "${B[@]}" "$BASE_URL/api/recipes/$K" >/dev/null; jqok "kopie má volbu" "d.step_ingredients.steps[0].add.length === 1"
check "export" "$(req "${A[@]}" "$BASE_URL/api/ucet/export")" 200
unzip -p "$TMP/out" data.json >"$TMP/data.json"; cp "$TMP/data.json" "$TMP/out"
jqok "export obsahuje suroviny u kroků" "d.recepty.find((r) => r.id === $R).suroviny_u_kroku.version === 1"

echo "== Starší appka: dva stejné kroky"
DVA='{"instructions":"Vmíchej.\nVmíchej.","step_ingredients":{"version":1,"steps":[{"step":"Vmíchej.","add":[{"name":"rozpuštěného másla","amount":"50 g"}]}]}}'
check "dva stejné kroky s volbou u prvního" "$(patch "$R" "$DVA")" 200
check "smazání prvního bez pole" "$(patch "$R" '{"instructions":"Vmíchej."}')" 200
detail "$R"; jqok "volba nepřeskočila na druhý" "d.step_ingredients === null"

TRI='{"instructions":"Vmíchej.\nUpeč.\nVmíchej.","step_ingredients":{"version":1,"steps":[{"step":"Vmíchej.","add":[{"name":"rozpuštěného másla","amount":"50 g"}]}]}}'
check "stejné kroky s jiným mezi nimi" "$(patch "$R" "$TRI")" 200
check "přesun prvního na konec bez pole" "$(patch "$R" '{"instructions":"Upeč.\nVmíchej.\nVmíchej."}')" 200
detail "$R"; jqok "volba se nepřipsala jinému kroku" "d.step_ingredients === null"

echo "== Konce řádků"
check "postup s LF z formuláře" "$(req -X PATCH "${A[@]}" -F "instructions=$(printf 'Vmíchej.\r\nUpeč.')" "$BASE_URL/api/recipes/$R")" 200
detail "$R"; jqok "uloží se bez CR, když je recept neměl" "d.instructions === 'Vmíchej.\\nUpeč.'"
check "výslovně poslané CRLF v JSON" "$(patch "$R" '{"instructions":"Vmíchej.\r\nUpeč."}')" 200
detail "$R"; jqok "JSON zůstane, jak přišel" "d.instructions === 'Vmíchej.\\r\\nUpeč.'"
check "volba pro zrušení" "$(patch "$R" '{"step_ingredients":{"version":1,"steps":[{"step":"Upeč.","add":[{"name":"rozpuštěného másla","amount":"50 g"}]}]}}')" 200

echo "== Zrušení volby"
check "formulář pošle prázdné pole" "$(req -X PATCH "${A[@]}" -F step_ingredients= "$BASE_URL/api/recipes/$R")" 200
detail "$R"; jqok "volba zrušená" "d.step_ingredients === null"

echo
echo "Prošlo: $PASS, selhalo: $FAIL"
[[ $FAIL -eq 0 ]]
