#!/usr/bin/env bash
# Runs only explicit allowlisted actions in a separate terminal with a real TTY.
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
CLI="$ROOT/coxy-issuer.sh"
START="$ROOT/start.sh"
action="${1:-}"; name="${2:-}"
if [[ "$action" == deploy || "$action" == contract-call ]] && [[ ! "$name" =~ ^[A-Za-z][A-Za-z0-9_-]{0,63}$ ]]; then
  echo 'Invalid contract name.' >&2; exit 2
fi
printf '\n======================================================\n'
printf '  COXY MIDNIGHT | %s\n' "$action"
printf '======================================================\n'
printf 'Wallet passwords and recovery information remain on this computer.\n'
printf 'No transaction is submitted without its own authorization.\n\n'
status=0
case "$action" in
  resume)
    if node "$ROOT/modules/student-session.mjs" peek >/dev/null 2>&1; then
      bash "$START" --resume || status=$?
    else
      bash "$START" || status=$?
    fi ;;
  wallet-init) bash "$CLI" wallet-init || status=$? ;;
  wallet-ready) bash "$CLI" wallet-ready || status=$? ;;
  wallet-funding) bash "$CLI" wallet-funding || status=$? ;;
  registration-status) bash "$CLI" registration-status || status=$? ;;
  register-dust) bash "$CLI" register-dust --execute || status=$? ;;
  deploy) bash "$CLI" deploy "$name" --execute || status=$? ;;
  contract-call) bash "$CLI" contract-call "$name" || status=$? ;;
  repair) bash "$CLI" repair-sync-feedback || status=$? ;;
  *) echo 'Unrecognized action.' >&2; status=2 ;;
esac
printf '\n------------------------------------------------------\n'
printf 'Result: %s\n' "$(if [[ "$status" == 0 ]]; then echo 'Command completed (verify any transaction on-chain)'; else echo 'Unverified or failed - inspect messages above'; fi)"
if [[ -t 0 ]]; then IFS= read -r -p 'Press Enter to close this terminal...' _ || true; fi
exit "$status"
