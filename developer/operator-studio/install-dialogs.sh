#!/usr/bin/env bash
set -euo pipefail
# Download a pinned release from npm, extract only the browser bundle and MIT license.
# Nothing is installed globally and no npm lifecycle scripts are executed.
cd "$(dirname "$0")"
if ! command -v npm >/dev/null 2>&1; then echo 'Node npm is needed to install SweetAlert2.' >&2; exit 1; fi
mkdir -p vendor
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
(
  cd "$TMP"
  npm pack sweetalert2@11.26.26 --ignore-scripts --silent
  tar -xzf sweetalert2-11.26.26.tgz \
    package/dist/sweetalert2.all.min.js package/dist/sweetalert2.min.css package/LICENSE
)
install -m 0644 "$TMP/package/dist/sweetalert2.all.min.js" vendor/sweetalert2.all.min.js
install -m 0644 "$TMP/package/dist/sweetalert2.min.css" vendor/sweetalert2.min.css
install -m 0644 "$TMP/package/LICENSE" vendor/SWEETALERT2-LICENSE.txt
sha256sum vendor/sweetalert2.all.min.js vendor/sweetalert2.min.css
printf 'SweetAlert2 11.26.26 installed locally. No CDN script is needed at runtime.\n'
