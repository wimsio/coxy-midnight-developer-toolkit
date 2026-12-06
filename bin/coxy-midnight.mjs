#!/usr/bin/env node
/** Thin npm entrypoint. Prechecks and installs happen in Bash; secrets never pass via CLI. */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (process.platform === 'win32') {
  console.error('Windows uses WSL2 Ubuntu, not native Windows Node. From the project folder run .\\start.ps1, or open Ubuntu and use bash ./start.sh.');
  process.exit(2);
}
const command = args[0] === 'start' || args.length===0 ? 'start.sh' : 'coxy-issuer.sh';
const subargs = command === 'start.sh' ? args.slice(args.length===0?0:1) : args;
const child = spawnSync('bash', [resolve(root,command), ...subargs], { stdio: 'inherit' });
if(child.error){console.error(`Could not start Bash: ${child.error.message}`);process.exit(2);}
process.exit(child.status === null ? 1 : child.status);
