#!/usr/bin/env bash
# S7: všechny serverové testy po sobě proti lokální testovací DB a `next dev` na $TEST_PORT (výchozí 3011).
#   scripts/test-all.sh            # spustí server, testy, server zase zastaví
# Čistou DB (plán S7) založit předem: smazat a znovu vytvořit kontejner recepty-test-db,
# pak drizzle-kit push, migrate.ts, seed-admin.ts (postup v docs plánu, kap. 8 S0).
# Před testy na DB pustit migrate-appka (D1 Rodina, D2 viditelnost 'group', D5 last_group_id, D6 author_name a terms_accepted_at): node --env-file=.env.test --import tsx src/scripts/migrate-appka.ts
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
set +e
FAILED=()
run() { local name="$1"; shift; echo "=== $name"; "$@" 2>&1 | tail -3; [[ ${PIPESTATUS[0]} -eq 0 ]] || FAILED+=("$name"); }
NODE=(node --env-file=.env.test --import tsx)
run "seed: kontrola bez DB" npx tsx scripts/seed-obedy.ts
run "seed: zápis" "${NODE[@]}" scripts/seed-obedy.ts --zapsat --vlastnik "${ADMIN_USERNAME:-admin}"
run "test-decisions" "${NODE[@]}" scripts/test-decisions.ts
run "test-decisions (TZ=UTC)" env TZ=UTC "${NODE[@]}" scripts/test-decisions.ts
run "test-ingredients" npx tsx scripts/test-ingredients.ts
run "test-suroviny-kroku" npx tsx scripts/test-suroviny-kroku.ts
run "test-nakup" npx tsx scripts/test-nakup.ts
run "test-stitky" npx tsx scripts/test-stitky.ts
run "test-vareni (Začít vařit, bez serveru)" npx tsx scripts/test-vareni.ts
run "test-sesit" npx tsx scripts/test-sesit.ts
run "test-health (bez serveru)" npx tsx scripts/test-health.ts
run "test-model (D1, bez serveru)" "${NODE[@]}" scripts/test-model.ts
STARTED=0
if ! bash scripts/test-server.sh status | grep -q '^běží'; then bash scripts/test-server.sh start && STARTED=1; fi
run "test-bearer" bash scripts/test-bearer.sh
run "test-api" bash scripts/test-api.sh
run "test-share" bash scripts/test-share.sh
run "test-editors" bash scripts/test-editors.sh
run "test-kos" bash scripts/test-kos.sh
run "test-zapomenute-heslo" bash scripts/test-zapomenute-heslo.sh
run "test-vareni" bash scripts/test-vareni.sh
run "test-fotky" bash scripts/test-fotky.sh
run "test-health" bash scripts/test-health.sh
run "test-model (D1 přes API)" bash scripts/test-model.sh
run "test-skupiny-pristup (D2)" "${NODE[@]}" scripts/test-skupiny-pristup.ts
run "test-email (D4)" "${NODE[@]}" scripts/test-email.ts
run "test-skupiny (D5)" "${NODE[@]}" scripts/test-skupiny.ts
run "test-gdpr (D6)" "${NODE[@]}" scripts/test-gdpr.ts
[[ $STARTED -eq 1 ]] && bash scripts/test-server.sh stop
echo
if [[ ${#FAILED[@]} -eq 0 ]]; then echo "Všechno prošlo."; else echo "Selhalo: ${FAILED[*]}"; exit 1; fi
