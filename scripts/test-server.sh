#!/usr/bin/env bash
# Spustí / zastaví `next dev` pro testy na portu $TEST_PORT (výchozí 3011); proměnné z .env.test exportuje test-env.sh
# (Next 16 nedovolí --env-file v NODE_OPTIONS podprocesů).
#   scripts/test-server.sh start | stop | status
# PID je v node_modules/.cache (mimo git, nezávisí na TMPDIR), log v $TMPDIR nebo /tmp.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/test-env.sh
PORT="${TEST_PORT:-3011}"
PIDFILE="node_modules/.cache/recepty-test-server-${PORT}.pid"
LOG="${TMPDIR:-/tmp}/recepty-test-server-${PORT}.log"
mkdir -p node_modules/.cache
case "${1:-}" in
  start)
    if [[ -f "$PIDFILE" ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
      echo "Server už běží (PID $(cat "$PIDFILE"))."; exit 0
    fi
    setsid node node_modules/next/dist/bin/next dev -p "$PORT" >"$LOG" 2>&1 < /dev/null &
    echo $! >"$PIDFILE"
    for _ in $(seq 1 60); do
      if curl -s -o /dev/null "http://localhost:${PORT}/login"; then echo "Server běží (PID $(cat "$PIDFILE")), log $LOG"; exit 0; fi
      sleep 1
    done
    echo "Server nenaběhl, log: $LOG" >&2; exit 1 ;;
  stop)
    if [[ -f "$PIDFILE" ]]; then
      PID="$(cat "$PIDFILE")"
      # setsid → PID je vůdce skupiny procesů; ukončit celou skupinu (next dev má podprocesy).
      kill -TERM -- "-$PID" 2>/dev/null || kill -TERM "$PID" 2>/dev/null || true
      rm -f "$PIDFILE"; echo "Server zastaven (PID $PID)."
    else
      echo "PID soubor neexistuje."
    fi ;;
  status)
    if [[ -f "$PIDFILE" ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then echo "běží (PID $(cat "$PIDFILE"))"; else echo "neběží"; fi ;;
  *) echo "Použití: $0 start|stop|status" >&2; exit 1 ;;
esac
