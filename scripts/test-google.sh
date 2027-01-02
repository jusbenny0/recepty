#!/usr/bin/env bash
# Přihlášení přes Google: nejdřív bez klíčů, pak se zkušebními klíči proti místní náhradě Googlu
# (nejprve zavřená registrace, pak otevřená). Běžící testovací server se po testu vrátí.
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
unset GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET GOOGLE_OAUTH_BASE_URL REGISTRACE
NODE=(node --env-file=.env.test --import tsx)
BEZEL=0
bash scripts/test-server.sh status | grep -q '^běží' && BEZEL=1
server() { bash scripts/test-server.sh "$1" >/dev/null; sleep 2; }
STUB_PORT="$(( ${TEST_PORT:-3011} + 501 ))"
RC=0

[[ $BEZEL -eq 0 ]] && server start
"${NODE[@]}" scripts/test-google.ts vypnuto || RC=1
server stop

export GOOGLE_CLIENT_ID="test-google-client-id"
export GOOGLE_CLIENT_SECRET="test-google-client-secret"
export GOOGLE_OAUTH_BASE_URL="http://127.0.0.1:${STUB_PORT}"

server start
"${NODE[@]}" scripts/test-google.ts zavreno || RC=1
server stop

export REGISTRACE="zapnuta"
server start
"${NODE[@]}" scripts/test-google.ts otevreno || RC=1
server stop

unset GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET GOOGLE_OAUTH_BASE_URL REGISTRACE
[[ $BEZEL -eq 1 ]] && server start
exit $RC
