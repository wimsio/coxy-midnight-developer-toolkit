#!/usr/bin/env bash
# Restore a missing named SDK transport-diagnostic export without overwriting other local edits.
# No wallet files, passwords, addresses or transactions are touched.
set -Eeuo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
APP_DIR="${COXY_ISSUER_APP_DIR:-}"
if [[ -z "$APP_DIR" && -f "$ROOT/.coxy-workspace" && ! -L "$ROOT/.coxy-workspace" ]]; then
  IFS= read -r APP_DIR < "$ROOT/.coxy-workspace" || true
fi
APP_DIR="${APP_DIR:-$HOME/midnight/issuer-app}"
[[ "$APP_DIR" == /* && "$APP_DIR" != '/' && "$APP_DIR" != "$HOME" ]] || { echo 'Unsafe workspace path.' >&2; exit 2; }
TARGET="$APP_DIR/modules/sync-feedback.mjs"
[[ -f "$TARGET" && ! -L "$TARGET" && ! -L "$APP_DIR" && ! -L "$APP_DIR/modules" ]] || { echo "Module not found or unsafe: $TARGET" >&2; exit 2; }
command -v node >/dev/null || { echo 'Node.js must be installed before repair.' >&2; exit 2; }
exports_ok() {
  COXY_SYNC_MODULE="$TARGET" node --input-type=module <<'NODE'
import {pathToFileURL} from 'node:url';
const m=await import(pathToFileURL(process.env.COXY_SYNC_MODULE).href);
const expected=['syncTimeoutSeconds','isRoutineSdkSyncWarning','isRoutineTransportNotice','syncAdvice'];
if(expected.every(k=>typeof m[k] === 'function')) { console.log('PASS: all four diagnostic exports are present'); process.exit(0); }
console.error('Missing or invalid diagnostic exports:',expected.filter(k=>typeof m[k]!=='function').join(', '));
process.exit(3);
NODE
}
if exports_ok; then echo 'No repair needed.'; exit 0; fi
# The compatibility shim is deliberately narrow. Other missing exports require manual review.
if grep -Eq '(^|[[:space:]])(function|const|let|var)[[:space:]]+isRoutineTransportNotice([[:space:]]|\()' "$TARGET"; then
  echo 'An existing isRoutineTransportNotice declaration is present but may not be exported.' >&2
  echo 'Refusing automatic edit; merge the export declaration manually.' >&2
  exit 2
fi
if ! grep -q 'export function syncTimeoutSeconds' "$TARGET" ||
   ! grep -q 'export function isRoutineSdkSyncWarning' "$TARGET" ||
   ! grep -q 'export function syncAdvice' "$TARGET"; then
  echo 'Other expected exports are missing. Refusing a partial repair.' >&2
  exit 2
fi
printf '\nThe installed issuer module is missing isRoutineTransportNotice.\n'
printf 'File: %s\n' "$TARGET"
printf 'A timestamped backup will be created next to this file.\n'
if [[ "${COXY_REPAIR_TEST_CONFIRM:-}" != '1' ]]; then
  [[ -t 0 ]] || { echo 'Interactive confirmation required.' >&2; exit 2; }
  IFS= read -r -p '1 = Back up and append the verified missing export, 0 = Cancel [0]: ' answer || answer=0
  [[ "$answer" == 1 ]] || { echo 'Cancelled. No files changed.'; exit 0; }
fi
backup="$TARGET.backup.$(date -u +%Y%m%dT%H%M%SZ).$$"
cp -p -- "$TARGET" "$backup"
TEMP="$(mktemp "${TARGET}.repair.XXXXXXXX")"
trap 'rm -f -- "$TEMP"' EXIT
cat "$TARGET" > "$TEMP"
cat >> "$TEMP" <<'JS'

// Compatibility export added by Coxy Midnight Toolkit repair-sync-feedback.
// Summarizes ONLY known RPC notices; never treats an unsynced wallet as ready.
export function isRoutineTransportNotice(args) {
  const line = (Array.isArray(args) ? args : [args]).map(v => String(v)).join(' ');
  return /(?:RPC-CORE:|API-WS:).*disconnected from wss:\/\/rpc\.preview\.midnight\.network\/.*(?:1000|1006)/.test(line);
}
JS
if ! node --check "$TEMP" 2>/dev/null; then
  # Node.js may refuse a .XXXXXXXX extension; syntax-check from stdin.
  if ! node --check --input-type=module < "$TEMP"; then
    echo "Repaired module failed syntax validation. Original left untouched. Backup: $backup" >&2
    exit 1
  fi
fi
chmod 600 "$TEMP"
mv -f -- "$TEMP" "$TARGET"
if ! exports_ok; then
  cp -p -- "$backup" "$TARGET"
  echo 'Export check failed; original restored.' >&2
  exit 1
fi
printf 'PASS: safe export repair applied. Backup: %s\n' "$backup"
printf 'Next: bash "%s/coxy-issuer.sh" wallet-ready\n' "$ROOT"
