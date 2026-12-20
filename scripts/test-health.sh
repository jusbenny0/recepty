#!/usr/bin/env bash
# /api/health proti `next dev` ($TEST_PORT) a testovací DB: bez přihlášení 200 { ok, db, verze }, no-store, žádná cookie;
# HEAD 200; jiné cesty pod /api dál chtějí přihlášení (výjimka v proxy je jen přesná shoda).
#   scripts/test-server.sh start && scripts/test-health.sh
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
set +e
command -v jq >/dev/null || { echo "Chybí jq."; exit 1; }
TMP="$(mktemp -d)"; trap 'rm -rf -- "$TMP"' EXIT
PASS=0; FAIL=0
ok()  { PASS=$((PASS+1)); echo "  ok   $1"; }
bad() { FAIL=$((FAIL+1)); echo "  FAIL $1"; }
check() { if [[ "$2" == "$3" ]]; then ok "$1 ($2)"; else bad "$1: čekáno $3, je $2"; fi; }

echo "== GET /api/health bez přihlášení"
check "status" "$(curl -s -D "$TMP/h" -o "$TMP/b" -w '%{http_code}' "$BASE_URL/api/health")" 200
check "ok" "$(jq -r .ok "$TMP/b")" true
check "db" "$(jq -r .db "$TMP/b")" true
V=$(jq -r .verze "$TMP/b"); [[ -n $V && $V != null ]] && ok "verze ($V)" || bad "verze chybí"
check "jen klíče db, ok, verze" "$(jq -c 'keys' "$TMP/b")" '["db","ok","verze"]'
grep -qi '^cache-control:.*no-store' "$TMP/h" && ok "Cache-Control no-store" || bad "Cache-Control: $(grep -i '^cache-control' "$TMP/h")"
grep -qi '^set-cookie:' "$TMP/h" && bad "odpověď nastavuje cookie" || ok "bez Set-Cookie"
check "HEAD" "$(curl -s -o /dev/null -I -w '%{http_code}' "$BASE_URL/api/health")" 200

echo "== Výjimka v proxy je jen přesná cesta"
check "/api/health/x" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL/api/health/x")" 401
check "/api/healthz" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL/api/healthz")" 401
check "/api/recipes" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL/api/recipes")" 401

echo
echo "Health: $PASS ok, $FAIL chyb"
[[ $FAIL -eq 0 ]]
