#!/usr/bin/env bash
# v2.2.1 offline Command Center: simulated terminal, no network, wallets or chain transactions.
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd -P)"
command -v script >/dev/null 2>&1 || { echo 'SKIP: util-linux script not installed'; exit 0; }
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/fixture/scripts" "$tmp/fixture/modules" "$tmp/student app/contract" "$tmp/student app/managed/my-hello-five/contract" "$tmp/student app/managed/my-hello-five/compiler" "$tmp/student app/managed/another-demo/contract" "$tmp/student app/managed/another-demo/compiler"
cp "$ROOT/scripts/command-menu.sh" "$tmp/fixture/scripts/command-menu.sh"
# Stub only the command boundaries. DO NOT execute real issuer or wallet code.
cat > "$tmp/fixture/coxy-issuer.sh" <<'SH'
#!/usr/bin/env bash
printf 'CLI:%s\n' "$*" >> "$MOCK_ACTIONS_FILE"
if [[ "${1:-}" == 'register-dust' ]]; then
  read -r -p 'SEPARATE ON-CHAIN APPROVAL 1=Yes, 0=No [0]: ' approval || approval=0
  [[ "$approval" == '1' ]] && echo 'MOCK_APPROVAL_ONLY' >> "$MOCK_ACTIONS_FILE"
fi
if [[ "${1:-}" == wallet-ready && "${MOCK_FAIL_READINESS:-0}" == 1 ]]; then exit 33; fi
SH
cat > "$tmp/fixture/start.sh" <<'SH'
#!/usr/bin/env bash
printf 'START:%s\n' "$*" >> "$MOCK_ACTIONS_FILE"
SH
cat > "$tmp/fixture/modules/student-session.mjs" <<'JS'
if (process.argv[2] === 'load-lines') {
 if (!process.env.MOCK_SAVED_STAGE) { process.exitCode = 3; }
 else console.log([process.env.COXY_ISSUER_APP_DIR,'hello','my-hello-five',process.env.MOCK_SAVED_STAGE,...Array(9).fill('done')].join('\n'));
}
if (process.argv[2] === 'peek' && process.env.MOCK_SAVED_STAGE) {
 console.log('Saved: Stage ' + process.env.MOCK_SAVED_STAGE);
}
JS
chmod +x "$tmp/fixture/start.sh" "$tmp/fixture/coxy-issuer.sh"
for name in my-hello-five another-demo; do
  printf 'pragma language_version 0.29;\n' > "$tmp/student app/contract/$name.compact"
  printf 'export class Contract {}\n' > "$tmp/student app/managed/$name/contract/index.js"
  printf '{"runtime-version":"0.22.0"}\n' > "$tmp/student app/managed/$name/compiler/contract-info.json"
