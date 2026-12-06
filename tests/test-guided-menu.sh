#!/usr/bin/env bash
# Run the guided menu under a pseudo-TTY with a fake local compiler.
# No network, wallet, Docker or blockchain transactions.
set -Eeuo pipefail
root="$(cd "$(dirname "$0")/.." && pwd -P)"
if ! command -v script >/dev/null 2>&1; then
  echo 'SKIP: pseudo-terminal test requires the util-linux script command'
  exit 0
fi
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/app"
cat > "$tmp/bin/id" <<'MOCKID'
#!/usr/bin/env bash
[[ "${1:-}" == -u ]] && { echo 1001; exit 0; }
exec /usr/bin/id "$@"
MOCKID
cat > "$tmp/bin/compact" <<'MOCKCOMPACT'
#!/usr/bin/env bash
set -Eeuo pipefail
if [[ "${1:-}" == compile && "${2:-}" == --version ]]; then echo '0.37.0'; exit 0; fi
[[ "${1:-}" == compile && "$#" -eq 3 ]] || exit 1
mkdir -p "$3/compiler" "$3/contract"
printf '{"runtime-version":"0.22.0"}\n' > "$3/compiler/contract-info.json"
printf 'export class Contract {}\n' > "$3/contract/index.js"
MOCKCOMPACT
chmod +x "$tmp/bin/id" "$tmp/bin/compact"
export PATH="$tmp/bin:$PATH"
export COXY_ISSUER_APP_DIR="$tmp/app"
export COXY_ISSUER_VAULT_DIR="$tmp/vault"
# Select menu 1, choose counter (2), accept default my-counter, return to menu, exit.
printf '1\n2\n\n0\n\n0\n' | script -q -e -c "bash '$root/coxy-issuer.sh' guided" /dev/null > "$tmp/out" 2>&1
[[ -s "$tmp/app/contract/my-counter.compact" ]]
[[ -s "$tmp/app/managed/my-counter/contract/index.js" ]]
grep -q 'Select a template to create and compile' "$tmp/out"
grep -q 'Selected: counter' "$tmp/out"
grep -q 'PASS: my-counter.compact created and compiled' "$tmp/out"
grep -q 'No blockchain deployment occurred' "$tmp/out"
[[ ! -e "$tmp/vault/wallet.enc.json" ]]
# The option must return without creating when the student chooses 0.
printf '1\n0\n0\n' | script -q -e -c "bash '$root/coxy-issuer.sh' guided" /dev/null > "$tmp/cancel" 2>&1
[[ ! -e "$tmp/app/contract/my-hello.compact" ]]
# If the default name exists, it must prompt for a different name, not overwrite.
before="$(sha256sum "$tmp/app/contract/my-counter.compact" | cut -d' ' -f1)"
printf '1\n2\n\nsecond-counter\n0\n\n0\n' | script -q -e -c "bash '$root/coxy-issuer.sh' guided" /dev/null > "$tmp/collision" 2>&1
grep -q 'will NOT be overwritten' "$tmp/collision"
[[ -s "$tmp/app/managed/second-counter/contract/index.js" ]]
[[ "$(sha256sum "$tmp/app/contract/my-counter.compact" | cut -d' ' -f1)" == "$before" ]]
echo 'PASS: guided menu numbered selection, real create+compile path, cancel and duplicate protection (mock compiler).'
