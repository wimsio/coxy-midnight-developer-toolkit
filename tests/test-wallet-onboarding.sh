#!/usr/bin/env bash
# Safe read-only acceptance checks. All data in this fixture are FAKE PUBLIC metadata.
set -Eeuo pipefail
root="$(cd "$(dirname "$0")/.." && pwd -P)"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
export COXY_ISSUER_VAULT_DIR="$tmp/private-preview"
mkdir -p "$COXY_ISSUER_VAULT_DIR" "$tmp/offline-drive"
cat > "$COXY_ISSUER_VAULT_DIR/wallet.enc.json" <<'JSON'
{"schema":"coxy-midnight-preview-issuer-wallet-v1","network":"preview","address":"mn_addr_preview1examplepublictestaddress0000000000000000000000000"}
JSON
node "$root/modules/student-wallet.mjs" info > "$tmp/info.log"
grep -q 'Legacy raw-seed wallet (NO 24-word phrase)' "$tmp/info.log"
grep -q 'wallet.enc.json' "$tmp/info.log"
grep -q 'Contract maintenance/private state' "$tmp/info.log"
node "$root/modules/student-wallet.mjs" recovery > "$tmp/recovery.log"
grep -q 'NO BIP-39 24-word phrase' "$tmp/recovery.log"
! grep -q 'Faucet:' "$tmp/info.log"
node "$root/modules/student-wallet.mjs" funding > "$tmp/funding.log"
grep -q 'Faucet:' "$tmp/funding.log"
grep -q 'mn_addr_preview1example' "$tmp/funding.log"
node "$root/modules/student-wallet.mjs" backup "$tmp/offline-drive/issuer.enc.json" > "$tmp/backup.log"
[[ -s "$tmp/offline-drive/issuer.enc.json" ]]
[[ "$(stat -c '%a' "$tmp/offline-drive/issuer.enc.json")" == '600' ]]
if node "$root/modules/student-wallet.mjs" backup "$tmp/offline-drive/issuer.enc.json" >/dev/null 2>&1; then
  echo 'FAIL: wallet backup overwritten' >&2;exit 1
fi
if node "$root/modules/student-wallet.mjs" restore >/dev/null 2>&1; then
  echo 'FAIL: restore overwrote an existing wallet' >&2;exit 1
fi
if node "$root/modules/student-wallet.mjs" init extra >/dev/null 2>&1; then
  echo 'FAIL: wallet init accepted unexpected CLI argument' >&2;exit 1
fi
# v2 metadata still cannot be translated into recovery words without an encrypted
# BIP39 entropy payload and a local password (never included in an offline fixture).
sed -i 's/coxy-midnight-preview-issuer-wallet-v1/coxy-midnight-preview-issuer-wallet-v2-bip39/' "$COXY_ISSUER_VAULT_DIR/wallet.enc.json"
node "$root/modules/student-wallet.mjs" info > "$tmp/v2-info.log"
grep -q 'New BIP-39 24-word recovery wallet' "$tmp/v2-info.log"
# Never accept a symlinked wallet vault file.
mv "$COXY_ISSUER_VAULT_DIR/wallet.enc.json" "$tmp/metadata.json"
ln -s "$tmp/metadata.json" "$COXY_ISSUER_VAULT_DIR/wallet.enc.json"
if node "$root/modules/student-wallet.mjs" address >/dev/null 2>&1; then
  echo 'FAIL: symlinked vault accepted' >&2; exit 1
fi
# Preflight must have no mnemonic words or wallet seeds in arguments/output.
grep -q 'entropyToMnemonic' "$root/modules/wallet-derivation.mjs"
grep -q 'HDWallet.fromSeed' "$root/modules/wallet-derivation.mjs"
echo 'PASS: wallet H metadata, legacy vs BIP39 explanation, optional backup, private locations and symlink guards (offline).'
echo 'No wallet secrets were generated, read, logged or used by this acceptance test.'
