#!/usr/bin/env bash
# S4: nové endpointy pro mobilní appku proti `next dev` na 3011 a testovací DB, s tokenem (Bearer).
#   scripts/test-server.sh start && scripts/test-api.sh
# Účty a recepty si založí scripts/test-fixtures.ts (sada „api“) a na konci uklidí;
# skript jde pouštět opakovaně.
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
set +e
command -v jq >/dev/null || { echo "Chybí jq."; exit 1; }

SET=api
FIX() { node --env-file=.env.test --import tsx scripts/test-fixtures.ts "$@"; }
TMP="$(mktemp -d)"
cleanup() { FIX cleanup "$SET" 2>/dev/null; rm -rf -- "$TMP"; }
trap cleanup EXIT

PASS=0; FAIL=0
ok()  { PASS=$((PASS+1)); echo "  ok   $1"; }
bad() { FAIL=$((FAIL+1)); echo "  FAIL $1"; }
check() { if [[ "$2" == "$3" ]]; then ok "$1 ($2)"; else bad "$1: čekáno $3, je $2 · $(head -c 300 "$TMP/out" 2>/dev/null)"; fi; }
# jqok <popis> <jq výraz>: výraz nad posledním tělem odpovědi musí být true
jqok() { if jq -e "$2" "$TMP/out" >/dev/null 2>&1; then ok "$1"; else bad "$1 · $(head -c 400 "$TMP/out")"; fi; }
# err <popis> <stav> <code> <curl args…>: chybová odpověď se stavem a kódem
err() {
  local name="$1" st="$2" cd="$3"; shift 3
  local got; got=$(curl -s -o "$TMP/out" -w '%{http_code}' "$@")
  local gotcode; gotcode=$(jq -r '.code // "-"' "$TMP/out" 2>/dev/null)
  if [[ "$got" == "$st" && "$gotcode" == "$cd" ]]; then ok "$name ($got $cd)"; else bad "$name: čekáno $st $cd, je $got $gotcode · $(head -c 200 "$TMP/out")"; fi
}

FIXJSON="$(FIX setup "$SET")" || { echo "Fixture selhala"; exit 1; }
U() { jq -r ".users.$1.$2" <<<"$FIXJSON"; }
RID() { jq -r ".recipes.$1.id" <<<"$FIXJSON"; }
SVICKOVA=$(RID svickova); GULAS=$(RID gulas); BRAMBORAK=$(RID bramborak); KURE=$(RID kure); CESNECKA=$(RID cesnecka); PRIV_B=$(RID soukromy_b)

login() {
  curl -s -D "$TMP/h" -o "$TMP/b" -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg u "$1" --arg p "$2" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username" >/dev/null
  grep -i '^set-auth-token:' "$TMP/h" | head -1 | cut -d' ' -f2- | tr -d '\r\n'
}
TA=$(login "$(U a username)" "$(U a password)")
TB=$(login "$(U b username)" "$(U b password)")
TZ_=$(login "$(U zmena username)" "$(U zmena password)")
[[ -n "$TA" && -n "$TB" && -n "$TZ_" ]] || { echo "Přihlášení selhalo"; exit 1; }
A=(-H "Authorization: Bearer $TA" -H 'Accept: application/json')
B=(-H "Authorization: Bearer $TB" -H 'Accept: application/json')

# GET <url> s tokenem A (další curl argumenty za URL), tělo do $TMP/out, vrací stav
getA() { local u="$1"; shift; curl -s -o "$TMP/out" -D "$TMP/hdr" -w '%{http_code}' "${A[@]}" "$@" "$BASE_URL$u"; }
postA() { curl -s -o "$TMP/out" -w '%{http_code}' "${A[@]}" -H 'Content-Type: application/json' -d "$2" "$BASE_URL$1"; }
delA() { curl -s -o "$TMP/out" -w '%{http_code}' -X DELETE "${A[@]}" "$BASE_URL$1"; }

