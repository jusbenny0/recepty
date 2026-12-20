#!/usr/bin/env bash
# Receptář: denní záloha DB a fotek (D3, docs/PRODUKCE.md kap. 7). Na Hermesovi /usr/local/sbin/recepty-zaloha,
# spouští recepty-zaloha.timer (04:30). Ruční běh: sudo systemctl start recepty-zaloha.service (log v journalctl).
#
#   1. pg_dump -Fc → db/denni/recepty-<datum>.dump, kontrola pg_restore --list (počet TABLE DATA ≥ MIN_TABULEK),
#      vedle něj .pocty (počet receptů a účtů v okamžiku zálohy, porovnává s nimi test obnovy)
#   2. fotky data/uploads → fotky/denni/<datum>/ přes rsync --link-dest (neměnné soubory = hardlinky, místo jen za nové),
#      kontrola počtu souborů
#   3. první záloha v týdnu (ISO) → tydenni/, v měsíci → mesicni/ (hardlinky)
#   4. rotace podle data v názvu: DENNI/TYDENNI/MESICNI (7/4/6); maže jen vlastní položky (recepty-RRRR-MM-DD.*, RRRR-MM-DD/)
#   5. dumpy z nasadit.sh (recepty-*-pred-*.dump) starší než NASAZENI_DNY, nejnovější zůstává vždy
# Zálohy zůstávají jen lokálně na Hermesovi (Adam 20. 12., O5): žádná kopie na media: ani do cloudu.
# Jakákoli chyba = konec s nenulovým kódem (→ OnFailure → recepty-upozorneni@ → ntfy, je-li nastaven).
# Nastavení: /etc/recepty-zaloha.env (šablona deploy/hermes/recepty-zaloha.env.example), jiná cesta přes RECEPTY_ZALOHA_ENV.
set -euo pipefail
umask 077

ENV_SOUBOR=${RECEPTY_ZALOHA_ENV:-/etc/recepty-zaloha.env}
if [[ -r $ENV_SOUBOR ]]; then
  set -a; . "$ENV_SOUBOR"; set +a
fi

APP=${APP:-/srv/projects/claude/vlastni/recepty}
ZALOHA_CIL=${ZALOHA_CIL:-/srv/backups/recepty}
MIN_TABULEK=${MIN_TABULEK:-10}
DENNI=${DENNI:-7}; TYDENNI=${TYDENNI:-4}; MESICNI=${MESICNI:-6}
ZAMEK=${ZAMEK:-/run/lock/recepty-zaloha.lock}
NASAZENI_DUMPY=${NASAZENI_DUMPY:-/srv/projects/claude/vlastni/recepty-zalohy}
NASAZENI_DNY=${NASAZENI_DNY:-30}
DNES=${ZALOHA_DATUM:-$(date +%F)}   # ZALOHA_DATUM jen pro testy

# journald: <3> = chyba (SyslogLevelPrefix), mimo systemd bez prefixu
# prefix jen když stderr opravdu vede do journald (JOURNAL_STREAM = zařízení:inode jeho proudu)
P_ERR=''
[[ -n ${JOURNAL_STREAM:-} && $(readlink /proc/$$/fd/2 2>/dev/null) == "socket:[${JOURNAL_STREAM#*:}]" ]] && P_ERR='<3>'
log()   { printf '%s\n' "$*"; }
chyba() { printf '%sCHYBA: %s\n' "$P_ERR" "$*" >&2; exit 1; }
trap 'printf "%sCHYBA: příkaz na řádku %s selhal\n" "$P_ERR" "$LINENO" >&2' ERR

