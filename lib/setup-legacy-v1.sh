#!/usr/bin/env bash
# Coxy Midnight Preview issuer provisioning — 2026-12-06
# Creates a local encrypted wallet, installs pinned Ledger 9 dependencies,
# verifies an existing Compact contract and starts/checks a localhost proof server.
# Does NOT deploy contracts, register DUST, mint, or submit transactions.
set -Eeuo pipefail
umask 077

APP_DIR="${COXY_ISSUER_APP_DIR:-$HOME/midnight/issuer-app}"
VAULT_DIR="${COXY_ISSUER_VAULT_DIR:-$HOME/.local/share/coxy-midnight-issuer/preview}"
NODE_LOCAL="$HOME/.local/opt/coxy-node24"
LOCAL_BIN="$HOME/.local/bin"
SKIP_WALLET=0
SKIP_DOCKER=0

usage() {
  cat <<'EOF'
Usage: bash setup-coxy-midnight-issuer.sh [--skip-wallet] [--skip-docker]

  --skip-wallet  Install packages and wallet helper without creating a wallet
  --skip-docker  Do not install/start Docker or the local proof server

Default project: ~/midnight/issuer-app
Default encrypted wallet: ~/.local/share/coxy-midnight-issuer/preview/wallet.enc.json

IMPORTANT: Does not submit blockchain transactions, mint tokens or deploy contracts.
The wallet passphrase is entered on your own terminal, never as a command argument.
EOF
}
for arg in "$@"; do
  case "$arg" in
    --skip-wallet) SKIP_WALLET=1 ;;
    --skip-docker) SKIP_DOCKER=1 ;;
    --help|-h) usage; exit 0 ;;
    *) printf 'Unknown option: %s\n' "$arg" >&2; usage >&2; exit 2 ;;
  esac
done

msg() { printf '\n[Coxy setup] %s\n' "$*"; }
warn() { printf '\n[Coxy warning] %s\n' "$*" >&2; }
die() { printf '\n[Coxy error] %s\n' "$*" >&2; exit 1; }

if [[ "$(id -u)" == 0 ]]; then
  die "Run as your ordinary Linux user (not root). sudo will be used only when needed."
fi
[[ "$(uname -s)" == "Linux" ]] || die "This installer supports Linux only."
case "$APP_DIR:$VAULT_DIR" in
  *public_html*) die "Refusing to put issuer files or wallet secrets under public_html" ;;
esac

