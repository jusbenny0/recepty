#!/usr/bin/env bash
# Receptář: týdenní test obnovy (recepty-test-obnovy.timer, neděle 05:15). Na Hermesovi /usr/local/sbin/recepty-test-obnovy.
# Obnoví nejnovější denní dump do dočasné DB recepty_test_obnovy (stejný server), porovná:
#   - počty receptů a účtů přesně s .pocty uloženými při záloze,
#   - s živou DB s tolerancí TOLERANCE (živá se od zálohy mohla změnit),
#   - POCET_FOTEK náhodných photo_key z obnovené DB musí existovat v nejnovější kopii fotek (náhled thumb/ se nekontroluje, app ho umí dopočítat),
# a dočasnou DB smaže (i při chybě, trap). Na živé DB jen čte (SELECT count).
set -euo pipefail
umask 077

ENV_SOUBOR=${RECEPTY_ZALOHA_ENV:-/etc/recepty-zaloha.env}
if [[ -r $ENV_SOUBOR ]]; then
  set -a; . "$ENV_SOUBOR"; set +a
fi
APP=${APP:-/srv/projects/claude/vlastni/recepty}
ZALOHA_CIL=${ZALOHA_CIL:-/srv/backups/recepty}
ZAMEK=${ZAMEK:-/run/lock/recepty-zaloha.lock}
TOLERANCE=${TOLERANCE:-5}
POCET_FOTEK=${POCET_FOTEK:-5}
readonly TEST_DB=recepty_test_obnovy   # natvrdo, nikdy z proměnné

# prefix jen když stderr opravdu vede do journald (JOURNAL_STREAM = zařízení:inode jeho proudu)
P_ERR=''
[[ -n ${JOURNAL_STREAM:-} && $(readlink /proc/$$/fd/2 2>/dev/null) == "socket:[${JOURNAL_STREAM#*:}]" ]] && P_ERR='<3>'
log()   { printf '%s\n' "$*"; }
chyba() { printf '%sCHYBA: %s\n' "$P_ERR" "$*" >&2; exit 1; }
trap 'printf "%sCHYBA: příkaz na řádku %s selhal\n" "$P_ERR" "$LINENO" >&2' ERR

# Stejný zámek jako záloha: test nečte rozepsanou zálohu. Počká nejvýš 30 min.
exec 9>"$ZAMEK" || chyba "nelze otevřít zámek $ZAMEK"
flock -w 1800 9 || chyba "záloha běží déle než 30 min (zámek $ZAMEK)"