COOKING_SHAPE='(.last_cooked_at|type=="string" or .==null) and (.last_cooked_by|type=="string" or .==null) and (.last_cooked_by_me|type=="boolean") and (.cook_count|type=="number") and (.cooldown_until|type=="string" or .==null) and (.in_cooldown|type=="boolean")'
RECIPE_SHAPE="(.id|type==\"number\") and (.title|type==\"string\") and has(\"description\") and (.ingredients|type==\"array\") and (.instructions|type==\"string\") and (.photo_key|type==\"string\") and (.photo_placeholder|type==\"boolean\") and (.tags|type==\"array\") and (.servings|type==\"number\") and has(\"prep_minutes\") and (.is_favorite|type==\"boolean\") and has(\"user_id\") and (.visibility|type==\"string\") and (.created_at|type==\"string\") and (.updated_at|type==\"string\") and has(\"my_preference\") and (.cooking | $COOKING_SHAPE)"

echo "== Bez tokenu → 401, změna hesla → 403"
for path in "/api/recipes/random" "/api/recipes/match" "/api/swipe" "/api/history"; do
  check "GET $path bez tokenu" "$(curl -s -o "$TMP/out" -w '%{http_code}' "$BASE_URL$path")" 401
done
check "POST /api/recipes/$SVICKOVA/decision bez tokenu" "$(curl -s -o "$TMP/out" -w '%{http_code}' -H 'Content-Type: application/json' -d '{"decision":"cook"}' "$BASE_URL/api/recipes/$SVICKOVA/decision")" 401
check "DELETE /api/decisions/1 bez tokenu" "$(curl -s -o "$TMP/out" -w '%{http_code}' -X DELETE "$BASE_URL/api/decisions/1")" 401
check "GET /api/recipes/random, účet se změnou hesla" "$(curl -s -o "$TMP/out" -w '%{http_code}' -H "Authorization: Bearer $TZ_" "$BASE_URL/api/recipes/random")" 403

echo "== GET /api/recipes/random"
check "random 200" "$(getA /api/recipes/random)" 200
jqok "random: state, decision_id, fallback, pool, have, recipe" '.state=="suggestion" and .decision_id==null and (.fallback==null or .fallback=="dokola" or .fallback=="lhuta") and (.pool.total|type=="number") and (.pool.available|type=="number") and .have==null and (.recipe|type=="object")'
jqok "random: recipe má pole podle 6.4" ".recipe | $RECIPE_SHAPE"
jqok "random: oběd, ne polévka ani cizí soukromý" ".recipe.tags | index(\"obed\") != null"
jqok "random: recipe.id není polévka ani cizí soukromý" ".recipe.id != $CESNECKA and .recipe.id != $PRIV_B"
check "random: Cache-Control" "$(grep -i '^cache-control:' "$TMP/hdr" | cut -d' ' -f2- | tr -d '\r\n')" "no-store"
err "random exclude=abc" 400 bad_request "${A[@]}" "$BASE_URL/api/recipes/random?exclude=abc"
err "random exclude 201 položek" 400 bad_request "${A[@]}" "$BASE_URL/api/recipes/random?exclude=$(seq -s, 1 201)"
err "random prefer=x" 400 bad_request "${A[@]}" "$BASE_URL/api/recipes/random?prefer=x"
err "random have 11 položek" 400 bad_request "${A[@]}" "$BASE_URL/api/recipes/random?have=a1,a2,a3,a4,a5,a6,a7,a8,a9,a10,a11"
err "random have položka nad 40 znaků" 400 bad_request "${A[@]}" "$BASE_URL/api/recipes/random?have=$(printf 'x%.0s' $(seq 1 41))"
err "random tag bez receptů" 404 no_recipes "${A[@]}" "$BASE_URL/api/recipes/random?tag=neexistujici-stitek"
check "random prefer=$KURE (volný)" "$(getA "/api/recipes/random?prefer=$KURE&skip_today=1")" 200
jqok "random vrátí prefer" ".recipe.id == $KURE"

