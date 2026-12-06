#!/usr/bin/env bash
# Human-readable error guidance. Input is a LOCAL compiler/test log, not secret files.
set -Eeuo pipefail
if [[ $# -ne 1 || ! -f "$1" ]]; then echo 'USAGE: explain-error.sh PATH_TO_PUBLIC_BUILD_LOG' >&2; exit 2; fi
log="$1"
echo
echo '=== COXY ERROR EXPLANATION ==='
if grep -Eqi '(language version.*mismatch|pragma language_version)' "$log"; then
  echo 'WHAT: This contract declares a Compact language version the compiler does not accept.'
  echo 'WHY: Each Midnight ledger toolchain supports a specific language version.'
  echo 'HOW: Check line 1. For Compact compiler 0.37.0 use pragma language_version 0.29;'
  echo 'TRY: compact update 0.37.0; compact compile --version'
elif grep -Eqi '(unbound identifier|undefined (variable|type)|unknown name)' "$log"; then
  echo 'WHAT: The contract uses an unknown identifier/type.'
  echo 'WHY: A missing import, typo or unsupported Compact feature is likely.'
  echo 'HOW: Check the reported line and Compact language reference; import CompactStandardLibrary if needed.'
elif grep -Eqi '(failed assert|assertion failed)' "$log"; then
  echo 'WHAT: A contract assertion rejected its inputs or current ledger state.'
  echo 'WHY: The transaction conditions are not satisfied.'
  echo 'HOW: Inspect the circuit assert message and expected state; never remove security checks just to pass.'
elif grep -Eqi '(cannot find module|ERR_MODULE_NOT_FOUND)' "$log"; then
  echo 'WHAT: Required generated code or an npm dependency is missing.'
  echo 'HOW: Run bash start.sh, then compile the named contract again. Do not use --force on npm conflicts.'
elif grep -Eqi '(permission denied|EACCES)' "$log"; then
  echo 'WHAT: This folder cannot be written by your user.'
  echo 'HOW: Work under your Ubuntu home directory, e.g. ~/midnight, not an administrator-only directory.'
elif grep -Eqi '(ENOSPC|no space left)' "$log"; then
  echo 'WHAT: There is not enough free disk space for proving artifacts.'
  echo 'HOW: Check df -h. Free disk space before repeating key generation.'
elif grep -Eqi '(timeout|ETIMEDOUT|network is unreachable|DNS)' "$log"; then
  echo 'WHAT: A network download or endpoint timed out.'
  echo 'HOW: Check internet/DNS or retry after service recovery. Do not resubmit ambiguous chain transactions.'
else
  echo 'WHAT: The compiler returned a failure not yet recognized by the student assistant.'
  echo 'HOW: Check the FIRST compiler error line above; inspect its file and line number.'
  echo 'Read docs/FRESH-STUDENT-TUTORIAL.md for common explanations.'
fi
printf 'If you ask for help, share ONLY nonsecret compiler error lines. Never share wallet files.\n'