if [[ -z ${DATABASE_URL:-} ]]; then
  [[ -r $APP/.env ]] || chyba "chybí DATABASE_URL a $APP/.env"
  DATABASE_URL=$(sed -n 's/^DATABASE_URL=//p' "$APP/.env" | tail -1)
  DATABASE_URL=${DATABASE_URL%\"}; DATABASE_URL=${DATABASE_URL#\"}
  DATABASE_URL=${DATABASE_URL%\'}; DATABASE_URL=${DATABASE_URL#\'}
fi
# postgresql://uzivatel:heslo@host:port/jmeno?parametry → vyměnit jen jméno DB
[[ $DATABASE_URL =~ ^(postgres(ql)?://[^/]+/)([A-Za-z0-9_]+)(\?.*)?$ ]] || chyba "DATABASE_URL nemá očekávaný tvar postgresql://…/jmeno"
ZIVA_DB=${BASH_REMATCH[3]}
TEST_URL=${BASH_REMATCH[1]}$TEST_DB${BASH_REMATCH[4]}
[[ $ZIVA_DB != "$TEST_DB" ]] || chyba "živá DB se jmenuje stejně jako testovací, končím"

DUMP=$(find "$ZALOHA_CIL/db/denni" -maxdepth 1 -type f -regextype posix-extended -regex '.*/recepty-[0-9]{4}-[0-9]{2}-[0-9]{2}\.dump' -printf '%f\n' | sort | tail -1)
[[ -n $DUMP ]] || chyba "v $ZALOHA_CIL/db/denni není žádný dump"
DATUM=${DUMP#recepty-}; DATUM=${DATUM%.dump}
POCTY=$ZALOHA_CIL/db/denni/recepty-$DATUM.pocty
FOTKY=$ZALOHA_CIL/fotky/denni/$DATUM
[[ -r $POCTY ]] || chyba "chybí $POCTY"
[[ -d $FOTKY ]] || chyba "chybí kopie fotek $FOTKY"
STARI=$(( ( $(date +%s) - $(date -d "$DATUM" +%s) ) / 86400 ))
log "Test obnovy zálohy $DATUM (stará $STARI dní) do DB $TEST_DB"
[[ $STARI -le 2 ]] || chyba "nejnovější záloha je stará $STARI dní, denní záloha neběží"

uklid() { dropdb --no-password --if-exists --maintenance-db="$DATABASE_URL" "$TEST_DB" 2>/dev/null || true; }
uklid
trap 'uklid' EXIT
createdb --no-password --maintenance-db="$DATABASE_URL" "$TEST_DB" || chyba "createdb $TEST_DB selhal"
pg_restore --no-password --no-owner --no-acl --exit-on-error -d "$TEST_URL" < "$ZALOHA_CIL/db/denni/$DUMP" \
  || chyba "pg_restore selhal"

pocet() { psql --no-password -X -A -t -v ON_ERROR_STOP=1 "$1" -c "$2"; }
R_OBN=$(pocet "$TEST_URL" 'select count(*) from recipes')
U_OBN=$(pocet "$TEST_URL" 'select count(*) from "user"')
R_ZAL=$(sed -n 's/^recepty=//p' "$POCTY"); U_ZAL=$(sed -n 's/^uzivatele=//p' "$POCTY")
R_ZIVE=$(pocet "$DATABASE_URL" 'select count(*) from recipes')
U_ZIVE=$(pocet "$DATABASE_URL" 'select count(*) from "user"')
log "recepty: obnoveno $R_OBN, při záloze $R_ZAL, živá DB $R_ZIVE"
log "účty:    obnoveno $U_OBN, při záloze $U_ZAL, živá DB $U_ZIVE"
[[ $R_OBN -gt 0 && $U_OBN -gt 0 ]] || chyba "obnovená DB je prázdná"
[[ $R_OBN == "$R_ZAL" && $U_OBN == "$U_ZAL" ]] || chyba "obnovené počty nesedí s počty při záloze"
ROZDIL_R=$(( R_ZIVE > R_OBN ? R_ZIVE - R_OBN : R_OBN - R_ZIVE ))
ROZDIL_U=$(( U_ZIVE > U_OBN ? U_ZIVE - U_OBN : U_OBN - U_ZIVE ))
[[ $ROZDIL_R -le $TOLERANCE && $ROZDIL_U -le $TOLERANCE ]] || chyba "rozdíl proti živé DB je větší než $TOLERANCE (recepty $ROZDIL_R, účty $ROZDIL_U)"

CHYBI=0; N=0
while IFS= read -r KLIC; do
  [[ -n $KLIC ]] || continue
  N=$((N + 1))
  if [[ $KLIC == */* || ! -s $FOTKY/$KLIC ]]; then
    CHYBI=$((CHYBI + 1)); printf '%sCHYBA: fotka %s v kopii chybí\n' "$P_ERR" "$KLIC" >&2
  fi
done < <(pocet "$TEST_URL" "select photo_key from recipes where photo_key <> '' order by random() limit $((POCET_FOTEK))")
log "fotky: ověřeno $N náhodných, chybí $CHYBI"
[[ $CHYBI -eq 0 ]] || chyba "v kopii fotek chybí $CHYBI z $N"

log "Hotovo: obnova zálohy $DATUM v pořádku, DB $TEST_DB se smaže"