[[ $DNES =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || chyba "neplatné datum $DNES"
for n in MIN_TABULEK DENNI TYDENNI MESICNI NASAZENI_DNY; do
  [[ ${!n} =~ ^[0-9]+$ && ${!n} -ge 1 ]] || chyba "$n musí být kladné celé číslo"
done

exec 9>"$ZAMEK" || chyba "nelze otevřít zámek $ZAMEK"
flock -n 9 || chyba "jiná záloha nebo test obnovy právě běží (zámek $ZAMEK)"

# DATABASE_URL: z env souboru, jinak z .env aplikace (stejně jako nasadit.sh). Hodnota se nikdy nevypisuje.
if [[ -z ${DATABASE_URL:-} ]]; then
  [[ -r $APP/.env ]] || chyba "chybí DATABASE_URL a $APP/.env"
  DATABASE_URL=$(sed -n 's/^DATABASE_URL=//p' "$APP/.env" | tail -1)
  DATABASE_URL=${DATABASE_URL%\"}; DATABASE_URL=${DATABASE_URL#\"}
  DATABASE_URL=${DATABASE_URL%\'}; DATABASE_URL=${DATABASE_URL#\'}
fi
[[ -n $DATABASE_URL ]] || chyba "DATABASE_URL je prázdná"
FOTKY_ZDROJ=$APP/data/uploads
[[ -d $FOTKY_ZDROJ ]] || chyba "chybí $FOTKY_ZDROJ"

DB=$ZALOHA_CIL/db; FO=$ZALOHA_CIL/fotky
mkdir -p "$DB"/{denni,tydenni,mesicni} "$FO"/{denni,tydenni,mesicni}
# zbytky po přerušeném běhu; při chybě se rozpracované .part uklidí hned
uklid_part() { find "$DB" "$FO" -mindepth 2 -maxdepth 2 -name '*.part' -exec rm -rf -- {} + 2>/dev/null || true; }
uklid_part
trap uklid_part EXIT

log "Záloha Receptáře $DNES → $ZALOHA_CIL"

# ---- 1. DB -------------------------------------------------------------------------------------------
DUMP=$DB/denni/recepty-$DNES.dump
POCTY=$DB/denni/recepty-$DNES.pocty
pg_dump -Fc --no-password "$DATABASE_URL" > "$DUMP.part" || chyba "pg_dump selhal"
[[ -s $DUMP.part ]] || chyba "dump je prázdný"
TAB=$(pg_restore --list < "$DUMP.part" | grep -c ' TABLE DATA ' || true)
[[ $TAB -ge $MIN_TABULEK ]] || chyba "dump má jen $TAB tabulek s daty (minimum $MIN_TABULEK)"
psql --no-password -X -A -t -v ON_ERROR_STOP=1 "$DATABASE_URL" \
  -c "select 'recepty=' || count(*) from recipes" -c "select 'uzivatele=' || count(*) from \"user\"" > "$POCTY.part" \
  || chyba "počty z DB se nepodařilo zjistit"
grep -qE '^recepty=[0-9]+$' "$POCTY.part" && grep -qE '^uzivatele=[0-9]+$' "$POCTY.part" || chyba "počty z DB mají špatný tvar"
log "DB: $(stat -c %s "$DUMP.part") B, tabulek s daty $TAB, $(tr '\n' ' ' < "$POCTY.part")"

# ---- 2. Fotky ----------------------------------------------------------------------------------------
posledni_adresar() { # nejnovější hotová složka RRRR-MM-DD v $1 (může být i dnešní při opakovaném běhu)
  find "$1" -mindepth 1 -maxdepth 1 -type d -regextype posix-extended -regex '.*/[0-9]{4}-[0-9]{2}-[0-9]{2}' -printf '%f\n' \
    | sort | tail -1
}
PRED=$(posledni_adresar "$FO/denni")
CIL_FOTKY=$FO/denni/$DNES
LINK=()
[[ -n $PRED ]] && LINK=(--link-dest="$FO/denni/$PRED/")
rsync -a --delete "${LINK[@]}" "$FOTKY_ZDROJ/" "$CIL_FOTKY.part/" || chyba "rsync fotek selhal"
N_ZDROJ=$(find "$FOTKY_ZDROJ" -type f | wc -l)
N_CIL=$(find "$CIL_FOTKY.part" -type f | wc -l)
[[ $N_ZDROJ -eq $N_CIL ]] || chyba "fotky: ve zdroji $N_ZDROJ souborů, v kopii $N_CIL"
# dump i fotky se zveřejní až spolu, aby v denni nezůstal dump bez fotek
rm -rf -- "$CIL_FOTKY"; mv "$CIL_FOTKY.part" "$CIL_FOTKY"
mv -f "$DUMP.part" "$DUMP"; mv -f "$POCTY.part" "$POCTY"
log "Fotky: $N_CIL souborů, $(du -sm "$CIL_FOTKY" | cut -f1) MB (hardlinky z ${PRED:-žádné předchozí})"

# ---- 3. Týdenní a měsíční ----------------------------------------------------------------------------
ma_obdobi() { # ma_obdobi <složka db/…> <formát date> → 0, když už existuje záloha ze stejného týdne/měsíce
  local f d klic; klic=$(date -d "$DNES" "+$2")
  for f in "$1"/recepty-*.dump; do
    [[ -e $f ]] || continue
    d=${f##*/recepty-}; d=${d%.dump}
    [[ $d == "$DNES" ]] && continue
    [[ $(date -d "$d" "+$2" 2>/dev/null) == "$klic" ]] && return 0
  done
  return 1
}
povys() { # povys <tydenni|mesicni>
  ln -f "$DUMP" "$DB/$1/recepty-$DNES.dump"
  ln -f "$POCTY" "$DB/$1/recepty-$DNES.pocty"
  rm -rf -- "$FO/$1/$DNES.part"
  cp -al "$CIL_FOTKY" "$FO/$1/$DNES.part"
  rm -rf -- "$FO/$1/$DNES"; mv "$FO/$1/$DNES.part" "$FO/$1/$DNES"
  log "Povýšeno do $1"
}
if [[ -e $DB/tydenni/recepty-$DNES.dump ]] || ! ma_obdobi "$DB/tydenni" '%G-%V'; then povys tydenni; fi
if [[ -e $DB/mesicni/recepty-$DNES.dump ]] || ! ma_obdobi "$DB/mesicni" '%Y-%m'; then povys mesicni; fi

# ---- 4. Rotace ---------------------------------------------------------------------------------------
# Řadí podle data v názvu, mtime nehraje roli (rsync -a přenáší mtime zdroje).
ROTACE='
set -euo pipefail
koren=$1; shift
for par in "$@"; do
  trida=${par%%=*}; drz=${par#*=}
  for d in $({ ls -1 "$koren/db/$trida" 2>/dev/null || true; } | { grep -E "^recepty-[0-9]{4}-[0-9]{2}-[0-9]{2}\.dump$" || true; } | sort -r | tail -n +$((drz + 1))); do
    rm -f -- "$koren/db/$trida/$d" "$koren/db/$trida/${d%.dump}.pocty"; echo "smazáno db/$trida/$d"
  done
  for d in $({ ls -1 "$koren/fotky/$trida" 2>/dev/null || true; } | { grep -E "^[0-9]{4}-[0-9]{2}-[0-9]{2}$" || true; } | sort -r | tail -n +$((drz + 1))); do
    rm -rf -- "${koren:?}/fotky/$trida/$d"; echo "smazáno fotky/$trida/$d"
  done
done
'
bash -c "$ROTACE" rotace "$ZALOHA_CIL" "denni=$DENNI" "tydenni=$TYDENNI" "mesicni=$MESICNI" || chyba "rotace selhala"
log "Drží se: db denni $(ls "$DB/denni" | grep -c '\.dump$'), tydenni $(ls "$DB/tydenni" | grep -c '\.dump$'), mesicni $(ls "$DB/mesicni" | grep -c '\.dump$'); celkem $(du -sm "$ZALOHA_CIL" | cut -f1) MB"

# ---- 5. Dumpy z nasadit.sh ---------------------------------------------------------------------------
if [[ -d $NASAZENI_DUMPY ]]; then
  NEJNOVEJSI=$(find "$NASAZENI_DUMPY" -maxdepth 1 -type f -name 'recepty-*-pred-*.dump' -printf '%T@ %p\n' | sort -n | tail -1 | cut -d' ' -f2-)
  while IFS= read -r -d '' f; do
    [[ $f == "$NEJNOVEJSI" ]] && continue
    rm -f -- "$f"; log "Smazán starý dump z nasazení: ${f##*/}"
  done < <(find "$NASAZENI_DUMPY" -maxdepth 1 -type f -name 'recepty-*-pred-*.dump' -mtime +"$NASAZENI_DNY" -print0)
fi

log "Hotovo: záloha $DNES v pořádku (jen lokálně na Hermesovi, kopie mimo stroj se nedělá: rozhodnutí O5)"
