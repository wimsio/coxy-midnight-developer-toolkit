#!/usr/bin/env bash
# Run a compatible upstream local test harness, never an incompatible Ledger-8 repository.
set -Eeuo pipefail
umask 077
BASE="${COXY_LOCAL_LAB_DIR:-$HOME/midnight/labs/hello-world-local}"
URL="${COXY_HELLO_REPO_URL:-https://github.com/midnightntwrk/example-hello-world.git}"
[[ "$URL" =~ ^https://github.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+(\.git)?$ ]] || { echo 'Only HTTPS GitHub source repositories are accepted; no shell evaluation.' >&2; exit 1; }
command -v git >/dev/null || { echo 'Git missing: run start.sh first.' >&2; exit 1; }
command -v node >/dev/null || { echo 'Node missing: run start.sh first.' >&2; exit 1; }
command -v compact >/dev/null || { echo 'Compact compiler missing: run start.sh first.' >&2; exit 1; }
command -v docker >/dev/null || { echo 'Docker missing. Install Docker Desktop (WSL2) or Docker Engine (Linux).' >&2; exit 1; }
docker compose version >/dev/null || { echo 'Docker Compose v2 missing.' >&2; exit 1; }
docker info >/dev/null || { echo 'Docker daemon is not accessible to this user. See docs/FRESH-STUDENT-TUTORIAL.md.' >&2; exit 1; }
if [[ ! -d "$BASE/.git" ]]; then
  mkdir -p "$(dirname "$BASE")"
  git clone --depth 1 "$URL" "$BASE"
fi
cd "$BASE"
if [[ ! -f package.json ]]; then echo 'No package.json in the example repository.' >&2; exit 1; fi
# THIS IS CRUCIAL: as of Dec 6, 2026, example-hello-world main still uses older SDKs.
node --input-type=module <<'CHECK'
import {readFileSync} from 'node:fs';
const pkg=JSON.parse(readFileSync('package.json','utf8'));
const all={...pkg.dependencies,...pkg.devDependencies};
const hasJs6=String(all['@midnightntwrk/midnight-js']||'').startsWith('6.');
const hasWallet2=String(all['@midnightntwrk/wallet-sdk']||'').startsWith('2.0.1');
if(!hasJs6 || !hasWallet2){
 console.error('UPSTREAM_LEDGER9_COMPATIBILITY_BLOCKER: the selected Hello World repo is not pinned to Midnight.js 6.0.0 + Wallet SDK 2.0.1.');
 console.error('Refusing to run its outdated tests. This is not a failure of your local compiler.');
 console.error('Use coxy-issuer.sh new hello-demo --template hello and compile hello-demo now.');
 console.error('For a local deploy, select an audited Ledger 9 example and set COXY_HELLO_REPO_URL.');
 process.exit(3);
}
console.log('PASS: Upstream Hello World package advertises Ledger 9 dependencies.');
CHECK
if [[ ! -f yarn.lock ]]; then echo 'Expected yarn.lock to lock the sample dependency tree.' >&2; exit 1; fi
if ! command -v yarn >/dev/null; then
  if command -v corepack >/dev/null; then corepack yarn --version >/dev/null; else
    echo 'Yarn/Corepack is missing; install Corepack per https://nodejs.org and re-run.' >&2;exit 1
  fi
  yarncmd=(corepack yarn)
else yarncmd=(yarn); fi
"${yarncmd[@]}" install --frozen-lockfile
"${yarncmd[@]}" compile
# Only start network after compatibility and compilation succeed.
"${yarncmd[@]}" env:up
cleanup(){ echo 'Stopping the locally started test network'; "${yarncmd[@]}" env:down || true; }
trap cleanup EXIT
"${yarncmd[@]}" wait:dust
"${yarncmd[@]}" test:local
printf '\nPASS: local Hello World tests completed (see deploy address above).\n'
