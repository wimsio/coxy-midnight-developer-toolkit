#!/usr/bin/env bash
set -Eeuo pipefail
root="$(cd "$(dirname "$0")/.." && pwd -P)"
for f in "$root"/coxy-issuer.sh "$root"/start.sh "$root"/scripts/*.sh "$root"/tests/*.sh; do
  bash -n "$f"
done
for f in "$root"/modules/*.mjs "$root"/bin/*.mjs; do
  node --check "$f"
done
node -e 'const p=require(process.argv[1]);if(p.version!=="2.2.3"||!p.bin||!p.files)process.exit(1)' "$root/package.json"
node -e 'const m=require(process.argv[1]);if(m.templates.length!==5)process.exit(1)' "$root/templates/metadata.json"
bash "$root/tests/test-gui-v220.sh"
bash "$root/tests/test-interaction-desktop.sh"
bash "$root/tests/test-command-center.sh"
node "$root/tests/test-student-interaction.mjs"
bash "$root/tests/test-interaction-menu.sh"
bash "$root/tests/test-cli.sh"
bash "$root/tests/test-v21.sh"
bash "$root/tests/test-guided-menu.sh"
bash "$root/tests/test-editor-integration.sh"
bash "$root/tests/test-staged-journey.sh"
bash "$root/tests/test-confirmations.sh"
bash "$root/tests/test-wallet-onboarding.sh"
node "$root/tests/test-funding-display.mjs"
node "$root/tests/test-registration-state.mjs"
node "$root/tests/test-student-session.mjs"
node "$root/tests/test-wallet-unlock.mjs"
echo 'PASS: CLI syntax and offline test suites. Docker/Nix/Windows/real Compact not executed here.'
