#!/usr/bin/env bash
# Placené přístupy: nejdřív server bez klíčů (vše vypnuté), potom se zkušebními klíči proti místní náhradě Stripe.
# Žádná síť ven a žádné skutečné klíče. Běžící testovací server se po testu vrátí.
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
unset STRIPE_SECRET_KEY STRIPE_WEBHOOK_SECRET STRIPE_API_BASE PLATBY
NODE=(node --env-file=.env.test --import tsx)
BEZEL=0
bash scripts/test-server.sh status | grep -q '^běží' && BEZEL=1
server() { bash scripts/test-server.sh "$1" >/dev/null; sleep 2; }
RC=0
[[ $BEZEL -eq 0 ]] && server start
"${NODE[@]}" scripts/test-platby.ts vypnuto || RC=1
server stop
export STRIPE_SECRET_KEY=sk_test_nahrada STRIPE_WEBHOOK_SECRET=whsec_nahrada STRIPE_API_BASE=http://127.0.0.1:12111
server start
"${NODE[@]}" scripts/test-platby.ts zapnuto || RC=1
server stop
unset STRIPE_SECRET_KEY STRIPE_WEBHOOK_SECRET STRIPE_API_BASE
[[ $BEZEL -eq 1 ]] && server start
exit $RC
