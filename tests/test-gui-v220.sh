#!/usr/bin/env bash
# GUI smoke test uses fake YAD (no GTK/display/credentials/network) and fake compiler.
set -Eeuo pipefail
root="$(cd "$(dirname "$0")/.." && pwd -P)"
tmp="$(mktemp -d)"; trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/app/modules" "$tmp/home" "$tmp/app/contract"
cat > "$tmp/bin/id" <<'SH'
#!/usr/bin/env bash
[[ "${1:-}" == -u ]] && { echo 1001; exit 0; }
exec /usr/bin/id "$@"
SH
cat > "$tmp/bin/yad" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$COXY_TEST_YAD_LOG"
for arg in "$@"; do [[ "$arg" == --progress ]] && { cat >/dev/null; exit 0; }; done
for arg in "$@"; do [[ "$arg" == --form ]] && { printf 'counter|my-gui-example|\n'; exit 0; }; done
for arg in "$@"; do [[ "$arg" == --question ]] && exit 0; done
for arg in "$@"; do
  if [[ "$arg" == --column=Code ]]; then
    count=0
    [[ -f "$COXY_TEST_MENU_COUNT" ]] && IFS= read -r count < "$COXY_TEST_MENU_COUNT"
    count=$((count + 1)); printf '%s\n' "$count" > "$COXY_TEST_MENU_COUNT"
    case "$count" in 1) printf 'new|\n';; 2) printf 'artifacts|\n';; *) printf 'quit|\n';; esac
    exit 0
  fi
done
for arg in "$@"; do [[ "$arg" == --list ]] && { printf 'my-gui-example|\n'; exit 0; }; done
exit 0
SH
cat > "$tmp/bin/compact" <<'SH'
#!/usr/bin/env bash
set -Eeuo pipefail
if [[ "${1:-}" == compile && "${2:-}" == --version ]]; then echo '0.37.0'; exit 0; fi
[[ "${1:-}" == compile && "$#" -eq 3 ]] || exit 1
mkdir -p "$3/compiler" "$3/contract" "$3/keys" "$3/zkir"
printf '{"runtime-version":"0.22.0"}\n' > "$3/compiler/contract-info.json"
printf 'export class Contract {}\n' > "$3/contract/index.js"
SH
chmod +x "$tmp/bin"/*
export PATH="$tmp/bin:$PATH" HOME="$tmp/home" DISPLAY=':mocked'
export COXY_ISSUER_APP_DIR="$tmp/app" COXY_TEST_YAD_LOG="$tmp/yad.log" COXY_TEST_MENU_COUNT="$tmp/menu.count"
bash "$root/gui.sh" > "$tmp/gui.stdout" 2>&1
[[ -f "$tmp/app/contract/my-gui-example.compact" ]]
[[ -s "$tmp/app/managed/my-gui-example/contract/index.js" ]]
grep -q -- '--progress' "$tmp/yad.log"
grep -q -- '--column=Code' "$tmp/yad.log"
grep -q -- 'Compiled files: my-gui-example' "$tmp/yad.log"
[[ ! -e "$tmp/home/.local/share/coxy-midnight-issuer/preview/wallet.enc.json" ]]
# Repair a legacy locally edited module missing ONE export. Passwords/keys are not accessed.
cat > "$tmp/app/modules/sync-feedback.mjs" <<'JS'
export function syncTimeoutSeconds() {return 240;}
export function isRoutineSdkSyncWarning() {return false;}
export function syncAdvice() {return 'pending';}
JS
export COXY_REPAIR_TEST_CONFIRM=1
bash "$root/scripts/repair-sync-feedback.sh" > "$tmp/repair.log" 2>&1
[[ -s "$tmp/app/modules/sync-feedback.mjs" ]]
ls "$tmp/app/modules/sync-feedback.mjs.backup."* >/dev/null
COXY_SYNC_MODULE="$tmp/app/modules/sync-feedback.mjs" node --input-type=module <<'JS'
import {pathToFileURL} from 'node:url';
const m=await import(pathToFileURL(process.env.COXY_SYNC_MODULE));
if(typeof m.isRoutineTransportNotice!=='function')process.exit(1);
if(!m.isRoutineTransportNotice(['RPC-CORE: disconnected from wss://rpc.preview.midnight.network/: 1006:: Abnormal Closure']))process.exit(1);
if(m.isRoutineTransportNotice(['other error']))process.exit(1);
JS
bash "$root/scripts/repair-sync-feedback.sh" > "$tmp/second.log" 2>&1
grep -q 'No repair needed' "$tmp/second.log"
# Do not modify an existing declaration that was merely not exported.
cat > "$tmp/app/modules/sync-feedback.mjs" <<'JS'
function isRoutineTransportNotice() {return true;}
export function syncTimeoutSeconds() {return 240;}
export function isRoutineSdkSyncWarning() {return false;}
export function syncAdvice() {return 'pending';}
JS
if bash "$root/scripts/repair-sync-feedback.sh" > "$tmp/unsafe.log" 2>&1; then
  echo 'FAIL: repair should refuse conflicting existing definition' >&2; exit 1
fi
grep -q 'Refusing automatic edit' "$tmp/unsafe.log"
echo 'PASS: YAD student template/compile/artifact GUI smoke; missing-export safe repair/idempotence/conflict guards.'
