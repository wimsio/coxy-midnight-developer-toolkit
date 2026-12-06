#!/usr/bin/env bash
# Coxy Midnight v2.2.2: A-I guided/express/resumable course with a separate secure wallet stage. No automatic Preview transactions.
set -Eeuo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
export PATH="$HOME/.local/bin:$PATH"
WITH_DOCKER=1
EXPRESS=0
RESUME_NAME=""
RESUME_LAST=0
while [[ $# -gt 0 ]]; do
  arg="$1"; shift
  case "$arg" in
    --no-docker) WITH_DOCKER=0 ;;
    --with-docker) WITH_DOCKER=1 ;;
    --express) EXPRESS=1 ;;
    --resume-last) RESUME_LAST=1 ;;
    --resume)
      [[ $# -gt 0 ]] || { printf 'Missing contract name after --resume.\n' >&2; exit 2; }
      RESUME_NAME="$1"; shift ;;
    *) printf 'Usage: student-journey.sh [--no-docker] [--express] [--resume-last] [--resume NAME]\n' >&2; exit 2 ;;
  esac
done
[[ -t 0 ]] || { printf 'Please use an interactive Linux/WSL terminal.\n' >&2; exit 2; }
if [[ -n "${COXY_ISSUER_APP_DIR:-}" ]]; then
  APP_DIR="$COXY_ISSUER_APP_DIR"
elif [[ -f "$ROOT/.coxy-workspace" && ! -L "$ROOT/.coxy-workspace" ]]; then
  IFS= read -r APP_DIR < "$ROOT/.coxy-workspace" || true
  [[ "$APP_DIR" == /* ]] || APP_DIR="$HOME/midnight/issuer-app"
else
  APP_DIR="$HOME/midnight/issuer-app"
fi
export COXY_ISSUER_APP_DIR="$APP_DIR"
name=''
template=''
declare -A stage=([A]=pending [B]=pending [C]=pending [D]=pending [E]=pending [F]=pending [G]=pending [H]=pending [I]=pending)
SESSION_HELPER="$ROOT/modules/student-session.mjs"
CURRENT_STAGE="A"
# Only publicly displayable development metadata is persisted. The wallet vault,
# signing material, recovery words and transaction journal are NEVER touched.
save_checkpoint() {
  command -v node >/dev/null 2>&1 || return 0
  node "$SESSION_HELPER" save "$APP_DIR" "$template" "$name" "$CURRENT_STAGE" \
    "${stage[A]}" "${stage[B]}" "${stage[C]}" "${stage[D]}" "${stage[E]}" \
    "${stage[F]}" "${stage[G]}" "${stage[H]}" "${stage[I]}"
}
checkpoint() { CURRENT_STAGE="$1"; save_checkpoint; }
leave_session() {
  printf '\n  SESSION PAUSED at Stage %s. Progress has been saved.\n' "$CURRENT_STAGE"
  printf '  Resume exactly here with: bash "%s/start.sh" --resume\n' "$ROOT"
  exit 0
}
next_stage() {
  case "$1" in A) echo B;; B) echo C;; C) echo D;; D) echo E;; E) echo F;;
    F) echo G;; G) echo H;; H) echo I;; I) echo COMPLETE;; esac
}
progress() {
  local done=0 skipped=0 letter fill='' empty='' i
  for letter in A B C D E F G H I; do
    case "${stage[$letter]}" in done) done=$((done+1));; skipped) skipped=$((skipped+1));; esac
  done
  for ((i=0;i<27;i++)); do
    if ((i < (done+skipped)*3)); then fill+='#'; else empty+='-'; fi
  done
  printf '\n  Progress [%s%s] %s/9 stages (done: %s, skipped: %s)\n' "$fill" "$empty" "$((done+skipped))" "$done" "$skipped"
  local count=0
  for letter in A B C D E F G H I; do
    case "${stage[$letter]}" in
      done) printf '  %-13s' "[PASS] $letter" ;;
      skipped) printf '  %-13s' "[SKIP] $letter" ;;
      *) printf '  %-13s' "[WAIT] $letter" ;;
    esac
    count=$((count+1))
    if ((count % 4 == 0)); then printf '\n'; fi
  done
}
header() {
  printf '\n------------------------------------------------------------\n'
  printf '  STAGE %s / 9  |  %s\n' "$1" "$2"
  printf '%s\n' '------------------------------------------------------------'
}
pass() {
  stage[$1]=done
  CURRENT_STAGE="$(next_stage "$1")"
  save_checkpoint
  printf '\n  PASS Stage %s: %s\n' "$1" "$2"; progress
}
skip() {
  stage[$1]=skipped
  CURRENT_STAGE="$(next_stage "$1")"
  save_checkpoint
  printf '\n  SKIP Stage %s: %s\n' "$1" "$2"; progress
}
# Inputs are visible and editable, except when the wallet helper asks for a password.
# A blank choice accepts the safe default. For irreversible actions the default is 0.
choose() {
  local question="$1" default="$2" allowed="$3" answer
  while true; do
    if ! IFS= read -r -p "  $question [$default]: " answer; then
      printf '0\n'; return 0
    fi
    answer="${answer:-$default}"
    if [[ " $allowed " == *" $answer "* ]]; then printf '%s\n' "$answer"; return 0; fi
    printf '  Invalid selection. Choose: %s\n' "$allowed" >&2
  done
}
issuer_address() {
  # Called ONLY from Stage H, never from deployment or setup.
  if ! bash "$ROOT/coxy-issuer.sh" wallet-funding; then
    printf '  Funding instructions unavailable. Run wallet-info and verify the vault.\n' >&2
  fi
}

printf '\n  COXY MIDNIGHT v2.2.2 |  %s workflow\n' "$([[ $EXPRESS -eq 1 ]] && printf 'EXPRESS' || printf 'GUIDED')"
if [[ -n "$RESUME_NAME" ]]; then
  if [[ ! "$RESUME_NAME" =~ ^[A-Za-z][A-Za-z0-9_-]{0,63}$ || ! -s "$APP_DIR/contract/$RESUME_NAME.compact" || ! -s "$APP_DIR/managed/$RESUME_NAME/contract/index.js" || ! -s "$APP_DIR/managed/$RESUME_NAME/compiler/contract-info.json" ]]; then
    printf '  ERROR: cannot resume this contract. Its source and compiled build must exist in %s.\n' "$APP_DIR" >&2
    exit 2
  fi
  name="$RESUME_NAME"
  printf '\n  RESUMING existing compiled contract: %s\n' "$name"
  printf '  Source: %s/contract/%s.compact\n' "$APP_DIR" "$name"
  printf '  Build:  %s/managed/%s/\n' "$APP_DIR" "$name"
  printf '  Stages A-G are SKIPPED (not rerun). Deployment will independently validate the existing build.\n'
  for letter in A B C D E F G; do stage[$letter]=skipped; done
  checkpoint H
elif ((RESUME_LAST)); then
  if ! saved="$(node "$SESSION_HELPER" load-lines)"; then
    printf '  No valid saved session found. Start a new one: bash start.sh --new\n' >&2; exit 2
  fi
  mapfile -t values <<< "$saved"
  if ((${#values[@]} != 13)); then printf '  Saved student checkpoint is incomplete.\n' >&2; exit 2; fi
  APP_DIR="${values[0]}"; export COXY_ISSUER_APP_DIR="$APP_DIR"
  template="${values[1]}"; name="${values[2]}"; CURRENT_STAGE="${values[3]}"
  for i in {0..8}; do letter="${LETTERS:-ABCDEFGHI}"; stage["${letter:i:1}"]="${values[i+4]}"; done
  # A saved successful wallet check is never authorization to deploy. Recheck
  # live wallet funding and network status whenever returning to H or I.
  if [[ "$CURRENT_STAGE" == I && "${stage[I]}" != done ]]; then
    stage[H]=pending; CURRENT_STAGE=H
  fi
  if [[ "$CURRENT_STAGE" == H && "${stage[H]}" == done ]]; then stage[H]=pending; fi
  if [[ "${stage[D]}" == done && ! -s "$APP_DIR/contract/$name.compact" ]]; then
    printf '  Saved source was moved or deleted. Returning to Stage D.\n'
    for letter in D E F G H I; do stage[$letter]=pending; done
    CURRENT_STAGE=D
  fi
  if [[ "${stage[E]}" == done && ( ! -s "$APP_DIR/managed/$name/contract/index.js" || ! -s "$APP_DIR/managed/$name/compiler/contract-info.json" ) ]]; then
    printf '  Saved build was moved or deleted. Returning to Stage E.\n'
    for letter in E F G H I; do stage[$letter]=pending; done
    CURRENT_STAGE=E
  fi
  printf '\n  RESUMING SAVED SESSION at Stage %s\n' "$CURRENT_STAGE"
  printf '  Template: %s\n  Contract: %s\n  Workspace: %s\n' "${template:-not chosen}" "${name:-not entered}" "$APP_DIR"
  save_checkpoint
fi
progress
if [[ "$CURRENT_STAGE" == COMPLETE && "${stage[I]}" == done ]]; then
  printf '\n  This saved course is complete. To start another contract: bash start.sh --new\n'
  exit 0
fi
if [[ "${stage[A]}" == pending ]]; then
checkpoint A
header A 'Check prerequisites'
printf '  A1 Check Git, Node, npm, Compact and Docker.\n  A2 Install missing tools with approval.\n  A3 Verify versions.\n'
flags=(--install)
if ((WITH_DOCKER)); then flags+=(--with-docker); else flags+=(--no-docker); fi
if ! bash "$ROOT/scripts/preflight.sh" "${flags[@]}"; then
  printf '\n  INCOMPLETE: prerequisite installation/verification failed.\n' >&2
  progress; exit 1
fi
pass A 'Prerequisites checked'
fi
if [[ "${stage[B]}" == pending ]]; then
checkpoint B

header B 'Choose one workspace for source AND compiled output'
printf '  Toolkit source: %s\n' "$ROOT"
printf '  1. Keep existing/default workspace: %s\n' "$APP_DIR"
printf '  2. Create/use: %s/midnight/coxy-app\n' "$HOME"
printf '  3. Enter another absolute Linux/WSL directory\n  0. Exit\n'
if ((EXPRESS)); then choice=1; printf '  Express chooses 1: existing/default workspace.\n'; else choice="$(choose 'Workspace (Enter keeps 1)' 1 '0 1 2 3')"; fi
case "$choice" in
  0) leave_session ;;
  2) APP_DIR="$HOME/midnight/coxy-app" ;;
  3)
    if ! IFS= read -r -p '  Absolute project directory: ' candidate; then leave_session; fi
    if [[ "$candidate" != /* || "$candidate" == '/' || "$candidate" == "$HOME" || "$candidate" == *$'\n'* ]]; then
      printf '  ERROR: enter a project subdirectory, not / or your home directory.\n' >&2; exit 2
    fi
    APP_DIR="$candidate" ;;
esac
export COXY_ISSUER_APP_DIR="$APP_DIR"
printf '  Source files:    %s/contract/\n' "$APP_DIR"
printf '  Compiled files:  %s/managed/\n' "$APP_DIR"
if ! bash "$ROOT/coxy-issuer.sh" setup --skip-wallet --skip-docker; then
  printf '  INCOMPLETE: workspace setup failed.\n' >&2; progress; exit 1
fi
if [[ -L "$ROOT/.coxy-workspace" ]]; then
  printf '  ERROR: symlinked workspace preference not allowed.\n' >&2; exit 1
fi
printf '%s\n' "$APP_DIR" > "$ROOT/.coxy-workspace"
chmod 600 "$ROOT/.coxy-workspace"
if [[ "$APP_DIR" != "$ROOT" ]]; then
  printf '%s\n' "$APP_DIR" > "$APP_DIR/.coxy-workspace"
  chmod 600 "$APP_DIR/.coxy-workspace"
fi
pass B "Workspace selected: $APP_DIR"
fi
if [[ "${stage[C]}" == pending ]]; then
checkpoint C

header C 'Choose a smart-contract template'
printf '  Classroom samples are NOT audited financial contracts.\n'
bash "$ROOT/coxy-issuer.sh" templates
if ((EXPRESS)); then selection=1; printf '  Express chooses 1: Hello World.\n'; else selection="$(choose 'Template (Enter picks Hello World)' 1 '0 1 2 3 4 5')"; fi
case "$selection" in
  0) leave_session ;; 1) template=hello ;; 2) template=counter ;; 3) template=vote ;; 4) template=escrow ;; 5) template=auction ;;
esac
pass C "Template: $template"
fi
if [[ "${stage[D]}" == pending ]]; then
checkpoint D

header D 'Create or safely reuse the contract source'
while true; do
  if ((EXPRESS)); then name="my-$template"; else
    if ! IFS= read -r -p "  Contract filename [my-$template] (0 pauses and saves): " name; then leave_session; fi
    name="${name:-my-$template}"
  fi
  [[ "$name" != 0 ]] || leave_session
  name="${name%.compact}"
  if [[ ! "$name" =~ ^[a-zA-Z][a-zA-Z0-9_-]{0,63}$ || "$name" == coxy-issuer || "$name" == coxy-test ]]; then
    printf '  Use a name starting with a letter and containing only letters, digits, _ or -.\n'
    ((EXPRESS)) && exit 2
    continue
  fi
  if [[ -f "$APP_DIR/contract/$name.compact" ]]; then
    printf '  Existing source found; it will NOT be overwritten: %s\n' "$APP_DIR/contract/$name.compact"
    if ((EXPRESS)); then printf '  Express reuses existing source.\n'; else
      if [[ "$(choose '1 reuse existing file, 0 choose another name' 1 '0 1')" != 1 ]]; then continue; fi
    fi
  elif ! bash "$ROOT/coxy-issuer.sh" new "$name" --template "$template"; then
    printf '  Source creation failed.\n' >&2
    ((EXPRESS)) && exit 1
    continue
  fi
  break
done
pass D "Source saved: $APP_DIR/contract/$name.compact"
fi
if [[ "${stage[E]}" == pending ]]; then
checkpoint E

header E 'Compile and verify generated artifacts'
while true; do
  if bash "$ROOT/coxy-issuer.sh" compile "$name" && [[ -s "$APP_DIR/managed/$name/contract/index.js" && -s "$APP_DIR/managed/$name/compiler/contract-info.json" ]]; then
    break
  fi
  printf '\n  COMPILE FAILED: correct the error above, save source and retry.\n' >&2
  if ((EXPRESS)); then printf '  Express stops at compilation error so you can edit the contract.\n'; exit 1; fi
  if [[ "$(choose 'Retry compilation? 1 yes / 0 exit' 1 '0 1')" != 1 ]]; then progress; exit 1; fi
done
pass E "Compiled: $APP_DIR/managed/$name"
fi
if [[ "${stage[F]}" == pending ]]; then
checkpoint F

header F 'Inspect source and generated files'
bash "$ROOT/coxy-issuer.sh" artifacts "$name" || { progress; exit 1; }
printf '\n  To open the compiled folder later:\n'
printf '  bash "%s/coxy-issuer.sh" artifacts %s --open code\n' "$ROOT" "$name"
if ((EXPRESS)); then
  printf '  Express shows the path without opening GUI applications.\n'
else
  printf '  1. Open build directory in VS Code (default)\n'
  printf '  2. Linux file manager  3. Windows Explorer (WSL)\n'
  printf '  4. Other installed file manager  0. Continue\n'
  selection="$(choose 'Open compiled folder' 1 '0 1 2 3 4')"
  case "$selection" in
    1) bash "$ROOT/coxy-issuer.sh" artifacts "$name" --open code || true ;;
    2) bash "$ROOT/coxy-issuer.sh" artifacts "$name" --open xdg-open || true ;;
    3) bash "$ROOT/coxy-issuer.sh" artifacts "$name" --open explorer.exe || true ;;
    4)
      if IFS= read -r -p '  Installed file-manager executable: ' program; then
        bash "$ROOT/coxy-issuer.sh" artifacts "$name" --open "$program" || true
      fi ;;
  esac
fi
pass F 'Compiled directory shown; source and artifacts remain separate'
fi
if [[ "${stage[G]}" == pending ]]; then
checkpoint G

header G 'Optional editor review and recompile'
if ((EXPRESS)); then
  skip G 'Express skips optional editing; source is ready for later editing'
else
  printf '  Source: %s/contract/%s.compact\n' "$APP_DIR" "$name"
  if [[ "$(choose '1 open editor, 0 skip editing' 1 '0 1')" == 1 ]]; then
    bash "$ROOT/coxy-issuer.sh" edit "$name" || true
    printf '  Save changes in your editor.\n'
    IFS= read -r -p '  Press Enter once the file has been saved...' _ || true
    if ! bash "$ROOT/coxy-issuer.sh" compile "$name"; then
      printf '  INCOMPLETE: recompilation failed; do not deploy.\n' >&2; progress; exit 1
    fi
    pass G 'Source reviewed and compilation repeated'
  else
    skip G 'Optional editing skipped'
  fi
fi
fi

checkpoint H
header H 'Create, back up and fund the Midnight Preview wallet'
printf '  H1  Create a wallet, or preserve an existing encrypted wallet.\n'
printf '  H2  Understand password protection and 24-word recovery.\n'
printf '  H3  Make an OPTIONAL offline encrypted USB backup.\n'
printf '  H4  View the PUBLIC address and request tNIGHT from the faucet.\n'
printf '  H5  Register funded NIGHT for DUST (requires separate approval).\n'
printf '  The wallet vault is stored outside the Git project, not in public_html.\n'
vault="${COXY_ISSUER_VAULT_DIR:-$HOME/.local/share/coxy-midnight-issuer/preview}/wallet.enc.json"
if [[ ! -f "$vault" ]]; then
  printf '\n  No issuer wallet exists in this local profile.\n'
  if ((EXPRESS)); then
    printf '  Express pauses here: a wallet requires an encryption password and personal backup.\n'
    selected="$(choose '1 create locally, 0 keep wallet pending' 0 '0 1')"
  else
    selected="$(choose '1 create encrypted wallet (recommended), 0 skip for now' 1 '0 1')"
  fi
  if [[ "$selected" == 1 ]]; then
    if ! bash "$ROOT/coxy-issuer.sh" wallet-init; then
      printf '  INCOMPLETE: wallet creation failed. No wallet funded or deployed.\n' >&2
    fi
  else
    printf '  Wallet creation skipped. You may compile without a wallet.\n'
  fi
fi
if [[ -f "$vault" ]]; then
  if bash "$ROOT/coxy-issuer.sh" wallet-info; then
    issuer_address
    printf '  Wallet metadata recognized. Funding and SDK synchronization NOT YET verified.\n'
  else
    printf '  INCOMPLETE: wallet metadata could not be validated. Do not fund it.\n' >&2
  fi
  if (( ! EXPRESS )); then
    while true; do
      printf '\n  WALLET OPTIONS (private operations require local authentication)\n'
      printf '  1. View 24 recovery words privately (new BIP-39 wallets only)\n'
      printf '  2. Optional encrypted backup to USB or another offline folder\n'
      printf '  3. Verify password and rederive wallet address\n'
      printf '  4. Show address, faucet and DUST instructions again\n'
      printf '  0. Continue to funding readiness check (DEFAULT)\n'
      selection="$(choose 'Wallet action' 0 '0 1 2 3 4')"
      case "$selection" in
        0) break ;;
        1) bash "$ROOT/coxy-issuer.sh" wallet-recovery || true ;;
        2)
          printf '  USB backup is OPTIONAL. No need to plug in USB for normal compilation.\n'
          printf '  Example: /media/$USER/MY_USB/issuer-wallet-preview.enc.json\n'
          if IFS= read -r -p '  Enter EXISTING destination folder and filename (blank to cancel): ' backup_dest && [[ -n "$backup_dest" ]]; then
            bash "$ROOT/coxy-issuer.sh" wallet-backup "$backup_dest" || true
          fi ;;
        3) bash "$ROOT/coxy-issuer.sh" wallet-verify || true ;;
        4) issuer_address ;;
      esac
    done
  fi
fi

# Funding is a separate real-world step. Do not call it complete just because
# encrypted wallet metadata exists. Student may leave for the faucet and resume.
if [[ -f "$vault" ]]; then
  printf '\n  H6 | VERIFY LIVE FUNDING AND DUST\n'
  printf '  To deploy, your wallet must synchronize with Preview and have DUST.\n'
  printf '  Funding at the faucet is manual. It may take time to be indexed.\n'
  printf '  1. Check wallet synchronization and DUST now\n'
  printf '  0. Fund later and safely finish (DEFAULT)\n'
  selection="$(choose 'Funding readiness check' 0 '0 1')"
  if [[ "$selection" == 1 ]]; then
    if bash "$ROOT/coxy-issuer.sh" wallet-ready; then
      pass H 'SDK synchronization complete and DUST available'
    else
      ready_exit=$?
      printf '\n  WALLET CHECK | NO DEPLOYMENT HAS BEEN ATTEMPTED\n'
      case "$ready_exit" in
        21)
          printf '  LOCKED: three password attempts used. Your encrypted wallet is unchanged.\n'
          printf '  WALLET LOCKED: 3 password attempts used. No registration or deployment attempted.\n'
          ;;
        22) printf '  CANCELLED: wallet unlock was cancelled. Nothing was submitted.\n' ;;
        3)
          printf '  NIGHT UNREGISTERED: Stage H may offer one explicitly approved registration.\n'
          printf '  1. Register unregistered NIGHT for DUST (on-chain action)\n'
          printf '  0. Return and keep progress (DEFAULT)\n'
          if [[ "$(choose 'DUST registration' 0 '0 1')" == 1 ]]; then
            if bash "$ROOT/coxy-issuer.sh" register-dust --execute; then
              printf '  Submitted or prepared. Do not submit again until registration status is confirmed.\n'
              printf '  Next: bash ./coxy-issuer.sh registration-status\n'
            else
              register_exit=$?
              if ((register_exit==21)); then printf '  WALLET LOCKED. No registration submitted by this attempt.\n'
              elif ((register_exit==22)); then printf '  CANCELLED. No registration submitted by this attempt.\n'
              else printf '  Registration status UNKNOWN. Check transaction journal before retrying.\n'; fi
            fi
          fi
          ;;
        23)
          printf '  REGISTRATION OUTCOME UNKNOWN: a previous attempt may already be on-chain.\n'
          printf '  1. Check earlier registration transaction (READ-ONLY)\n'
          printf '  0. Leave it pending and return later (DEFAULT)\n'
          if [[ "$(choose 'Transaction status' 0 '0 1')" == 1 ]]; then
            bash "$ROOT/coxy-issuer.sh" registration-status || true
          fi
          printf '  No new registration may be submitted until the earlier result is reconciled.\n'
          ;;
        24)
          printf '  RPC DISCONNECTED: Preview wallet state could not be verified.\n'
          printf '  1. Retry wallet status ONCE (read-only; no transaction)\n'
          printf '  0. Finish safely and resume later (DEFAULT)\n'
          if [[ "$(choose 'Reconnect check' 0 '0 1')" == 1 ]]; then
            if bash "$ROOT/coxy-issuer.sh" wallet-ready; then
              pass H 'SDK synchronization complete and DUST available'
            else
              printf '  Still not ready. No new registration or deployment attempted.\n'
            fi
          fi
          ;;
        25)
          printf '  DUST ACCRUAL PENDING: NIGHT registered; no usable DUST yet.\n'
          printf '  1. Recheck DUST once (read-only)\n'
          printf '  0. Return later (DEFAULT)\n'
          if [[ "$(choose 'DUST accrual' 0 '0 1')" == 1 ]]; then
            if bash "$ROOT/coxy-issuer.sh" wallet-ready; then
              pass H 'SDK synchronization complete and DUST available'
            else
              printf '  Still pending. Return later; no transaction submitted.\n'
            fi
          fi
          ;;
        26)
          printf '  FUNDING REQUIRED: faucet address is displayed above in Stage H.\n'
          ;;
        *) printf '  Wallet SDK error: readiness not verified. No registration offered.\n';;
      esac
    fi
  else
    printf '  PENDING: fund the displayed public address and come back to verify DUST.\n'
  fi
fi
if [[ "${stage[H]}" != done ]]; then
  printf '\n  To return here WITHOUT recompiling: bash "%s/start.sh" --resume %s\n' "$ROOT" "$name"
fi

if [[ "${stage[H]}" == done ]]; then checkpoint I; else checkpoint H; fi
header I 'Deploy the compiled contract to Midnight Preview'
printf '  Your compiled contract is NOT deployed until verified on-chain.\n'
printf '  Preview deployment consumes DUST and publishes contract state.\n'
printf '  Classroom auction/escrow/vote examples do NOT protect real funds.\n'
if [[ "${stage[H]}" != done ]]; then
  printf '  BLOCKED: wallet is not synchronized with usable DUST. Deployment is NOT offered.\n'
  printf '  Return after funding: bash "%s/start.sh" --resume %s\n' "$ROOT" "$name"
  selection=0
else
  printf '  Read-only project checks: bash "%s/coxy-issuer.sh" doctor --offline\n' "$ROOT"
  printf '\n  1. DEPLOY %s to Midnight Preview (requires second visible approval)\n' "$name"
  printf '  0. Cancel deployment (DEFAULT)\n'
  selection="$(choose 'Preview deployment' 0 '0 1')"
fi
if [[ "$selection" == 1 ]]; then
  # The only second approval is the visible numeric 1/0 prompt inside the
  # transaction adapter. No hidden action phrases, no third confirmation.
  printf '\n  Confirm the public contract/network and approve with visible 1 or 0.\n'
  if bash "$ROOT/coxy-issuer.sh" deploy "$name" --execute; then
    result="$APP_DIR/student-deployments/$name.preview.json"
    if [[ -s "$result" ]] && node -e 'const f=require(process.argv[1]);process.exit(f.status==="CONTRACT_STATE_READ_CONFIRMED"?0:1)' "$result"; then
      pass I 'Preview contract state independently verified'
    else
      printf '  PENDING: submission may have occurred; independent confirmation missing.\n'
      printf '  Do not deploy again blindly. Review the journal and chain first.\n'
    fi
  else
    result_code=$?
    if [[ "$result_code" == 10 ]]; then
      printf '  CANCELLED: numeric approval refused. No transaction sent.\n'
    else
      printf '  INCOMPLETE: deployment, wallet synchronization or funding failed.\n' >&2
      printf '  Investigate existing transactions before retrying.\n' >&2
    fi
  fi
fi
printf '\n============================================================\n'
printf '  COXY MIDNIGHT | SESSION SUMMARY\n'
printf '============================================================\n'
progress
printf '  Source:         %s/contract/%s.compact\n' "$APP_DIR" "$name"
printf '  Compiled files: %s/managed/%s/\n' "$APP_DIR" "$name"
if [[ "${stage[H]}" != done ]]; then printf '  Wallet:         DUST UNVERIFIED / NOT READY TO DEPLOY\n'; fi
if [[ "${stage[I]}" != done ]]; then printf '  Deployment:     NOT CONFIRMED\n'; fi
printf '  Never share recovery words or wallet passwords in support requests.\n'
