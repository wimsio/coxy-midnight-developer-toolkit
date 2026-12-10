#!/usr/bin/env bash
# Local-only launcher; checks the configured port before starting a second Studio.
set -Eeuo pipefail
umask 077
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
[[ "$(id -u)" != 0 ]] || { echo "Run as your normal Linux user, never root" >&2; exit 1; }
command -v node >/dev/null || { echo 'Node.js 22+ required' >&2; exit 1; }
command -v script >/dev/null || { echo 'util-linux script required (PTY for original CLI)' >&2; exit 1; }
if [[ ! -s "$HERE/vendor/sweetalert2.all.min.js" || ! -s "$HERE/vendor/sweetalert2.min.css" ]]; then
  echo 'NOTE: SweetAlert2 is not yet installed locally.'
  echo 'Run: bash ./install-dialogs.sh (downloads only the pinned SweetAlert2 package).'
  echo 'Until then, Coxy uses its built-in offline modal fallback. No CDN JavaScript is loaded.'
fi
PORT="${COXY_STUDIO_PORT:-8765}"
# Binding the same loopback host (briefly) is an accurate check on Linux; no network requests or wallet access.
node - "$PORT" <<'NODE'
const net=require('node:net');
const port=Number(process.argv[2]);
if(!Number.isInteger(port)||port<1024||port>65535){
  console.error('INVALID_LOCAL_STUDIO_PORT');process.exit(2);
}
const server=net.createServer();
server.once('error',error=>{
  if(error.code==='EADDRINUSE'){
    console.error(`COXY_STUDIO_ALREADY_RUNNING_OR_PORT_IN_USE: 127.0.0.1:${port}`);
    console.error('Stop the previous Studio in its terminal (Ctrl+C), or inspect the listening PID before restarting.');
  }else{
    console.error('LOCAL_PORT_CHECK_FAILED:',error.code||error.message);
  }
  process.exit(1);
});
server.listen(port,'127.0.0.1',()=>server.close(()=>process.exit(0)));
NODE
# Only open the local browser after the port availability check passes.
if command -v xdg-open >/dev/null; then
  (sleep 1; xdg-open "http://127.0.0.1:${PORT}/" >/dev/null 2>&1 || true) &
fi
exec node "$HERE/server.mjs"
