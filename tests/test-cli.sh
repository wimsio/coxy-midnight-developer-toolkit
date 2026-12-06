#!/usr/bin/env bash
set -Eeuo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
bash -n "$root/coxy-issuer.sh"
bash -n "$root/lib/setup-legacy-v1.sh"
for f in "$root"/modules/*.mjs "$root"/tests/*.mjs; do node --check "$f"; done
bash "$root/coxy-issuer.sh" --help | grep -q 'register-dust --execute'
node "$root/tests/test-issuer-offline.mjs"
# Check that noninteractive calls never broadcast without a human authorization.
tmp="$(mktemp -d)"; trap 'rm -rf -- "$tmp"' EXIT
set +e
out="$(COXY_ISSUER_APP_DIR="$tmp" node "$root/modules/issuer-main.mjs" deploy 2>&1)"; code=$?
set -e
[[ "$code" -ne 0 && "$out" == *'pass --execute'* ]]
set +e
out="$(COXY_ISSUER_APP_DIR="$tmp" node "$root/modules/issuer-main.mjs" mint 1000 2>&1)"; code=$?
set -e
[[ "$code" -ne 0 && "$out" == *'pass --execute'* ]]
set +e
out="$(COXY_ISSUER_APP_DIR="$tmp" node "$root/modules/issuer-main.mjs" transfer mn_shield-addr_preview1qqqqqqqqqqqqqq 1 --execute 2>&1)"; code=$?
set -e
[[ "$code" -ne 0 && "$out" == *'INTERACTIVE_TTY'* ]]
printf 'PASS: issuer authorization guards and syntax checks\n'
bash "$root/tests/test-student-compile.sh"
# Windows launcher must exist, use WSL, and not use execution-string evaluation.
grep -q 'wsl.exe' "$root/coxy-issuer-windows.ps1"
bash -n "$root/tests/student-acceptance.sh"
if grep -Eq 'Invoke-Expression|iex\(' "$root/coxy-issuer-windows.ps1"; then
  printf 'FAIL: unsafe Windows launcher command evaluation\n' >&2; exit 1
fi
printf 'PASS: Windows launcher static safety checks (not a Windows execution test)\n'
