#!/usr/bin/env bash
# Coxy Midnight Developer Toolkit v2.2.2 | student-friendly Preview / Ledger 9 toolkit
# No command other than explicit transaction commands can broadcast to Preview.
set -Eeuo pipefail
umask 077
export PATH="$HOME/.local/bin:$PATH"
readonly BUNDLE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
# Keep the student's workspace choice across sessions in this toolkit checkout.
# An explicit environment override takes priority; the file contains only a local folder path.
if [[ -n "${COXY_ISSUER_APP_DIR:-}" ]]; then
  APP_DIR="$COXY_ISSUER_APP_DIR"
elif [[ -f "$BUNDLE_DIR/.coxy-workspace" && ! -L "$BUNDLE_DIR/.coxy-workspace" ]]; then
  IFS= read -r APP_DIR < "$BUNDLE_DIR/.coxy-workspace" || true
  [[ "$APP_DIR" == /* ]] || die 'Saved workspace path invalid; remove .coxy-workspace or set COXY_ISSUER_APP_DIR.'
elif [[ -f "$BUNDLE_DIR/coxy-issuer-wallet.mjs" && -d "$BUNDLE_DIR/managed" ]]; then
  # A copy of the CLI installed inside the student workspace uses that folder.
  APP_DIR="$BUNDLE_DIR"
else
  APP_DIR="$HOME/midnight/issuer-app"
fi
VAULT_DIR="${COXY_ISSUER_VAULT_DIR:-$HOME/.local/share/coxy-midnight-issuer/preview}"
readonly COMPILER_VERSION='0.37.0'
readonly RUNTIME_VERSION='0.22.0'

usage() {
  cat <<'HELP'
Coxy Midnight Developer Toolkit v2.2.2 - Preview / Ledger 9

BEGINNER COMMANDS (Linux or Ubuntu on Windows WSL2)
  bash coxy-issuer.sh setup [--skip-wallet] [--skip-docker]
  bash coxy-issuer.sh gui                         Start desktop YAD interface
  bash coxy-issuer.sh quick-menu                  Numbered resume/wallet/DUST/deploy menu
  bash coxy-issuer.sh repair-sync-feedback        Back up & restore missing SDK export
  bash coxy-issuer.sh upgrade-local                Apply verified toolkit module updates only (no npm/Compact reinstall)
  bash coxy-issuer.sh templates                  Browse beginner examples
  bash coxy-issuer.sh new NAME [--template KIND]  Create NAME.compact from a template
  bash coxy-issuer.sh compile NAME                Compile NAME.compact into managed/NAME
  bash coxy-issuer.sh edit NAME                   Pick an installed editor for NAME.compact
  bash coxy-issuer.sh artifacts NAME              Show the EXACT compiled output folder and files
  bash coxy-issuer.sh artifacts NAME --open code  Open compiled folder in VS Code
  bash coxy-issuer.sh artifacts NAME --open xdg-open  Open compiled folder in Linux file manager
  bash coxy-issuer.sh artifacts NAME --open explorer.exe  Open folder in Windows Explorer (WSL2)
  bash coxy-issuer.sh journey                     Interactive A-I course with wallet stage
  bash coxy-issuer.sh journey --resume NAME         Resume wallet/funding/deployment, no recompile
  bash coxy-issuer.sh journey --express           Automate A-G; pause for wallet at H and deployment at I
  bash coxy-issuer.sh workspace                   Show the selected workspace and output directories
  bash coxy-issuer.sh edit NAME --editor code     Open NAME.compact in VS Code
  bash coxy-issuer.sh compile NAME.compact        Same as above
  bash coxy-issuer.sh compile                     Compile default Coxy issuer into managed/coxy-test
  bash coxy-issuer.sh contracts                   List project sources and build artifacts
  bash coxy-issuer.sh test                        Run offline student/regression tests
  bash coxy-issuer.sh student-check               Compile a REAL beginner example in a disposable project
  bash coxy-issuer.sh local-hello                 Run official local Hello World lab (requires Docker)
  bash coxy-issuer.sh guided                      Interactive student learning menu (includes editor/artifacts)
  bash coxy-issuer.sh doctor --offline            Check installed project (no network)

ISSUER WALLET AND PREVIEW (optional later steps)
  bash coxy-issuer.sh wallet-init                 Create/preserve encrypted issuer wallet
  bash coxy-issuer.sh doctor                      Check local files and Preview endpoints
  bash coxy-issuer.sh address                     Show public Preview funding address
  bash coxy-issuer.sh wallet-info                 Show safe wallet locations and recovery type
  bash coxy-issuer.sh wallet-recovery             View 24 words privately (new BIP39 wallets only)
  bash coxy-issuer.sh wallet-verify               Verify encrypted wallet address and password
  bash coxy-issuer.sh wallet-restore              Restore from 24 words (new empty profile only)
  bash coxy-issuer.sh wallet-funding              Display public address + faucet instructions
  bash coxy-issuer.sh wallet-ready                Check SDK sync and DUST (no transaction)
  bash coxy-issuer.sh wallet-backup /mounted/USB/wallet.enc.json  OPTIONAL encrypted USB backup
  bash coxy-issuer.sh sync                        Unlock and synchronize issuer wallet
  bash coxy-issuer.sh register-dust --execute     Register NIGHT for DUST (transaction)
  bash coxy-issuer.sh registration-status          Read-only check of prior registration receipt
  bash coxy-issuer.sh contract-state NAME          Read current public state of deployed contract (no wallet unlock)
  bash coxy-issuer.sh contract-call NAME           Call Hello World storeMessage (PUBLIC text; 1/0 approval)
  bash coxy-issuer.sh interaction-status NAME      Read-only check of unresolved calls
  bash coxy-issuer.sh interaction-history NAME     Show verified call receipts
  bash coxy-issuer.sh interaction-reconcile NAME   Reconcile confirmed call safely (no transaction)
  bash coxy-issuer.sh deploy --execute            Deploy default issuer (transaction)
  bash coxy-issuer.sh deploy NAME --execute       Experimental Preview template deployment
  bash coxy-issuer.sh mint 1000 --execute         Mint CMT via default issuer (transaction)
  bash coxy-issuer.sh transfer ADDRESS AMOUNT --execute  Send shielded CMT (transaction)
  bash coxy-issuer.sh status                      Show public issuer deployment status
  bash coxy-issuer.sh selftest                    Lightweight issuer checks

The compiler searches for NAME.compact in app/contract, app/contracts, app/, then the working directory.
Workspace defaults to ~/midnight/issuer-app, not the Git checkout; change with COXY_ISSUER_APP_DIR.
Each compiled folder is app/managed/NAME, distinct from app/contract/NAME.compact.
All new build artifacts go in app/managed/NAME, never into a wallet vault.
Use 'compile coxy-issuer' for the default issuer (managed/coxy-test).
Existing builds are backed up before replacement; deployed issuer builds are protected.
Setup does not deploy, mint, or transfer. Never share wallet secrets or backups.
HELP
}
msg(){ printf '[Coxy v2.2.2] %s\n' "$*"; }
die(){ printf '[Coxy error] %s\n' "$*" >&2; exit 1; }
assert_user(){ [[ "$(id -u)" != 0 ]] || die 'Run as your regular Linux/WSL user, not root'; }
ensure_safe_path() {
  case "$APP_DIR:$VAULT_DIR" in *public_html*|*wwwroot*|*/var/www/*) die 'Refusing a web-served project or private vault location';; esac
}
validate_name() {
  local name="$1"
  [[ "$name" =~ ^[A-Za-z][A-Za-z0-9_-]{0,63}$ ]] || die 'Use a contract name with letters, numbers, _ or - (start with a letter; max 64 chars)'
  [[ "$name" != 'coxy-test' ]] || die "'coxy-test' is a reserved build name; use 'coxy-issuer' to compile the issuer"
}
normalized_name() {
  local name="$1"
  name="${name%.compact}"
  validate_name "$name"
  printf '%s\n' "$name"
}
find_contract() {
  local name="$1" candidate
  for candidate in "$APP_DIR/contract/$name.compact" "$APP_DIR/contracts/$name.compact" "$APP_DIR/$name.compact" "$PWD/$name.compact"; do
    if [[ -f "$candidate" ]]; then
      [[ ! -L "$candidate" ]] || die "Source file is a symlink, not a normal contract: $candidate"
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  return 1
}
compiler_check() {
  command -v compact >/dev/null || die 'Compact not found. Run setup or install Compact 0.37.0.'
  local output
  output="$(compact compile --version 2>&1)" || die "Could not read Compact compiler version: $output"
  [[ "$output" == *"$COMPILER_VERSION"* ]] || die "Expected compiler $COMPILER_VERSION; found: $output. Run: compact update $COMPILER_VERSION"
}
needs_recompile() {
  [[ -f "$APP_DIR/managed/coxy-test/compiler/contract-info.json" ]] || return 0
  grep -Eq '"runtime-version"[[:space:]]*:[[:space:]]*"0\.22\.0"' "$APP_DIR/managed/coxy-test/compiler/contract-info.json" || return 0
  [[ -s "$APP_DIR/managed/coxy-test/keys/mintToIssuer.prover" ]] || return 0
  [[ -s "$APP_DIR/managed/coxy-test/keys/mintToIssuer.verifier" ]] || return 0
  [[ -s "$APP_DIR/managed/coxy-test/compiler/contract-manifest.json" ]] || return 0
  return 1
}
install_compact() {
  if ! command -v compact >/dev/null; then
    msg 'Compact CLI is missing. Downloading the official installer for local review.'
    command -v curl >/dev/null || die 'curl missing. Run setup again after installing curl.'
    local tmp output
    tmp="$(mktemp -d)"
    curl --proto '=https' --tlsv1.2 --fail --location --silent --show-error --retry 2 \
      'https://github.com/midnightntwrk/compact/releases/latest/download/compact-installer.sh' -o "$tmp/compact-installer.sh" || {
      rm -rf -- "$tmp"; die 'Compact installer download failed';
    }
    [[ -s "$tmp/compact-installer.sh" ]] || { rm -rf -- "$tmp"; die 'Empty Compact installer'; }
    [[ -t 0 ]] || { rm -rf -- "$tmp"; die 'Compact installer requires a local interactive review'; }
    printf 'Review the downloaded installer at %s before running it.\nType INSTALL COMPACT once reviewed: ' "$tmp/compact-installer.sh" >&2
    read -r approval
    [[ "$approval" == 'INSTALL COMPACT' ]] || { rm -rf -- "$tmp"; die 'Compact installation not approved'; }
    sh "$tmp/compact-installer.sh" || { rm -rf -- "$tmp"; die 'Compact installer failed'; }
    rm -rf -- "$tmp"
    export PATH="$HOME/.local/bin:$PATH"
  fi
  msg "Selecting Compact $COMPILER_VERSION"
  compact update "$COMPILER_VERSION"
  compiler_check
}
new_contract() {
  assert_user; ensure_safe_path
  [[ "$#" -eq 1 || ( "$#" -eq 3 && "$2" == "--template" ) ]] || die 'USAGE: new NAME [--template hello|counter|vote|escrow|auction]'
  local name dest
  name="$(normalized_name "$1")"
  [[ "$name" != 'coxy-issuer' ]] || die 'Reserved issuer contract. Choose another student contract name.'
  mkdir -p "$APP_DIR/contract"
  dest="$APP_DIR/contract/$name.compact"
  [[ ! -e "$dest" && ! -L "$dest" ]] || die "Contract already exists: $dest. No changes made."
  local template="${3:-hello}" source hash
  [[ "$template" =~ ^(hello|counter|vote|escrow|auction)$ ]] || die 'Templates available: hello, counter, vote, escrow, auction'
  source="$BUNDLE_DIR/templates/$template.compact"
  [[ -f "$source" ]] || die "Template $template was not bundled with the toolkit"
  install -m 600 "$source" "$dest"
  hash="$(sha256sum "$dest" | awk '{print $1}')"
  printf '{"schema":"coxy-student-template-1","template":"%s","sourceSha256":"%s","educationalOnly":true}\n' "$template" "$hash" > "$APP_DIR/contract/$name.template.json"
  chmod 600 "$APP_DIR/contract/$name.template.json"
  msg "Created $dest from template $template"
  msg 'WARNING: classroom-only contract; escrow/auction/vote do NOT transfer assets or enforce real authorization.'
  msg "Next: bash coxy-issuer.sh compile $name"
}
compile_contract() {
  assert_user; ensure_safe_path
  [[ "$#" -le 1 ]] || die 'USAGE: compile [NAME | NAME.compact]'
  compiler_check
  local name source target output stage info old source_sha
  name="$(normalized_name "${1:-coxy-issuer}")"
  source="$(find_contract "$name")" || die "Missing $name.compact; run 'new $name' or place it in $APP_DIR/contract/"
  target="$name"
  [[ "$name" == 'coxy-issuer' ]] && target='coxy-test'
  output="$APP_DIR/managed/$target"
  if [[ "$target" == 'coxy-test' && -e "$APP_DIR/issuer-public.json" ]]; then
    die 'DEPLOYMENT_ALREADY_RECORDED: preserving deployed issuer verifier keys. Use a separate new project.'
  fi
  [[ ! -L "$output" ]] || die "Build output is a symlink, refusing to replace: $output"
  if [[ -e "$output/.deployed" || -e "$output/deployment.json" ]]; then
    die "Build has a deployment marker and cannot be replaced: $output"
  fi
  if [[ -f "$output/.coxy-build.json" ]]; then
    # Reject a same-name collision from a different source (e.g. contract/A vs contracts/A).
    COXY_BUILD_MANIFEST="$output/.coxy-build.json" COXY_BUILD_SOURCE="$source" node --input-type=module -e '
      import {readFileSync} from "node:fs";
      const old=JSON.parse(readFileSync(process.env.COXY_BUILD_MANIFEST,"utf8"));
      if(old.source!==process.env.COXY_BUILD_SOURCE) process.exit(2);
    ' || die 'BUILD_SOURCE_COLLISION: a different source previously produced this build name'
  fi
  mkdir -p "$APP_DIR/managed"
  stage="$(mktemp -d "$APP_DIR/managed/.$target-stage.XXXXXXXX")"
  msg "Compiling $source with Compact $COMPILER_VERSION"
  local compile_log
  compile_log="$(mktemp "$APP_DIR/managed/.compile-log.XXXXXXXX")"
  if ! (cd "$APP_DIR" && compact compile "$source" "$stage") 2>&1 | tee "$compile_log"; then
    bash "$BUNDLE_DIR/scripts/explain-error.sh" "$compile_log" || true
    rm -f -- "$compile_log"
    rm -rf -- "$stage"
    die 'Compilation failed. Previous successful artifacts remain unchanged.'
  fi
  rm -f -- "$compile_log"
  info="$stage/compiler/contract-info.json"
  if [[ ! -s "$info" || ! -s "$stage/contract/index.js" ]]; then
    rm -rf -- "$stage"
    die 'Compiled output incomplete: missing metadata or contract/index.js. Old build preserved.'
  fi
  if ! grep -Eq '"runtime-version"[[:space:]]*:[[:space:]]*"0\.22\.0"' "$info"; then
    rm -rf -- "$stage"
    die "Unexpected Compact runtime (expected $RUNTIME_VERSION). Old build preserved."
  fi
  if [[ "$target" == 'coxy-test' && ( ! -s "$stage/keys/mintToIssuer.prover" || ! -s "$stage/keys/mintToIssuer.verifier" ) ]]; then
    rm -rf -- "$stage"
    die 'Compiled Coxy issuer does not contain mintToIssuer proving keys. Old build preserved.'
  fi
  source_sha="$(sha256sum "$source" | awk '{print $1}')"
  COXY_BUILD_NAME="$name" COXY_BUILD_SOURCE="$source" COXY_BUILD_SHA="$source_sha" \
    node --input-type=module -e '
      const info={schema:"coxy-compact-build-1",name:process.env.COXY_BUILD_NAME,
        source:process.env.COXY_BUILD_SOURCE,sha256:process.env.COXY_BUILD_SHA,
        compiler:"0.37.0",compactRuntime:"0.22.0",compiledAt:new Date().toISOString()};
      process.stdout.write(JSON.stringify(info,null,2)+"\n");
    ' > "$stage/.coxy-build.json"
  if [[ -e "$output" ]]; then
    old="$output.previous.$(date -u +%Y%m%dT%H%M%SZ).$$"
    mv -- "$output" "$old" || { rm -rf -- "$stage"; die 'Could not back up the existing build'; }
    if ! mv -- "$stage" "$output"; then
      mv -- "$old" "$output" || true
      die 'Could not activate new build; attempted to restore previous build'
    fi
    msg "Preserved previous build at $old"
  else
    mv -- "$stage" "$output"
  fi
  msg "PASS: Compiled $name -> $output"
  msg 'Generated contract module, metadata and available proving keys; no chain transaction occurred.'
  msg "To edit: bash coxy-issuer.sh edit $name (or edit $name --editor code)"
  msg "To inspect generated files: bash coxy-issuer.sh artifacts $name --open code"
}
# Display the ACTUAL compiled directory. Optional opening uses one executable name,
# never eval, string concatenation or a shell command supplied by a student.
open_artifact_directory() {
  local program="$1" directory="$2" winpath
  [[ "$program" =~ ^[a-zA-Z][a-zA-Z0-9._+-]{0,79}$ ]] || die 'Enter an executable NAME only, not arguments or a command line.'
  case "$program" in
    code|code-insiders|codium|cursor|xdg-open|explorer.exe|nautilus|thunar|nemo|dolphin|pcmanfm|caja|spacefm|ranger|gio) : ;;
    *) printf 'Not an allowed file manager/editor: %s. Use code, xdg-open, explorer.exe, nautilus, thunar, nemo, or dolphin.\n' "$program" >&2; return 2 ;;
  esac
  if ! command -v "$program" >/dev/null 2>&1; then
    printf 'The program "%s" is not available in your Linux/WSL terminal.\n' "$program" >&2
    printf 'Try code (VS Code), xdg-open (Linux file manager), explorer.exe (Windows WSL2), or open the printed path manually.\n'
    return 1
  fi
  if [[ "$program" == explorer.exe ]]; then
    if ! command -v wslpath >/dev/null 2>&1; then
      printf 'Windows Explorer integration is only available in WSL2 Ubuntu.\n' >&2
      return 1
    fi
    winpath="$(wslpath -w "$directory")" || return 1
    printf 'Opening Windows Explorer at: %s\n' "$winpath"
    explorer.exe "$winpath"
  else
    printf 'Opening compiled folder with %s: %s\n' "$program" "$directory"
    if [[ "$program" == gio ]]; then
      gio open "$directory"
    else
      "$program" "$directory"
    fi
  fi
}
compiled_artifacts() {
  assert_user; ensure_safe_path
  [[ "$#" -eq 1 || ( "$#" -eq 3 && "$2" == '--open' ) ]] || die 'USAGE: artifacts NAME [--open code|xdg-open|explorer.exe|FILE_MANAGER]'
  local name target build source size count
  name="$(normalized_name "$1")"
  target="$name"
  [[ "$name" == 'coxy-issuer' ]] && target='coxy-test'
  build="$APP_DIR/managed/$target"
  [[ -d "$build" && ! -L "$build" ]] || die "No successful build found: $build. First run: compile $name"
  [[ -s "$build/contract/index.js" && -s "$build/compiler/contract-info.json" ]] || die "Build incomplete: $build. Run compile $name."
  source="$(find_contract "$name" || true)"
  printf '\n=== COXY COMPILED ARTIFACTS: %s ===\n' "$name"
  printf 'Git/toolkit directory: %s\n' "$BUNDLE_DIR"
  printf 'Student workspace:     %s\n' "$APP_DIR"
  printf 'Source .compact:       %s\n' "${source:-not found in workspace}"
  printf 'COMPILED DIRECTORY:    %s/\n' "$build"
  printf 'These are SEPARATE locations. Do not copy/move the build into another project.\n'
  printf '\nFiles produced by Compact (first 35):\n'
  count=0
  while IFS= read -r filename; do
    printf '  %s\n' "${filename#"$build"/}"
    count=$((count+1))
  done < <(find "$build" -maxdepth 3 -type f -print | LC_ALL=C sort | head -35)
  if [[ "$count" -eq 0 ]]; then die 'Build directory exists but has no files.'; fi
  printf '\nCommon files: contract/index.js (JavaScript API), keys/ (proving/verifier), zkir/ (circuit), compiler/ (metadata).\n'
  printf 'Open folder later with: bash "%s/coxy-issuer.sh" artifacts %s --open code\n' "$BUNDLE_DIR" "$name"
  if [[ "$#" -eq 3 ]]; then open_artifact_directory "$3" "$build"; fi
}
list_contracts() {
  assert_user; ensure_safe_path
  local source found=0 name
  printf 'Compact sources in %s:\n' "$APP_DIR"
  for dir in "$APP_DIR/contract" "$APP_DIR/contracts" "$APP_DIR"; do
    [[ -d "$dir" ]] || continue
    for source in "$dir"/*.compact; do
      [[ -f "$source" ]] || continue
      found=1
      name="$(basename "$source" .compact)"
      if [[ "$name" == 'coxy-issuer' ]]; then
        printf '  %-27s  %s\n' "$name" 'issuer build: managed/coxy-test'
      elif [[ -d "$APP_DIR/managed/$name" ]]; then
        printf '  %-27s  %s\n' "$name" "compiled: managed/$name"
      else
        printf '  %-27s  %s\n' "$name" 'not yet compiled'
      fi
    done
  done
  ((found)) || printf '  No sources yet. Try: bash coxy-issuer.sh new hello\n'
}
install_modules() {
  mkdir -p "$APP_DIR/modules" "$APP_DIR/contract" "$APP_DIR/lib" "$APP_DIR/tests" "$VAULT_DIR"
  chmod 700 "$VAULT_DIR"
  local file name old
  for file in "$BUNDLE_DIR"/modules/*.mjs; do
    name="$(basename "$file")"
    if [[ -e "$APP_DIR/modules/$name" ]]; then
      [[ ! -L "$APP_DIR/modules/$name" ]] || die "Refusing symlinked issuer module: $name"
      if cmp -s "$file" "$APP_DIR/modules/$name"; then
        : # Already current.
      elif {
        # Known pristine v2.1.8 modules: replace ONLY an exact checksum match.
        # Any student modifications still remain untouched for a manual merge.
        [[ "$name" == 'wallet-ready.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == '8f468427b95937b07f1cfd081e93e70ca36e5bc2238494b6376c057acd8b5099' ]] ||
        [[ "$name" == 'issuer-main.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == 'e450eac0f389dd397b57c81fb32885cf246bd1d49a9e4a6988b62fa666bf8369' ]] ||
        [[ "$name" == 'wallet-ready.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == '473b68e844f2ee01e3d93c8f9c74d69ad2cc8a948ea9a3289560c160d3f9d866' ]] ||
        [[ "$name" == 'issuer-main.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == '12af78a44fb2c2d18b375c0541c10bd24e6e955b167d15d9f49f9b85f8698e8e' ]] ||
        [[ "$name" == 'issuer-engine.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == 'd657d6e9edc6d8bdfa836594c8eaf89385732cc46b969002eecc02deb1fb3473' ]] ||
        [[ "$name" == 'sync-feedback.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == 'a63c214950e8eb0530c2616e30a22edfeea09c279dfa9a5248df012b6f0cb38' ]] ||
        [[ "$name" == 'issuer-vault.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == 'b8f5d5859caad6c1952bd6a68fa87797e8ef21eaec2ca834223957557631754e' ]] ||
        [[ "$name" == 'student-wallet.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == '5dccd933c21704b2a83d8e3e6e0d842531cca3bcb099ccade29787c0e0c77c5f' ]] ||
        [[ "$name" == 'student-wallet.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == '989b43b7232aea75b51a03c578807b4ce26d875b43319ce08b49b4c7811cc2f7' ]] ||
        [[ "$name" == 'wallet-ready.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == 'f0cdf06b82987bb4ed7012c6eb57bd5da0f71dec28b5cef7ed581920a7ffc43c' ]] ||
        [[ "$name" == 'issuer-main.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == '71f34f720710a17dec149f14dd521e2acd97b0cd074225f53f3a55af1c6660af' ]] ||
        [[ "$name" == 'student-deploy.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == '49716ef27ee48357f53694585223c42208b7589123958d2b1b4750d96ff4de40' ]] ||
        [[ "$name" == 'issuer-vault.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == '8787a082412c75f4c86afafa4c72a5ba3d5608d775a549555cc5ef27ab52db3b' ]] ||
        [[ "$name" == 'issuer-main.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == 'd2df67d1893c3698d1a2f6e352ab1d1e3849bb4e3ac5c2dd78ac99b3bf3c8fdc' ]] ||
        [[ "$name" == 'issuer-engine.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == '67ed6d0a82bec2432cd2acfc26ef0afdbdbbdb42eb084163eeb0c29d485f6201' ]] ||
        [[ "$name" == 'student-deploy.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == '4092686dc3cff95eba0bbaf3a1095b771d89b92a261d03ff5bb1f74274d31e1f' ]] ||
        [[ "$name" == 'issuer-engine.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == '4e2b4c6157f0d272f069a181d9e8ac05745d18ba81aee3f796402e783a753646' ]] ||
        [[ "$name" == 'student-deploy.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == 'a9ba3b0ad219c32b03a4ed1990e421ebca669e0df8d201b16b620d04644980d4' ]] ||
        [[ "$name" == 'confirm-action.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == '84f1fd8b17efacd5ac27aa11d2fd3483527354552e49ad5ad7d5c3ff084ab7c5' ]] ||
        false
      }; then
        old="$APP_DIR/modules/$name.backup.$(date -u +%Y%m%dT%H%M%SZ).$$"
        cp -p -- "$APP_DIR/modules/$name" "$old"
        install -m 600 "$file" "$APP_DIR/modules/$name"
        msg "Updated verified stock module $name; local copy backed up"
      elif [[ "$name" == 'issuer-main.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == '705f1cd058f4c316121de99da0c2cffde5d0964435ee7c518e2d4f7e83be1700' ]] ||
           [[ "$name" == 'student-deploy.mjs' && "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == 'ab09a6abaad357a268f29c0b41672775a2e4b9849fe7bf973d100ce29395a1f5' ]]; then
        old="$APP_DIR/modules/$name.backup.$(date -u +%Y%m%dT%H%M%SZ).$$"
        cp -p -- "$APP_DIR/modules/$name" "$old"
        install -m 600 "$file" "$APP_DIR/modules/$name"
        msg "Updated original v2.1.3 $name; original backed up locally"
      elif [[ "$name" == 'issuer-engine.mjs' ]] && \
           [[ "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == 'd44d1be79152ee0e9b5197d328f78bc0c603df594cf065d181187d6b22979f76' ||
              "$(sha256sum "$APP_DIR/modules/$name" | cut -d' ' -f1)" == 'c3543b0297579e85cf6b8b5bfb49f8f87023a24f302c1357b899fe0eaab8d777' ]]; then
        # Only this EXACT, unmodified v2.0.1 engine may be auto-migrated.
        # Custom local edits are never overwritten.
        old="$APP_DIR/modules/$name.backup.$(date -u +%Y%m%dT%H%M%SZ).$$"
        cp -p -- "$APP_DIR/modules/$name" "$old"
        install -m 600 "$file" "$APP_DIR/modules/$name"
        msg "Upgraded known v2.0.1 provider bridge, backed up original to $old"
      else
        msg "Preserving locally edited issuer module: $name (new deployment features may require a reviewed manual merge)"
      fi
    else
      install -m 600 "$file" "$APP_DIR/modules/$name"
    fi
  done
  if [[ ! -f "$APP_DIR/contract/coxy-issuer.compact" ]]; then
    install -m 600 "$BUNDLE_DIR/contract/coxy-preview-shielded-test-ledger9-v2.compact" "$APP_DIR/contract/coxy-issuer.compact"
  fi
  mkdir -p "$APP_DIR/templates"
  for file in "$BUNDLE_DIR"/templates/*.compact "$BUNDLE_DIR"/templates/metadata.json; do
    [[ -f "$file" ]] || continue
    [[ -e "$APP_DIR/templates/$(basename "$file")" ]] || install -m 600 "$file" "$APP_DIR/templates/$(basename "$file")"
  done
  if [[ ! -e "$APP_DIR/contract/coxy-preview-shielded-test-ledger9-v2.compact" ]]; then
    install -m 600 "$BUNDLE_DIR/contract/coxy-preview-shielded-test-ledger9-v2.compact" "$APP_DIR/contract/coxy-preview-shielded-test-ledger9-v2.compact"
  fi
  if [[ -f "$BUNDLE_DIR/coxy-issuer-windows.ps1" && ! -e "$APP_DIR/coxy-issuer-windows.ps1" ]]; then
    install -m 600 "$BUNDLE_DIR/coxy-issuer-windows.ps1" "$APP_DIR/coxy-issuer-windows.ps1"
  fi
  if [[ ! -e "$APP_DIR/lib/setup-legacy-v1.sh" ]]; then
    install -m 600 "$BUNDLE_DIR/lib/setup-legacy-v1.sh" "$APP_DIR/lib/setup-legacy-v1.sh"
  fi
  mkdir -p "$APP_DIR/scripts"
  for file in "$BUNDLE_DIR"/scripts/*.sh; do
    [[ -f "$file" ]] || continue
    name="$(basename "$file")"
    if [[ -e "$APP_DIR/scripts/$name" ]] && ! cmp -s "$file" "$APP_DIR/scripts/$name"; then
      if [[ "$name" == student-journey.sh ]]; then
        old="$APP_DIR/scripts/$name.backup.$(date -u +%Y%m%dT%H%M%SZ).$$"
        cp -p -- "$APP_DIR/scripts/$name" "$old"
        install -m 700 "$file" "$APP_DIR/scripts/$name"
      else
        msg "Preserved existing script $name; review toolkit version before replacing."
      fi
    elif [[ ! -e "$APP_DIR/scripts/$name" ]]; then
      install -m 700 "$file" "$APP_DIR/scripts/$name"
    fi
  done
  for file in "$BUNDLE_DIR"/tests/*.sh "$BUNDLE_DIR"/tests/*.mjs; do
    [[ -f "$file" ]] || continue
    name="$(basename "$file")"
    if [[ -e "$APP_DIR/tests/$name" ]]; then
      cmp -s "$file" "$APP_DIR/tests/$name" || {
        old="$APP_DIR/tests/$name.backup.$(date -u +%Y%m%dT%H%M%SZ).$$"
        cp -p -- "$APP_DIR/tests/$name" "$old"
        install -m 600 "$file" "$APP_DIR/tests/$name"
        msg "Updated test $name; previous copy saved"
      }
    else
      install -m 600 "$file" "$APP_DIR/tests/$name"
    fi
  done
  for file in README.md SECURITY.md STUDENT-LAB.md; do
    [[ -f "$BUNDLE_DIR/$file" ]] && cp -n -- "$BUNDLE_DIR/$file" "$APP_DIR/$file" || true
  done
  mkdir -p "$APP_DIR/docs"
  for file in "$BUNDLE_DIR"/docs/*.md; do
    [[ -f "$file" ]] && cp -n -- "$file" "$APP_DIR/docs/$(basename "$file")" || true
  done
  if [[ -f "$APP_DIR/coxy-issuer.sh" ]]; then
    [[ ! -L "$APP_DIR/coxy-issuer.sh" ]] || die 'Refusing to overwrite a symlinked launcher'
    if ! cmp -s "$BUNDLE_DIR/coxy-issuer.sh" "$APP_DIR/coxy-issuer.sh"; then
      old="$APP_DIR/coxy-issuer.sh.backup.$(date -u +%Y%m%dT%H%M%SZ).$$"
      cp -p -- "$APP_DIR/coxy-issuer.sh" "$old"
      install -m 700 "$BUNDLE_DIR/coxy-issuer.sh" "$APP_DIR/coxy-issuer.sh"
      msg "Installed v2.2.1 launcher; previous copy saved at $old"
    fi
  else
    install -m 700 "$BUNDLE_DIR/coxy-issuer.sh" "$APP_DIR/coxy-issuer.sh"
  fi
  touch "$APP_DIR/.gitignore"
  for rule in '.secrets/' '*.enc.json' 'wallet-state-*' 'node_modules/' 'issuer-public.json' 'student-deployments/' 'issuer-events.jsonl' 'private-state/' 'midnight-level-db/' '.env'; do
    grep -qxF "$rule" "$APP_DIR/.gitignore" || printf '%s\n' "$rule" >> "$APP_DIR/.gitignore"
  done
}
setup() {
  assert_user; ensure_safe_path
  [[ "$(uname -s)" == 'Linux' ]] || die 'Use Linux, or Ubuntu under Windows WSL2. Native Windows is not supported by Compact.'
  [[ -f "$BUNDLE_DIR/lib/setup-legacy-v1.sh" ]] || die 'Incomplete ZIP: missing legacy setup helper'
  local flags=(--skip-wallet) initialize_wallet=1 arg
  for arg in "$@"; do
    case "$arg" in
      --skip-docker) flags+=(--skip-docker) ;;
      --skip-wallet) initialize_wallet=0 ;;
      *) die "Unknown setup option: $arg" ;;
    esac
  done
  COXY_ISSUER_APP_DIR="$APP_DIR" COXY_ISSUER_VAULT_DIR="$VAULT_DIR" bash "$BUNDLE_DIR/lib/setup-legacy-v1.sh" "${flags[@]}"
  install_compact
  install_modules
  if needs_recompile; then
    if ((initialize_wallet)); then
      msg 'Default issuer artifacts missing: preparing the protected Coxy issuer'
      compile_contract 'coxy-issuer'
    else
      msg 'Student-only mode: heavy issuer mint circuit compilation deferred until issuer setup.'
    fi
  else
    msg 'Preserved existing working Coxy issuer proving artifacts'
  fi
  if ((initialize_wallet)); then
    msg 'Creating/preserving encrypted local Preview issuer wallet'
    wallet_init
  else
    msg 'Student mode: wallet creation skipped; compile and test offline now. Run wallet-init later.'
  fi
  printf '\nSetup completed. No transaction submitted.\n'
  printf 'Project: %s\n' "$APP_DIR"
  printf 'Next: cd "%s" && bash ./coxy-issuer.sh new hello && bash ./coxy-issuer.sh compile hello\n' "$APP_DIR"
}
wallet_init() {
  assert_user; ensure_safe_path
  [[ -f "$APP_DIR/modules/student-wallet.mjs" ]] || die 'Wallet module missing; run setup first'
  (cd "$APP_DIR" && COXY_ISSUER_VAULT_DIR="$VAULT_DIR" node modules/student-wallet.mjs init)
}
wallet_action() {
  assert_user; ensure_safe_path
  [[ -f "$APP_DIR/modules/student-wallet.mjs" ]] || die 'Wallet module missing; run setup first'
  local action="$1"; shift
  (cd "$APP_DIR" && COXY_ISSUER_VAULT_DIR="$VAULT_DIR" node modules/student-wallet.mjs "$action" "$@")
}
run_node() {
  assert_user; ensure_safe_path
  [[ -f "$APP_DIR/modules/issuer-main.mjs" ]] || die 'Issuer modules missing; run setup first'
  cd "$APP_DIR"
  COXY_ISSUER_VAULT_DIR="$VAULT_DIR" COXY_ISSUER_APP_DIR="$APP_DIR" node modules/issuer-main.mjs "$@"
}
template_menu() {
  assert_user; ensure_safe_path
  printf '\nCHOICE     NAME       LESSON (all are classroom demonstrations)\n'
  printf '  1        hello      Store a public Hello World message\n'
  printf '  2        counter    Public on-chain counter\n'
  printf '  3        vote       Yes/no votes (NO unique-person checks)\n'
  printf '  4        escrow     State machine only (NO funds protected)\n'
  printf '  5        auction    Public increasing bids (NO payment custody)\n\n'
}
# Opens only named .compact source files. Editor selection is user-controlled;
# arguments are passed as an array (no shell expansion, eval, or command strings).
editor_missing_help() {
  local editor="$1"
  printf 'Editor "%s" was not found in this Ubuntu/WSL terminal.\n' "$editor"
  if [[ "$editor" == code || "$editor" == code-insiders ]]; then
    printf 'VS Code: install VS Code on Ubuntu or Windows and enable WSL integration.\n'
    printf 'In Windows WSL2, install the WSL extension in VS Code and reopen Ubuntu.\n'
    printf 'Then check: command -v code\n'
    printf 'You can select Nano instead, or copy/open the source path shown above.\n'
  else
    printf 'Install your preferred editor through its official instructions, or choose another.\n'
  fi
}
open_editor_program() {
  local editor="$1" source="$2"
  # Only a single executable name is accepted, never an arbitrary shell command.
  if [[ ! "$editor" =~ ^[a-zA-Z][a-zA-Z0-9._+-]{0,79}$ ]]; then
    printf 'Enter an editor executable name only (e.g. code, codium, nano). No flags or shell commands.\n' >&2
    return 2
  fi
  if ! command -v "$editor" >/dev/null 2>&1; then
    editor_missing_help "$editor"
    return 1
  fi
  case "$editor" in
    nano|vim|nvim|vi|micro)
      if [[ ! -t 0 || ! -t 1 ]]; then
        printf 'Terminal editor "%s" needs an interactive terminal.\n' "$editor" >&2
        return 1
      fi
      if [[ "$editor" == nano ]]; then
        printf 'Nano: save with Ctrl+O, Enter; exit with Ctrl+X.\n'
      fi
      ;;
  esac
  printf 'Opening %s with %s...\n' "$source" "$editor"
  if "$editor" "$source"; then
    printf 'Editor command finished. Your .compact source remains at: %s\n' "$source"
  else
    printf 'The editor failed to open this file. Try a different installed editor.\n' >&2
    return 1
  fi
}
editor_picker() {
  local source="$1" choice program
  while true; do
    printf '\n=== OPEN CONTRACT IN EDITOR ===\n'
    printf 'File: %s\n' "$source"
    printf ' 1. Visual Studio Code (recommended, Linux and Windows WSL2)\n'
    printf ' 2. VSCodium           3. Cursor\n'
    printf ' 4. Gedit              5. Kate\n'
    printf ' 6. Nano (terminal)    7. Neovim\n'
    printf ' 8. Vim                9. Other installed editor\n'
    printf ' 0. Skip / return\n'
    if ! read -r -p 'Choose editor [1 recommended, 0 skip]: ' choice; then return 0; fi
    choice="${choice:-1}"
    case "$choice" in
      0|q|Q) printf 'Editor skipped. Open the file later with: bash coxy-issuer.sh edit NAME\n'; return 0 ;;
      1) program=code ;;
      2) program=codium ;;
      3) program=cursor ;;
      4) program=gedit ;;
      5) program=kate ;;
      6) program=nano ;;
      7) program=nvim ;;
      8) program=vim ;;
      9)
        if ! read -r -p 'Installed editor executable (for example micro or mousepad): ' program; then return 0; fi
        ;;
      *) printf 'Please choose 0-9.\n'; continue ;;
    esac
    if open_editor_program "$program" "$source"; then return 0; fi
    printf 'You can choose another editor or enter 0 to skip.\n'
  done
}
edit_contract() {
  assert_user; ensure_safe_path
  if [[ "$#" -ne 1 && ! ( "$#" -eq 3 && "$2" == '--editor' ) ]]; then
    die 'USAGE: edit NAME [--editor EXECUTABLE]'
  fi
  local name source
  name="$(normalized_name "$1")"
  source="$(find_contract "$name")" || die "Contract not found: $name.compact. Use 'contracts' to see available source files."
  if [[ "$#" -eq 3 ]]; then
    open_editor_program "$3" "$source"
  else
    [[ -t 0 ]] || die "Editor selection needs a terminal. Use: edit $name --editor code"
    editor_picker "$source"
  fi
}
# Offers the editor only after a student-created contract compiles successfully.
# A skipped editor never alters the compiled contract or starts deployment.
post_compile_editor() {
  local name="$1" source
  source="$(find_contract "$name")" || return 0
  editor_picker "$source"
}
# Edit an existing contract without creating a duplicate or recompiling.
guided_edit_existing() {
  local name source
  list_contracts
  if ! read -r -p 'Name of existing .compact contract to open [0 = back]: ' name; then return 0; fi
  [[ "$name" != 0 && -n "$name" ]] || return 0
  name="${name%.compact}"
  if [[ ! "$name" =~ ^[A-Za-z][A-Za-z0-9_-]{0,63}$ ]]; then
    printf 'Invalid contract name. Select a listed source without the .compact suffix.\n'
    return 0
  fi
  source="$(find_contract "$name")" || { printf 'Not found: %s.compact\n' "$name"; return 0; }
  editor_picker "$source"
}

# Menu choice 1 is a real template picker, not just a static listing.
# It creates source code and compiles locally; it never deploys transactions.
guided_template_picker() {
  local selection template name suggested
  while true; do
    template_menu
    printf 'Select a template to create and compile (0 = back):\n'
    if ! read -r -p 'Template [1=hello, 0 back]: ' selection; then
      return 0
    fi
    selection="${selection:-1}"
    case "$selection" in
      0|q|Q) return 0 ;;
      1|hello) template='hello' ;;
      2|counter) template='counter' ;;
      3|vote) template='vote' ;;
      4|escrow) template='escrow' ;;
      5|auction) template='auction' ;;
      *) printf 'Please select 1-5, or 0 to return.\n'; continue ;;
    esac
    printf '\nSelected: %s\n' "$template"
    printf 'A new classroom contract will be created and compiled LOCALLY.\n'
    printf 'No wallet, funds, or blockchain deployment is required.\n'
    suggested="my-$template"
    while true; do
      if ! read -r -p "Contract file name [$suggested] (0 = cancel): " name; then
        return 0
      fi
      name="${name:-$suggested}"
      [[ "$name" != 0 ]] || break
      name="${name%.compact}"
      if [[ ! "$name" =~ ^[A-Za-z][A-Za-z0-9_-]{0,63}$ || "$name" == 'coxy-issuer' || "$name" == 'coxy-test' ]]; then
        printf 'Use a name starting with a letter, followed by letters, digits, - or _.\n'
        continue
      fi
      if [[ -e "$APP_DIR/contract/$name.compact" || -L "$APP_DIR/contract/$name.compact" ]]; then
        printf 'A contract named %s already exists and will NOT be overwritten.\n' "$name"
        printf 'Enter a different name, or 0 to cancel.\n'
        continue
      fi
      if new_contract "$name" --template "$template" && compile_contract "$name"; then
        printf '\nPASS: %s.compact created and compiled.\n' "$name"
        printf 'Source: %s/contract/%s.compact\n' "$APP_DIR" "$name"
        printf 'Artifacts: %s/managed/%s/\n' "$APP_DIR" "$name"
        printf 'No blockchain deployment occurred.\n'
        printf 'Next: edit the source, recompile, or choose menu 6 for Preview deployment guidance.\n'
        post_compile_editor "$name"
      else
        printf 'Compilation did not complete. Review the error above.\n' >&2
      fi
      if [[ -t 0 ]]; then
        read -r -p 'Press Enter to return to the main menu...' _ || true
      fi
      return 0
    done
  done
}

guided_student() {
  assert_user; ensure_safe_path
  [[ -t 0 ]] || die 'Guided menu needs an interactive terminal; use new, compile or local-hello directly.'
  while true; do
    printf '\n=== COXY MIDNIGHT STUDENT MENU ===\n'
    printf ' 1. Choose template + compile | 2. New + compile (by name) | 3. Local Hello World test\n'
    printf ' 4. Prechecks | 5. Contract list | 6. Preview deployment guidance\n'
    printf ' 7. Open an existing contract in an editor | 8. Open compiled files folder\n'
    printf ' 9. Guided A-I course with wallet onboarding | 10. Wallet info / funding / backups\n'
    printf ' 0. Exit\n'
    read -r -p 'Choose [1 default, 0 exit]: ' selection || return 0
    selection="${selection:-1}"
    case "$selection" in
      1) guided_template_picker ;;
      2)
        template_menu
        read -r -p 'Template name [hello]: ' template
        template="${template:-hello}"
        read -r -p 'Name for new contract [my-first]: ' name
        name="${name:-my-first}"
        if new_contract "$name" --template "$template" && compile_contract "$name"; then
          post_compile_editor "$name"
        else
          printf 'Creation or compilation failed; the source was not opened.\n' >&2
        fi
        ;;
      3) bash "$BUNDLE_DIR/scripts/local-hello.sh" ;;
      4) bash "$BUNDLE_DIR/scripts/preflight.sh" --check --with-docker || true ;;
      5) list_contracts ;;
      6) printf 'First complete wallet onboarding (Stage H), fund it, then register NIGHT for DUST.\n'
         printf 'Review public wallet stage: bash ./coxy-issuer.sh wallet-info\n'
         printf 'After DUST is available, deploying is an explicit Stage I transaction.\n' ;;
      7) guided_edit_existing ;;
      8)
        list_contracts
        if ! read -r -p 'Compiled contract name [0 back]: ' build_name; then continue; fi
        if [[ -z "$build_name" || "$build_name" == 0 ]]; then continue; fi
        if [[ ! "$build_name" =~ ^[A-Za-z][A-Za-z0-9_-]{0,63}(\.compact)?$ ]]; then
          printf 'Use a listed contract name, for example demo.\n'; continue
        fi
        if compiled_artifacts "$build_name"; then
          printf 'Open the compiled DIRECTORY in: 1 VS Code | 2 Linux file manager | 3 Windows Explorer | 0 Back\n'
          if ! read -r -p 'Choose [1 default, 0 skip]: ' editor_choice; then continue; fi
          editor_choice="${editor_choice:-1}"
          case "$editor_choice" in
            1) compiled_artifacts "$build_name" --open code || true ;;
            2) compiled_artifacts "$build_name" --open xdg-open || true ;;
            3) compiled_artifacts "$build_name" --open explorer.exe || true ;;
            *) : ;;
          esac
        fi
        ;;
      9) bash "$BUNDLE_DIR/scripts/student-journey.sh" --no-docker ;;
      10)
        printf '\n  Wallet stage H: new encrypted wallet, recovery, optional USB backup and faucet.\n'
        if [[ -f "$VAULT_DIR/wallet.enc.json" ]]; then
          wallet_action info
          wallet_action funding
          printf '  For optional backup: bash ./coxy-issuer.sh wallet-backup /media/YOUR_USB/issuer-wallet-preview.enc.json\n'
          printf '  For 24 words (new wallet only): bash ./coxy-issuer.sh wallet-recovery\n'
        else
          printf '  No wallet yet. Run: bash ./coxy-issuer.sh wallet-init\n'
          printf '  It will create an encrypted, recoverable 24-word Preview wallet after local password entry.\n'
        fi ;;
      0|q|Q) return 0 ;;

      *) echo 'Enter a number from the menu.' ;;
    esac
  done
}

run_student_deploy() {
  assert_user; ensure_safe_path
  local name="$1"; shift
  [[ -f "$APP_DIR/modules/student-deploy.mjs" ]] || die 'Student deployment module missing; run setup again.'
  (cd "$APP_DIR" && COXY_ISSUER_VAULT_DIR="$VAULT_DIR" COXY_ISSUER_APP_DIR="$APP_DIR" node modules/student-deploy.mjs "$name" "$@")
}

run_student_interaction() {
  assert_user; ensure_safe_path
  local operation="$1"; shift
  [[ "$#" -eq 1 ]] || die 'USAGE: contract-state|contract-call|interaction-status|interaction-history|interaction-reconcile NAME'
  local name
  name="$(normalized_name "$1")"
  [[ -f "$APP_DIR/modules/student-interact.mjs" && -f "$APP_DIR/modules/student-interaction-core.mjs" ]] || \
    die 'Post-deployment modules not installed in workspace. Run: bash ./coxy-issuer.sh upgrade-local'
  (cd "$APP_DIR" && COXY_ISSUER_VAULT_DIR="$VAULT_DIR" COXY_ISSUER_APP_DIR="$APP_DIR" \
    node modules/student-interact.mjs "$operation" "$name")
}

cmd="${1:---help}"; shift || true
case "$cmd" in
  setup) setup "$@" ;;
  upgrade-local)
    [[ "$#" -eq 0 ]] || die 'USAGE: upgrade-local'
    assert_user; ensure_safe_path
    [[ -d "$APP_DIR/modules" ]] || die "Student workspace is not initialized: $APP_DIR. Run setup first."
    msg "Updating locally installed source modules in $APP_DIR (no dependencies or wallet reset)"
    install_modules
    # Native tNIGHT balance lookup uses Ledger-9's canonical native token type.
    # Install only the missing, pinned protocol dependency; never reset the wallet.
    if ! (cd "$APP_DIR" && node --input-type=module -e 'import("@midnight-ntwrk/midnight-js-protocol/v9")' >/dev/null 2>&1); then
      msg 'Installing missing Ledger-9 native token identity dependency (5.0.1)...'
      (cd "$APP_DIR" && npm install --save-exact --no-audit --no-fund '@midnight-ntwrk/midnight-js-protocol@5.0.1') || \
        die 'Protocol package install failed; wallet remains unchanged. Retry when npm connectivity is available.'
    fi
    msg 'Local source synchronization complete. Existing encrypted wallet and student contracts preserved.'
    msg 'If a custom-edited module was preserved, review the printed warning before using wallet commands.'
    ;;
  new) new_contract "$@" ;;
  templates) template_menu ;;
  guided) guided_student ;;
  menu|quick-menu|actions) [[ "$#" -eq 0 ]] || die 'USAGE: quick-menu'; exec bash "$BUNDLE_DIR/scripts/command-menu.sh" ;;
  local-hello) bash "$BUNDLE_DIR/scripts/local-hello.sh" "$@" ;;
  precheck) bash "$BUNDLE_DIR/scripts/preflight.sh" "$@" ;;
  compile) compile_contract "$@" ;;
  edit|open) edit_contract "$@" ;;
  artifacts|files|build-folder) compiled_artifacts "$@" ;;
  workspace) [[ "$#" -eq 0 ]] || die 'USAGE: workspace'; printf 'Student workspace: %s\nSources: %s/contract\nCompiled: %s/managed\n' "$APP_DIR" "$APP_DIR" "$APP_DIR" ;;
  journey|stages) bash "$BUNDLE_DIR/scripts/student-journey.sh" --no-docker "$@" ;;
  contracts|list) [[ "$#" -eq 0 ]] || die 'USAGE: contracts'; list_contracts ;;
  wallet-init) [[ "$#" -eq 0 ]] || die 'USAGE: wallet-init'; wallet_init ;;
  test) [[ "$#" -eq 0 ]] || die 'USAGE: test'; bash "$BUNDLE_DIR/tests/run-all.sh" ;;
  student-check) [[ "$#" -eq 0 ]] || die 'USAGE: student-check'; bash "$BUNDLE_DIR/tests/student-acceptance.sh" ;;
  deploy)
    if [[ "${1:-}" != "--execute" && "$#" -ge 1 ]]; then
      name="$(normalized_name "${1:-}")"
      shift
      [[ "$#" -eq 1 && "$1" == '--execute' ]] || die 'USAGE: deploy NAME --execute'
      run_student_deploy "$name" --execute
    else
      run_node deploy "$@"
    fi
    ;;
  doctor|status|sync|register-dust|mint|transfer|selftest) run_node "$cmd" "$@" ;;
  address) wallet_action address "$@" ;;
  backup|wallet-backup) wallet_action backup "$@" ;;
  wallet-info) wallet_action info "$@" ;;
  wallet-verify) wallet_action verify "$@" ;;
  wallet-recovery) wallet_action recovery "$@" ;;
  wallet-restore) wallet_action restore "$@" ;;
  wallet-funding) wallet_action funding "$@" ;;
  wallet-ready) [[ "$#" -eq 0 ]] || die "USAGE: wallet-ready"; assert_user; ensure_safe_path; (cd "$APP_DIR" && COXY_ISSUER_VAULT_DIR="$VAULT_DIR" node modules/wallet-ready.mjs) ;;
  registration-status) [[ "$#" -eq 0 ]] || die "USAGE: registration-status"; assert_user; ensure_safe_path; (cd "$APP_DIR" && COXY_ISSUER_VAULT_DIR="$VAULT_DIR" node modules/registration-status.mjs) ;;
  contract-state) run_student_interaction state "$@" ;;
  contract-call) run_student_interaction call "$@" ;;
  interaction-status) run_student_interaction status "$@" ;;
  interaction-history) run_student_interaction history "$@" ;;
  interaction-reconcile) run_student_interaction reconcile "$@" ;;
  gui) [[ "$#" -eq 0 ]] || die "USAGE: gui"; exec bash "$BUNDLE_DIR/gui.sh" ;;
  repair-sync-feedback) [[ "$#" -eq 0 ]] || die "USAGE: repair-sync-feedback"; exec bash "$BUNDLE_DIR/scripts/repair-sync-feedback.sh" ;;
  --help|-h|help) usage ;;
  *) usage >&2; die "Unknown command: $cmd" ;;
esac
