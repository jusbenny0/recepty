#!/usr/bin/env bash
# Receptář: kontrola dostupnosti každých 5 min (recepty-kontrola.timer). Na Hermesovi /usr/local/sbin/recepty-kontrola.
# GET http://127.0.0.1:3010/api/health → 200 = v pořádku. Starý build bez endpointu (401/404) se bere jako v pořádku,
# když /login vrací 200. Při PRAH (2) chybách po sobě jedno upozornění, při zotavení druhé; mezitím ticho.
# Výpadek sám skript neshodí (exit 0), aby systemd neoznačoval jednotku každých 5 min jako failed.
# Stav (počet chyb po sobě) v $STAV_DIR, výchozí /run/recepty-kontrola (RuntimeDirectoryPreserve=yes).
# Lokální kontrola nepozná výpadek Cloudflare Tunnelu, na to je UptimeRobot (docs/PRODUKCE.md kap. 8).
set -euo pipefail

ENV_SOUBOR=${RECEPTY_ZALOHA_ENV:-/etc/recepty-zaloha.env}
if [[ -r $ENV_SOUBOR ]]; then
  set -a; . "$ENV_SOUBOR"; set +a
fi
ZAKLAD=${KONTROLA_URL:-http://127.0.0.1:3010}
STAV_DIR=${STAV_DIR:-${RUNTIME_DIRECTORY:-/run/recepty-kontrola}}
PRAH=${KONTROLA_PRAH:-2}
UPOZORNENI=${UPOZORNENI:-/usr/local/sbin/recepty-upozorneni}

http() { curl -s -o /dev/null -m 10 -w '%{http_code}' "$ZAKLAD$1" || true; }

mkdir -p "$STAV_DIR"
STAV=$STAV_DIR/chyby-po-sobe
N=0
[[ -r $STAV ]] && N=$(cat "$STAV")
[[ $N =~ ^[0-9]+$ ]] || N=0

KOD=$(http /api/health)
case "$KOD" in
  200) OK=1; POPIS="/api/health 200" ;;
  401|404)
    L=$(http /login)
    if [[ $L == 200 ]]; then OK=1; POPIS="/api/health $KOD (build bez endpointu), /login 200"; else OK=0; POPIS="/api/health $KOD, /login $L"; fi ;;
  *) OK=0; POPIS="/api/health ${KOD:-000}" ;;
esac

if [[ $OK == 1 ]]; then
  if [[ $N -ge $PRAH ]]; then
    echo "Zase v pořádku po $N chybách: $POPIS"
    "$UPOZORNENI" zprava "Receptář zase běží" "Po $N neúspěšných kontrolách odpovídá ($POPIS)." || true
  fi
  echo 0 > "$STAV"
  exit 0
fi

N=$((N + 1))
echo "$N" > "$STAV"
echo "Kontrola selhala ($N. po sobě): $POPIS"
if [[ $N -eq $PRAH ]]; then
  "$UPOZORNENI" zprava "Receptář neodpovídá" "$N kontroly po sobě selhaly na $(hostname): $POPIS. Ověř: systemctl status recepty; journalctl -u recepty -n 50" || true
fi
exit 0