echo "== Scénář Dnes: random → cook → cooking_today → smazání → suggestion"
getA "/api/recipes/random" >/dev/null
PICK=$(jq -r .recipe.id "$TMP/out")
check "POST decision cook" "$(postA "/api/recipes/$PICK/decision" '{"decision":"cook"}')" 200
jqok "decision: id, decision, created, favorite_added, cooking" "(.id|type==\"number\") and .decision==\"cook\" and .created==true and .favorite_added==false and (.cooking | $COOKING_SHAPE) and .cooking.in_cooldown==true and .cooking.last_cooked_by_me==true and .cooking.cook_count==1"
DEC=$(jq -r .id "$TMP/out")
check "druhý cook týž den" "$(postA "/api/recipes/$PICK/decision" '{"decision":"cook"}')" 200
jqok "druhý cook: created false, stejné id" ".created==false and .id==$DEC"
check "random po cook" "$(getA /api/recipes/random)" 200
jqok "random → cooking_today s decision_id" ".state==\"cooking_today\" and .decision_id==$DEC and .recipe.id==$PICK and (.pool.total|type==\"number\")"
check "random skip_today=1" "$(getA '/api/recipes/random?skip_today=1')" 200
jqok "skip_today → suggestion, ne uvařený recept" ".state==\"suggestion\" and .recipe.id != $PICK"
check "DELETE /api/decisions/$DEC" "$(delA "/api/decisions/$DEC")" 200
jqok "delete: ok, recipe_id, cooking" ".ok==true and .recipe_id==$PICK and (.cooking | $COOKING_SHAPE) and .cooking.cook_count==0 and .cooking.in_cooldown==false"
check "random po smazání" "$(getA /api/recipes/random)" 200
jqok "random → suggestion" '.state=="suggestion" and .decision_id==null'
err "DELETE už smazaného" 404 not_found -X DELETE "${A[@]}" "$BASE_URL/api/decisions/$DEC"

echo "== POST /api/recipes/[id]/decision chyby, like/nope, cizí záznamy"
err "decision neplatná" 400 bad_request "${A[@]}" -H 'Content-Type: application/json' -d '{"decision":"jist"}' "$BASE_URL/api/recipes/$SVICKOVA/decision"
err "decision bez těla" 400 bad_request "${A[@]}" -X POST "$BASE_URL/api/recipes/$SVICKOVA/decision"
err "decision id=abc" 400 bad_request "${A[@]}" -H 'Content-Type: application/json' -d '{"decision":"cook"}' "$BASE_URL/api/recipes/abc/decision"
err "decision neexistující recept" 404 not_found "${A[@]}" -H 'Content-Type: application/json' -d '{"decision":"cook"}' "$BASE_URL/api/recipes/999999/decision"
err "decision cizí soukromý recept" 404 not_found "${A[@]}" -H 'Content-Type: application/json' -d '{"decision":"cook"}' "$BASE_URL/api/recipes/$PRIV_B/decision"
check "like" "$(postA "/api/recipes/$BRAMBORAK/decision" '{"decision":"like"}')" 200
jqok "like: favorite_added true" '.decision=="like" and .favorite_added==true and .created==true'
LIKE=$(jq -r .id "$TMP/out")
check "oblíbené po like" "$(getA "/api/recipes/$BRAMBORAK/favorite")" 200
jqok "is_favorite true" '.is_favorite==true'
check "DELETE like s unfavorite=1" "$(delA "/api/decisions/$LIKE?unfavorite=1")" 200
check "oblíbené po smazání s unfavorite" "$(getA "/api/recipes/$BRAMBORAK/favorite")" 200
jqok "is_favorite false" '.is_favorite==false'
check "skip" "$(postA "/api/recipes/$GULAS/decision" '{"decision":"skip"}')" 200
jqok "skip: decision skip" '.decision=="skip" and .created==true'
check "nope" "$(postA "/api/recipes/$KURE/decision" '{"decision":"nope"}')" 200
curl -s -o "$TMP/out" "${B[@]}" -H 'Content-Type: application/json' -d '{"decision":"cook"}' "$BASE_URL/api/recipes/$SVICKOVA/decision"
BDEC=$(jq -r .id "$TMP/out")
err "DELETE cizího záznamu" 404 not_found -X DELETE "${A[@]}" "$BASE_URL/api/decisions/$BDEC"
err "DELETE id=abc" 400 bad_request -X DELETE "${A[@]}" "$BASE_URL/api/decisions/abc"
err "DELETE neexistujícího" 404 not_found -X DELETE "${A[@]}" "$BASE_URL/api/decisions/999999999"

