#!/usr/bin/env bash
# Coxy Midnight Desktop Companion v2.2.3. No blockchain transactions are auto-submitted.
set -Eeuo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
CLI="$ROOT/coxy-issuer.sh"
export PATH="$HOME/.local/bin:$PATH"
case "${1:-}" in
  --help|-h)
    cat <<'HELP'
Coxy Midnight Desktop Companion v2.2.3 (YAD / GTK)
  bash gui.sh                   Open desktop GUI
  bash gui.sh --check           Check YAD and graphical session, without changes
  bash gui.sh --interact        Open deployed-contract interaction desktop
  bash gui.sh --install-yad     Offer apt-based YAD install with explicit approval
  bash start.sh --gui           Same desktop GUI
No wallet secrets or passwords are entered into YAD dialogs.
HELP
    exit 0 ;;
  ''|--check|--install-yad|--interact) : ;;
  *) printf 'Unknown GUI option: %s\n' "$1" >&2; exit 2 ;;
esac
if [[ "${1:-}" == '--check' ]]; then
  if command -v yad >/dev/null 2>&1; then echo "YAD: available ($(command -v yad))"; else echo 'YAD: missing; on Ubuntu: sudo apt install yad'; fi
  if [[ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]]; then echo 'Graphical session: detected'; else echo 'Graphical session: unavailable (use the terminal CLI or WSLg)'; fi
  if command -v yad >/dev/null 2>&1 && [[ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]]; then exit 0; else exit 2; fi
fi
if [[ "$(id -u)" == 0 ]]; then echo 'For safety, do not run Coxy GUI as root.' >&2; exit 2; fi
if ! command -v yad >/dev/null 2>&1; then
  echo 'Coxy Midnight Desktop requires YAD (Yet Another Dialog).'
  echo 'Ubuntu / WSL2 Ubuntu with WSLg: sudo apt update && sudo apt install yad'
  echo 'The existing terminal workflow remains available: bash start.sh'
  if [[ "${1:-}" == '--install-yad' ]] && [[ -t 0 ]] && command -v apt-get >/dev/null; then
    IFS= read -r -p 'Install YAD using sudo apt-get? 1=Yes, 0=No [0]: ' answer || answer=0
    if [[ "$answer" == 1 ]]; then sudo apt-get update && sudo apt-get install -y yad; else exit 0; fi
  else exit 2; fi
