#!/usr/bin/env bash
# Editoři a kopie receptů proti `next dev` ($TEST_PORT, výchozí 3011) a testovací DB.
#   scripts/test-server.sh start && scripts/test-editors.sh
# Účty: A vlastní skupinové recepty (D2: skupina sady, dřív „veřejné“), B soukromý recept; C je člen skupiny bez práv
# k receptům (ne editor). Bearer i cookie.
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
set +e
command -v jq >/dev/null || { echo "Chybí jq."; exit 1; }

SET=editori
FIX() { node --env-file=.env.test --import tsx scripts/test-fixtures.ts "$@"; }
SQL() { FIX sql "$1"; }
TMP="$(mktemp -d)"
cleanup() { [[ -n "${KEEP_TMP:-}" ]] && echo "TMP $TMP" || { FIX cleanup "$SET" 2>/dev/null; rm -rf -- "$TMP"; }; }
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
ID_A=$(U a id); ID_B=$(U b id); ID_C=$(U c id)

login() {
  curl -s -D "$TMP/h" -o /dev/null -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg u "$1" --arg p "$2" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username"
  grep -i '^set-auth-token:' "$TMP/h" | head -1 | cut -d' ' -f2- | tr -d '\r\n'
}
TA=$(login "$(U a username)" "$(U a password)")
TB=$(login "$(U b username)" "$(U b password)")
TC=$(login "$(U c username)" "$(U c password)")
A=(-H "Authorization: Bearer $TA"); B=(-H "Authorization: Bearer $TB"); C=(-H "Authorization: Bearer $TC")
# cookie: přihlášení přes web (Better Auth nastaví session cookie), mutace s hlavičkou Origin
JAR_B="$TMP/jar_b"; JAR_C="$TMP/jar_c"
cookie_login() {
  curl -s -o /dev/null -c "$1" -H 'Content-Type: application/json' -H "Origin: $BASE_URL" \
    -d "$(jq -nc --arg u "$2" --arg p "$3" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username"
}
cookie_login "$JAR_B" "$(U b username)" "$(U b password)"
cookie_login "$JAR_C" "$(U c username)" "$(U c password)"
CB=(-b "$JAR_B" -H "Origin: $BASE_URL"); CC=(-b "$JAR_C" -H "Origin: $BASE_URL")
J=(-H 'Content-Type: application/json')
req() { curl -s -o "$TMP/out" -w '%{http_code}' "$@"; }
patch_title() { req -X PATCH "${@:2}" "${J[@]}" -d "$(jq -nc --arg t "$1" '{title:$t}')" "$BASE_URL/api/recipes/$SVICKOVA"; }

echo "== Seznam účtů"
check "GET /api/users (bearer)" "$(req "${C[@]}" "$BASE_URL/api/users")" 200
jqok "jen id, username, displayUsername" '(.users|length)>=3 and all(.users[]; (keys|sort)==["displayUsername","id","username"])'
jqok "obsahuje účet B" ".users|any(.id==\"$ID_B\")"
check "GET /api/users bez přihlášení" "$(req "$BASE_URL/api/users")" 401

