#!/usr/bin/env bash
# Koš (soft delete): odstranění, skrytí všude, obnovení, smazání natrvalo, úklid po 30 dnech.
#   scripts/test-server.sh start && scripts/test-kos.sh
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
set +e
command -v jq >/dev/null || { echo "Chybí jq."; exit 1; }

SET=kos
FIX() { node --env-file=.env.test --import tsx scripts/test-fixtures.ts "$@"; }
SQL() { FIX sql "$1"; }
TMP="$(mktemp -d)"
EXTRA_FILES=()
cleanup() {
  FIX cleanup "$SET" 2>/dev/null
  for f in "${EXTRA_FILES[@]}"; do rm -f -- "$f"; done
  rm -rf -- "$TMP"
}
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
SVICKOVA=$(RID svickova); GULAS=$(RID gulas); BRAMBORAK=$(RID bramborak); KURE=$(RID kure); CESNECKA=$(RID cesnecka); PRIV_B=$(RID soukromy_b)
ID_A=$(U a id); ID_B=$(U b id); ID_C=$(U c id)
UP=data/uploads

login() {
  curl -s -D "$TMP/h" -o /dev/null -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg u "$1" --arg p "$2" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username"
  grep -i '^set-auth-token:' "$TMP/h" | head -1 | cut -d' ' -f2- | tr -d '\r\n'
}
cookie() {
  curl -s -o /dev/null -c "$TMP/jar-$1" -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg u "$(U "$1" username)" --arg p "$(U "$1" password)" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username"
}
TA=$(login "$(U a username)" "$(U a password)")
TB=$(login "$(U b username)" "$(U b password)")
TC=$(login "$(U c username)" "$(U c password)")
A=(-H "Authorization: Bearer $TA"); B=(-H "Authorization: Bearer $TB"); C=(-H "Authorization: Bearer $TC")
cookie a; cookie b
CA=(-b "$TMP/jar-a"); CB=(-b "$TMP/jar-b")
J=(-H 'Content-Type: application/json')
req() { curl -s -o "$TMP/out" -w '%{http_code}' "$@"; }
anon() { curl -s -o "$TMP/out" -w '%{http_code}' "$BASE_URL$1"; }
redir() { curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$@"; }
exists() { [[ -f "$UP/$1" || -f "$UP/thumb/$1" ]]; }

echo "== Příprava: štítek, editor, sdílení, oblíbené, verze s fotkou, lísteček"
SQL "UPDATE recipes SET tags = array_append(tags, 'koszkouska') WHERE id = $SVICKOVA" >/dev/null
SQL "INSERT INTO recipe_editors (recipe_id, user_id, added_by) VALUES ($SVICKOVA, '$ID_C', '$ID_A'), ($GULAS, '$ID_C', '$ID_A')" >/dev/null
check "A sdílí svíčkovou" "$(req -X POST "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA/share")" 200
TOKEN=$(jq -r '.url' "$TMP/out" | sed 's#.*/s/##')
check "B si dá svíčkovou do oblíbených" "$(req -X POST "${B[@]}" "${J[@]}" -d '{"is_favorite":true}' "$BASE_URL/api/recipes/$SVICKOVA/favorite")" 200
PK_S=$(PKEY svickova)
VARKEY="kos-test-$RANDOM$RANDOM.webp"
cp "$UP/$PK_S" "$UP/$VARKEY"; cp "$UP/thumb/$PK_S" "$UP/thumb/$VARKEY"
EXTRA_FILES+=("$UP/$VARKEY" "$UP/thumb/$VARKEY")
SQL "INSERT INTO recipe_variations (recipe_id, name, description, photo_key) VALUES ($SVICKOVA, 'Verze koš', 'test', '$VARKEY')" >/dev/null
SQL "INSERT INTO sticky_notes (recipe_id, color, text, sort_order) VALUES ($SVICKOVA, 'yellow', 'lísteček koš', 0)" >/dev/null
check "B: Vařím u svíčkové" "$(req -X POST "${B[@]}" "${J[@]}" -d '{"decision":"cook"}' "$BASE_URL/api/recipes/$SVICKOVA/decision")" 200
req "${B[@]}" "$BASE_URL/api/history" >/dev/null
jqok "B: historie před odstraněním svíčkovou má" "[.items[].recipe.id] | index($SVICKOVA) != null"
req "${B[@]}" "$BASE_URL/api/swipe?scope=all&limit=1" >/dev/null
SWIPE_TOTAL=$(jq -r '.total' "$TMP/out")
SQL "UPDATE recipes SET tags = array_append(tags, 'koskopie') WHERE id = $GULAS" >/dev/null
check "B si zkopíruje guláš" "$(req -X POST "${B[@]}" "$BASE_URL/api/recipes/$GULAS/copy")" 201
COPY_G=$(jq -r '.id' "$TMP/out")

echo "== Kdo smí odstranit"
check "editor C odstraní guláš → 403" "$(req -X DELETE "${C[@]}" "$BASE_URL/api/recipes/$GULAS")" 403
check "cizí B odstraní veřejnou svíčkovou → 403" "$(req -X DELETE "${B[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 403
check "cizí A odstraní soukromý recept B → 404" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$PRIV_B")" 404
check "detail pro A: can_delete" "$(req "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "vlastník A: can_delete true" '.can_delete==true'
req "${C[@]}" "$BASE_URL/api/recipes/$SVICKOVA" >/dev/null
jqok "editor C: can_edit true, can_delete false" '.can_edit==true and .can_delete==false'

echo "== Vlastník odstraní → recept zmizí"
check "A odstraní svíčkovou (DELETE)" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "odpověď: success, deleted_at, trash_days 30" '.success==true and (.deleted_at|type=="string") and .trash_days==30'
[[ "$(SQL "SELECT count(*)::int AS n FROM recipes WHERE id=$SVICKOVA AND deleted_at IS NOT NULL" | jq -r '.[0].n')" == 1 ]] && ok "DB: řádek zůstal s deleted_at" || bad "DB: chybí deleted_at"
exists "$PK_S" && ok "fotka na disku zůstala" || bad "fotka zmizela už při odstranění"
check "odstranit podruhé → 404" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 404

for who in A B C; do
  declare -n H=$who
  req "${H[@]}" "$BASE_URL/api/recipes" >/dev/null
  jqok "$who: API seznam bez svíčkové" "[.[].id] | index($SVICKOVA) == null"
  check "$who: API detail → 404" "$(req "${H[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 404
done
req "${A[@]}" "$BASE_URL/api/recipes?search=sv%C3%AD%C4%8Dkov" >/dev/null
jqok "A: hledání „svíčkov“ nic nenajde" "[.[].id] | index($SVICKOVA) == null"
req "${A[@]}" "$BASE_URL/api/recipes?tag=koszkouska" >/dev/null
jqok "A: štítek koszkouska prázdný" 'length == 0'
check "A: náhodný (API, štítek jen svíčkové) → 404" "$(req "${A[@]}" "$BASE_URL/api/recipes/random?tag=koszkouska")" 404
check "A: match se štítkem svíčkové" "$(req "${A[@]}" "$BASE_URL/api/recipes/match?tag=koszkouska&have=hov%C4%9Bz%C3%AD")" 200
jqok "match: bez receptů" '(.recipes|length)==0 and ((.nearest // {recipes:[]}).recipes|length)==0'
req "${B[@]}" "$BASE_URL/api/swipe?scope=all&limit=1" >/dev/null
check "B: swipe total o 1 menší" "$(jq -r '.total' "$TMP/out")" "$((SWIPE_TOTAL - 1))"
req "${B[@]}" "$BASE_URL/api/history" >/dev/null
jqok "B: historie bez svíčkové" "[.items[].recipe.id] | index($SVICKOVA) == null"
check "PATCH vlastníkem → 404" "$(req -X PATCH "${A[@]}" "${J[@]}" -d '{"title":"x"}' "$BASE_URL/api/recipes/$SVICKOVA")" 404
check "oblíbené B → 404" "$(req -X POST "${B[@]}" "${J[@]}" -d '{"is_favorite":true}' "$BASE_URL/api/recipes/$SVICKOVA/favorite")" 404
check "lístečky → 404" "$(req "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA/notes")" 404
check "verze → 404" "$(req "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA/variations")" 404
check "kopie (B) → 404" "$(req -X POST "${B[@]}" "$BASE_URL/api/recipes/$SVICKOVA/copy")" 404
check "sdílení (A) → 404" "$(req -X POST "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA/share")" 404
check "rozhodnutí (B) → 404" "$(req -X POST "${B[@]}" "${J[@]}" -d '{"decision":"cook"}' "$BASE_URL/api/recipes/$SVICKOVA/decision")" 404
check "sdílený odkaz /s/<token> → 404" "$(anon "/s/$TOKEN")" 404
check "sdílený odkaz foto → 404" "$(anon "/s/$TOKEN/foto")" 404
check "fotka pro B → 404" "$(req "${B[@]}" "$BASE_URL/api/photos/$PK_S?thumb=1")" 404
check "fotka pro vlastníka A (náhled v Koši) → 200" "$(req "${A[@]}" "$BASE_URL/api/photos/$PK_S?thumb=1")" 200

echo "== Web"
curl -s -o "$TMP/out" "${CB[@]}" "$BASE_URL/recepty"
grep -q "Test: svíčková" "$TMP/out" && bad "B: /recepty ukazuje svíčkovou" || ok "B: /recepty (seznam i sidebar) bez svíčkové"
grep -q 'href="/kos"' "$TMP/out" && bad "B: odkaz na Koš, i když B nic neodstranila" || ok "B: bez odkazu na Koš"
curl -s -o "$TMP/out" "${CA[@]}" "$BASE_URL/recepty"
grep -q "Test: svíčková" "$TMP/out" && bad "A: /recepty ukazuje svíčkovou" || ok "A: /recepty bez svíčkové"
grep -q 'href="/kos"' "$TMP/out" && ok "A: odkaz na Koš v patičce" || bad "A: chybí odkaz na Koš"
# detail streamuje (loading.tsx), proto status 200 a značka přesměrování / 404 v těle (jako u cizích soukromých receptů)
web404() { curl -s -o "$TMP/out" "$@"; grep -q 'NEXT_HTTP_ERROR_FALLBACK;404' "$TMP/out" && ! grep -q "Test: svíčková" "$TMP/out"; }
curl -s -o "$TMP/out" "${CA[@]}" "$BASE_URL/recepty/$SVICKOVA"
grep -q 'NEXT_REDIRECT;replace;/kos;' "$TMP/out" && ok "A: detail na webu → přesměrování do Koše" || bad "A: detail na webu nepřesměruje do Koše"
web404 "${CB[@]}" "$BASE_URL/recepty/$SVICKOVA" && ok "B: detail na webu → 404" || bad "B: detail na webu není 404"
web404 "${CA[@]}" "$BASE_URL/recepty/$SVICKOVA/upravit" && ok "A: úprava na webu → 404" || bad "A: úprava na webu není 404"
R=$(redir "${CA[@]}" "$BASE_URL/recepty/nahodny?stitek=koszkouska"); check "A: /recepty/nahodny se štítkem svíčkové → /recepty" "${R%% *} ${R##*/}" "307 recepty"
check "A: /kos" "$(req "${CA[@]}" "$BASE_URL/kos")" 200
grep -q "Test: svíčková" "$TMP/out" && ok "A: /kos ukazuje svíčkovou" || bad "A: /kos bez svíčkové"
grep -q "zbývá 30 dní" "$TMP/out" && ok "A: /kos „zbývá 30 dní“" || bad "A: /kos bez „zbývá 30 dní“"
check "B: /kos" "$(req "${CB[@]}" "$BASE_URL/kos")" 200
grep -q "Test: svíčková" "$TMP/out" && bad "B vidí cizí Koš" || ok "B: v Koši nic cizího"

echo "== Koš API a obnovení"
check "A: GET /api/kos" "$(req "${A[@]}" "$BASE_URL/api/kos")" 200
jqok "A: Koš obsahuje svíčkovou, days_left 30" "[.items[] | select(.id==$SVICKOVA)] | length==1 and .[0].days_left==30"
check "C (editor): GET /api/kos" "$(req "${C[@]}" "$BASE_URL/api/kos")" 200
jqok "C: Koš prázdný" '.items|length==0'
check "editor C obnoví → 404" "$(req -X POST "${C[@]}" "$BASE_URL/api/kos/$SVICKOVA")" 404
check "cizí B obnoví → 404" "$(req -X POST "${B[@]}" "$BASE_URL/api/kos/$SVICKOVA")" 404
check "cizí B smaže natrvalo → 404" "$(req -X DELETE "${B[@]}" "$BASE_URL/api/kos/$SVICKOVA")" 404
check "smazat natrvalo recept mimo Koš → 404" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/kos/$GULAS")" 404
check "A obnoví svíčkovou" "$(req -X POST "${A[@]}" "$BASE_URL/api/kos/$SVICKOVA")" 200
check "detail po obnovení" "$(req "${B[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
jqok "B: oblíbené zůstalo" '.is_favorite==true'
req "${A[@]}" "$BASE_URL/api/recipes" >/dev/null
jqok "A: seznam znovu se svíčkovou" "[.[].id] | index($SVICKOVA) != null"
check "sdílený odkaz znovu funguje" "$(anon "/s/$TOKEN")" 200
check "náhodný se štítkem svíčkové znovu" "$(req "${A[@]}" "$BASE_URL/api/recipes/random?tag=koszkouska")" 200
check "obnovit podruhé → 404" "$(req -X POST "${A[@]}" "$BASE_URL/api/kos/$SVICKOVA")" 404

echo "== Smazat natrvalo"
check "A odstraní znovu" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$SVICKOVA")" 200
check "A smaže natrvalo" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/kos/$SVICKOVA")" 200
CNT=$(SQL "SELECT (SELECT count(*) FROM recipes WHERE id=$SVICKOVA) + (SELECT count(*) FROM recipe_variations WHERE recipe_id=$SVICKOVA) + (SELECT count(*) FROM sticky_notes WHERE recipe_id=$SVICKOVA) + (SELECT count(*) FROM user_favorites WHERE recipe_id=$SVICKOVA) + (SELECT count(*) FROM recipe_shares WHERE recipe_id=$SVICKOVA) + (SELECT count(*) FROM recipe_editors WHERE recipe_id=$SVICKOVA) + (SELECT count(*) FROM recipe_decisions WHERE recipe_id=$SVICKOVA) AS n" | jq -r '.[0].n')
check "DB: recept, verze, lístečky, oblíbené, sdílení, editoři, rozhodnutí smazané" "$CNT" 0
exists "$PK_S" && bad "fotka receptu zůstala na disku" || ok "fotka receptu (i náhled) smazaná"
exists "$VARKEY" && bad "fotka verze zůstala na disku" || ok "fotka verze (i náhled) smazaná"
check "smazat natrvalo podruhé → 404" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/kos/$SVICKOVA")" 404

echo "== Kopie: originál v Koši, kopie v Koši"
check "A odstraní guláš (originál kopie B)" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$GULAS")" 200
check "B: kopie dál funguje" "$(req "${B[@]}" "$BASE_URL/api/recipes/$COPY_G")" 200
jqok "B: kopie neodkazuje na originál v Koši" '.copied_from.id==null'
check "A obnoví guláš" "$(req -X POST "${A[@]}" "$BASE_URL/api/kos/$GULAS")" 200
check "B: náhodný (koskopie) losuje kopii" "$(req "${B[@]}" "$BASE_URL/api/recipes/random?tag=koskopie")" 200
jqok "B: losuje se kopie, ne originál" ".recipe.id==$COPY_G"
check "B odstraní svou kopii" "$(req -X DELETE "${B[@]}" "$BASE_URL/api/recipes/$COPY_G")" 200
check "B: detail originálu" "$(req "${B[@]}" "$BASE_URL/api/recipes/$GULAS")" 200
jqok "B: my_copy_id null (kopie v Koši se nepočítá)" '.my_copy_id==null'
check "B: náhodný (koskopie) po odstranění kopie" "$(req "${B[@]}" "$BASE_URL/api/recipes/random?tag=koskopie")" 200
jqok "B: losuje se zase originál" ".recipe.id==$GULAS"

echo "== Úklid po 30 dnech"
check "A odstraní guláš" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$GULAS")" 200
check "A odstraní bramboráky" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$BRAMBORAK")" 200
check "A odstraní kuře" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$KURE")" 200
SQL "UPDATE recipes SET deleted_at = now() - interval '31 days' WHERE id IN ($GULAS, $KURE)" >/dev/null
SQL "UPDATE recipes SET deleted_at = now() - interval '29 days' WHERE id = $BRAMBORAK" >/dev/null
PK_G=$(PKEY gulas); PK_K=$(PKEY kure)
check "A: GET /api/kos (spustí úklid)" "$(req "${A[@]}" "$BASE_URL/api/kos")" 200
jqok "Koš: bramboráky (zbývá 1 den), guláš a kuře pryč" "([.items[].id] | index($GULAS)==null and index($KURE)==null) and ([.items[]|select(.id==$BRAMBORAK)][0].days_left==1)"
check "DB: guláš a kuře smazané natrvalo" "$(SQL "SELECT count(*)::int AS n FROM recipes WHERE id IN ($GULAS, $KURE)" | jq -r '.[0].n')" 0
exists "$PK_G" && bad "fotka guláše zůstala" || ok "fotka guláše smazaná"
exists "$PK_K" && bad "fotka kuřete zůstala" || ok "fotka kuřete smazaná"
SQL "UPDATE recipes SET deleted_at = now() - interval '31 days' WHERE id = $BRAMBORAK" >/dev/null
check "A odstraní česnečku (úklid i při odstranění)" "$(req -X DELETE "${A[@]}" "$BASE_URL/api/recipes/$CESNECKA")" 200
check "DB: bramboráky smazané úklidem při odstranění" "$(SQL "SELECT count(*)::int AS n FROM recipes WHERE id = $BRAMBORAK" | jq -r '.[0].n')" 0
check "DB: česnečka v Koši zůstala" "$(SQL "SELECT count(*)::int AS n FROM recipes WHERE id = $CESNECKA AND deleted_at IS NOT NULL" | jq -r '.[0].n')" 1

echo "== Správce"
SQL "UPDATE \"user\" SET is_admin = true WHERE id = '$ID_C'" >/dev/null
check "admin C: GET /api/kos" "$(req "${C[@]}" "$BASE_URL/api/kos")" 200
jqok "admin vidí cizí česnečku" "[.items[].id] | index($CESNECKA) != null"
check "admin C obnoví česnečku" "$(req -X POST "${C[@]}" "$BASE_URL/api/kos/$CESNECKA")" 200
check "admin C odstraní cizí soukromý recept B" "$(req -X DELETE "${C[@]}" "$BASE_URL/api/recipes/$PRIV_B")" 200
check "B: svůj recept vidí v Koši" "$(req "${B[@]}" "$BASE_URL/api/kos")" 200
jqok "B: Koš obsahuje soukromý recept" "[.items[].id] | index($PRIV_B) != null"
SQL "UPDATE \"user\" SET is_admin = false WHERE id = '$ID_C'" >/dev/null

echo
echo "Koš: $PASS ok, $FAIL chyb"
[[ $FAIL -eq 0 ]]
