#!/usr/bin/env bash
# v2.1.0 student preflight. Ubuntu/Debian and Ubuntu under Windows WSL2.
# Runs as an ordinary user; sudo is requested only for OS dependencies.
set -Eeuo pipefail
umask 077
export PATH="$HOME/.local/bin:$PATH"
MODE=check
WITH_DOCKER=0
for arg in "$@"; do
  case "$arg" in
    --install) MODE=install ;;
    --check) MODE=check ;;
    --with-docker) WITH_DOCKER=1 ;;
    --no-docker) WITH_DOCKER=0 ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done
say(){ printf '[PRECHECK] %s\n' "$*"; }
fail(){ printf '[PRECHECK ERROR] %s\n' "$*" >&2; exit 1; }
command_ok(){ command -v "$1" >/dev/null 2>&1; }
node_ok(){ command_ok node && command_ok npm && node -e 'const v=process.versions.node.split(".").map(Number);process.exit(([22,24].includes(v[0]) && (v[0]===24||v[1]>=12))?0:1)' >/dev/null 2>&1; }
compact_ok(){ command_ok compact && compact compile --version 2>&1 | grep -Fq '0.37.0'; }
docker_ok(){ command_ok docker && docker compose version >/dev/null 2>&1 && docker info >/dev/null 2>&1; }
[[ "$(uname -s)" == Linux ]] || fail 'Run in Linux / WSL Ubuntu, not native Windows. On Windows start with start.ps1.'
[[ "$(id -u)" != 0 ]] || fail 'Use your normal user account, not root.'
if [[ -r /etc/os-release ]]; then
  . /etc/os-release
  case " ${ID:-} ${ID_LIKE:-} " in *ubuntu*|*debian*) ;; *) say 'Non-Debian distribution: installation may need manual package adjustments.' ;; esac
fi
if grep -qi microsoft /proc/version 2>/dev/null; then WSL=1; else WSL=0; fi
missing=()
for utility in git curl tar unzip sha256sum xz; do command_ok "$utility" || missing+=("$utility"); done
if (( ${#missing[@]} )); then say "Missing utilities: ${missing[*]}"; else say 'Core utilities: PASS'; fi
if [[ "$MODE" == install && ${#missing[@]} -gt 0 ]]; then
  command_ok apt-get || fail 'Automatic utility installation supports apt (Ubuntu/Debian) only.'
  command_ok sudo || fail 'sudo is needed to install OS packages.'
  pkgs=()
  for util in "${missing[@]}"; do case "$util" in sha256sum) pkgs+=(coreutils);; xz) pkgs+=(xz-utils);; *) pkgs+=("$util");; esac; done
  say 'Requesting sudo permission to install missing utilities (no passwords are stored).'
  sudo apt-get update && sudo apt-get install -y --no-install-recommends ca-certificates "${pkgs[@]}"
fi
for utility in git curl tar unzip sha256sum xz; do
  if command_ok "$utility"; then say "$utility: PASS"; else say "$utility: MISSING"; fi
done
if ! node_ok; then
  say 'Node.js 22.12+ (22 or 24) and npm: MISSING/INCOMPATIBLE'
  if [[ "$MODE" == install ]]; then
    command_ok curl && command_ok tar && command_ok sha256sum || fail 'Install curl, tar and sha256sum before Node.js.'
    case "$(uname -m)" in x86_64) arch=linux-x64;; aarch64|arm64) arch=linux-arm64;; *) fail 'Node automatic setup supports x86_64/aarch64; use Node.js official instructions.';; esac
    # Exact Node release, with the archive checked against the official release manifest.
    NODE_VERSION="${COXY_NODE_VERSION:-24.13.0}"
    [[ "$NODE_VERSION" =~ ^24\.[0-9]+\.[0-9]+$ ]] || fail 'COXY_NODE_VERSION must be an exact Node.js 24.x.y version.'
    filename="node-v${NODE_VERSION}-${arch}.tar.xz"
    base="https://nodejs.org/dist/v${NODE_VERSION}"
    tmp="$(mktemp -d)"
    trap 'rm -rf -- "${tmp:-}"' EXIT
    say "Downloading Node.js ${NODE_VERSION} (checksummed)."
    curl -fLsS --retry 2 "$base/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"
    grep -F "  $filename" "$tmp/SHASUMS256.txt" > "$tmp/expected.sha256" || fail 'Node release does not contain requested CPU architecture.'
    curl -fLsS --retry 2 "$base/$filename" -o "$tmp/$filename"
    (cd "$tmp" && sha256sum -c expected.sha256) || fail 'Node download SHA256 mismatch: install aborted.'
    mkdir -p "$HOME/.local/opt/coxy-node24" "$HOME/.local/bin"
    tar -xJf "$tmp/$filename" -C "$HOME/.local/opt/coxy-node24" --strip-components=1
    for f in node npm npx corepack; do
      [[ -e "$HOME/.local/opt/coxy-node24/bin/$f" ]] && ln -sfn "$HOME/.local/opt/coxy-node24/bin/$f" "$HOME/.local/bin/$f" || true
    done
    export PATH="$HOME/.local/bin:$PATH"
    rm -rf -- "$tmp"
    trap - EXIT
  fi
