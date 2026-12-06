#!/usr/bin/env bash
# v2.1.6 acceptance: mock preflight + compiler/deploy so no network, Docker, vault or blockchain.
set -Eeuo pipefail
root="$(cd "$(dirname "$0")/.." && pwd -P)"
command -v script >/dev/null 2>&1 || { echo 'SKIP: script(1) pseudo terminal unavailable'; exit 0; }
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/app dir" "$tmp/fixture/scripts" "$tmp/fixture/templates" "$tmp/fixture/modules"
cp "$root/start.sh" "$tmp/fixture/start.sh"
cp "$root/scripts/student-journey.sh" "$tmp/fixture/scripts/student-journey.sh"
cp "$root/modules/student-session.mjs" "$tmp/fixture/modules/student-session.mjs"
cat > "$tmp/fixture/scripts/preflight.sh" <<'SH'
#!/usr/bin/env bash
printf '%s\n' 'MOCK: preflight verified' >> "$MOCK_JOURNEY_LOG"
SH
cat > "$tmp/fixture/coxy-issuer.sh" <<'SH'
#!/usr/bin/env bash
set -Eeuo pipefail
cmd="$1"; shift
printf '%s\n' "$cmd $*" >> "$MOCK_JOURNEY_LOG"
case "$cmd" in
  setup) mkdir -p "$COXY_ISSUER_APP_DIR/contract" "$COXY_ISSUER_APP_DIR/managed" ;;
  templates) printf ' 1 hello | 2 counter | 3 vote | 4 escrow | 5 auction\n' ;;
  new)
    mkdir -p "$COXY_ISSUER_APP_DIR/contract"
    printf 'pragma language_version 0.29;\n' > "$COXY_ISSUER_APP_DIR/contract/$1.compact" ;;
  compile)
    mkdir -p "$COXY_ISSUER_APP_DIR/managed/$1/contract" "$COXY_ISSUER_APP_DIR/managed/$1/compiler"
    printf 'export class Contract {}\n' > "$COXY_ISSUER_APP_DIR/managed/$1/contract/index.js"
    printf '{"runtime-version":"0.22.0"}\n' > "$COXY_ISSUER_APP_DIR/managed/$1/compiler/contract-info.json" ;;
  artifacts)
    printf 'COMPILED DIRECTORY: %s/managed/%s/\n' "$COXY_ISSUER_APP_DIR" "$1" ;;
  wallet-init)
    mkdir -p "$COXY_ISSUER_VAULT_DIR"
    printf '{"schema":"coxy-midnight-preview-issuer-wallet-v2-bip39","network":"preview","address":"mn_addr_preview1mockpublicaddress"}\n' > "$COXY_ISSUER_VAULT_DIR/wallet.enc.json" ;;
  wallet-info) printf 'Public wallet metadata (mock)\n' ;;
  wallet-funding) printf 'Faucet: https://midnight-tmnight-preview.nethermind.dev/\nmn_addr_preview1mockpublicaddress\n' ;;
  address) printf 'mn_addr_preview1mockpublicaddress\n' ;;
  wallet-ready)
    case "${MOCK_DUST_READY:-0}" in
      1) printf 'READY: DUST is available in this synchronized snapshot.\n' ;;
      auth) printf 'WALLET_UNLOCK_ATTEMPTS_EXHAUSTED\n' >&2; exit 21 ;;
      sync) printf 'SDK_SYNC_FAILED\n' >&2; exit 2 ;;
      rpc) printf 'Preview RPC disconnected\n' >&2; exit 24 ;;
      pending) printf 'Registration status unknown\n'; exit 23 ;;
      accrual) printf 'Night registered, DUST pending\n'; exit 25 ;;
      empty) printf 'No verified NIGHT\n'; exit 26 ;;
      *) printf 'PENDING: DUST is not available.\n'; exit 3 ;;
    esac ;;
  register-dust) echo 'MOCK: no chain operation can run in fixture'; exit 12 ;;
  registration-status) printf 'Read-only registration lookup (mock)\n'; exit 23 ;;
  wallet-recovery|wallet-verify|wallet-backup) : ;;
  deploy) echo 'MOCK: deploy path must never be called in acceptance!' >&2; exit 2 ;;
  edit) : ;;
  *) echo "Unsupported mock command $cmd" >&2; exit 2 ;;
