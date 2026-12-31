#!/usr/bin/env bash
# Nasazení Receptáře na Hermesovi jedním příkazem (spouštět jako root v adresáři aplikace):
#   bash scripts/nasadit.sh --suchy   # jen kontroly, nic nemění
#   bash scripts/nasadit.sh           # nasadit origin/master
#
# Po startu: /login 200, /api/recipes 401 a (má-li nový kód src/app/api/health/route.ts) /api/health 200.
# Pořadí: kontroly → záloha DB → ff-merge origin/master → npm install → migrate-appka (jen aditivní)
#   → build do .next-new (provoz běží dál) → chown → stop, výměna .next, start → kontroly.
# Cokoli selže před výměnou: konec, běžící verze zůstává. Selže kontrola po startu: návrat
# na předchozí build (.next-old). Databázi skript nikdy neobnovuje sám – záloha je vypsaná.
# Úklid záloh (jen po úspěšném nasazení): smaže dumpy recepty-*-pred-*.dump starší 30 dní, vždy ale
# ponechá 10 nejnovějších. Jiné soubory v $ZALOHY (noční zálohy D3, ruční dumpy) nechává být.
set -euo pipefail

APP=${APP:-/srv/projects/claude/vlastni/recepty}
ZALOHY=${ZALOHY:-/srv/projects/claude/vlastni/recepty-zalohy}
SLUZBA=recepty.service
UZIVATEL=recepty
PORT=3010
SUCHY=0
[ "${1:-}" = "--suchy" ] && SUCHY=1

krok() { printf '\n== %s\n' "$*"; }
chyba() { printf 'CHYBA: %s\n' "$*" >&2; exit 1; }
# Vypíše (a s argumentem 1 smaže) dumpy z nasazení starší 30 dní mimo 10 nejnovějších.
uklid_zaloh() {
  local smazat=${1:-0} i=0 f n=0
  while IFS= read -r f; do
    i=$((i+1)); [ $i -le 10 ] && continue
    [ -n "$(find "$f" -maxdepth 0 -mmin +$((30*24*60)))" ] || continue
    n=$((n+1))
    if [ "$smazat" = 1 ]; then rm -f -- "$f" && echo "smazáno: $f"; else echo "ke smazání: $f"; fi
  done < <(ls -1t "$ZALOHY"/recepty-*-pred-*.dump 2>/dev/null || true)
  echo "úklid záloh z nasazení: $n souborů ($([ "$smazat" = 1 ] && echo smazáno || echo jen výpis)), ponecháno 10 nejnovějších a posledních 30 dní"
}
# Starší build nezná tabulku recipe_photos: další fotky receptů by při mazání považoval za nepoužité.
varovani_navratu() {
  printf '\n!!! POZOR – BĚŽÍ STARŠÍ BUILD !!!\n'
  printf 'NEMAZAT ÚČTY a NEVYSYPÁVAT KOŠ (ani „Smazat natrvalo“), dokud znovu neběží nová verze.\n'
  printf 'Starý kód nezná další fotky receptů: smazání účtu by smazalo i ty, které mají zůstat. Platí i po ručním návratu.\n'
  printf 'Otevření Koše samo maže recepty starší 30 dnů a soubory jejich dalších fotek pak zůstanou na disku.\n\n'
}
http() { curl -s -o /dev/null -m 10 -w '%{http_code}' "http://127.0.0.1:$PORT$1" || echo 000; }

cd "$APP"
[ "$(id -u)" = 0 ] || chyba "spusť jako root (kvůli chown a systemctl)"

krok "1. Kontroly"
git fetch -q origin
STARY=$(git rev-parse --short HEAD)
NOVY=$(git rev-parse --short origin/master)
echo "teď: $STARY  →  origin/master: $NOVY"
git merge-base --is-ancestor HEAD origin/master || chyba "origin/master není fast-forward z HEAD"
if git status --porcelain --untracked-files=no | grep -q .; then
  git status --short --untracked-files=no
  chyba "sledované soubory jsou změněné na serveru – nejdřív vyřešit"
