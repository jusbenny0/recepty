#!/usr/bin/env bash
# Receptář: upozornění přes ntfy (volitelné). Na Hermesovi /usr/local/sbin/recepty-upozorneni.
#   recepty-upozorneni jednotka <jméno.service>   # z recepty-upozorneni@.service (OnFailure), přiloží konec logu jednotky
#   recepty-upozorneni zprava "<titulek>" "<text>"  # z recepty-kontrola
# Bez NTFY_URL a NTFY_TOPIC v /etc/recepty-zaloha.env jen zapíše do logu a skončí 0.
# Téma a token se nikdy nevypisují (téma je u veřejného ntfy.sh fakticky heslo).
set -euo pipefail

ENV_SOUBOR=${RECEPTY_ZALOHA_ENV:-/etc/recepty-zaloha.env}
if [[ -r $ENV_SOUBOR ]]; then
  set -a; . "$ENV_SOUBOR"; set +a
fi
NTFY_URL=${NTFY_URL:-}; NTFY_TOPIC=${NTFY_TOPIC:-}; NTFY_TOKEN=${NTFY_TOKEN:-}

case "${1:-}" in
  jednotka)
    JEDNOTKA=${2:?chybí jméno jednotky}
    TITULEK="Receptář: selhalo $JEDNOTKA"
    LOG=$(journalctl -u "$JEDNOTKA" -n 8 --no-pager -o cat 2>/dev/null | cut -c1-300 || true)
    TEXT="Na $(hostname) selhala jednotka $JEDNOTKA ($(date '+%F %T')).
${LOG:-(log nedostupný)}
Podrobnosti: journalctl -u $JEDNOTKA" ;;
  zprava)
    TITULEK=${2:?chybí titulek}; TEXT=${3:?chybí text} ;;
  *) echo "Použití: $0 jednotka <jednotka> | zprava <titulek> <text>" >&2; exit 2 ;;
esac

echo "Upozornění: $TITULEK"
if [[ -z $NTFY_URL || -z $NTFY_TOPIC ]]; then
  echo "ntfy není nastaveno (NTFY_URL/NTFY_TOPIC), upozornění jen v logu"
  exit 0
fi

json() { # minimální escapování pro JSON řetězec (na Hermesovi není jq)
  local s=$1
  s=${s//\\/\\\\}; s=${s//\"/\\\"}; s=${s//$'\n'/\\n}; s=${s//$'\r'/}; s=${s//$'\t'/ }
  s=$(printf '%s' "$s" | tr -d '\000-\010\013\014\016-\037')
  printf '"%s"' "$s"
}
# Publikace JSONem na kořen serveru: UTF-8 v titulku bez problémů s hlavičkami.
TELO="{\"topic\":$(json "$NTFY_TOPIC"),\"title\":$(json "$TITULEK"),\"message\":$(json "$TEXT"),\"priority\":4,\"tags\":[\"warning\"]}"
HLAVICKY=(-H "Content-Type: application/json")
if [[ -n $NTFY_TOKEN ]]; then
  # token přes soubor deskriptoru, ne v argumentech příkazu (nebyl by vidět v ps)
  exec 8< <(printf 'Authorization: Bearer %s\n' "$NTFY_TOKEN")
  HLAVICKY+=(-H @/dev/fd/8)
fi
if curl -fsS -m 15 -o /dev/null "${HLAVICKY[@]}" --data-binary @- "${NTFY_URL%/}/" <<<"$TELO"; then
  echo "ntfy: odesláno"
else
  echo "CHYBA: ntfy se nepodařilo odeslat" >&2
  exit 1
fi