echo "== Scénář doma (random s have)"
check "random have=hovězí" "$(getA /api/recipes/random -G --data-urlencode 'have=hovězí' --data-urlencode 'skip_today=1')" 200
jqok "recept obsahuje hovězí" '[.recipe.ingredients[].name | ascii_downcase | test("hov")] | any'
jqok "have.terms: hovezi, known" '.have.terms[0].key=="hovezi" and .have.terms[0].known==true and .have.terms[0].input=="hovězí" and (.have.terms[0].label|type=="string") and (.have.matching>=1) and (.have.available|type=="number") and .have.relaxed==null'
check "random have=hovězí,xyzabc" "$(getA /api/recipes/random -G --data-urlencode 'have=hovězí,xyzabc' --data-urlencode 'skip_today=1')" 200
jqok "druhá surovina known: false" '.have.terms[1].input=="xyzabc" and .have.terms[1].known==false and .have.terms[0].known==true'
err "random have=pastinák" 404 no_match "${A[@]}" -G --data-urlencode 'have=pastinák' "$BASE_URL/api/recipes/random"
jqok "no_match má have.terms" '.have.terms[0].known==false and .error=="S tím, co máte doma, žádný recept nemáme."'
check "random have=hovězí,brambory, tag=tfix (nic nemá obojí)" "$(getA /api/recipes/random -G --data-urlencode 'have=hovězí,brambory' --data-urlencode 'skip_today=1' --data-urlencode 'tag=tfix')" 200
jqok "relaxed partial s missing" '.have.relaxed.kind=="partial" and (.have.relaxed.missing|length)==1 and .have.matching==0'

echo "== GET /api/recipes/match"
check "match bez have" "$(getA /api/recipes/match)" 200
jqok "match bez have: tvar" '(.terms==[]) and (.recipes==[]) and (.counts.matching|type=="number") and (.counts.available|type=="number") and .nearest==null and (.common|type=="array") and (.common|length<=6) and .completions==[]'
check "match have=hovězí&q=bra" "$(getA /api/recipes/match -G --data-urlencode 'have=hovězí' --data-urlencode 'q=bra')" 200
jqok "match: recepty s hovězím, pole podle 6.6" "(.recipes|length>=2) and ([.recipes[] | (.id|type==\"number\") and (.title|type==\"string\") and (.photo_key|type==\"string\") and (.photo_placeholder|type==\"boolean\") and (.matched|index(\"hovezi\")!=null) and (.missing==[]) and (.cooking | $COOKING_SHAPE)] | all)"
jqok "match: cizí soukromý chybí" "[.recipes[].id] | index($PRIV_B) == null"
jqok "match: counts a terms" '.counts.matching==(.recipes|length) and .terms[0].key=="hovezi" and .terms[0].known==true'
jqok "match: completions brambory" '[.completions[].key] | index("brambory") != null'
check "match have=hovězí,brambory, tag=tfix" "$(getA /api/recipes/match -G --data-urlencode 'have=hovězí,brambory' --data-urlencode 'tag=tfix')" 200
jqok "match: nearest s missing" '.recipes==[] and .nearest.matched==1 and (.nearest.recipes|length>=1) and ([.nearest.recipes[] | (.missing|length)==1] | all)'
err "match have 11 položek" 400 bad_request "${A[@]}" "$BASE_URL/api/recipes/match?have=a1,a2,a3,a4,a5,a6,a7,a8,a9,a10,a11"
err "match q nad 40 znaků" 400 bad_request "${A[@]}" "$BASE_URL/api/recipes/match?q=$(printf 'x%.0s' $(seq 1 41))"

