#!/usr/bin/env bash
# v2.1.2 offline tests: mock compiler. NO live blockchain, network or Docker.
set -Eeuo pipefail
root="$(cd "$(dirname "$0")/.." && pwd -P)"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/app"
cat > "$tmp/bin/id" <<'FAKE'
#!/usr/bin/env bash
[[ "${1:-}" == '-u' ]] && { echo 1001; exit 0; }
exec /usr/bin/id "$@"
FAKE
cat > "$tmp/bin/compact" <<'FAKE'
#!/usr/bin/env bash
set -Eeuo pipefail
[[ "${1:-}" == compile && "${2:-}" == --version ]] && { echo '0.37.0'; exit 0; }
[[ "${1:-}" == compile && "$#" -eq 3 ]] || exit 1
grep -Fq 'pragma language_version 0.29;' "$2" || exit 2
[[ "${FORCE_MOCK_FAILURE:-}" != yes ]] || { echo 'Mock compiler syntax fail' >&2; exit 3; }
mkdir -p "$3"/{compiler,contract,keys,zkir}
printf '{"runtime-version":"0.22.0"}\n' > "$3/compiler/contract-info.json"
printf 'export class Contract {}\n' > "$3/contract/index.js"
printf 'export declare class Contract {}\n' > "$3/contract/index.d.ts"
printf 'fake proving key\n' > "$3/keys/example.prover"
printf 'fake verifying key\n' > "$3/keys/example.verifier"
FAKE
chmod +x "$tmp/bin"/*
export PATH="$tmp/bin:$PATH"
export COXY_ISSUER_APP_DIR="$tmp/app"
export COXY_ISSUER_VAULT_DIR="$tmp/secure-vault"
cli="$root/coxy-issuer.sh"
assertions=0
for name in hello counter vote escrow auction; do
  bash "$cli" new "test-$name" --template "$name" >/dev/null
  [[ -s "$tmp/app/contract/test-$name.compact" ]] || exit 1
  [[ -s "$tmp/app/contract/test-$name.template.json" ]] || exit 1
  node -e 'const d=require(process.argv[1]); if(d.template!==process.argv[2] || !d.educationalOnly) process.exit(1)' \
    "$tmp/app/contract/test-$name.template.json" "$name"
  bash "$cli" compile "test-$name" >/dev/null
  [[ -s "$tmp/app/managed/test-$name/contract/index.js" ]] || exit 1
  [[ -s "$tmp/app/managed/test-$name/.coxy-build.json" ]] || exit 1
  assertions=$((assertions+5))
done
[[ ! -e "$tmp/secure-vault/wallet.enc.json" ]] || { echo 'Unsafe wallet generated during classroom steps' >&2; exit 1; }
assertions=$((assertions+1))
[[ "$(bash "$cli" templates)" == *'NO unique-person checks'* ]] || exit 1
assertions=$((assertions+1))
if bash "$cli" new another --template unknown >/dev/null 2>&1; then echo 'Unknown template accepted' >&2; exit 1; fi
assertions=$((assertions+1))
if bash "$cli" deploy "test-hello" --execute >/dev/null 2>&1; then echo 'Unexpected on-chain operation in noninteractive shell' >&2; exit 1; fi
assertions=$((assertions+1))
if bash "$cli" compile ../unsafe >/dev/null 2>&1; then echo 'Path traversal accepted' >&2; exit 1; fi
assertions=$((assertions+1))
previous="$(sha256sum "$tmp/app/managed/test-hello/contract/index.js" | cut -d' ' -f1)"
export FORCE_MOCK_FAILURE=yes
if bash "$cli" compile test-hello >/dev/null 2>&1; then echo 'Simulated failure accepted' >&2; exit 1; fi
unset FORCE_MOCK_FAILURE
[[ "$(sha256sum "$tmp/app/managed/test-hello/contract/index.js" | cut -d' ' -f1)" == "$previous" ]] || { echo 'Last good compiled assets lost' >&2; exit 1; }
assertions=$((assertions+2))
node "$root/bin/coxy-midnight.mjs" templates >/dev/null
assertions=$((assertions+1))
[[ "$(bash "$root/start.sh" --help)" == *'--compile-only'* ]] || exit 1
assertions=$((assertions+1))
[[ "$(node -p "require('$root/package.json').version")" == '2.2.3' ]] || exit 1
assertions=$((assertions+1))
if grep -Eq 'eval\(|Invoke-Expression|iex\(' "$root/start.ps1"; then echo 'Potential evaluation in PowerShell launcher' >&2; exit 1; fi
assertions=$((assertions+1))
echo "PASS: $assertions v2.2.2 offline assertions (template selection, build isolation, vault omission, execution guards)."
echo 'Mock Compact compiler only: no assertion of live deployment or real template compilation.'