esac
SH
chmod +x "$tmp/fixture/start.sh" "$tmp/fixture/scripts/"*.sh "$tmp/fixture/coxy-issuer.sh"
export MOCK_JOURNEY_LOG="$tmp/commands.txt"
export COXY_ISSUER_VAULT_DIR="$tmp/vault"
export COXY_STUDENT_SESSION_FILE="$tmp/student-session.json"
# EXIT 0: must perform NO prechecks, setup or blockchain actions.
printf '0\n' | script -q -e -c "bash '$tmp/fixture/start.sh'" /dev/null > "$tmp/cancel.out" 2>&1
grep -q 'Welcome to Coxy Midnight - simplified for new developers' "$tmp/cancel.out"
grep -q 'You will develop & deploy simple smart contracts quickly' "$tmp/cancel.out"
grep -q 'Goodbye. No changes made' "$tmp/cancel.out"
[[ ! -e "$tmp/commands.txt" ]]
# A student accidentally enters 0 at the contract filename prompt. The
# checkpoint must remember Counter and resume at D without redoing setup.
export COXY_ISSUER_APP_DIR="$tmp/app dir"
node "$root/modules/student-session.mjs" clear
printf '1\n1\n2\n0\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --compile-only" /dev/null > "$tmp/paused-D.out" 2>&1
grep -q 'SESSION PAUSED at Stage D' "$tmp/paused-D.out"
node -e 'const x=require(process.argv[1]);if(x.nextStage!=="D"||x.template!=="counter"||x.name!==""||x.stages.C!=="done")process.exit(1)' "$COXY_STUDENT_SESSION_FILE"
: > "$tmp/commands.txt"
printf 'counter-four\n0\n0\n0\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --resume" /dev/null > "$tmp/resume-D.out" 2>&1
[[ -s "$tmp/app dir/contract/counter-four.compact" ]]
[[ -s "$tmp/app dir/managed/counter-four/contract/index.js" ]]
grep -q 'RESUMING SAVED SESSION at Stage D' "$tmp/resume-D.out"
grep -q 'Template: counter' "$tmp/resume-D.out"
! grep -Eq '^(setup|templates|preflight) ' "$tmp/commands.txt"
node -e 'const x=require(process.argv[1]);if(x.nextStage!=="H"||x.name!=="counter-four"||x.stages.G==="pending")process.exit(1)' "$COXY_STUDENT_SESSION_FILE"
node "$root/modules/student-session.mjs" clear
# 1 starts the bash script again in --begin mode, reaches A-I, opens a valid build directory.
export COXY_ISSUER_APP_DIR="$tmp/app dir"
# start=1, workspace=1, template=2, name=demo, folder=0, editor=0, wallet=0, deploy=0
node "$root/modules/student-session.mjs" clear
printf '1\n1\n2\ndemo\n0\n0\n0\n0\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --compile-only" /dev/null > "$tmp/run.out" 2>&1
[[ -f "$tmp/app dir/contract/demo.compact" ]]
[[ "$(cat "$tmp/fixture/.coxy-workspace")" == "$tmp/app dir" ]]
[[ "$(cat "$tmp/app dir/.coxy-workspace")" == "$tmp/app dir" ]]
[[ -s "$tmp/app dir/managed/demo/contract/index.js" ]]
[[ -s "$tmp/app dir/managed/demo/compiler/contract-info.json" ]]
grep -q 'PASS Stage A' "$tmp/run.out"
grep -q 'PASS Stage F' "$tmp/run.out"
grep -q 'SKIP Stage G' "$tmp/run.out"
grep -q 'STAGE H' "$tmp/run.out"
grep -q 'STAGE I' "$tmp/run.out"
grep -q 'H1  Create a wallet' "$tmp/run.out"
grep -q '7/9 stages' "$tmp/run.out"
grep -q 'Deployment:     NOT CONFIRMED' "$tmp/run.out"
grep -q "COMPILED DIRECTORY: $tmp/app dir/managed/demo/" "$tmp/run.out"
! grep -q '^deploy ' "$tmp/commands.txt"
# Express must choose safe defaults through A-G and stop at wallet/deploy decisions.
node "$root/modules/student-session.mjs" clear
printf '0\n0\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --express --compile-only" /dev/null > "$tmp/express.out" 2>&1
[[ -s "$tmp/app dir/contract/my-hello.compact" ]]
[[ -s "$tmp/app dir/managed/my-hello/contract/index.js" ]]
grep -q 'EXPRESS workflow' "$tmp/express.out"
grep -q 'Express chooses 1: Hello World' "$tmp/express.out"
grep -q 'SKIP Stage G' "$tmp/express.out"
grep -q 'Deployment:     NOT CONFIRMED' "$tmp/express.out"
! grep -q '^deploy ' "$tmp/commands.txt"
# Empty input means default Guided 1. All three nested safe defaults also use Enter.
node "$root/modules/student-session.mjs" clear
printf '\n\n\n\n0\n0\n0\n0\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --compile-only" /dev/null > "$tmp/defaults.out" 2>&1
[[ -s "$tmp/app dir/contract/my-hello.compact" ]]
grep -q 'PASS Stage C: Template: hello' "$tmp/defaults.out"
# 1 on deployment without an issuer wallet must fail closed and never call deploy.
node "$root/modules/student-session.mjs" clear
printf '1\n\n\nunsafe-test\n0\n0\n0\n1\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --compile-only" /dev/null > "$tmp/approval-guard.out" 2>&1
! grep -q '^deploy ' "$tmp/commands.txt"
# Existing encrypted wallet is recognized in H, faucet appears ONLY in H.
mkdir -p "$tmp/vault"
printf '{"schema":"coxy-midnight-preview-issuer-wallet-v2-bip39","network":"preview","address":"mn_addr_preview1mockpublicaddress"}\n' > "$tmp/vault/wallet.enc.json"
node "$root/modules/student-session.mjs" clear
printf '1\n1\n1\nexisting-demo\n0\n0\n0\n0\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --compile-only" /dev/null > "$tmp/wallet.out" 2>&1
grep -q 'BLOCKED: wallet is not synchronized with usable DUST' "$tmp/wallet.out"
grep -q '7/9 stages' "$tmp/wallet.out"
grep -q 'Faucet:' "$tmp/wallet.out"
[[ "$(grep -c 'Faucet:' "$tmp/wallet.out")" == 1 ]]
! grep -q '^deploy ' "$tmp/commands.txt"
# Only a verified DUST check may mark Stage H complete; user cancels deployment.
export MOCK_DUST_READY=1
node "$root/modules/student-session.mjs" clear
printf '1\n1\n1\nready-demo\n0\n0\n0\n1\n0\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --compile-only" /dev/null > "$tmp/wallet-ready.out" 2>&1
grep -q 'PASS Stage H: SDK synchronization complete and DUST available' "$tmp/wallet-ready.out"
grep -q '8/9 stages' "$tmp/wallet-ready.out"
! grep -q '^deploy ' "$tmp/commands.txt"
# Resume after funding without invoking setup, precheck or recompilation.
: > "$tmp/commands.txt"
printf '0\n1\n0\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --resume ready-demo" /dev/null > "$tmp/resumed.out" 2>&1
grep -q 'RESUMING existing compiled contract: ready-demo' "$tmp/resumed.out"
grep -q 'Stages A-G are SKIPPED' "$tmp/resumed.out"
grep -q 'PASS Stage H' "$tmp/resumed.out"
! grep -Eq '^(setup|compile|deploy|new) ' "$tmp/commands.txt"
# Not-ready resume must block deployment; no phrase prompt, no on-chain action.
export MOCK_DUST_READY=0
printf '0\n1\n0\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --resume ready-demo" /dev/null > "$tmp/notready.out" 2>&1
grep -q 'BLOCKED: wallet is not synchronized with usable DUST' "$tmp/notready.out"
! grep -q '^deploy ' "$tmp/commands.txt"
! grep -q 'Type DEPLOY' "$tmp/notready.out"
! grep -q 'APPROVAL 1/2' "$tmp/notready.out"
# Wallet unlock exhaustion must NOT offer registration or trigger any chain action.
export MOCK_DUST_READY=auth
printf '0\n1\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --resume ready-demo" /dev/null > "$tmp/auth-exhausted.out" 2>&1
grep -q 'WALLET LOCKED: 3 password attempts used' "$tmp/auth-exhausted.out"
! grep -q 'Attempt NIGHT-to-DUST registration' "$tmp/auth-exhausted.out"
! grep -Eq '^(deploy|register-dust) ' "$tmp/commands.txt"
# Other SDK sync errors cannot be mistaken for a missing DUST-only condition.
export MOCK_DUST_READY=sync
printf '0\n1\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --resume ready-demo" /dev/null > "$tmp/sync-failed.out" 2>&1
grep -q 'Wallet SDK error' "$tmp/sync-failed.out"
! grep -q 'Attempt NIGHT-to-DUST registration' "$tmp/sync-failed.out"
! grep -Eq '^(deploy|register-dust) ' "$tmp/commands.txt"
# New Stage H distinctions: unknown prior tx only offers read-only status.
export MOCK_DUST_READY=pending
: > "$tmp/commands.txt"
printf '0\n1\n1\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --resume ready-demo" /dev/null > "$tmp/registration-unknown.out" 2>&1
grep -q 'REGISTRATION OUTCOME UNKNOWN' "$tmp/registration-unknown.out"
grep -q '^registration-status ' "$tmp/commands.txt"
! grep -Eq '^(register-dust|deploy) ' "$tmp/commands.txt"
# RPC offers one read-only reconnect and never offers registration.
export MOCK_DUST_READY=rpc
: > "$tmp/commands.txt"
printf '0\n1\n1\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --resume ready-demo" /dev/null > "$tmp/rpc-retry.out" 2>&1
grep -q 'RPC DISCONNECTED' "$tmp/rpc-retry.out"
[[ "$(grep -c '^wallet-ready ' "$tmp/commands.txt")" == 2 ]]
! grep -Eq '^(register-dust|deploy) ' "$tmp/commands.txt"
# Registered NIGHT without usable DUST must wait, not register again.
export MOCK_DUST_READY=accrual
: > "$tmp/commands.txt"
printf '0\n1\n0\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --resume ready-demo" /dev/null > "$tmp/accrual.out" 2>&1
grep -q 'DUST ACCRUAL PENDING' "$tmp/accrual.out"
! grep -Eq '^(register-dust|deploy) ' "$tmp/commands.txt"
export MOCK_DUST_READY=0
# Real CLI folder viewer should respect alternate workspaces, no secrets, no shell injection.
cat > "$tmp/bin/id" <<'SH'
#!/usr/bin/env bash
[[ "${1:-}" == -u ]] && { echo 1001; exit 0; }
exec /usr/bin/id "$@"
SH
cat > "$tmp/bin/code" <<'SH'
#!/usr/bin/env bash
[[ "$#" -eq 1 && -d "$1" ]] || exit 3
printf '%s\n' "$1" > "$MOCK_OPEN_FOLDER"
SH
cat > "$tmp/bin/wslpath" <<'SH'
#!/usr/bin/env bash
[[ "$1" == -w && -d "$2" ]] || exit 2
printf 'C:\\Midnight\\demo\n'
SH
cat > "$tmp/bin/explorer.exe" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$1" > "$MOCK_EXPLORER"
SH
chmod +x "$tmp/bin"/*
export PATH="$tmp/bin:$PATH"
export MOCK_OPEN_FOLDER="$tmp/code-opened.txt"
export MOCK_EXPLORER="$tmp/windows-opened.txt"
bash "$root/coxy-issuer.sh" artifacts demo > "$tmp/artifacts.out"
grep -qF "$tmp/app dir/managed/demo/" "$tmp/artifacts.out"
bash "$root/coxy-issuer.sh" artifacts demo --open code > /dev/null
[[ "$(cat "$MOCK_OPEN_FOLDER")" == "$tmp/app dir/managed/demo" ]]
bash "$root/coxy-issuer.sh" artifacts demo --open explorer.exe > /dev/null
[[ "$(cat "$MOCK_EXPLORER")" == 'C:\Midnight\demo' ]]
if bash "$root/coxy-issuer.sh" artifacts ../unsafe >/dev/null 2>&1; then
  echo 'FAIL: build path traversal accepted' >&2; exit 1
fi
if bash "$root/coxy-issuer.sh" artifacts demo --open 'bash -c unsafe' >/dev/null 2>&1; then
  echo 'FAIL: unsafe executable invocation accepted' >&2; exit 1
fi
if bash "$root/coxy-issuer.sh" artifacts missing >/dev/null 2>&1; then
  echo 'FAIL: absent artifacts treated as present' >&2; exit 1
fi
echo 'PASS: staged Guided+Express, wallet H, deployment I, no-wallet guard, progress, workspace and folder viewer (offline mocks).'