echo "== GET /api/swipe"
check "swipe" "$(getA '/api/swipe?limit=50&scope=all')" 200
jqok "swipe: items, remaining, total" "(.items|type==\"array\") and (.items|length>=5) and (.remaining|type==\"number\") and (.total|type==\"number\") and ([.items[] | $RECIPE_SHAPE] | all)"
# všechny karty po stránkách (exclude), polévka musí být mezi nimi
SEEN=""
for _ in $(seq 1 20); do
  curl -s -o "$TMP/page" "${A[@]}" "$BASE_URL/api/swipe?scope=all&limit=50&exclude=${SEEN#,}"
  NEW=$(jq -r '[.items[].id] | map(tostring) | join(",")' "$TMP/page")
  [[ -z "$NEW" ]] && break
  SEEN="$SEEN,$NEW"
done
if [[ ",$SEEN," == *",$CESNECKA,"* ]]; then ok "swipe all: i polévka (stránkování přes exclude)"; else bad "swipe all: polévka chybí"; fi
check "swipe scope=nope" "$(getA '/api/swipe?scope=nope')" 200
jqok "swipe nope: jen recept s nope" "[.items[].id] == [$KURE] and .items[0].my_preference==\"nope\""
check "swipe scope=new" "$(getA '/api/swipe?scope=new&limit=50')" 200
jqok "swipe new: bez receptu s nope" "[.items[].id] | index($KURE) == null"
check "swipe limit=2" "$(getA '/api/swipe?scope=all&limit=2')" 200
jqok "swipe limit=2: 2 karty, remaining = total - 2" '(.items|length)==2 and .remaining == (.total - 2)'
check "swipe exclude" "$(getA "/api/swipe?scope=all&limit=50&exclude=$SVICKOVA,$GULAS")" 200
jqok "swipe exclude respektuje" "[.items[].id] | (index($SVICKOVA)==null and index($GULAS)==null)"
err "swipe limit=0" 400 bad_request "${A[@]}" "$BASE_URL/api/swipe?limit=0"
err "swipe scope=xyz" 400 bad_request "${A[@]}" "$BASE_URL/api/swipe?scope=xyz"

echo "== GET /api/history"
postA "/api/recipes/$GULAS/decision" '{"decision":"cook"}' >/dev/null
check "history" "$(getA /api/history)" 200
jqok "history: pole podle 6.8" '(.items|length>=2) and ([.items[] | (.decision_id|type=="number") and (.cooked_at|type=="string") and (.date|test("^[0-9]{4}-[0-9]{2}-[0-9]{2}$")) and (.by|type=="string") and (.by_me|type=="boolean") and (.recipe.id|type=="number") and (.recipe.title|type=="string") and (.recipe.photo_key|type=="string") and (.recipe.photo_placeholder|type=="boolean")] | all) and has("next_before")'
jqok "history: domácnost vidí i vaření účtu B" "[.items[] | select(.recipe.id==$SVICKOVA and .by_me==false)] | length == 1"
check "history limit=1" "$(getA '/api/history?limit=1')" 200
jqok "history limit=1: next_before" '(.items|length)==1 and (.next_before|type=="string")'
NB=$(jq -r .next_before "$TMP/out")
check "history before=next_before" "$(getA /api/history -G --data-urlencode "before=$NB")" 200
jqok "history before: starší záznam" "(.items|length)>=1 and (.items[0].cooked_at < \"$NB\")"
err "history before=nesmysl" 400 bad_request "${A[@]}" "$BASE_URL/api/history?before=nesmysl"
err "history limit=101" 400 bad_request "${A[@]}" "$BASE_URL/api/history?limit=101"

