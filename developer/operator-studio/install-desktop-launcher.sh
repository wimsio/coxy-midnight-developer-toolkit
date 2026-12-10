#!/usr/bin/env bash
# One-time local launcher installer. Does not need sudo or edit cPanel.
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
TARGET="$HOME/.local/share/applications/coxy-midnight-operator-studio.desktop"
mkdir -p "$(dirname "$TARGET")"
cat > "$TARGET" <<EOF
[Desktop Entry]
Type=Application
Name=Coxy Midnight Developer Studio
Comment=Local-only Compact create, compile and authorized Preview deployment
Exec=/usr/bin/env bash "$ROOT/start-local-studio.sh"
Terminal=true
Categories=Development;Finance;
Icon=utilities-terminal
StartupNotify=false
EOF
chmod 600 "$TARGET"
printf 'Installed local desktop launcher: %s\n' "$TARGET"
printf 'Find "Coxy Midnight Developer Studio" in your desktop application menu.\n'