# The script supports Ubuntu/Debian and assumes sudo is available for missing packages.
missing_pkgs=()
command -v curl >/dev/null || missing_pkgs+=(curl)
command -v git >/dev/null || missing_pkgs+=(git)
command -v tar >/dev/null || missing_pkgs+=(tar)
command -v xz >/dev/null || missing_pkgs+=(xz-utils)
command -v sha256sum >/dev/null || missing_pkgs+=(coreutils)
command -v unzip >/dev/null || missing_pkgs+=(unzip)
if (( ${#missing_pkgs[@]} > 0 )); then
  command -v apt-get >/dev/null || die "Install missing tools manually: ${missing_pkgs[*]}"
  command -v sudo >/dev/null || die "Missing sudo; install tools manually: ${missing_pkgs[*]}"
  msg "Installing missing Ubuntu/Debian utilities: ${missing_pkgs[*]}"
  sudo apt-get update
  sudo apt-get install -y ca-certificates "${missing_pkgs[@]}"
fi

node_ok() {
  command -v node >/dev/null && command -v npm >/dev/null && \
  node -e 'const [major,minor]=process.versions.node.split(".").map(Number);process.exit((major>22||(major===22&&minor>=12))?0:1)' >/dev/null 2>&1
}

if ! node_ok; then
  msg "Installing a verified official Node.js 24 binary for this user (no curl-to-shell)"
  case "$(uname -m)" in
    x86_64) PLATFORM=linux-x64 ;;
    aarch64|arm64) PLATFORM=linux-arm64 ;;
    *) die "Unsupported CPU for automatic Node.js install: $(uname -m)" ;;
  esac
  tmp="$(mktemp -d)"
  trap 'rm -rf -- "${tmp:-}"' EXIT
  base='https://nodejs.org/dist/latest-v24.x'
  curl --fail --location --silent --show-error --retry 2 \
    "$base/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"
  filename="$(awk -v p="$PLATFORM" '$2 ~ ("^node-v[0-9]+\\.[0-9]+\\.[0-9]+-" p "\\.tar\\.xz$") {print $2; exit}' "$tmp/SHASUMS256.txt")"
  [[ "$filename" =~ ^node-v[0-9]+\.[0-9]+\.[0-9]+-linux-(x64|arm64)\.tar\.xz$ ]] || die "Could not identify a supported Node.js 24 archive."
  curl --fail --location --silent --show-error --retry 2 \
    "$base/$filename" -o "$tmp/$filename"
  (cd "$tmp" && grep -F "  $filename" SHASUMS256.txt | sha256sum --check --status) || die "Node.js SHA-256 verification failed."
  mkdir -p "$NODE_LOCAL" "$LOCAL_BIN"
  tar -xJf "$tmp/$filename" -C "$NODE_LOCAL" --strip-components=1
  ln -sfn "$NODE_LOCAL/bin/node" "$LOCAL_BIN/node"
  ln -sfn "$NODE_LOCAL/bin/npm" "$LOCAL_BIN/npm"
  ln -sfn "$NODE_LOCAL/bin/npx" "$LOCAL_BIN/npx"
  export PATH="$LOCAL_BIN:$PATH"
  node_ok || die "Node.js installation did not pass the version check."
  rm -rf -- "$tmp"
  trap - EXIT
fi
msg "Node $(node --version), npm $(npm --version)"

if ! command -v compact >/dev/null; then
  warn "Compact CLI is not on PATH. Your compiled artifacts can still be used."
else
  msg "Compact CLI found: $(command -v compact)"
  compact compile --version || warn "Unable to read Compact compiler version"
fi

mkdir -p "$APP_DIR"
cd "$APP_DIR"
if [[ ! -f package.json ]]; then
  msg "Creating issuer-app package.json"
  npm init -y >/dev/null
fi
npm pkg set type=module >/dev/null
npm pkg set --json private=true >/dev/null

msg "Installing exact Midnight Ledger 9 dependencies (no old Ledger 8 packages)"
npm install --save-exact --no-audit --no-fund \
  '@midnightntwrk/wallet-sdk@2.0.1' \
  '@midnight-ntwrk/midnight-js-protocol@5.0.1' \
  '@scure/bip39@2.4.0' \
  '@midnightntwrk/midnight-js@6.0.0' \
  '@midnightntwrk/midnight-js-contracts@6.0.0' \
  '@midnightntwrk/midnight-js-http-client-proof-provider@6.0.0' \
  '@midnightntwrk/midnight-js-indexer-public-data-provider@6.0.0' \
  '@midnightntwrk/midnight-js-level-private-state-provider@6.0.0' \
  '@midnightntwrk/midnight-js-node-zk-config-provider@6.0.0' \
  '@midnightntwrk/compact-js@6.1.0' \
  '@midnightntwrk/platform-js@4.0.0' \
  '@midnightntwrk/onchain-runtime-v4@4.0.2' \
  '@midnight-ntwrk/compact-runtime@0.22.0' \
  'rxjs@7.8.2' \
  'ws@8.19.0'

# Preserve the user-maintained application, imported files and compiled artifacts.
if [[ -f managed/coxy-test/compiler/contract-info.json ]]; then
  if grep -Eq '"runtime-version"[[:space:]]*:[[:space:]]*"0\.22\.0"' managed/coxy-test/compiler/contract-info.json; then
    msg "Compiled Coxy contract: Compact runtime 0.22.0 — PASS"
  else
    warn "Compiled contract runtime does not appear to be 0.22.0; inspect before deploying."
  fi
else
  warn "No compiled contract found at managed/coxy-test (wallet setup is still possible)."
fi

