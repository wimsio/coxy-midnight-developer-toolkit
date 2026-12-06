#!/usr/bin/env bash
set -Eeuo pipefail
root="$(cd "$(dirname "$0")/.." && pwd -P)"
node --input-type=module -e "import {isApproved} from './modules/confirm-action.mjs'; if(!isApproved('1')||isApproved('0')||isApproved('')||isApproved('DEPLOY demo'))process.exit(1);"
if command -v script >/dev/null 2>&1; then
  tmp="$(mktemp -d)"
  trap 'rm -rf -- "$tmp"' EXIT
  printf '1\n' | script -q -e -c "node --input-type=module -e \"import {confirmPublicAction} from './modules/confirm-action.mjs'; console.log('APPROVED=' + (await confirmPublicAction('DEPLOY demo')));\"" /dev/null > "$tmp/yes" 2>&1
  grep -q 'APPROVED=true' "$tmp/yes"
  grep -q '1. DEPLOY demo' "$tmp/yes"
  printf '0\n' | script -q -e -c "node --input-type=module -e \"import {confirmPublicAction} from './modules/confirm-action.mjs'; console.log('APPROVED=' + (await confirmPublicAction('DEPLOY demo')));\"" /dev/null > "$tmp/no" 2>&1
  grep -q 'APPROVED=false' "$tmp/no"
  ! grep -q 'Type DEPLOY' "$tmp/yes"
fi
node --input-type=module -e "import {syncTimeoutSeconds,isRoutineSdkSyncWarning} from './modules/sync-feedback.mjs'; if(syncTimeoutSeconds('240')!==240||!isRoutineSdkSyncWarning(['Wallet.Sync:',{}]))process.exit(1); try{syncTimeoutSeconds('5');process.exit(2)}catch(e){if(e.message==='fail')process.exit(3)};"
echo 'PASS: visible 1/0 approval, safe cancellation, SDK sync warning classification (offline).'