echo "== S5: GET /api/recipes a /api/recipes/[id] (nová pole)"
check "GET /api/recipes" "$(getA '/api/recipes?tag=tfix')" 200
jqok "seznam: ingredients, owner_name, prep_minutes, photo_placeholder, cooking" "(length>=5) and ([.[] | (.ingredients|type==\"array\") and (.owner_name|type==\"string\") and has(\"prep_minutes\") and (.photo_placeholder|type==\"boolean\") and (.cooking | $COOKING_SHAPE) and has(\"notes_count\") and has(\"variations_count\")] | all)"
jqok "seznam: vaření gulášu je vidět" "[.[] | select(.id==$GULAS) | .cooking.cook_count] == [1]"
check "GET /api/recipes/$GULAS" "$(getA "/api/recipes/$GULAS")" 200
jqok "detail: cooking, my_preference, prep_minutes, photo_placeholder, share, sticky_notes" "(.cooking | $COOKING_SHAPE) and .cooking.cook_count==1 and has(\"my_preference\") and has(\"prep_minutes\") and (.photo_placeholder|type==\"boolean\") and .share==null and (.sticky_notes|type==\"array\")"
check "GET /api/recipes/$KURE" "$(getA "/api/recipes/$KURE")" 200
jqok "detail: my_preference nope" '.my_preference=="nope"'