# Install a nonsecret wallet helper; do not silently overwrite user-edited files.
helper="$APP_DIR/coxy-issuer-wallet.mjs"
if [[ -e "$helper" ]]; then
  warn "Existing wallet helper preserved: $helper"
else
  cat > "$helper" <<'JAVASCRIPT'
#!/usr/bin/env node
/**
 * Local-only Coxy Midnight Preview issuer wallet helper.
 * No seed, mnemonic, password or signing key is printed or sent over the network.
 * WALLET SDK 2.0.1: WalletSeeds.fromMasterSeed -> createKeystore.
 * The encrypted vault stores a randomly generated master seed for persistent recovery.
 * Public addresses may be shared with the Preview faucet.
 */
import { randomBytes, scryptSync, createCipheriv, createDecipheriv, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { existsSync, readFileSync, mkdirSync, openSync, writeFileSync, closeSync, copyFileSync, constants, chmodSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { homedir } from 'node:os';
import {
  WalletSeeds, generateRandomSeed, createKeystore,
  WalletFacade, ShieldedWallet, DustWallet, UnshieldedWallet, PublicKey,
  InMemoryTransactionHistoryStorage, WalletEntrySchema, mergeWalletEntries
} from '@midnightntwrk/wallet-sdk';
import * as Rx from 'rxjs';

const NETWORK = 'preview';
const HOME = process.env.COXY_ISSUER_VAULT_DIR || join(homedir(), '.local', 'share', 'coxy-midnight-issuer', NETWORK);
const VAULT = join(HOME, 'wallet.enc.json');
const SCHEMA = 'coxy-midnight-preview-issuer-wallet-v1';
const N = 1 << 15;

function readHidden(prompt) {
  if (!process.stdin.isTTY || !process.stdin.setRawMode) {
    throw new Error('A local interactive terminal is required for the wallet password.');
  }
  process.stdout.write(prompt);
  const input = process.stdin;
  const wasRaw = input.isRaw;
  return new Promise((accept, reject) => {
    const bytes = [];
    const cleanup = () => {
      input.removeListener('data', onData);
      input.setRawMode(Boolean(wasRaw));
      input.pause();
      process.stdout.write('\n');
    };
    const onData = (buffer) => {
      for (const byte of buffer) {
        if (byte === 3) { cleanup(); reject(new Error('Input cancelled')); return; }
        if (byte === 13 || byte === 10) {
          cleanup();
          accept(Buffer.from(bytes).toString('utf8'));
          return;
        }
        if (byte === 127 || byte === 8) bytes.pop();
        else if (byte >= 32 || byte >= 128) {
          if (bytes.length < 4096) bytes.push(byte);
        }
      }
    };
    input.setRawMode(true);
    input.resume();
    input.on('data', onData);
  });
}

function keyFor(password, salt) {
  return scryptSync(password, salt, 32, { N, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
}
function encryptSeed(seed, password, address) {
  const salt = randomBytes(16), iv = randomBytes(12);
  const key = keyFor(password, salt);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(seed), cipher.final()]);
  const tag = cipher.getAuthTag();
  key.fill(0);
  return {
    schema: SCHEMA, network: NETWORK, createdAt: new Date().toISOString(), address,
    kdf: { name: 'scrypt', N, r: 8, p: 1, salt: salt.toString('base64') },
    cipher: { name: 'aes-256-gcm', iv: iv.toString('base64'), tag: tag.toString('base64'), data: ciphertext.toString('base64') }
  };
}
function loadVault() {
  if (!existsSync(VAULT)) throw new Error('No wallet vault yet. Run: node coxy-issuer-wallet.mjs init');
  const vault = JSON.parse(readFileSync(VAULT, 'utf8'));
  if (vault.schema !== SCHEMA || vault.network !== NETWORK ||
      vault.kdf?.name !== 'scrypt' || vault.kdf?.N !== N || vault.kdf?.r !== 8 || vault.kdf?.p !== 1 ||
      vault.cipher?.name !== 'aes-256-gcm' || !/^mn_addr_preview1[a-z0-9]+$/.test(vault.address)) {
    throw new Error('Unsupported or invalid wallet vault metadata');
  }
  return vault;
}
function decryptSeed(vault, password) {
  const key = keyFor(password, Buffer.from(vault.kdf.salt, 'base64'));
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(vault.cipher.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(vault.cipher.tag, 'base64'));
    const seed = Buffer.concat([decipher.update(Buffer.from(vault.cipher.data, 'base64')), decipher.final()]);
    if (seed.length !== 32) throw new Error('Unexpected seed length');
    return seed;
  } catch { throw new Error('Unable to unlock wallet: wrong password or corrupted encrypted backup'); }
  finally { key.fill(0); }
}
function addressFor(seed) {
  const seeds = WalletSeeds.fromMasterSeed(seed);
  const keystore = createKeystore({ kind: 'schnorr', secret: seeds.unshielded }, NETWORK);
  return String(keystore.getBech32Address());
}
function printNext(address) {
  console.log('\nPublic faucet funding address (unshielded, Midnight Preview):');
  console.log(address);
  console.log('\nNext: make an OFFLINE encrypted backup before funding this wallet:');
  console.log('  node coxy-issuer-wallet.mjs backup /media/YOUR_USB/issuer-wallet-preview.enc.json');
  console.log('For faucet funding, use the guided Student Wallet stage H.');
  console.log('No blockchain transaction has been submitted.');
}
async function init() {
  mkdirSync(HOME, { recursive: true, mode: 0o700 });
  chmodSync(HOME, 0o700);
  if (existsSync(VAULT)) {
    console.log('Existing issuer wallet detected; keeping it unchanged.');
    printNext(loadVault().address);
    return;
  }
  console.log('Creating a NEW local Preview issuer wallet. No recovery secret will be printed.');
  const first = await readHidden('Create a strong wallet-encryption password (16+ characters): ');
  if (first.length < 16) throw new Error('Password must have at least 16 characters');
  const again = await readHidden('Confirm wallet-encryption password: ');
  const a = Buffer.from(first), b = Buffer.from(again);
  const equal = a.length === b.length && timingSafeEqual(a, b);
  a.fill(0); b.fill(0);
  if (!equal) throw new Error('Passwords did not match');
  const seed = Buffer.from(generateRandomSeed());
  if (seed.length !== 32) throw new Error('Unexpected SDK seed length');
  try {
    const address = addressFor(seed);
    if (!/^mn_addr_preview1[a-z0-9]+$/.test(address)) throw new Error('Unexpected address; refusing to store wallet');
    const content = JSON.stringify(encryptSeed(seed, first, address), null, 2) + '\n';
    const fd = openSync(VAULT, 'wx', 0o600);
    try { writeFileSync(fd, content, 'utf8'); } finally { closeSync(fd); }
    printNext(address);
  } finally { seed.fill(0); }
}
async function verify() {
  const vault = loadVault();
  const password = await readHidden('Wallet-encryption password: ');
  const seed = decryptSeed(vault, password);
  try {
    const derived = addressFor(seed);
    if (derived !== vault.address) throw new Error('Wallet address mismatch');
    console.log('PASS: Wallet decrypted and derived address matches');
    console.log('Public address:', derived);
  } finally { seed.fill(0); }
}
async function backup(where) {
  if (!where) throw new Error('Usage: node coxy-issuer-wallet.mjs backup /path/to/offline/backup.enc.json');
  loadVault();
  const dest = resolve(where);
  if (dest === resolve(VAULT)) throw new Error('Backup destination must differ from original');
  if (!existsSync(dirname(dest))) throw new Error('Backup directory does not exist: ' + dirname(dest));
  copyFileSync(VAULT, dest, constants.COPYFILE_EXCL);
  chmodSync(dest, 0o600);
  console.log('Encrypted wallet backup created at:', dest);
  console.log('Keep the password separately. Never copy the backup to public_html or Git.');
}
async function connect() {
  const vault = loadVault();
  const password = await readHidden('Wallet-encryption password: ');
  const seed = decryptSeed(vault, password);
  let wallet;
  try {
    const seeds = WalletSeeds.fromMasterSeed(seed);
    const unshieldedKeystore = createKeystore({ kind: 'schnorr', secret: seeds.unshielded }, NETWORK);
    if (String(unshieldedKeystore.getBech32Address()) !== vault.address) throw new Error('Address mismatch');
    const configuration = {
      networkId: NETWORK,
      indexerClientConnection: {
        indexerHttpUrl: 'https://indexer.preview.midnight.network/api/v4/graphql',
        indexerWsUrl: 'wss://indexer.preview.midnight.network/api/v4/graphql/ws'
      },
      provingServerUrl: new URL(process.env.COXY_PROOF_SERVER_URL || 'http://127.0.0.1:6300'),
      relayURL: new URL('wss://rpc.preview.midnight.network'),
      txHistoryStorage: new InMemoryTransactionHistoryStorage(WalletEntrySchema, mergeWalletEntries),
      costParameters: { additionalFeeOverhead: 300_000_000_000_000n, feeBlocksMargin: 5 }
    };
    wallet = await WalletFacade.init({
      configuration,
      shielded: (config) => ShieldedWallet(config).startWithSeed(seeds.shielded),
      unshielded: (config) => UnshieldedWallet(config).startWithPublicKey(PublicKey.fromKeyStore(unshieldedKeystore)),
      dust: (config) => DustWallet(config).startWithSeed(seeds.dust)
    });
    console.log('Connecting all three wallet components to Midnight Preview...');
    await wallet.start(seeds);
    await Rx.firstValueFrom(wallet.state().pipe(
      Rx.filter((s) => s.shielded.progress.isConnected && s.unshielded.progress.isConnected && s.dust.progress.isConnected),
      Rx.timeout({ first: 120000 })
    ));
    console.log('PASS: Shielded, unshielded and DUST connections established');
    console.log('NOTE: Connected is not synchronized, funded, registered for DUST, deployed or minted.');
  } finally {
    if (wallet) await wallet.stop().catch(() => {});
    seed.fill(0);
  }
}
async function doctor() {
  console.log('Coxy Midnight issuer: Preview wallet provisioning checks');
  console.log('Node:', process.versions.node);
  console.log('Encrypted wallet:', existsSync(VAULT) ? 'PRESENT' : 'NOT CREATED');
  const artifact = join(process.cwd(), 'managed', 'coxy-test', 'compiler', 'contract-info.json');
  if (existsSync(artifact)) {
    const metadata = JSON.parse(readFileSync(artifact, 'utf8'));
    console.log('Compiled contract runtime:', metadata['runtime-version'] || 'inspect compiler/contract-info.json');
  } else console.log('Compiled contract: NOT FOUND in current directory');
  for (const [label, url, request] of [
    ['Proof server', 'http://127.0.0.1:6300/health', {}],
    ['Preview indexer', 'https://indexer.preview.midnight.network/api/v4/graphql', { method:'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({query:'{ block { height } }'}) }]
  ]) {
    try {
      const response = await fetch(url, { ...request, signal: AbortSignal.timeout(9000) });
      console.log(`${label}: ${response.ok ? 'HTTP PASS' : `HTTP ${response.status}`}`);
    } catch(e) { console.log(`${label}: UNREACHABLE (${e?.cause?.code || e?.name || 'network error'})`); }
  }
  console.log('No wallet secrets were accessed by doctor.');
}
async function main() {
  const cmd = process.argv[2];
  switch(cmd) {
    case 'init': return init();
    case 'address': console.log(loadVault().address); return;
    case 'verify': return verify();
    case 'backup': return backup(process.argv[3]);
    case 'connect': return connect();
    case 'doctor': return doctor();
    default:
      console.log('Usage: node coxy-issuer-wallet.mjs init|address|verify|doctor|connect|backup DEST');
      process.exitCode = 2;
  }
}
main().catch((e) => { console.error('Error:', e.message); process.exitCode = 1; });
JAVASCRIPT
  chmod 700 "$helper"
fi

# A gitignore is essential for accidental commits of wallet caches and files.
if [[ ! -f .gitignore ]]; then
  cat > .gitignore <<'EOF'
node_modules/
.env
.env.*
*.seed
*.mnemonic
*.secret
wallet-state-*
midnight-level-db/
.secrets/
issuer-private-state/
*.enc.json
EOF
else
  # Do not alter existing ignore rules; add the minimum safety patterns once.
  for rule in 'node_modules/' '.env' 'wallet-state-*' 'midnight-level-db/' '.secrets/' '*.enc.json'; do
    grep -qxF "$rule" .gitignore || printf '%s\n' "$rule" >> .gitignore
  done
fi

proof_endpoint="${COXY_PROOF_SERVER_URL:-http://127.0.0.1:6300}"
# Container/Compose and other explicitly configured proof providers must not
# trigger docker-in-docker or localhost fallback behind the user's back.
case "$proof_endpoint" in
  http://*|https://*) : ;;
  *) die 'COXY_PROOF_SERVER_URL must be an HTTP(S) URL' ;;
esac
msg "Checking configured proof server"
if curl -fsS --max-time 4 "${proof_endpoint%/}/health" >/dev/null; then
  msg "Proof server responds at the configured endpoint"
elif (( SKIP_DOCKER )) || [[ "$proof_endpoint" != 'http://127.0.0.1:6300' ]]; then
  warn "Proof server unavailable at the configured endpoint; start external service first (no nested Docker attempted)"
else
  if ! command -v docker >/dev/null; then
    command -v apt-get >/dev/null || die "Docker missing and apt-get unavailable"
    msg "Installing Docker engine from Ubuntu/Debian packages"
    sudo apt-get update
    sudo apt-get install -y docker.io
    sudo systemctl enable --now docker || true
  fi
  docker_cmd=(docker)
  if ! docker info >/dev/null 2>&1; then
    docker_cmd=(sudo docker)
  fi
  if "${docker_cmd[@]}" ps -a --format '{{.Names}}' | grep -qxF midnight-proof; then
    msg "Starting existing 'midnight-proof' container"
    "${docker_cmd[@]}" start midnight-proof >/dev/null
  else
    msg "Creating localhost-only Midnight proof server 9.0.2"
    "${docker_cmd[@]}" run -d --name midnight-proof --restart unless-stopped \
      -p 127.0.0.1:6300:6300 midnightntwrk/proof-server:9.0.2 >/dev/null
  fi
  msg "Proof server launched; health may take a short time"
  for _ in $(seq 1 15); do
    if curl -fsS --max-time 2 'http://127.0.0.1:6300/health' >/dev/null 2>&1; then break; fi
    sleep 2
  done
  curl -fsS --max-time 4 'http://127.0.0.1:6300/health' || \
    warn "Proof server not responding yet; inspect Docker logs before deploying"
fi

if (( SKIP_WALLET )); then
  msg "Wallet creation skipped by request"
else
  msg "Initializing or retaining your local encrypted issuer wallet"
  COXY_ISSUER_VAULT_DIR="$VAULT_DIR" node "$helper" init
fi

cat <<EOF

=================== COXY ISSUER SETUP ===================
Application: $APP_DIR
Wallet vault: $VAULT_DIR/wallet.enc.json (encrypted, local)
Network: Midnight Preview (ledger 9)

Later commands:
  cd "$APP_DIR"
  bash coxy-issuer.sh wallet-init       # create/preserve encrypted wallet (Stage H)
  bash coxy-issuer.sh wallet-info       # safe storage locations
  bash coxy-issuer.sh wallet-recovery   # optional 24 words (new wallet only)
  bash coxy-issuer.sh wallet-backup /media/YOUR_USB/issuer-preview.enc.json # optional
  bash coxy-issuer.sh wallet-funding    # public address and faucet (Stage H)

No tokens have been minted, no transaction sent, no contract deployed.
Wallet onboarding and faucet instructions are in Stage H, not setup.
Do not send secrets, passphrases or private-state backups to ChatGPT.
=========================================================
EOF
