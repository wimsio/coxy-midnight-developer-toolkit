#!/usr/bin/env bash
# v2.1.2: contract editor tests with a mock VS Code executable. NO GUI opens.
set -Eeuo pipefail
root="$(cd "$(dirname "$0")/.." && pwd -P)"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/student app"
cat > "$tmp/bin/id" <<'MOCKID'
#!/usr/bin/env bash
[[ "${1:-}" == -u ]] && { echo 1001; exit 0; }
exec /usr/bin/id "$@"
MOCKID
cat > "$tmp/bin/code" <<'MOCKCODE'
#!/usr/bin/env bash
set -Eeuo pipefail
[[ "$#" -eq 1 && -s "$1" && "$1" == *.compact ]] || exit 9
printf '%s\n' "$1" >> "$MOCK_EDITOR_LOG"
MOCKCODE
cat > "$tmp/bin/compact" <<'MOCKCOMPACT'
#!/usr/bin/env bash
set -Eeuo pipefail
if [[ "${1:-}" == compile && "${2:-}" == --version ]]; then echo 0.37.0; exit 0; fi
[[ "${1:-}" == compile && "$#" -eq 3 ]] || exit 2
mkdir -p "$3/compiler" "$3/contract"
printf '{"runtime-version":"0.22.0"}\n' > "$3/compiler/contract-info.json"
printf 'export class Contract {}\n' > "$3/contract/index.js"
MOCKCOMPACT
cat > "$tmp/bin/brokeneditor" <<'MOCKFAIL'
#!/usr/bin/env bash
exit 3
MOCKFAIL
chmod +x "$tmp/bin"/*
export PATH="$tmp/bin:$PATH"
export COXY_ISSUER_APP_DIR="$tmp/student app"
export COXY_ISSUER_VAULT_DIR="$tmp/unused-vault"
export MOCK_EDITOR_LOG="$tmp/editor-opened.txt"
cli="$root/coxy-issuer.sh"
assertions=0
bash "$cli" new demo --template counter >/dev/null
bash "$cli" compile demo >/dev/null
bash "$cli" edit demo.compact --editor code > "$tmp/out"
[[ "$(cat "$MOCK_EDITOR_LOG")" == "$tmp/student app/contract/demo.compact" ]]
grep -q 'Editor command finished' "$tmp/out"
assertions=$((assertions+2))
if bash "$cli" edit demo --editor 'code;rm -rf /tmp/unsafe' > "$tmp/rejected" 2>&1; then
  echo 'FAIL: shell metacharacter editor accepted' >&2; exit 1
fi
[[ "$(wc -l < "$MOCK_EDITOR_LOG")" -eq 1 ]]
assertions=$((assertions+2))
if bash "$cli" edit ../unsafe --editor code >/dev/null 2>&1; then
  echo 'FAIL: contract path traversal accepted' >&2; exit 1
fi
if bash "$cli" edit missing --editor code >/dev/null 2>&1; then
  echo 'FAIL: missing source accepted' >&2; exit 1
fi
if bash "$cli" edit demo --editor brokeneditor >/dev/null 2>&1; then
  echo 'FAIL: failed editor treated as success' >&2; exit 1
fi
[[ -s "$tmp/student app/contract/demo.compact" ]]
[[ ! -e "$tmp/unused-vault/wallet.enc.json" ]]
assertions=$((assertions+5))
if command -v script >/dev/null 2>&1; then
  # Template -> create -> compile -> choose VS Code -> return to main menu.
  printf '1\n1\nmy-hello\n1\n\n0\n' | script -q -e -c "bash '$cli' guided" /dev/null > "$tmp/guided-output" 2>&1
  [[ -s "$tmp/student app/contract/my-hello.compact" ]]
  [[ -s "$tmp/student app/managed/my-hello/contract/index.js" ]]
  grep -q 'OPEN CONTRACT IN EDITOR' "$tmp/guided-output"
  grep -q 'Visual Studio Code' "$tmp/guided-output"
  grep -qF "$tmp/student app/contract/my-hello.compact" "$MOCK_EDITOR_LOG"
  assertions=$((assertions+5))
  # Menu option 7: edit existing source without recompiling it.
  hash_before="$(sha256sum "$tmp/student app/managed/my-hello/contract/index.js" | cut -d' ' -f1)"
  printf '7\nmy-hello\n1\n0\n' | script -q -e -c "bash '$cli' guided" /dev/null > "$tmp/existing" 2>&1
  grep -q 'Open an existing contract' "$tmp/existing"
  [[ "$(sha256sum "$tmp/student app/managed/my-hello/contract/index.js" | cut -d' ' -f1)" == "$hash_before" ]]
  [[ "$(grep -Fc "$tmp/student app/contract/my-hello.compact" "$MOCK_EDITOR_LOG")" -eq 2 ]]
  assertions=$((assertions+3))
  # Missing program -> human-readable error -> skip safely.
  printf '7\ndemo\n9\ncoxy-missing-editor-xyz\n0\n0\n' | script -q -e -c "bash '$cli' guided" /dev/null > "$tmp/missing" 2>&1
  grep -q 'was not found' "$tmp/missing"
  grep -q 'Editor skipped' "$tmp/missing"
  assertions=$((assertions+2))
  # Menu option 2 must also offer the editor after successful compilation.
  printf '2\ncounter\noption2\n0\n0\n' | script -q -e -c "bash '$cli' guided" /dev/null > "$tmp/option2" 2>&1
  grep -q 'OPEN CONTRACT IN EDITOR' "$tmp/option2"
  [[ -s "$tmp/student app/contract/option2.compact" ]]
  assertions=$((assertions+2))
else
  echo 'SKIP: pseudo-terminal menu editor test (script utility unavailable)'
fi
echo "PASS: $assertions editor assertions (named source, VS Code choice, menu 7, options, error handling, no secrets)."
