#!/usr/bin/env bash
# Release safety check: no credentials are read, uploaded or published.
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"
node -e 'const p=require("./package.json");if(p.version!=="2.2.3")process.exit(1)'
for f in Dockerfile compose.yaml flake.nix README.md docs/SPECIFICATION-v2.2.2.md docs/USER-MANUAL-v2.2.2.md; do
  [[ -s "$f" ]] || { echo "Missing publication file: $f" >&2; exit 2; }
done
bash tests/run-all.sh
npm pack --dry-run >/dev/null
printf '\nPASS: local checks. No GitHub or npm publication was performed.\n'
printf 'Before publication: inspect git status, configure owner/repository and npm trusted publisher.\n'
