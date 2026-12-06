#!/usr/bin/env bash
# v2.2.3 welcome: resume last session, start new Guided/Express, 0 exit.
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
export PATH="$HOME/.local/bin:$PATH"
MODE=welcome
WITH_DOCKER=1
# Container image uses Compose external proof-server; never install Docker inside.
[[ "${COXY_TOOLKIT_CONTAINER:-}" == 1 ]] && WITH_DOCKER=0
EXPRESS=0
RESUME_NAME=""
RESUME_SAVED=0
NEW_SESSION=0
while [[ $# -gt 0 ]]; do
  arg="$1"; shift
  case "$arg" in
    --begin) MODE=begin ;;
    --gui) MODE=gui ;;
    --interact) MODE=interact ;;
    --menu|--actions) MODE=menu ;;
    --express) EXPRESS=1; NEW_SESSION=1; MODE=begin ;;
    --new) NEW_SESSION=1; MODE=begin ;;
    --resume)
      if [[ $# -gt 0 && "$1" != --* ]]; then RESUME_NAME="$1"; shift
      else RESUME_SAVED=1; fi
      MODE=begin ;;
    --check) MODE=check ;;
    --install-only) MODE=install ;;
    --compile-only) WITH_DOCKER=0 ;;
    --guided) MODE=welcome ;;
    -h|--help)
      cat <<'HELP'
Coxy Midnight Developer Toolkit v2.2.3
  bash start.sh                 Welcome: resume last session if one exists
  bash start.sh --gui           GTK/YAD desktop companion (Linux / WSLg)
  bash start.sh --interact      Deployed-contract GUI (state, call, receipts)
  bash start.sh --menu          Numbered Command Center: resume, wallet, DUST, deploy
  bash start.sh --resume        Resume exactly where you stopped (even at Stage D)
  bash start.sh --resume demo   Return to wallet/deploy for an existing compiled demo
  bash start.sh --new           Start a fresh Guided course
  bash start.sh --express       Automate A-G; pause for wallet; deploy only with approval
  bash start.sh --compile-only  Do not install Docker
  bash start.sh --check         Read-only prerequisite check
  bash start.sh --install-only  Install developer tools, no wallet/deployment
  bash coxy-issuer.sh artifacts NAME --open code
HELP
      exit 0 ;;
    *) printf 'Unknown option: %s\n' "$arg" >&2; exit 2 ;;
  esac
done
if [[ "$MODE" == gui ]]; then exec bash "$ROOT/gui.sh"; fi
if [[ "$MODE" == interact ]]; then exec bash "$ROOT/gui/interaction.sh"; fi
if [[ "$MODE" == menu ]]; then exec bash "$ROOT/scripts/command-menu.sh"; fi
if [[ "$MODE" == check || "$MODE" == install ]]; then
  flags=(--check)
  [[ "$MODE" == install ]] && flags=(--install)
  if ((WITH_DOCKER)); then flags+=(--with-docker); else flags+=(--no-docker); fi
  bash "$ROOT/scripts/preflight.sh" "${flags[@]}"
  if [[ "$MODE" == install ]]; then bash "$ROOT/coxy-issuer.sh" setup --skip-wallet --skip-docker; fi
  exit 0
fi
# Only the student checkpoint is cleared on a new course. Never delete a wallet,
# compiled contract, transaction journal, or contract private state.
SESSION_HELPER="$ROOT/modules/student-session.mjs"
if [[ "$MODE" == welcome ]]; then
  printf '\n============================================================\n'
  printf '  Welcome to Coxy Midnight - simplified for new developers\n'
  printf '============================================================\n'
  printf '  You will develop & deploy simple smart contracts quickly.\n\n'
  printf '  A. Check tools     B. Choose workspace  C. Choose template\n'
  printf '  D. Create source   E. Compile          F. Open build files\n'
  printf '  G. Edit/recompile  H. Wallet + recovery + faucet\n'
  printf '  I. Deploy (explicit approval only)\n\n'
  [[ -t 0 ]] || { printf 'Use an interactive Linux/WSL terminal.\n' >&2; exit 2; }
  if command -v node >/dev/null 2>&1 && saved="$(node "$SESSION_HELPER" peek 2>/dev/null)" && [[ -n "$saved" ]]; then
    printf '  SAVED SESSION: %s\n\n' "$saved"
    printf '  1. RESUME where you stopped (DEFAULT)\n'
    printf '  2. Start a NEW Guided session\n'
    printf '  3. Start a NEW Express session\n'
    printf '  4. COMMAND CENTER (resume contracts, wallet, DUST, deploy)\n'
    printf '  0. Exit, keep saved progress\n\n'
    while true; do
      if ! IFS= read -r -p '  Choose [1]: ' choice; then printf '\n  Exited. Progress preserved.\n'; exit 0; fi
      choice="${choice:-1}"
      case "$choice" in 0|1|2|3|4) break ;; *) printf '  Enter 1, 2, 3, 4 or 0.\n';; esac
    done
    case "$choice" in
      0) printf '  Goodbye. Progress preserved.\n'; exit 0 ;;
      1) RESUME_SAVED=1 ;;
      2) NEW_SESSION=1; EXPRESS=0 ;;
      3) NEW_SESSION=1; EXPRESS=1 ;;
      4) exec bash "$ROOT/scripts/command-menu.sh" ;;
    esac
  else
    printf '  1. Start Guided (DEFAULT)\n'
    printf '  2. Express: automatically complete safe defaults A-G\n'
    printf '  3. COMMAND CENTER (resume contracts, wallet, DUST, deploy)\n'
    printf '  0. Exit with no changes\n\n'
    while true; do
      if ! IFS= read -r -p '  Choose [1]: ' choice; then printf '\n  Exited.\n'; exit 0; fi
      choice="${choice:-1}"
      case "$choice" in 0|1|2|3) break ;; *) printf '  Enter 1, 2, 3 or 0.\n';; esac
    done
    if [[ "$choice" == 0 ]]; then printf '  Goodbye. No changes made.\n'; exit 0; fi
    if [[ "$choice" == 3 ]]; then exec bash "$ROOT/scripts/command-menu.sh"; fi
    [[ "$choice" == 2 ]] && EXPRESS=1 || EXPRESS=0
    NEW_SESSION=1
  fi
fi
if (( NEW_SESSION )) && command -v node >/dev/null 2>&1; then
  node "$SESSION_HELPER" clear || { printf 'Cannot safely reset saved progress.\n' >&2; exit 2; }
fi
flags=()
((WITH_DOCKER)) || flags+=(--no-docker)
((EXPRESS)) && flags+=(--express)
[[ -n "$RESUME_NAME" ]] && flags+=(--resume "$RESUME_NAME")
(( RESUME_SAVED )) && flags+=(--resume-last)
exec bash "$ROOT/scripts/student-journey.sh" "${flags[@]}"