echo "== Vlastník přidá editora"
check "A: detail, vlastník" "$(req "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "can_edit, can_delete, can_manage_editors, editors [], copied_from null" '.can_edit and .can_delete and .can_manage_editors and .editors==[] and .copied_from==null'
check "B: detail před přidáním" "$(req "${B[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "B: can_edit false, editory nevidí" '(.can_edit|not) and (.can_delete|not) and .editors==[]'
check "B: PATCH před přidáním" "$(patch_title "Test: svíčková B" "${B[@]}")" 403
check "A přidá B (POST editors)" "$(req -X POST "${A[@]}" "${J[@]}" -d "{\"user_id\":\"$ID_B\"}" "$BASE_URL/api/recipes/$SVICKOVA/editors")" 200
jqok "editors obsahuje B" ".editors|length==1 and .[0].id==\"$ID_B\" and (.[0]|has(\"username\"))"
check "A přidá B znovu (idempotentní)" "$(req -X POST "${A[@]}" "${J[@]}" -d "{\"user_id\":\"$ID_B\"}" "$BASE_URL/api/recipes/$SVICKOVA/editors")" 200
jqok "pořád jeden editor" '.editors|length==1'
check "A přidá sám sebe" "$(req -X POST "${A[@]}" "${J[@]}" -d "{\"user_id\":\"$ID_A\"}" "$BASE_URL/api/recipes/$SVICKOVA/editors")" 400
check "A přidá neexistující účet" "$(req -X POST "${A[@]}" "${J[@]}" -d '{"user_id":"neexistuje"}' "$BASE_URL/api/recipes/$SVICKOVA/editors")" 404
check "A: GET editors" "$(req "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA/editors")" 200
jqok "can_manage_editors true" ".can_manage_editors==true and (.editors|length==1)"

echo "== Editor smí upravit, nesmí smazat ani měnit viditelnost a editory"
check "B: detail jako editor" "$(req "${B[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "B: can_edit true, can_delete false, can_manage_editors false, vidí editory" ".can_edit and (.can_delete|not) and (.can_manage_editors|not) and (.editors|any(.id==\"$ID_B\"))"
check "B: PATCH název (bearer)" "$(patch_title "Test: svíčková od editora" "${B[@]}")" 200
jqok "název změněn" '.title=="Test: svíčková od editora"'
check "B: PATCH suroviny, postup, štítky, porce, popis" "$(req -X PATCH "${B[@]}" "${J[@]}" -d '{"ingredients":"1 kg hovězí\n2 ks mrkev","instructions":"Péct.","tags":["obed","tfix"],"servings":6,"description":"Upraveno editorem"}' "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "hodnoty uloženy" '.servings==6 and .instructions=="Péct." and .description=="Upraveno editorem" and (.ingredients|length==2)'
check "B: PATCH multipart se stejnou viditelností (jako formulář)" "$(req -X PATCH "${B[@]}" -F 'title=Test: svíčková multipart' -F 'visibility=public' "$BASE_URL/api/recipes/$SVICKOVA")" 200
check "B: PATCH název (cookie)" "$(patch_title "Test: svíčková cookie" "${CB[@]}")" 200
jqok "cookie: název změněn" '.title=="Test: svíčková cookie"'
check "B: změna viditelnosti (JSON)" "$(req -X PATCH "${B[@]}" "${J[@]}" -d '{"visibility":"private"}' "$BASE_URL/api/recipes/$SVICKOVA")" 403
check "B: změna viditelnosti (multipart)" "$(req -X PATCH "${B[@]}" -F 'visibility=private' "$BASE_URL/api/recipes/$SVICKOVA")" 403
[[ "$(SQL "SELECT visibility FROM recipes WHERE id=$SVICKOVA" | jq -r '.[0].visibility')" == group ]] && ok "viditelnost zůstala group" || bad "viditelnost se změnila"
check "B: DELETE receptu" "$(req -X DELETE "${B[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 403
check "B: DELETE receptu (cookie)" "$(req -X DELETE "${CB[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 403
check "B: přidat editora C" "$(req -X POST "${B[@]}" "${J[@]}" -d "{\"user_id\":\"$ID_C\"}" "$BASE_URL/api/recipes/$SVICKOVA/editors")" 403
check "B: odebrat sám sebe" "$(req -X DELETE "${B[@]}" "$BASE_URL/api/recipes/$SVICKOVA/editors?user_id=$ID_B")" 403
check "B: GET editors" "$(req "${B[@]}" "$BASE_URL/api/recipes/$SVICKOVA/editors")" 200
check "B: přidá variaci" "$(req -X POST "${B[@]}" -F 'name=Editorova' -F 'description=Víc mrkve' "$BASE_URL/api/recipes/$SVICKOVA/variations")" 201
VAR_ID=$(jq -r .id "$TMP/out")
check "B: upraví variaci" "$(req -X PATCH "${B[@]}" -F 'name=Editorova 2' "$BASE_URL/api/recipes/$SVICKOVA/variations/$VAR_ID")" 200
check "B: přidá poznámku" "$(req -X POST "${B[@]}" "${J[@]}" -d '{"text":"Od editora"}' "$BASE_URL/api/recipes/$SVICKOVA/notes")" 201

echo "== Cizí účet"
check "C: PATCH" "$(patch_title "Test: hack" "${C[@]}")" 403
check "C: PATCH (cookie)" "$(patch_title "Test: hack" "${CC[@]}")" 403
check "C: přidat editora" "$(req -X POST "${C[@]}" "${J[@]}" -d "{\"user_id\":\"$ID_C\"}" "$BASE_URL/api/recipes/$SVICKOVA/editors")" 403
check "C: GET editors" "$(req "${C[@]}" "$BASE_URL/api/recipes/$SVICKOVA/editors")" 403
check "C: přidá variaci" "$(req -X POST "${C[@]}" -F 'name=Cizí' -F 'description=x' "$BASE_URL/api/recipes/$SVICKOVA/variations")" 403
check "C: DELETE receptu" "$(req -X DELETE "${C[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 403

echo "== Odebrání editora"
check "A odebere B (DELETE editors)" "$(req -X DELETE "${A[@]}" "${J[@]}" -d "{\"user_id\":\"$ID_B\"}" "$BASE_URL/api/recipes/$SVICKOVA/editors")" 200
jqok "editors prázdné" '.editors==[]'
check "B: PATCH po odebrání" "$(patch_title "Test: po odebrání" "${B[@]}")" 403
check "B: PATCH po odebrání (cookie)" "$(patch_title "Test: po odebrání" "${CB[@]}")" 403

echo "== Editor soukromého receptu"
check "A: soukromý recept B před přidáním" "$(req "${A[@]}" "$BASE_URL/api/recipes/$PRIV_B")" 404
check "A: PATCH soukromého receptu B" "$(req -X PATCH "${A[@]}" "${J[@]}" -d '{"title":"x"}' "$BASE_URL/api/recipes/$PRIV_B")" 404
check "B přidá A podle username" "$(req -X POST "${B[@]}" "${J[@]}" -d "{\"username\":\"$(U a username)\"}" "$BASE_URL/api/recipes/$PRIV_B/editors")" 200
check "A: soukromý recept B jako editor" "$(req "${A[@]}" "$BASE_URL/api/recipes/$PRIV_B")" 200
jqok "A: can_edit true" '.can_edit==true and .visibility=="private"'
check "A: fotka soukromého receptu" "$(req "${A[@]}" "$BASE_URL/api/photos/$(PKEY soukromy_b)")" 200
check "A: seznam receptů obsahuje soukromý recept B" "$(req "${A[@]}" "$BASE_URL/api/recipes?tag=tfix")" 200
jqok "seznam obsahuje recept" "(if type==\"array\" then . else (.recipes // .items) end)|any(.id==$PRIV_B)"
check "A: PATCH soukromého receptu B" "$(req -X PATCH "${A[@]}" "${J[@]}" -d '{"title":"Test: soukromý oběd B (A)"}' "$BASE_URL/api/recipes/$PRIV_B")" 200
check "A: zveřejnit soukromý recept B" "$(req -X PATCH "${A[@]}" "${J[@]}" -d '{"visibility":"public"}' "$BASE_URL/api/recipes/$PRIV_B")" 403
check "A: sdílecí odkaz soukromého receptu B" "$(req -X POST "${A[@]}" "$BASE_URL/api/recipes/$PRIV_B/share")" 403
check "C: soukromý recept B" "$(req "${C[@]}" "$BASE_URL/api/recipes/$PRIV_B")" 404

echo "== Kopie"
check "C: detail originálu před kopií" "$(req "${C[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "my_copy_id null (C kopii nemá)" 'has("my_copy_id") and .my_copy_id==null'
check "C: kopie veřejného receptu A (bearer)" "$(req -X POST "${C[@]}" "$BASE_URL/api/recipes/$SVICKOVA/copy")" 201
COPY=$(jq -r .id "$TMP/out")
jqok "id a url kopie" ".id>0 and .url==\"/recepty/$COPY\""
check "C: detail originálu po kopii" "$(req "${C[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "my_copy_id = kopie C" ".my_copy_id==$COPY"
check "C: detail originálu po kopii (cookie)" "$(req "${CC[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "my_copy_id = kopie C (cookie)" ".my_copy_id==$COPY"
check "A: detail originálu (vlastník bez kopie)" "$(req "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "A: my_copy_id null" '.my_copy_id==null'
check "B: detail originálu" "$(req "${B[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "B: my_copy_id null" '.my_copy_id==null'
check "C: detail kopie" "$(req "${C[@]}" "$BASE_URL/api/recipes/$COPY")" 200
jqok "kopie sama nemá my_copy_id" '.my_copy_id==null'
jqok "kopie patří C, je soukromá, má copied_from" ".user_id==\"$ID_C\" and .visibility==\"private\" and .copied_from.id==$SVICKOVA and (.copied_from.title|length>0) and .copied_from.owner==\"$(U a username)\" and .can_delete and .can_manage_editors"
jqok "zkopírované suroviny, postup, štítky, porce, popis" '.servings==6 and .instructions=="Péct." and .description=="Upraveno editorem" and (.tags|index("obed")!=null)'
COPY_KEY=$(jq -r .photo_key "$TMP/out")
[[ -n "$COPY_KEY" && "$COPY_KEY" != null && "$COPY_KEY" != "$(PKEY svickova)" ]] && ok "kopie má vlastní klíč fotky" || bad "klíč fotky kopie: $COPY_KEY"
check "C: fotka kopie" "$(req "${C[@]}" "$BASE_URL/api/photos/$COPY_KEY")" 200
cp "$TMP/out" "$TMP/copy-photo"
curl -s -o "$TMP/orig-photo" "${A[@]}" "$BASE_URL/api/photos/$(PKEY svickova)"
[[ "$(head -c 4 "$TMP/copy-photo")" == RIFF ]] && cmp -s "$TMP/copy-photo" "$TMP/orig-photo" && ok "fotka kopie je obsahem stejná" || bad "fotka kopie se liší"
[[ "$(SQL "SELECT count(*)::int AS n FROM recipe_variations WHERE recipe_id=$COPY" | jq -r '.[0].n')" == 1 ]] && ok "variace zkopírována" || bad "variace chybí"
check "A: kopii C nevidí (soukromá)" "$(req "${A[@]}" "$BASE_URL/api/recipes/$COPY")" 404
check "C: úprava kopie" "$(req -X PATCH "${C[@]}" "${J[@]}" -d '{"title":"Test: moje svíčková"}' "$BASE_URL/api/recipes/$COPY")" 200
check "A: originál po úpravě kopie" "$(req "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "originál beze změny" '.title=="Test: svíčková cookie"'
check "C: druhá kopie svíčkové" "$(req -X POST "${C[@]}" "$BASE_URL/api/recipes/$SVICKOVA/copy")" 201
COPY_B=$(jq -r .id "$TMP/out")
check "C: detail originálu po druhé kopii" "$(req "${C[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "my_copy_id = nejnovější kopie" ".my_copy_id==$COPY_B"
check "C: smaže druhou kopii" "$(req -X DELETE "${C[@]}" "$BASE_URL/api/recipes/$COPY_B")" 200
check "C: detail originálu po smazání druhé kopie" "$(req "${C[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "my_copy_id zpět na první kopii" ".my_copy_id==$COPY"
check "C: kopie veřejného receptu (cookie)" "$(req -X POST "${CC[@]}" "$BASE_URL/api/recipes/$GULAS/copy")" 201
COPY2=$(jq -r .id "$TMP/out")
check "C: kopie cizího soukromého receptu" "$(req -X POST "${C[@]}" "$BASE_URL/api/recipes/$PRIV_B/copy")" 404
check "A: kopie soukromého receptu, kde je editor (zveřejnil by ho)" "$(req -X POST "${A[@]}" "$BASE_URL/api/recipes/$PRIV_B/copy")" 403
check "B: kopie vlastního soukromého receptu" "$(req -X POST "${B[@]}" "$BASE_URL/api/recipes/$PRIV_B/copy")" 201
COPY_PRIV=$(jq -r .id "$TMP/out")
check "B: detail vlastního soukromého receptu" "$(req "${B[@]}" "$BASE_URL/api/recipes/$PRIV_B")" 200
jqok "B: my_copy_id = kopie vlastního receptu" ".my_copy_id==$COPY_PRIV"
check "A (editor): detail soukromého receptu B" "$(req "${A[@]}" "$BASE_URL/api/recipes/$PRIV_B")" 200
jqok "A: my_copy_id null (kopie B se nepočítá)" '.my_copy_id==null'
check "kopie neexistujícího receptu" "$(req -X POST "${C[@]}" "$BASE_URL/api/recipes/999999999/copy")" 404
check "kopie bez přihlášení" "$(req -X POST "$BASE_URL/api/recipes/$SVICKOVA/copy")" 401

echo "== Kopie v losu (E1)"
SQL "UPDATE recipes SET tags = array_append(tags, 'tedkopie') WHERE id IN ($SVICKOVA, $COPY)" >/dev/null
check "C: Dnes (random) se štítkem" "$(req "${C[@]}" "$BASE_URL/api/recipes/random?tag=tedkopie&skip_today=1")" 200
jqok "C: losuje se kopie, ne originál" ".recipe.id==$COPY and .pool.total==1"
check "C: random s prefer=originál" "$(req "${C[@]}" "$BASE_URL/api/recipes/random?tag=tedkopie&skip_today=1&prefer=$SVICKOVA")" 200
jqok "C: prefer originálu se ignoruje, vrátí kopii" ".recipe.id==$COPY"
check "A: Dnes (random) se štítkem" "$(req "${A[@]}" "$BASE_URL/api/recipes/random?tag=tedkopie&skip_today=1")" 200
jqok "A (bez kopie): originál" ".recipe.id==$SVICKOVA and .pool.total==1"
check "C: Co máte doma (match)" "$(req "${C[@]}" "$BASE_URL/api/recipes/match?tag=tedkopie")" 200
jqok "C: v nabídce jen kopie" '.counts.matching==1'
check "C: Co máte doma se surovinou" "$(req "${C[@]}" "$BASE_URL/api/recipes/match?tag=tedkopie&have=$(jq -rn --arg s "hovězí" '$s|@uri')")" 200
jqok "C: shoda bez originálu" "([.recipes[].id]|index($SVICKOVA))==null"
EX=$(SQL "SELECT string_agg(id::text, ',') AS s FROM recipes WHERE id NOT IN ($SVICKOVA, $COPY)" | jq -r '.[0].s')
check "C: Líbí se (swipe) bez ostatních receptů" "$(req "${C[@]}" "$BASE_URL/api/swipe?scope=all&limit=50&exclude=$EX")" 200
jqok "C: karta kopie, originál ne" "[.items[].id]==[$COPY]"
check "A: Líbí se (swipe)" "$(req "${A[@]}" "$BASE_URL/api/swipe?scope=all&limit=50&exclude=$EX")" 200
jqok "A: karta originálu" "[.items[].id]==[$SVICKOVA]"
check "C: seznam receptů (API)" "$(req "${C[@]}" "$BASE_URL/api/recipes")" 200
jqok "C: originál v seznamu zůstává, my_copy_id = kopie" "(.[]|select(.id==$SVICKOVA)|.my_copy_id)==$COPY and (.[]|select(.id==$COPY)|.my_copy_id)==null"
check "A: seznam receptů (API)" "$(req "${A[@]}" "$BASE_URL/api/recipes")" 200
jqok "A: originál bez my_copy_id" "(.[]|select(.id==$SVICKOVA)|.my_copy_id)==null"
check "C: web /recepty" "$(req "${CC[@]}" "$BASE_URL/recepty")" 200
grep -q "máte kopii" "$TMP/out" && ok "web: originál označený „máte kopii“" || bad "web: chybí „máte kopii“"
SQL "UPDATE recipes SET tags = array_remove(tags, 'tedkopie') WHERE id IN ($SVICKOVA, $COPY)" >/dev/null

echo "== Smazání originálu"
check "A odstraní originál (do Koše)" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
check "C: kopie, originál v Koši" "$(req "${C[@]}" "$BASE_URL/api/recipes/$COPY")" 200
jqok "copied_from bez id, název ze snímku (originál v Koši)" '.copied_from.id==null and (.copied_from.title|length>0)'
check "A smaže originál natrvalo z Koše" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/kos/$SVICKOVA")" 200
check "C: kopie po smazání originálu" "$(req "${C[@]}" "$BASE_URL/api/recipes/$COPY")" 200
jqok "copied_from bez id, název ze snímku" '.copied_from.id==null and (.copied_from.title|length>0)'
[[ "$(SQL "SELECT coalesce(copied_from::text, 'NULL') AS c FROM recipes WHERE id=$COPY" | jq -r '.[0].c')" == NULL ]] && ok "DB: copied_from = NULL" || bad "DB: copied_from není NULL"
check "C: fotka kopie po smazání originálu" "$(req "${C[@]}" "$BASE_URL/api/photos/$COPY_KEY")" 200
check "C: druhá kopie (guláš) dál odkazuje" "$(req "${C[@]}" "$BASE_URL/api/recipes/$COPY2")" 200
jqok "copied_from.id = guláš" ".copied_from.id==$GULAS"

echo
echo "Výsledek: $PASS ok, $FAIL chyb"
[[ $FAIL -eq 0 ]]