done
export MOCK_ACTIONS_FILE="$tmp/actions" COXY_ISSUER_APP_DIR="$tmp/student app" MOCK_SAVED_STAGE=H
# A blank compiled-contract choice must choose the named saved contract, no typing.
printf '1\n\n0\n' | script -q -e -c "bash '$tmp/fixture/scripts/command-menu.sh'" /dev/null > "$tmp/resume.out" 2>&1
grep -q '^START:--resume my-hello-five$' "$MOCK_ACTIONS_FILE"
[[ "$(grep -c '^START:' "$MOCK_ACTIONS_FILE")" == 1 ]]
grep -q 'EXISTING COMPILED CONTRACTS' "$tmp/resume.out"
grep -q 'last lesson' "$tmp/resume.out"
# Wallet readiness can fail without exiting the menu. Remaining actions are read only.
: > "$MOCK_ACTIONS_FILE"
export MOCK_FAIL_READINESS=1
printf '2\n3\n8\n9\n11\n0\n' | script -q -e -c "bash '$tmp/fixture/scripts/command-menu.sh'" /dev/null > "$tmp/wallet.out" 2>&1
for action in 'wallet-ready' 'registration-status' 'wallet-funding' 'contracts'; do grep -qx "CLI:$action" "$MOCK_ACTIONS_FILE"; done
grep -qx 'START:--check' "$MOCK_ACTIONS_FILE"
grep -q 'Action did not complete (exit 33)' "$tmp/wallet.out"
# Choosing register only launches its separate confirmation; cancel must not submit.
: > "$MOCK_ACTIONS_FILE"
printf '4\n0\n0\n' | script -q -e -c "bash '$tmp/fixture/scripts/command-menu.sh'" /dev/null > "$tmp/register.out" 2>&1
grep -qx 'CLI:register-dust --execute' "$MOCK_ACTIONS_FILE"
! grep -q 'MOCK_APPROVAL_ONLY' "$MOCK_ACTIONS_FILE"
grep -q 'Selecting 4 is NOT approval' "$tmp/register.out"
# Resume saved course exactly (not recompile or reset), separate from compiled resume.
: > "$MOCK_ACTIONS_FILE"
printf '5\n0\n' | script -q -e -c "bash '$tmp/fixture/scripts/command-menu.sh'" /dev/null > "$tmp/lesson.out" 2>&1
grep -qx 'START:--resume' "$MOCK_ACTIONS_FILE"
# Restart prompts default NO. Then explicit approval can start a NEW express lesson.
: > "$MOCK_ACTIONS_FILE"
printf '6\n\n7\n1\n0\n' | script -q -e -c "bash '$tmp/fixture/scripts/command-menu.sh'" /dev/null > "$tmp/new.out" 2>&1
grep -qx 'START:--express' "$MOCK_ACTIONS_FILE"
! grep -q 'START:--new' "$MOCK_ACTIONS_FILE"
grep -q 'Saved progress preserved' "$tmp/new.out"
# Existing student source, compiled artifacts and any vaults must remain unchanged.
[[ -s "$tmp/student app/contract/my-hello-five.compact" && -s "$tmp/student app/managed/another-demo/contract/index.js" ]]
# Missing compiled artifacts must never fabricate a valid resume.
export COXY_ISSUER_APP_DIR="$tmp/empty app"
mkdir -p "$COXY_ISSUER_APP_DIR"
: > "$MOCK_ACTIONS_FILE"
printf '1\n0\n' | script -q -e -c "bash '$tmp/fixture/scripts/command-menu.sh'" /dev/null > "$tmp/empty.out" 2>&1
grep -q 'No compiled student contracts found' "$tmp/empty.out"
[[ ! -s "$MOCK_ACTIONS_FILE" ]]
# Existing launcher welcome can route to the menu by a number, without running setup.
cp "$ROOT/start.sh" "$tmp/fixture/start.sh"
unset MOCK_SAVED_STAGE
: > "$MOCK_ACTIONS_FILE"
printf '3\n2\n0\n' | script -q -e -c "bash '$tmp/fixture/start.sh'" /dev/null > "$tmp/launcher.out" 2>&1
grep -q 'COMMAND CENTER' "$tmp/launcher.out"
grep -qx 'CLI:wallet-ready' "$MOCK_ACTIONS_FILE"
# Direct flags preserve access through npm and Windows launcher paths.
printf '0\n' | script -q -e -c "bash '$tmp/fixture/start.sh' --menu" /dev/null > "$tmp/direct.out" 2>&1
grep -q 'COMMAND CENTER' "$tmp/direct.out"
# Welcome with a saved lesson routes through option 4, not option 3.
export MOCK_SAVED_STAGE=D COXY_ISSUER_APP_DIR="$tmp/student app"
: > "$MOCK_ACTIONS_FILE"
printf '4\n3\n0\n' | script -q -e -c "bash '$tmp/fixture/start.sh'" /dev/null > "$tmp/welcome-saved.out" 2>&1
grep -q '4. COMMAND CENTER' "$tmp/welcome-saved.out"
grep -qx 'CLI:registration-status' "$MOCK_ACTIONS_FILE"
# Legacy issuer CLI exposes the same launcher without needing a GUI or network.
export COXY_STUDENT_SESSION_FILE="$tmp/nonexistent-progress.json"
printf '0\n' | script -q -e -c "bash '$ROOT/coxy-issuer.sh' quick-menu" /dev/null > "$tmp/issuer-alias.out" 2>&1
grep -q 'COMMAND CENTER' "$tmp/issuer-alias.out"
echo 'PASS: v2.2.1 numbered Command Center; resume, read-only status, approval guard, safe restart, no compiled build, and launcher integration.'