fi
node_ok && say "Node $(node -v), npm $(npm -v): PASS" || say 'Node/npm: NOT READY'
if ! compact_ok; then
  say 'Compact 0.37.0 compiler: MISSING/INCOMPATIBLE'
  if [[ "$MODE" == install ]]; then
    command_ok curl || fail 'curl is required to install Compact.'
    if ! command_ok compact; then
      temp="$(mktemp -d)"
      trap 'rm -rf -- "${temp:-}"' EXIT
      curl --proto '=https' --tlsv1.2 -fLsS --retry 2 'https://github.com/midnightntwrk/compact/releases/latest/download/compact-installer.sh' -o "$temp/compact-installer.sh"
      [[ -s "$temp/compact-installer.sh" ]] || fail 'Empty Compact installer.'
      say 'Official Compact installer downloaded. Publisher: github.com/midnightntwrk/compact.'
      if [[ ! -t 0 ]]; then fail 'A local interactive session is required to approve running the downloaded installer.'; fi
      printf 'Review it first if desired: %s\n' "$temp/compact-installer.sh"
      printf 'Run the official Compact installer? 1=yes, 0=cancel [0]: '
      read -r confirm
      [[ "$confirm" == 1 ]] || fail 'Compact installation not approved.'
      sh "$temp/compact-installer.sh"
      rm -rf -- "$temp"
      trap - EXIT
    fi
    command_ok compact || fail 'Compact CLI not available after installing.'
    compact update 0.37.0
  fi
fi
compact_ok && say 'Compact 0.37.0: PASS' || say 'Compact: NOT READY'
if (( WITH_DOCKER )); then
  if ! docker_ok; then
    say 'Docker engine + Compose v2: NOT READY.'
    if [[ "$MODE" == install ]]; then
      if (( WSL )); then
        say 'WSL2: install Docker Desktop for Windows and enable Settings > Resources > WSL Integration > Ubuntu.'
        say 'Restart Ubuntu after enabling the integration; re-run start.sh.'
      elif command_ok apt-get && command_ok sudo; then
        say 'Installing Docker engine and Compose on Ubuntu/Debian (sudo required).'
        sudo apt-get update
        if ! command_ok docker; then sudo apt-get install -y docker.io; fi
        if ! docker compose version >/dev/null 2>&1; then
          sudo apt-get install -y docker-compose-v2 || sudo apt-get install -y docker-compose-plugin || true
        fi
        if command_ok systemctl; then sudo systemctl enable --now docker || true; fi
        if ! docker info >/dev/null 2>&1; then
          say 'Docker installed but your user cannot access the daemon.'
          say 'To grant access (root-equivalent), review https://docs.docker.com/engine/install/linux-postinstall/.'
          say 'Do NOT run npm or arbitrary student projects with sudo.'
        fi
      else
        say 'Install Docker + Compose manually for your Linux distribution.'
      fi
    fi
  fi
  docker_ok && say 'Docker + Compose v2 + daemon: PASS' || say 'Docker: NOT READY (compile-only mode is still available)'
fi
if [[ "$MODE" == check ]]; then
  if (( ${#missing[@]} )) || ! node_ok || ! compact_ok || { (( WITH_DOCKER )) && ! docker_ok; }; then
    say 'At least one requirement is missing. Run bash start.sh to install prerequisites.'
    exit 1
  fi
else
  node_ok || fail 'Node installation failed. See the checks above.'
  compact_ok || fail 'Compact installation failed. See the checks above.'
fi
say 'Precheck completed.'