echo "== S5: POST /api/recipes (fotka nepovinná, prep_minutes, štítky)"
FIX img "$TMP/foto.jpg"
printf 'tohle neni obrazek' > "$TMP/zly.jpg"
post_recipe() { curl -s -o "$TMP/out" -w '%{http_code}' "${A[@]}" -F "title=$1" -F 'instructions=Uvařit.
Podávat.' -F 'ingredients=500 g hovězí
1 ks cibule' "${@:2}" "$BASE_URL/api/recipes"; }
check "bez fotky" "$(post_recipe 'Test bez fotky' -F 'tags=Oběd, Klasika ,oběd' -F prep_minutes=45)" 201
jqok "bez fotky: photo_placeholder true, štítky normalizované, prep_minutes" '.photo_placeholder==true and .tags==["obed","klasika"] and .prep_minutes==45 and (.photo_key|test("\\.webp$"))'
NOPH=$(jq -r .id "$TMP/out"); NOPH_KEY=$(jq -r .photo_key "$TMP/out")
check "zástupná fotka jde stáhnout (thumb)" "$(curl -s -o /dev/null -w '%{http_code}:%{content_type}' "${A[@]}" "$BASE_URL/api/photos/$NOPH_KEY?thumb")" "200:image/webp"
check "zástupná fotka jde stáhnout (plná)" "$(curl -s -o /dev/null -w '%{http_code}:%{content_type}' "${A[@]}" "$BASE_URL/api/photos/$NOPH_KEY")" "200:image/webp"
check "s fotkou" "$(post_recipe 'Test s fotkou' -F "photo=@$TMP/foto.jpg;type=image/jpeg" -F 'tags=Polévka' -F prep_minutes=abc)" 201
jqok "s fotkou: photo_placeholder false, neplatné prep_minutes ignorováno" '.photo_placeholder==false and .tags==["polevka"] and .prep_minutes==null'
WITHPH=$(jq -r .id "$TMP/out")
check "neplatný obrázek → 400" "$(post_recipe 'Test zlá fotka' -F "photo=@$TMP/zly.jpg;type=image/jpeg")" 400
jqok "neplatný obrázek: věta z processAndSavePhoto" '.error=="Nahraný soubor není platný obrázek"'
check "prep_minutes 2000 → ignorováno" "$(post_recipe 'Test dlouhý' -F prep_minutes=2000)" 201
jqok "prep_minutes mimo rozsah je null" '.prep_minutes==null and .photo_placeholder==true and .tags==[]'
check "recept bez fotky v detailu" "$(getA "/api/recipes/$NOPH")" 200
jqok "detail: photo_placeholder true, prep_minutes 45" '.photo_placeholder==true and .prep_minutes==45'

echo "== S5: PATCH /api/recipes/[id]"
check "PATCH s novou fotkou" "$(curl -s -o "$TMP/out" -w '%{http_code}' -X PATCH "${A[@]}" -F "photo=@$TMP/foto.jpg;type=image/jpeg" "$BASE_URL/api/recipes/$NOPH")" 200
jqok "PATCH fotka: photo_placeholder false" ".photo_placeholder==false and .photo_key != \"$NOPH_KEY\""
check "PATCH JSON prep_minutes" "$(curl -s -o "$TMP/out" -w '%{http_code}' -X PATCH "${A[@]}" -H 'Content-Type: application/json' -d '{"prep_minutes":30}' "$BASE_URL/api/recipes/$WITHPH")" 200
jqok "PATCH: prep_minutes 30" '.prep_minutes==30'
check "PATCH multipart prep_minutes prázdné → null" "$(curl -s -o "$TMP/out" -w '%{http_code}' -X PATCH "${A[@]}" -F 'prep_minutes=' "$BASE_URL/api/recipes/$WITHPH")" 200
jqok "PATCH: prep_minutes null" '.prep_minutes==null'

echo "== Štítky: normalizace při ukládání, náhodný recept na webu"
check "PATCH JSON štítky ve starém zápisu" "$(curl -s -o "$TMP/out" -w '%{http_code}' -X PATCH "${A[@]}" -H 'Content-Type: application/json' -d '{"tags":["Bez-masa","bezmasé","Polivka","Grilování "]}' "$BASE_URL/api/recipes/$WITHPH")" 200
jqok "PATCH JSON: štítky sloučené na klíče" '.tags==["bezmasa","polevka","grilování"]'
check "PATCH multipart štítky" "$(curl -s -o "$TMP/out" -w '%{http_code}' -X PATCH "${A[@]}" -F 'tags=Bez masa, S masem ,nedelni,Dezert,sladké,Testštítek API' "$BASE_URL/api/recipes/$WITHPH")" 200
jqok "PATCH multipart: štítky sloučené, dezert a sladké zvlášť" '.tags==["bezmasa","maso","nedele","dezert","sladke","testštítek api"]'
nahodny() { curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$@"; }
# stránky webu chtějí cookie (proxy.ts), ne Bearer: přihlásit A do cookie jar
curl -s -o /dev/null -c "$TMP/jar" -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg u "$(U a username)" --arg p "$(U a password)" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username"
C=(-b "$TMP/jar")
R=$(nahodny "$BASE_URL/recepty/nahodny")
check "/recepty/nahodny bez přihlášení → /login" "${R%% *} ${R##*/}" "307 login"
R=$(nahodny "${C[@]}" "$BASE_URL/recepty/nahodny")
if [[ "$R" =~ ^307\ .*/recepty/([0-9]+)$ ]]; then ok "/recepty/nahodny → detail ($R)"; else bad "/recepty/nahodny → detail: $R"; fi
R=$(nahodny "${C[@]}" -G --data-urlencode 'stitek=TESTŠTÍTEK API' "$BASE_URL/recepty/nahodny")
if [[ "$R" =~ /recepty/$WITHPH$ ]]; then ok "/recepty/nahodny se štítkem (jiná velikost písmen) → jediný recept s ním ($R)"; else bad "stitek: $R (čekáno /recepty/$WITHPH)"; fi
R=$(nahodny "${C[@]}" "$BASE_URL/recepty/nahodny?stitek=neexistujici-stitek")
check "/recepty/nahodny se štítkem bez receptů → /recepty" "${R%% *} ${R##*/}" "307 recepty"

echo
echo "Výsledek: $PASS ok, $FAIL chyb"
[[ $FAIL -eq 0 ]]
