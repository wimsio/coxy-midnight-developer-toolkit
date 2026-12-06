#!/usr/bin/env bash
# Coxy Midnight v2.2.2: safe numbered command center. Commands are arrays, never eval.
# This menu stores no credentials and cannot approve on-chain transactions.
set -Eeuo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
export PATH="$HOME/.local/bin:$PATH"
[[ -t 0 ]] || { printf 'Open Command Center in an interactive Linux / WSL terminal.\n' >&2; exit 2; }
if [[ -n "${COXY_ISSUER_APP_DIR:-}" ]]; then
  APP_DIR="$COXY_ISSUER_APP_DIR"
elif [[ -f "$ROOT/.coxy-workspace" && ! -L "$ROOT/.coxy-workspace" ]]; then
  IFS= read -r APP_DIR < "$ROOT/.coxy-workspace" || true
else
  APP_DIR="$HOME/midnight/issuer-app"
fi
if [[ "$APP_DIR" != /* || "$APP_DIR" == '/' || "$APP_DIR" == "$HOME" || "$APP_DIR" == *$'\n'* || "$APP_DIR" == *$'\r'* || "$APP_DIR" == *public_html* ]]; then
  printf 'Unsafe workspace path. Check .coxy-workspace or COXY_ISSUER_APP_DIR.\n' >&2
  exit 2
fi
export COXY_ISSUER_APP_DIR="$APP_DIR"
SESSION_HELPER="$ROOT/modules/student-session.mjs"

# A saved session may contain an unfinished name; only a successfully compiled
# source/build pair can be selected for deployment or resuming Stage H/I.
saved_name=''
saved_stage=''
refresh_saved() {
  saved_name=''; saved_stage=''
  if command -v node >/dev/null 2>&1; then
    local lines
    if lines="$(node "$SESSION_HELPER" load-lines 2>/dev/null)"; then
      local -a data=()
      mapfile -t data <<< "$lines"
      if ((${#data[@]} == 13)); then
        saved_name="${data[2]}"
        saved_stage="${data[3]}"
      fi
    fi
  fi
}

# Do not follow symlinks into arbitrary folders or accept shell expressions as names.
valid_build() {
  local name="$1"
  local dir="$APP_DIR/managed/$name"
  [[ "$name" =~ ^[A-Za-z][A-Za-z0-9_-]{0,63}$ ]] &&
    [[ -d "$dir" && ! -L "$dir" ]] &&
    [[ -f "$APP_DIR/contract/$name.compact" && ! -L "$APP_DIR/contract/$name.compact" ]] &&
    [[ -s "$dir/contract/index.js" && ! -L "$dir/contract/index.js" ]] &&
    [[ -s "$dir/compiler/contract-info.json" && ! -L "$dir/compiler/contract-info.json" ]]
}

# Prints only a validated contract name on stdout, prompts on stderr.
choose_compiled() {
  local mode="${1:-all}"
  local dir name index=0 answer default=1
  local -a names=()
  refresh_saved
  if [[ -n "$saved_name" ]] && valid_build "$saved_name"; then
    if [[ "$mode" != deployed || ( -f "$APP_DIR/student-deployments/$saved_name.preview.json" && ! -L "$APP_DIR/student-deployments/$saved_name.preview.json" ) ]]; then names+=("$saved_name"); fi
  fi
  for dir in "$APP_DIR"/managed/*; do
    [[ -d "$dir" && ! -L "$dir" ]] || continue
    name="${dir##*/}"
    valid_build "$name" || continue
    if [[ "$mode" == deployed ]] && [[ ! -f "$APP_DIR/student-deployments/$name.preview.json" || -L "$APP_DIR/student-deployments/$name.preview.json" ]]; then continue; fi
    [[ "$name" == "$saved_name" ]] && continue
    names+=("$name")
  done
  if ((${#names[@]} == 0)); then
    if [[ "$mode" == deployed ]]; then printf '\n  No recorded Preview deployments found. Deploy a classroom contract first.\n' >&2; else printf '\n  No compiled student contracts found in: %s/managed\n' "$APP_DIR" >&2; fi
    printf '  Start a Guided lesson and compile a contract first.\n' >&2
    return 1
  fi
  if [[ "$mode" == deployed ]]; then printf '\n  EXISTING DEPLOYED CONTRACTS\n' >&2; else printf '\n  EXISTING COMPILED CONTRACTS\n' >&2; fi
  for name in "${names[@]}"; do
    index=$((index+1))
    printf '  %2d. %s%s\n' "$index" "$name" "$([[ "$name" == "$saved_name" ]] && printf '  (last lesson)' || true)" >&2
  done
  printf '   0. Back to Command Center\n' >&2
  while true; do
    if ! IFS= read -r -p "  Contract [${default}]: " answer; then return 1; fi
    answer="${answer:-$default}"
    if [[ "$answer" == 0 ]]; then return 1; fi
    if [[ "$answer" =~ ^[1-9][0-9]*$ ]] && ((${#answer} <= 4)) && ((10#$answer >= 1 && 10#$answer <= ${#names[@]})); then
      name="${names[10#$answer-1]}"
      valid_build "$name" || { printf '  Build no longer exists.\n' >&2; return 1; }
      printf '%s\n' "$name"
      return 0
    fi
    printf '  Choose a listed number, or 0 to go back.\n' >&2
  done
}

run_action() {
  local label="$1" result=0; shift
  printf '\n------------------------------------------------------------\n'
  printf '  %s\n' "$label"
  printf '%s\n\n' '------------------------------------------------------------'
  if "$@"; then
    printf '\n  Action finished. Return to Command Center for the next step.\n'
  else
    result=$?
    printf '\n  Action did not complete (exit %d). Your menu remains available.\n' "$result"
    printf '  Review the message above. No transaction status is assumed.\n'
  fi
  return 0
}

confirm_new() {
  local answer
  printf '\n  A new lesson REPLACES the saved course checkpoint.\n'
  printf '  Existing source files, compiled builds, wallet and transactions are preserved.\n'
  printf '  1. Continue with a new lesson\n  0. Keep saved progress (DEFAULT)\n'
  if ! IFS= read -r -p '  Choose [0]: ' answer; then return 1; fi
  [[ "$answer" == 1 ]]
}

list_contracts() {
  run_action 'STUDENT CONTRACTS & BUILDS (READ ONLY)' bash "$ROOT/coxy-issuer.sh" contracts
}

while true; do
  refresh_saved
  printf '\n============================================================\n'
  printf '  COXY MIDNIGHT v2.2.2 | COMMAND CENTER\n'
  printf '%s\n' '============================================================'
  printf '  Workspace: %s\n' "$APP_DIR"
  if [[ -n "$saved_stage" ]]; then
    printf '  Saved lesson: Stage %s%s\n' "$saved_stage" "${saved_name:+ | $saved_name}"
  else
    printf '  Saved lesson: none\n'
  fi
  printf '\n  CONTINUE & RESTART\n'
  printf '   1. Resume a compiled contract (Stage H / deploy Stage I)\n'
  printf '   5. Resume last saved lesson (exact checkpoint)\n'
  printf '   6. Start a NEW Guided lesson (confirm first)\n'
  printf '   7. Start a NEW Express lesson (confirm first)\n'
  printf '\n  WALLET & DUST\n'
  printf '   2. Check wallet readiness / tNIGHT + DUST (read only)\n'
  printf '   3. Check DUST registration status (read only)\n'
  printf '   4. Register NIGHT for DUST (separate 1/0 approval)\n'
  printf '   8. Show public wallet address and faucet\n'
  printf '\n  OTHER TOOLS\n'
  printf '   9. List existing contracts and compiled builds\n'
  printf '  10. Open YAD desktop GUI\n'
  printf '  11. Check installed developer tools\n'
  printf '\n  POST-DEPLOYMENT CONTRACT INTERACTIONS\n'
  printf '  12. Inspect PUBLIC deployed contract state (READ ONLY)\n'
  printf '  13. Call Hello World storeMessage (1/0 approval; DUST fee)\n'
  printf '  14. Check prior interaction status (READ ONLY)\n'
  printf '  15. View verified interaction receipts (READ ONLY)\n'
  printf '  16. Reconcile a confirmed interaction (NO transaction)\n'
  printf '   0. Exit safely\n\n'
  choice=''
  if ! IFS= read -r -p '  Select a number [0]: ' choice; then printf '\n  Goodbye.\n'; exit 0; fi
  choice="${choice:-0}"
  case "$choice" in
    0) printf '  Goodbye. Your projects and wallet are unchanged.\n'; exit 0 ;;
    1)
      if contract="$(choose_compiled)"; then
        run_action "RESUME $contract | WALLET + DEPLOYMENT" bash "$ROOT/start.sh" --resume "$contract"
      fi ;;
    2) run_action 'READ-ONLY WALLET READINESS' bash "$ROOT/coxy-issuer.sh" wallet-ready ;;
    3) run_action 'READ-ONLY REGISTRATION STATUS' bash "$ROOT/coxy-issuer.sh" registration-status ;;
    4)
      printf '\n  This opens a transaction workflow. Selecting 4 is NOT approval.\n'
      printf '  Review the registration details and approve only with 1 in the next stage.\n'
      run_action 'NIGHT TO DUST REGISTRATION' bash "$ROOT/coxy-issuer.sh" register-dust --execute ;;
    5)
      if [[ -z "$saved_stage" ]]; then
        printf '\n  No checkpoint found. Use option 6 to start a new course.\n'
      else
        run_action "RESUME SAVED LESSON | STAGE $saved_stage" bash "$ROOT/start.sh" --resume
      fi ;;
    6) if confirm_new; then run_action 'NEW GUIDED LESSON' bash "$ROOT/start.sh" --new; else printf '  Saved progress preserved.\n'; fi ;;
    7) if confirm_new; then run_action 'NEW EXPRESS LESSON' bash "$ROOT/start.sh" --express; else printf '  Saved progress preserved.\n'; fi ;;
    8) run_action 'PUBLIC FUNDING ADDRESS & FAUCET' bash "$ROOT/coxy-issuer.sh" wallet-funding ;;
    9) list_contracts ;;
    10) run_action 'YAD DESKTOP GUI' bash "$ROOT/start.sh" --gui ;;
    11) run_action 'READ-ONLY DEVELOPER PRECHECK' bash "$ROOT/start.sh" --check ;;
    12) if contract="$(choose_compiled deployed)"; then
          run_action "READ PUBLIC CONTRACT STATE: $contract" bash "$ROOT/coxy-issuer.sh" contract-state "$contract"
        fi ;;
    13) if contract="$(choose_compiled deployed)"; then
          printf '\n  You are selecting a PUBLIC on-chain state change, not just a read.\n'
          printf '  The separate transaction prompt requires 1 to approve or 0 to cancel.\n'
          run_action "CALL storeMessage: $contract" bash "$ROOT/coxy-issuer.sh" contract-call "$contract"
        fi ;;
    14) if contract="$(choose_compiled deployed)"; then
          run_action "READ INTERACTION STATUS: $contract" bash "$ROOT/coxy-issuer.sh" interaction-status "$contract"
        fi ;;
    15) if contract="$(choose_compiled deployed)"; then
          run_action "VERIFIED INTERACTION RECEIPTS: $contract" bash "$ROOT/coxy-issuer.sh" interaction-history "$contract"
        fi ;;
    16) if contract="$(choose_compiled deployed)"; then
          run_action "RECONCILE CONFIRMED CALL: $contract" bash "$ROOT/coxy-issuer.sh" interaction-reconcile "$contract"
        fi ;;
    *) printf '  Choose 0, or a number from 1 to 16.\n' ;;
  esac
done
