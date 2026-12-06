#!/usr/bin/env bash
# Mock YAD GUI acceptance - no real GTK, wallet unlock, proof or transaction.
set -Eeuo pipefail
root="$(cd "$(dirname "$0")/.." && pwd -P)"
tmp="$(mktemp -d)"; trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/fixture/gui" "$tmp/mockbin" "$tmp/home" \
  "$tmp/app/student-deployments" "$tmp/app/contract" "$tmp/app/managed/hello-deployed/contract"
cp "$root/gui/interaction.sh" "$tmp/fixture/gui/interaction.sh"
cat > "$tmp/fixture/coxy-issuer.sh" <<'SH'
#!/usr/bin/env bash
printf 'ACTION:%s\n' "$*" >> "$COXY_GUI_ACTIONS"
printf 'PUBLIC RESULT: %s\n' "$*"
SH
cat > "$tmp/mockbin/id" <<'SH'
#!/usr/bin/env bash
[[ "${1:-}" == -u ]] && { echo 1001; exit 0; }
exec /usr/bin/id "$@"
SH
cat > "$tmp/mockbin/yad" <<'SH'
#!/usr/bin/env bash
printf 'YAD:%s\n' "$*" >> "$COXY_GUI_LOG"
for arg in "$@"; do
  if [[ "$arg" == --column=Contract ]]; then
    printf 'hello-deployed|\n'; exit 0
  fi
done
for arg in "$@"; do
  if [[ "$arg" == --column=Action ]]; then
    c=0; [[ -f "$COXY_GUI_COUNT" ]] && IFS= read -r c < "$COXY_GUI_COUNT"
    c=$((c+1)); printf '%s\n' "$c" > "$COXY_GUI_COUNT"
    case "$c" in
      1) echo 'state|' ;; 2) echo 'call|' ;; 3) echo 'status|' ;;
      4) echo 'receipts|' ;; 5) echo 'reconcile|' ;; *) echo 'exit|' ;;
    esac
    exit 0
  fi
done
for arg in "$@"; do
  [[ "$arg" == --question ]] && exit 0
  [[ "$arg" == --text-info ]] && exit 0
done
exit 0
SH
cat > "$tmp/mockbin/gnome-terminal" <<'SH'
#!/usr/bin/env bash
printf 'TERMINAL:%s\n' "$*" >> "$COXY_GUI_ACTIONS"
SH
printf 'pragma language_version 0.29;\n' > "$tmp/app/contract/hello-deployed.compact"
printf 'export class Contract {}\n' > "$tmp/app/managed/hello-deployed/contract/index.js"
printf '{"status":"CONTRACT_STATE_READ_CONFIRMED"}\n' > "$tmp/app/student-deployments/hello-deployed.preview.json"
chmod +x "$tmp/mockbin"/* "$tmp/fixture/coxy-issuer.sh" "$tmp/fixture/gui/interaction.sh"
export PATH="$tmp/mockbin:$PATH" HOME="$tmp/home" DISPLAY=':mocked'
export COXY_ISSUER_APP_DIR="$tmp/app" COXY_GUI_LOG="$tmp/yad.log" COXY_GUI_COUNT="$tmp/yad.count" COXY_GUI_ACTIONS="$tmp/actions.log"
bash "$tmp/fixture/gui/interaction.sh" >"$tmp/test.out" 2>&1
for cmd in 'contract-state hello-deployed' 'interaction-status hello-deployed' \
  'interaction-history hello-deployed' 'interaction-reconcile hello-deployed'; do
  grep -qx "ACTION:$cmd" "$COXY_GUI_ACTIONS"
done
grep -q 'TERMINAL:.*contract-call hello-deployed' "$COXY_GUI_ACTIONS"
grep -q -- '--text-info' "$COXY_GUI_LOG"
grep -q -- '--column=Contract' "$COXY_GUI_LOG"
# A record without an existing compiled artifact cannot be selected.
rm -f "$tmp/app/managed/hello-deployed/contract/index.js"
: > "$COXY_GUI_ACTIONS"
bash "$tmp/fixture/gui/interaction.sh" >"$tmp/empty.out" 2>&1
[[ ! -s "$COXY_GUI_ACTIONS" ]]
echo 'PASS: YAD interaction desktop read-only actions, safe local-terminal delegation, deployed record guards.'