fi
[ -r .env ] || chyba ".env chybí"
id "$UZIVATEL" >/dev/null || chyba "uživatel $UZIVATEL neexistuje"
systemctl is-active --quiet "$SLUZBA" && echo "služba běží" || echo "POZOR: služba neběží"
echo "/login teď: $(http /login), /api/health teď: $(http /api/health) (starý build bez endpointu vrací 401, nevadí)"
VOLNO=$(df -Pm "$APP" | awk 'NR==2{print $4}')
echo "volné místo: ${VOLNO} MB"
[ "$VOLNO" -gt 1500 ] || chyba "málo místa na disku pro build (<1500 MB)"
echo "commity k nasazení:"
git log --oneline -30 HEAD..origin/master
git diff --stat HEAD origin/master -- package.json package-lock.json src/db src/scripts/migrate-appka.ts | tail -5

if [ $SUCHY = 1 ]; then
  uklid_zaloh 0
  krok "Suchý běh: nic se nezměnilo. Bez --suchy proběhne záloha, merge, install, migrace, build a restart."
  exit 0
fi

krok "2. Záloha DB"
set -a; . ./.env; set +a
mkdir -p "$ZALOHY"
Z="$ZALOHY/recepty-$(date +%F-%H%M)-pred-$NOVY.dump"
pg_dump -Fc "$DATABASE_URL" -f "$Z"
TAB=$(pg_restore --list "$Z" | grep -c "TABLE DATA")
ls -l "$Z"; echo "tabulek s daty: $TAB"
[ "$TAB" -ge 10 ] || chyba "záloha vypadá neúplně"

krok "3. Kód $STARY → $NOVY"
git merge --ff-only -q origin/master
git log --oneline -1

krok "4. npm install"
npm install --no-audit --no-fund > /tmp/recepty-npm.log 2>&1 || { tail -15 /tmp/recepty-npm.log; chyba "npm install selhal (běží stará verze, kód je už $NOVY – vrátit: git reset --hard $STARY)"; }

krok "5. Migrace (aditivní)"
node --env-file=.env --import tsx src/scripts/migrate-appka.ts 2>&1 | tail -3

krok "6. Build do .next-new (provoz běží dál)"
# Typy předchozího buildu odkazují i na zrušené stránky a shodily by kontrolu typů; běžící verze je nepotřebuje.
rm -rf .next-new .next/types
NEXT_DIST_DIR=.next-new npm run build > /tmp/recepty-build.log 2>&1 || { tail -25 /tmp/recepty-build.log; chyba "build selhal, nic se nerestartovalo"; }
grep -E "Compiled successfully" /tmp/recepty-build.log || true

krok "7. Výměna a restart"
systemctl stop "$SLUZBA"
rm -rf .next-old
[ -d .next ] && mv .next .next-old
mv .next-new .next
mkdir -p .next/cache
chown -R "$UZIVATEL" .next/cache data/uploads
systemctl start "$SLUZBA"

krok "8. Kontroly po startu"
OK=0
for _ in $(seq 1 30); do [ "$(http /login)" = 200 ] && { OK=1; break; }; sleep 1; done
[ $OK = 1 ] && [ "$(http /api/recipes)" = 401 ] || OK=0
# /api/health (D3) jen když ho nový kód má; starší build ho nemá a vrací 401, to není chyba.
ZDRAVI="bez /api/health v tomhle buildu"
if [ $OK = 1 ] && [ -f src/app/api/health/route.ts ]; then
  OK=0
  for _ in $(seq 1 10); do [ "$(http /api/health)" = 200 ] && { OK=1; break; }; sleep 1; done
  ZDRAVI="/api/health $(http /api/health)"
fi
if [ $OK = 1 ]; then
  echo "/login 200, /api/recipes 401, $ZDRAVI"
  CHYBY=$(journalctl -u "$SLUZBA" --since "-2 min" --no-pager | grep -ciE "error|exception" || true)
  echo "chyb v logu za 2 min: $CHYBY"
  [ "$CHYBY" = 0 ] || journalctl -u "$SLUZBA" --since "-2 min" --no-pager | grep -iE "error|exception" | head -5
  rm -rf .next-old
  uklid_zaloh 1
  krok "Hotovo: $STARY → $NOVY, záloha $Z"
  exit 0
fi

echo "CHYBA: /login $(http /login), /api/recipes $(http /api/recipes), /api/health $(http /api/health) – návrat na předchozí build"
systemctl stop "$SLUZBA"
rm -rf .next
[ -d .next-old ] && mv .next-old .next
systemctl start "$SLUZBA"; sleep 5
echo "po návratu /login: $(http /login). Kód je na $NOVY (build $STARY); databáze: migrace jsou aditivní, záloha $Z"
varovani_navratu
journalctl -u "$SLUZBA" -n 30 --no-pager
exit 1
