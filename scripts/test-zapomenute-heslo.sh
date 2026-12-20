#!/usr/bin/env bash
# „Zapomněla jste heslo?“ proti `next dev` ($TEST_PORT, výchozí 3011) a testovací DB.
#   scripts/test-server.sh start && scripts/test-zapomenute-heslo.sh
# Žádost pro existující i neexistující jméno vrací totéž, sloupec se nastaví, mladší žádost ho nepřepíše,
# reset dočasným heslem ho vynuluje a vynutí změnu hesla. Limit podle IP: náhodná CF-Connecting-IP na běh
# (jako za Cloudflare Tunnel); podvržená X-Forwarded-For limit neobejde.
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
set +e
command -v jq >/dev/null || { echo "Chybí jq."; exit 1; }

SET=heslo
FIX() { node --env-file=.env.test --import tsx scripts/test-fixtures.ts "$@"; }
SQL() { FIX sql "$1"; }
TMP="$(mktemp -d)"
cleanup() { FIX cleanup "$SET" 2>/dev/null; rm -rf -- "$TMP"; }
trap cleanup EXIT

PASS=0; FAIL=0
ok()  { PASS=$((PASS+1)); echo "  ok   $1"; }
bad() { FAIL=$((FAIL+1)); echo "  FAIL $1"; }
check() { if [[ "$2" == "$3" ]]; then ok "$1 ($2)"; else bad "$1: čekáno $3, je $2"; fi; }

FIXJSON="$(FIX setup "$SET")" || { echo "Fixture selhala"; exit 1; }
U() { jq -r ".users.$1.$2" <<<"$FIXJSON"; }
ID_A=$(U a id); NAME_A=$(U a username)
# náhodné IP pro tenhle běh (server může běžet dál a limit v paměti si pamatuje minulé běhy)
IP="10.$((RANDOM % 250)).$((RANDOM % 250)).$((RANDOM % 250))"
IP2="10.$((RANDOM % 250)).$((RANDOM % 250)).$((RANDOM % 250))"
ask() { # ask <jméno> <ip> <soubor>  → HTTP status
  curl -s -o "$3" -w '%{http_code}' -H 'Content-Type: application/json' -H "CF-Connecting-IP: $2" \
    -d "$(jq -nc --arg u "$1" '{username:$u}')" "$BASE_URL/api/zapomenute-heslo"
}
col() { SQL "select password_reset_requested_at as t, must_change_password as m from \"user\" where id='$ID_A'" | jq -r ".[0].$1"; }

echo "== Stránka bez přihlášení"
check "GET /zapomenute-heslo" "$(curl -s -o "$TMP/page" -w '%{http_code}' "$BASE_URL/zapomenute-heslo")" 200
if grep -q "Požádat o nové heslo" "$TMP/page"; then ok "formulář na stránce"; else bad "formulář na stránce chybí"; fi
if grep -q 'href="/zapomenute-heslo"' <(curl -s "$BASE_URL/login"); then ok "odkaz na /login"; else bad "odkaz na /login chybí"; fi

echo "== Žádost: existující vs. neexistující účet"
# přihlášení před žádostí: žádost nesmí zrušit relaci ani vynutit změnu hesla
login_status() { curl -s -o "$TMP/login" -w '%{http_code}' -H 'Content-Type: application/json' -H "Origin: $BASE_URL" \
  -d "$(jq -nc --arg u "$1" --arg p "$2" '{username:$u,password:$p}')" "$BASE_URL/api/auth/sign-in/username"; }
check "přihlášení A před žádostí" "$(login_status "$NAME_A" "$(U a password)")" 200
S1=$(ask "$NAME_A" "$IP" "$TMP/r1")
S2=$(ask "t_${SET}_neexistuje_$RANDOM" "$IP" "$TMP/r2")
check "status existující" "$S1" 200
check "status neexistující" "$S2" 200
if cmp -s "$TMP/r1" "$TMP/r2"; then ok "těla odpovědí bajtově shodná"; else bad "těla se liší: $(cat "$TMP/r1") × $(cat "$TMP/r2")"; fi
jq -e '.message | test("Správce dostal žádost")' "$TMP/r1" >/dev/null && ok "text odpovědi" || bad "text odpovědi: $(cat "$TMP/r1")"
# velká písmena a mezery: normalizace jako při přihlášení
S3=$(ask "  ${NAME_A^^}  " "$IP" "$TMP/r3")
cmp -s "$TMP/r1" "$TMP/r3" && ok "jméno velkými písmeny: stejná odpověď" || bad "jméno velkými písmeny: jiná odpověď"
T1=$(col t)
[[ "$T1" != "null" && -n "$T1" ]] && ok "sloupec nastaven ($T1)" || bad "sloupec nenastaven"
check "žádost nevynutila změnu hesla" "$(col m)" false
check "žádost nezrušila relace" "$(SQL "select count(*)::int as n from session where user_id='$ID_A'" | jq -r '.[0].n')" 1

