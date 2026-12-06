#!/usr/bin/env bash
# Offline student exercise with a fake compiler; NEVER reaches a blockchain.
set -Eeuo pipefail
root="$(cd "$(dirname "$0")/.." && pwd -P)"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/app" "$tmp/bin"
cat > "$tmp/bin/id" <<'FAKE'
#!/usr/bin/env bash
if [[ "$1" == '-u' ]]; then printf '1001\n'; else /usr/bin/id "$@"; fi
FAKE
cat > "$tmp/bin/compact" <<'FAKE'
#!/usr/bin/env bash
set -Eeuo pipefail
if [[ "$1" == 'compile' && "${2:-}" == '--version' ]]; then
  printf 'Compact 0.37.0\n'; exit 0
fi
if [[ "$1" != 'compile' || "$#" -ne 3 ]]; then
  echo 'Unexpected fake compiler call' >&2; exit 2
fi
if [[ "${FAKE_COMPILE_FAIL:-0}" == '1' ]]; then
  echo 'Simulated Compact syntax error at line 3' >&2; exit 3
fi
mkdir -p "$3/compiler" "$3/contract" "$3/keys" "$3/zkir"
printf '{"runtime-version":"%s"}\n' "${FAKE_RUNTIME:-0.22.0}" > "$3/compiler/contract-info.json"
printf 'export const Contract = {};\n' > "$3/contract/index.js"
if [[ "$(basename "$2")" == 'coxy-issuer.compact' ]]; then
  printf 'fake key\n' > "$3/keys/mintToIssuer.prover"
  printf 'fake key\n' > "$3/keys/mintToIssuer.verifier"
fi
FAKE
chmod 755 "$tmp/bin/id" "$tmp/bin/compact"
export COXY_ISSUER_APP_DIR="$tmp/app"
export COXY_ISSUER_VAULT_DIR="$tmp/isolated-vault"
export PATH="$tmp/bin:$PATH"
cli="$root/coxy-issuer.sh"
pass=0
expect_success() {
  local output
  if ! output="$(bash "$cli" "$@" 2>&1)"; then
    printf '%s\n' "$output" >&2
    printf 'FAIL (expected success): %s\n' "$*" >&2
    exit 1
  fi
  pass=$((pass+1))
}
expect_failure() {
  local output code
  set +e
  output="$(bash "$cli" "$@" 2>&1)"; code=$?
  set -e
  if [[ "$code" -eq 0 ]]; then
    printf 'FAIL (expected rejection): %s\n' "$*" >&2
    exit 1
  fi
  pass=$((pass+1))
}
expect_success new hello
[[ -s "$tmp/app/contract/hello.compact" ]]
expect_failure new hello
expect_failure new '../escape'
expect_failure compile '../escape'
expect_failure compile missing
expect_success compile hello
[[ -s "$tmp/app/managed/hello/contract/index.js" ]]
[[ -s "$tmp/app/managed/hello/.coxy-build.json" ]]
[[ ! -e "$tmp/isolated-vault/wallet.enc.json" ]]
pass=$((pass+4))
expect_success compile hello.compact
find "$tmp/app/managed" -maxdepth 1 -type d -name 'hello.previous.*' | grep -q .
pass=$((pass+1))
sha_before="$(sha256sum "$tmp/app/managed/hello/contract/index.js" | cut -d' ' -f1)"
export FAKE_COMPILE_FAIL=1
expect_failure compile hello
unset FAKE_COMPILE_FAIL
[[ "$(sha256sum "$tmp/app/managed/hello/contract/index.js" | cut -d' ' -f1)" == "$sha_before" ]]
pass=$((pass+1))
export FAKE_RUNTIME=0.21.0
expect_failure compile hello
unset FAKE_RUNTIME
[[ "$(sha256sum "$tmp/app/managed/hello/contract/index.js" | cut -d' ' -f1)" == "$sha_before" ]]
pass=$((pass+1))
mkdir -p "$tmp/app/contracts"
mv "$tmp/app/contract/hello.compact" "$tmp/app/contracts/hello.compact"
expect_failure compile hello
mv "$tmp/app/contracts/hello.compact" "$tmp/app/contract/hello.compact"
touch "$tmp/app/managed/hello/.deployed"
expect_failure compile hello
rm "$tmp/app/managed/hello/.deployed"
cp "$root/contract/coxy-preview-shielded-test-ledger9-v2.compact" "$tmp/app/contract/coxy-issuer.compact"
expect_success compile
printf '{"network":"preview"}' > "$tmp/app/issuer-public.json"
expect_failure compile coxy-issuer
expect_success contracts
help_output="$(bash "$cli" --help)"
[[ "$help_output" == *'compile NAME'* && "$help_output" == *'wallet-init'* ]]
pass=$((pass+1))
printf 'PASS: %s student CLI assertions (source discovery, build isolation, rollback, guards and no-wallet compilation)\n' "$pass"
printf 'Offline simulated compiler only. Windows WSL and real Compact need separate platform acceptance.\n'