fi
if [[ -z "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]]; then
  echo 'No graphical desktop session detected. On Windows use WSL2 with WSLg.' >&2
  echo 'Terminal fallback: bash start.sh' >&2
  exit 2
fi
if [[ "${1:-}" == '--interact' ]]; then exec bash "$ROOT/gui/interaction.sh"; fi
if [[ -n "${COXY_ISSUER_APP_DIR:-}" ]]; then
  APP_DIR="$COXY_ISSUER_APP_DIR"
elif [[ -f "$ROOT/.coxy-workspace" && ! -L "$ROOT/.coxy-workspace" ]]; then
  IFS= read -r APP_DIR < "$ROOT/.coxy-workspace" || true
else
  APP_DIR="$HOME/midnight/issuer-app"
fi
[[ "$APP_DIR" == /* && "$APP_DIR" != '/' && "$APP_DIR" != "$HOME" && "$APP_DIR" != *$'\n'* ]] || { echo 'Unsafe saved workspace path.' >&2; exit 2; }
export COXY_ISSUER_APP_DIR="$APP_DIR"
TITLE='Coxy Midnight Developer Toolkit v2.2.3'
WIDTH=880
show_message() {
  local kind="$1" msg="$2"
  msg="${msg//\\n/$'\n'}"
  yad "--$kind" --no-markup --title="$TITLE" --width=680 --text="$msg" --button='Close:0' >/dev/null 2>&1 || true
}
choose_contract() {
  local file name result
  local -a names=()
  for file in "$APP_DIR"/contract/*.compact; do
    [[ -f "$file" && ! -L "$file" ]] || continue
    name="$(basename "$file" .compact)"
    [[ "$name" =~ ^[A-Za-z][A-Za-z0-9_-]{0,63}$ ]] || continue
    names+=("$name")
  done
  if ((${#names[@]}==0)); then show_message info "No .compact contracts found in:\n$APP_DIR/contract\n\nChoose 'Create contract' first."; return 1; fi
  result="$(yad --list --no-markup --title='Select a Compact contract' --width=560 --height=370 \
    --text='Choose an existing source file:' --column='Contract' --print-column=1 \
    --button='Select:0' --button='Cancel:1' "${names[@]}")" || return 1
  result="${result%%|*}"; result="${result%$'\n'}"
  [[ "$result" =~ ^[A-Za-z][A-Za-z0-9_-]{0,63}$ && -f "$APP_DIR/contract/$result.compact" ]] || return 1
  printf '%s\n' "$result"
}
# Shows a pulsating activity window; operations are never accepted as successful
# based on the GUI progress state. The CLI's exit code determines the result.
run_task() {
  local label="$1"; shift
  local temp log rc=1 taskpid outcome
  temp="$(mktemp -d)" || return 1
  log="$temp/task.log"
  (
    set +e
    "$@" > "$log" 2>&1
    printf '%s\n' "$?" > "$temp/exit"
  ) &
  taskpid=$!
  (
    printf '0\n# %s\n' "$label"
    while kill -0 "$taskpid" 2>/dev/null; do
      printf '10\n# %s (no blockchain transaction)\n' "$label"
      sleep 1
    done
    printf '100\n# Finished\n'
  ) | yad --progress --pulsate --auto-close --no-buttons --width=650 \
    --title="$TITLE" --text="$label" >/dev/null 2>&1 || true
  wait "$taskpid" 2>/dev/null || true
  if [[ -s "$temp/exit" ]]; then IFS= read -r rc < "$temp/exit"; fi
  yad --text-info --no-markup --title="$label | Log" --width=900 --height=520 \
    --filename="$log" --button='Close:0' >/dev/null 2>&1 || true
  if [[ "$rc" != 0 ]]; then
    show_message error "$label failed. No transaction was attempted.\nCheck the displayed log for the precise compiler or environment error."
    outcome=1
  else
    show_message info "$label completed successfully.\nYour project files remain in:\n$APP_DIR"
    outcome=0
  fi
  rm -rf -- "$temp"
  return "$outcome"
}
create_contract() {
  local reply template name
  reply="$(yad --form --no-markup --title='New Midnight smart contract' --width=610 \
      --text='Choose a classroom template. Escrow/auction/vote examples do NOT safeguard funds.' \
      --separator='|' --field='Lesson:CB' --field='Contract name' \
      'hello!counter!vote!escrow!auction' 'my-hello' \
      --button='Create:0' --button='Cancel:1')" || return 0
  IFS='|' read -r template name _ <<< "$reply"
  case "$template" in hello|counter|vote|escrow|auction) : ;; *) show_message error 'Invalid template selected.'; return 1;; esac
  if [[ ! "$name" =~ ^[A-Za-z][A-Za-z0-9_-]{0,63}$ ]]; then
    show_message error 'Contract name must begin with a letter and use only letters, numbers, underscore or hyphen (maximum 64 characters).'
    return 1
  fi
  if ! run_task "Create $name.compact" bash "$CLI" new "$name" --template "$template"; then return 1; fi
  local response
  response="$(yad --question --no-markup --title="$TITLE" --width=600 \
    --text="Created: $APP_DIR/contract/$name.compact\n\nCompile the contract now?" \
    --button='Compile:0' --button='Later:1')" || return 0
  run_task "Compile $name" bash "$CLI" compile "$name" || true
}
compile_contract() {
  local name
  name="$(choose_contract)" || return 0
  run_task "Compile $name" bash "$CLI" compile "$name" || true
}
open_source() {
  local name file
  name="$(choose_contract)" || return 0
  file="$APP_DIR/contract/$name.compact"
  if command -v code >/dev/null 2>&1; then code -- "$file" >/dev/null 2>&1 &
  elif command -v codium >/dev/null 2>&1; then codium -- "$file" >/dev/null 2>&1 &
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$file" >/dev/null 2>&1 &
  else show_message info "Open this contract in your preferred editor:\n$file"; fi
}
inspect_artifacts() {
  local name folder result output
  name="$(choose_contract)" || return 0
  folder="$APP_DIR/managed/$name"
  [[ "$name" != coxy-issuer ]] || folder="$APP_DIR/managed/coxy-test"
  if [[ ! -s "$folder/contract/index.js" ]]; then
    show_message info "No successful compilation found for $name.\nFirst choose Compile.\nExpected folder:\n$folder"
    return 0
  fi
  output="$(bash "$CLI" artifacts "$name" 2>&1)" || { show_message error "$output"; return 1; }
  local tempfile
  tempfile="$(mktemp)"
  printf '%s\n' "$output" > "$tempfile"
  result=0
  yad --text-info --no-markup --title="Compiled files: $name" --width=930 --height=530 \
    --button='Open VS Code:10' --button='Open Folder:12' --button='Close:0' \
    --filename="$tempfile" >/dev/null 2>&1 || result=$?
  rm -f -- "$tempfile"
  case "$result" in
    10)
      if command -v code >/dev/null 2>&1; then code -- "$folder" >/dev/null 2>&1 &
      else show_message info "VS Code CLI is unavailable. Open this directory manually:\n$folder"; fi ;;
    12)
      if command -v xdg-open >/dev/null 2>&1; then xdg-open "$folder" >/dev/null 2>&1 &
      elif command -v explorer.exe >/dev/null 2>&1 && command -v wslpath >/dev/null 2>&1; then explorer.exe "$(wslpath -w "$folder")" >/dev/null 2>&1 &
      else show_message info "Open directory:\n$folder"; fi ;;
  esac
}
terminal_action() {
  local action="$1" name="${2:-}"
  local helper="$ROOT/gui/terminal-action.sh"
  local -a command=(bash "$helper" "$action" "$name")
  if command -v gnome-terminal >/dev/null 2>&1; then gnome-terminal -- "${command[@]}" &
  elif command -v konsole >/dev/null 2>&1; then konsole -e "${command[@]}" &
  elif command -v xfce4-terminal >/dev/null 2>&1; then xfce4-terminal --disable-server -x "${command[@]}" &
  elif command -v xterm >/dev/null 2>&1; then xterm -e "${command[@]}" &
  elif command -v x-terminal-emulator >/dev/null 2>&1; then x-terminal-emulator -e "${command[@]}" &
  else show_message info "No supported terminal emulator found. Open your existing terminal and run:\n\nbash '$helper' '$action' '$name'"; return 1; fi
}
show_help() {
  show_message info "Desktop controls compile contracts and open source/build folders.\nWallet recovery, sync, DUST registration and deployment use a LOCAL terminal.\n\nYour workspace: $APP_DIR\nCompiled outputs: $APP_DIR/managed/\n\nTo use the original guided course:\nbash '$ROOT/start.sh' --resume\n\nYAD Guide: https://yad-guide.ingk.se/"
}
main() {
  local picked saved stage_summary raw_stages count_stages
  yad --question --no-markup --title="$TITLE" --width=640 \
    --text='Welcome to Coxy Midnight - simplified for new developers\n\nCreate, compile, inspect and deploy simple smart contracts quickly.\n\nAll blockchain transactions require explicit approval in a local terminal.' \
    --button='Start:0' --button='Exit:1' >/dev/null 2>&1 || return 0
  while true; do
    saved="$(node "$ROOT/modules/student-session.mjs" peek 2>/dev/null || true)"
    stage_summary=''
    raw_stages="$(node "$ROOT/modules/student-session.mjs" load-lines 2>/dev/null || true)"
    if [[ -n "$raw_stages" ]]; then
      count_stages=0
      while IFS= read -r progress_status; do
        case "$progress_status" in done) count_stages=$((count_stages+1));; esac
      done < <(printf '%s\n' "$raw_stages" | tail -n 9)
      stage_summary="Completed stages: $count_stages/9 (wallet and deployment must be verified)"
    fi
    picked="$(yad --list --no-markup --title="$TITLE" --width="$WIDTH" --height=620 \
      --text="Workspace: $APP_DIR
${saved:-No saved course}
$stage_summary

Select an action (double-click or choose Open)." \
      --column='Code' --column='Task' --column='Description' --print-column=1 \
      --button='Open:0' --button='Exit:1' \
      'guided' 'Resume guided course A-I' 'Uses saved stage checkpoint in terminal' \
      'new' 'Create contract' 'Choose a beginner template and compile' \
      'compile' 'Compile existing contract' 'Generates prover and verifier files' \
      'source' 'Open .compact source' 'VS Code, VSCodium or default editor' \
      'artifacts' 'Inspect compiled folder' 'See contract/, keys/, zkir/ and compiler/' \
      'funding' 'Show wallet address and faucet' 'Public details only; no password' \
      'wallet' 'Create or verify encrypted wallet' 'Runs private operation in terminal' \
      'ready' 'Check tNIGHT / DUST readiness' 'Uses secure terminal and live SDK' \
      'status' 'Check DUST registration receipt' 'Read-only; no new transaction' \
      'dust' 'Register NIGHT for DUST' 'Real transaction; separate numeric approval' \
      'deploy' 'Deploy compiled contract' 'Real Preview transaction; explicit approval' \
      'interact' 'Interact with deployed contracts' 'Inspect state, call Hello, receipts, reconcile' \
      'repair' 'Repair missing SDK export' 'Backup and merge diagnostic export' \
      'help' 'Help and folder locations' 'Learn what is stored where' \
      'quit' 'Exit' 'Preserves wallet and student checkpoints')" || return 0
    picked="${picked%%|*}"; picked="${picked%$'\n'}"
    case "$picked" in
      guided) terminal_action resume || true ;;
      new) create_contract || true ;;
      compile) compile_contract || true ;;
      source) open_source || true ;;
      artifacts) inspect_artifacts || true ;;
      funding) run_task 'Public wallet address / faucet' bash "$CLI" wallet-funding || true ;;
      wallet) terminal_action wallet-init || true ;;
      ready) terminal_action wallet-ready || true ;;
      status) terminal_action registration-status || true ;;
      dust) terminal_action register-dust || true ;;
      deploy) local name; name="$(choose_contract)" && terminal_action deploy "$name" || true ;;
      interact) bash "$ROOT/gui/interaction.sh" || true ;;
      repair) terminal_action repair || true ;;
      help) show_help ;;
      quit|'') return 0 ;;
      *) show_message error 'Choose a task from the list.' ;;
    esac
  done
}
main
