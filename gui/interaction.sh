#!/usr/bin/env bash
# Coxy Midnight deployed-contract interaction desktop (read-only graphical actions;
# state-changing calls run in an explicitly approved local terminal).
set -Eeuo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
CLI="$ROOT/coxy-issuer.sh"
TITLE='Coxy Midnight | Deployed Contracts'
case "${1:-}" in
  --help|-h)
    echo 'Usage: bash gui/interaction.sh [--check]'; echo 'YAD dialog for existing deployed Preview contracts.'; exit 0 ;;
  --check)
    command -v yad >/dev/null && [[ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]] && exit 0
    echo 'YAD desktop and DISPLAY/WAYLAND_DISPLAY are required.' >&2; exit 2 ;;
  '') ;;
  *) echo 'Unknown option' >&2; exit 2 ;;
esac
[[ "$(id -u)" != 0 ]] || { echo 'Do not run as root.' >&2; exit 2; }
command -v yad >/dev/null || { echo 'Install YAD: sudo apt install yad' >&2; exit 2; }
[[ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]] || { echo 'A graphical desktop or WSLg is required.' >&2; exit 2; }
if [[ -n "${COXY_ISSUER_APP_DIR:-}" ]]; then
  APP_DIR="$COXY_ISSUER_APP_DIR"
elif [[ -f "$ROOT/.coxy-workspace" && ! -L "$ROOT/.coxy-workspace" ]]; then
  IFS= read -r APP_DIR < "$ROOT/.coxy-workspace" || true
else
  APP_DIR="$HOME/midnight/issuer-app"
fi
[[ "$APP_DIR" == /* && "$APP_DIR" != '/' && "$APP_DIR" != "$HOME" && "$APP_DIR" != *$'\n'* && "$APP_DIR" != *public_html* ]] || {
  echo 'Unsafe workspace path' >&2; exit 2;
}
export COXY_ISSUER_APP_DIR="$APP_DIR"
name=''
valid_deployed() {
  local n="$1"
  [[ "$n" =~ ^[A-Za-z][A-Za-z0-9_-]{0,63}$ ]] || return 1
  [[ -f "$APP_DIR/student-deployments/$n.preview.json" && ! -L "$APP_DIR/student-deployments/$n.preview.json" ]] || return 1
  [[ -f "$APP_DIR/contract/$n.compact" && ! -L "$APP_DIR/contract/$n.compact" ]] || return 1
  [[ -s "$APP_DIR/managed/$n/contract/index.js" && ! -L "$APP_DIR/managed/$n/contract/index.js" ]] || return 1
}
show_text() {
  local heading="$1" file="$2"
  yad --text-info --no-markup --title="$TITLE | $heading" --width=970 --height=580 \
      --fontname='Monospace 11' --filename="$file" --button='Back:0' >/dev/null 2>&1 || true
}
show_notice() {
  yad --info --no-markup --title="$TITLE" --width=680 --text="$1" --button='Close:0' >/dev/null 2>&1 || true
}
choose_deployed() {
  local file n result
  local -a rows=()
  for file in "$APP_DIR"/student-deployments/*.preview.json; do
    [[ -f "$file" && ! -L "$file" ]] || continue
    n="$(basename "$file" .preview.json)"
    valid_deployed "$n" || continue
    rows+=("$n" 'Preview deployment recorded')
  done
  if ((${#rows[@]} == 0)); then
    show_notice "No deployed Preview contract records were found.\n\nUse the CLI/Guided lesson to compile and deploy a contract first."
    return 1
  fi
  result="$(yad --list --no-markup --title='Choose a deployed contract' --width=740 --height=470 \
      --text='Select a previously recorded Preview deployment.' \
      --column='Contract' --column='Record' --print-column=1 \
      --button='Select:0' --button='Cancel:1' "${rows[@]}" 2>/dev/null)" || return 1
  result="${result%%|*}"; result="${result%$'\n'}"
  valid_deployed "$result" || return 1
  name="$result"
}
read_operation() {
  local task="$1" heading="$2" tmp status=0
  tmp="$(mktemp "${TMPDIR:-/tmp}/coxy-interact.XXXXXXXX")"
  chmod 600 "$tmp"
  case "$task" in
    state) bash "$CLI" contract-state "$name" >"$tmp" 2>&1 || status=$? ;;
    status) bash "$CLI" interaction-status "$name" >"$tmp" 2>&1 || status=$? ;;
    history) bash "$CLI" interaction-history "$name" >"$tmp" 2>&1 || status=$? ;;
    reconcile) bash "$CLI" interaction-reconcile "$name" >"$tmp" 2>&1 || status=$? ;;
    *) rm -f -- "$tmp"; return 2 ;;
  esac
  if ((status)); then printf '\nOperation is unverified (exit %s). No new transaction was sent.\n' "$status" >> "$tmp"; fi
  show_text "$heading" "$tmp"
  rm -f -- "$tmp"
  return 0
}
call_in_terminal() {
  local answer helper="$ROOT/gui/terminal-action.sh"
  answer="$(yad --question --no-markup --title="$TITLE" --width=670 \
    --text="You are about to open a PUBLIC state-changing call for:\n$name\n\nThe next terminal will request a local wallet password and separate visible 1/0 approval.\nNo transaction is submitted by this window." \
    --button='Continue to secure terminal:0' --button='Cancel:1' 2>/dev/null)" || return 0
  local -a cmd=(bash "$helper" contract-call "$name")
  if command -v gnome-terminal >/dev/null; then gnome-terminal -- "${cmd[@]}" &
  elif command -v konsole >/dev/null; then konsole -e "${cmd[@]}" &
  elif command -v xterm >/dev/null; then xterm -e "${cmd[@]}" &
  elif command -v x-terminal-emulator >/dev/null; then x-terminal-emulator -e "${cmd[@]}" &
  else
    show_notice "No supported terminal was detected. Open a local terminal and run:\n\nbash ./coxy-issuer.sh contract-call $name"
  fi
}
choose_deployed || exit 0
while true; do
  choice="$(yad --list --no-markup --title="$TITLE | $name" --width=900 --height=550 \
    --text="Contract: $name\nNetwork: Midnight Preview\n\nState reads are public; calls are submitted ONLY after separate wallet and 1/0 approval." \
    --column='Action' --column='Operation' --column='Safety' --print-column=1 \
    --button='Open:0' --button='Close:1' \
    'state' 'Inspect public ledger state' 'Read-only; no password' \
    'call' 'Call Hello World storeMessage' 'New transaction; terminal confirmation' \
    'status' 'Check pending interaction status' 'Read-only; no transaction' \
    'receipts' 'Browse verified receipts' 'Read-only' \
    'reconcile' 'Reconcile uncertain call' 'Read-only chain/indexer check' \
    'change' 'Choose another deployed contract' 'Switch workspace selection' \
    'exit' 'Close interaction app' 'No changes' 2>/dev/null)" || exit 0
  choice="${choice%%|*}"; choice="${choice%$'\n'}"
  case "$choice" in
    state) read_operation state 'Public state' ;;
    call) call_in_terminal ;;
    status) read_operation status 'Transaction status' ;;
    receipts) read_operation history 'Verified receipts' ;;
    reconcile) read_operation reconcile 'Reconciliation status' ;;
    change) choose_deployed || exit 0 ;;
    exit|'') exit 0 ;;
    *) show_notice 'Select an item from the list.' ;;
  esac
done