echo "== Opakovaná žádost do 10 min čas nepřepíše"
ask "$NAME_A" "$IP" "$TMP/r4" >/dev/null
check "čas beze změny" "$(col t)" "$T1"
SQL "update \"user\" set password_reset_requested_at = password_reset_requested_at - interval '11 minutes' where id='$ID_A'" >/dev/null
T_OLD=$(col t)
ask "$NAME_A" "$IP2" "$TMP/r5" >/dev/null
T2=$(col t)
[[ "$T2" != "$T_OLD" && "$T2" > "$T_OLD" ]] && ok "starší než 10 min se přepíše ($T2)" || bad "starší žádost se nepřepsala ($T_OLD → $T2)"

echo "== Reset dočasným heslem (applyTemporaryPassword, totéž co resetUserPassword)"
TEMP="docasne-$RANDOM"
node --env-file=.env.test --import tsx scripts/test-zapomenute-heslo-reset.ts "$ID_A" "$TEMP" && ok "reset proběhl" || bad "reset selhal"
check "žádost vynulována" "$(col t)" null
check "mustChangePassword" "$(col m)" true
check "relace smazány" "$(SQL "select count(*)::int as n from session where user_id='$ID_A'" | jq -r '.[0].n')" 0
check "přihlášení dočasným heslem" "$(login_status "$NAME_A" "$TEMP")" 200
check "přihlášení hlásí změnu hesla" "$(jq -r '.user.mustChangePassword' "$TMP/login")" true

echo "== Limit podle IP"
IP3="10.$((RANDOM % 250)).$((RANDOM % 250)).$((RANDOM % 250))"
LAST=""
for _ in $(seq 1 10); do LAST=$(ask "t_${SET}_nikdo" "$IP3" "$TMP/rl"); done
check "10. žádost z jedné IP" "$LAST" 200
check "11. žádost z jedné IP" "$(ask "t_${SET}_nikdo" "$IP3" "$TMP/rl")" 429
check "jiná IP dál projde" "$(ask "t_${SET}_nikdo" "$IP2" "$TMP/rl")" 200
# podvržená X-Forwarded-For vedle CF-Connecting-IP nic nezmění (klíč je CF-Connecting-IP)
SPOOF="10.$((RANDOM % 250)).$((RANDOM % 250)).$((RANDOM % 250))"
check "podvržená X-Forwarded-For limit neobejde" "$(curl -s -o "$TMP/rl" -w '%{http_code}' -H 'Content-Type: application/json' \
  -H "CF-Connecting-IP: $IP3" -H "X-Forwarded-For: $SPOOF" -d '{"username":"t_x"}' "$BASE_URL/api/zapomenute-heslo")" 429
# bez CF-Connecting-IP se X-Forwarded-For s více hodnotami nebere (první hodnotu si klient vymyslí)
IP4="10.$((RANDOM % 250)).$((RANDOM % 250)).$((RANDOM % 250))"
for _ in $(seq 1 10); do curl -s -o /dev/null -H 'Content-Type: application/json' -H "X-Forwarded-For: $IP4" -d '{"username":"t_x"}' "$BASE_URL/api/zapomenute-heslo"; done
check "jediná X-Forwarded-For bez CF (LAN): 11. žádost" "$(curl -s -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' \
  -H "X-Forwarded-For: $IP4" -d '{"username":"t_x"}' "$BASE_URL/api/zapomenute-heslo")" 429
check "první hodnota X-Forwarded-For se nebere" "$(curl -s -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' \
  -H "X-Forwarded-For: $IP4, 10.0.0.1" -d '{"username":"t_x"}' "$BASE_URL/api/zapomenute-heslo")" 200

echo
echo "Zapomenuté heslo: $PASS ok, $FAIL chyb"
[[ $FAIL -eq 0 ]]
