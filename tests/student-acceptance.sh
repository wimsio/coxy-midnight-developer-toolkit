#!/usr/bin/env bash
# Student acceptance on real Linux or Ubuntu WSL2; no vault or chain actions.
set -Eeuo pipefail
root="$(cd "$(dirname "$0")/.." && pwd -P)"
printf '\nCoxy Midnight v2.0.1 - clean student acceptance\n'
case "$(uname -s)" in
  Linux) printf 'PASS: Linux kernel (native Linux or Windows WSL2)\n' ;;
  *) printf 'FAIL: Compact build must run on Linux or WSL2\n' >&2; exit 1 ;;
esac
if grep -qi 'microsoft' /proc/sys/kernel/osrelease 2>/dev/null; then
  printf 'INFO: WSL environment detected. Windows students use Ubuntu + Docker Desktop WSL integration.\n'
fi
command -v node >/dev/null || { printf 'FAIL: Node missing; run setup first\n' >&2; exit 1; }
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=12)?0:1)' || {
  printf 'FAIL: Node must be 22.12 or newer\n' >&2; exit 1;
}
command -v npm >/dev/null || { printf 'FAIL: npm missing\n' >&2; exit 1; }
command -v compact >/dev/null || { printf 'FAIL: Compact missing; run setup first\n' >&2; exit 1; }
compiler="$(compact compile --version 2>&1)"
[[ "$compiler" == *'0.37.0'* ]] || { printf 'FAIL: compiler expected 0.37.0, got: %s\n' "$compiler" >&2; exit 1; }
printf 'PASS: Node %s / npm %s / %s\n' "$(node --version)" "$(npm --version)" "$compiler"
# Compile an isolated beginner sample with the REAL compiler, not a stub.
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
COXY_ISSUER_APP_DIR="$work/project" COXY_ISSUER_VAULT_DIR="$work/private" \
  bash "$root/coxy-issuer.sh" new beginner
COXY_ISSUER_APP_DIR="$work/project" COXY_ISSUER_VAULT_DIR="$work/private" \
  bash "$root/coxy-issuer.sh" compile beginner
[[ -s "$work/project/managed/beginner/contract/index.js" ]] || {
  echo 'FAIL: compiled JavaScript is missing' >&2; exit 1;
}
[[ -s "$work/project/managed/beginner/compiler/contract-info.json" ]] || {
  echo 'FAIL: compilation metadata is missing' >&2; exit 1;
}
[[ ! -e "$work/private/wallet.enc.json" ]] || {
  echo 'FAIL: student-check unexpectedly created a wallet' >&2; exit 1;
}
printf 'PASS: real Compact compilation in isolated directory\n'
printf 'PASS: no wallet created and no blockchain transaction submitted\n'
printf 'NOTE: This does not test Preview deployment, minting or Windows-native Compact.\n'
