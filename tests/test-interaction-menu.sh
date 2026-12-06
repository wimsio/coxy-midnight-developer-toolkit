#!/usr/bin/env bash
# Coxy Midnight v2.2.2 numbered interaction menu; no real wallet or chain.
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd -P)"
command -v script >/dev/null 2>&1 || { echo 'SKIP: util-linux script missing'; exit 0; }
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/fixture/scripts" "$tmp/fixture/modules" \
  "$tmp/app/contract" "$tmp/app/student-deployments" \
  "$tmp/app/managed/hello-deployed/contract" "$tmp/app/managed/hello-deployed/compiler" \
  "$tmp/app/managed/not-deployed/contract" "$tmp/app/managed/not-deployed/compiler"
cp "$ROOT/scripts/command-menu.sh" "$tmp/fixture/scripts/command-menu.sh"
cat > "$tmp/fixture/start.sh" <<'SH'
#!/usr/bin/env bash
printf 'START:%s\n' "$*" >> "$COXY_MOCK_ACTIONS"
SH
cat > "$tmp/fixture/coxy-issuer.sh" <<'SH'
#!/usr/bin/env bash
printf 'ACTION:%s\n' "$*" >> "$COXY_MOCK_ACTIONS"
SH
cat > "$tmp/fixture/modules/student-session.mjs" <<'JS'
process.exitCode = 3;
JS
for name in hello-deployed not-deployed; do
  printf 'pragma language_version 0.29;\n' > "$tmp/app/contract/$name.compact"
  printf 'export class Contract {}\n' > "$tmp/app/managed/$name/contract/index.js"
  printf '{"runtime-version":"0.22.0"}\n' > "$tmp/app/managed/$name/compiler/contract-info.json"
done
printf '{"status":"CONTRACT_STATE_READ_CONFIRMED"}\n' > "$tmp/app/student-deployments/hello-deployed.preview.json"
chmod +x "$tmp/fixture"/*.sh
export COXY_ISSUER_APP_DIR="$tmp/app" COXY_MOCK_ACTIONS="$tmp/actions"
printf '12\n1\n13\n1\n14\n1\n15\n1\n16\n1\n0\n' |
  script -q -e -c "bash '$tmp/fixture/scripts/command-menu.sh'" /dev/null > "$tmp/menu.out" 2>&1
for action in 'contract-state hello-deployed' 'contract-call hello-deployed' \
  'interaction-status hello-deployed' 'interaction-history hello-deployed' \
  'interaction-reconcile hello-deployed'; do
  grep -qx "ACTION:$action" "$COXY_MOCK_ACTIONS"
done
[[ "$(wc -l < "$COXY_MOCK_ACTIONS")" -eq 5 ]]
grep -q 'EXISTING DEPLOYED CONTRACTS' "$tmp/menu.out"
! grep -q 'not-deployed' "$tmp/menu.out"
grep -q 'separate transaction prompt requires 1' "$tmp/menu.out"
# Selecting 0 in the contract chooser returns to menu; no transaction is run.
: > "$COXY_MOCK_ACTIONS"
printf '13\n0\n0\n' | script -q -e -c "bash '$tmp/fixture/scripts/command-menu.sh'" /dev/null > "$tmp/cancel.out" 2>&1
[[ ! -s "$COXY_MOCK_ACTIONS" ]]
# No deployed contract -> no state/call/status command should execute.
rm -f "$tmp/app/student-deployments/hello-deployed.preview.json"
: > "$COXY_MOCK_ACTIONS"
printf '12\n0\n' | script -q -e -c "bash '$tmp/fixture/scripts/command-menu.sh'" /dev/null > "$tmp/empty.out" 2>&1
grep -q 'No recorded Preview deployments found' "$tmp/empty.out"
[[ ! -s "$COXY_MOCK_ACTIONS" ]]
echo 'PASS: v2.2.2 numbered contract inspection, Hello call, status, history and reconciliation menus (offline mocks only).'
