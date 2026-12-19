#!/usr/bin/env bash
# Společná pojistka testovacích skriptů: načte .env.test a odmítne běžet,
# když DATABASE_URL nemíří na lokální testovací DB (localhost/127.0.0.1, jméno končí _test).
# Použití: source scripts/test-env.sh
set -euo pipefail
_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
_PRESET_DB="${DATABASE_URL:-}"
if [[ -f "$_ROOT/.env.test" ]]; then
  set -a; source "$_ROOT/.env.test"; set +a
fi
# Hodnota zadaná zvenku má přednost (a pojistka ji pak zkontroluje).
if [[ -n "$_PRESET_DB" ]]; then export DATABASE_URL="$_PRESET_DB"; fi
: "${DATABASE_URL:?Chybí DATABASE_URL (.env.test)}"
if ! [[ "$DATABASE_URL" =~ ^postgres(ql)?://[^@]*@(localhost|127\.0\.0\.1)(:[0-9]+)?/[A-Za-z0-9_]+_test(\?.*)?$ ]]; then
  echo "ODMÍTNUTO: DATABASE_URL nemíří na localhost s DB končící _test." >&2
  exit 2
fi
BASE_URL="${TEST_BASE_URL:-http://localhost:${TEST_PORT:-3011}}"
if ! [[ "$BASE_URL" =~ ^http://(localhost|127\.0\.0\.1):[0-9]+$ ]]; then
  echo "ODMÍTNUTO: TEST_BASE_URL musí být lokální (${BASE_URL})." >&2
  exit 2
fi
export BASE_URL
