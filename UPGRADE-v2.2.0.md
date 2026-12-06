# Coxy Midnight Developer Toolkit v2.2.0 — GUI upgrade

## Install for existing v2.1.9 students

From the existing **v2.1.9** toolkit Git checkout, download and apply the v2.2.0 patch:

```bash
git status
git apply --check ~/Downloads/Coxy-Midnight-v2.2.0-YAD-GUI.patch
git apply ~/Downloads/Coxy-Midnight-v2.2.0-YAD-GUI.patch
npm test
```

A patch must only be applied to the matching v2.1.9 source tree. If you have
local code changes, commit or back them up before patching. The full ZIP also
contains a complete Git bundle and an npm tarball.

## Repair the confirmed missing export in the installed issuer app

Your earlier output `Export available: false` identifies a mismatch between
`~/midnight/issuer-app/modules/sync-feedback.mjs` and `issuer-engine.mjs`.
The toolkit's source already contains the correct function but the installed
copy was previously kept because you had made local edits. Repair it *without*
overwriting the rest of your custom module:

```bash
bash ./coxy-issuer.sh repair-sync-feedback
# Choose 1 after reviewing the file and backup location.
bash ./coxy-issuer.sh wallet-ready
```

This operation creates a timestamped `.backup` in the same modules folder and
appends the missing export if and only if other expected helpers are present.
It never touches your encrypted wallet vault, recovery material or transactions.
A broken network may still require reconnecting; no blockchain state is changed.

## Enable desktop UI

Linux Ubuntu desktop:

```bash
sudo apt update
sudo apt install yad
bash gui.sh --check
bash start.sh --gui
```

Or `npm run gui`. Missing GTK display? Use `bash start.sh` (terminal only).
For Windows 11 with Ubuntu WSL2 and WSLg, install YAD **inside Ubuntu** and
run `./start.ps1 -Gui` from PowerShell or `bash start.sh --gui` in Ubuntu.

## GUI walk-through

1. Start > Create Contract. Select Hello World, Counter, Vote, Escrow or Auction.
2. Enter a safe contract name. The toolkit will not overwrite existing source.
3. Click Compile to generate `managed/NAME/contract`, `keys`, `zkir`, `compiler`.
4. Click Inspect Compiled Folder to open the exact output in VS Code or file manager.
5. Resume A-I for wallet creation/funding and deployment; terminal prompts remain
   for all private operations and transaction approvals.

## Tested and not yet tested

- Passed: Bash/Node syntax; fake GTK/YAD new/compile/file-list interaction;
  regression CLI tests; legacy-export repair idempotence and collision refusal.
- Not tested here: actual YAD window on user desktop, Windows WSLg interaction,
  real Compact compiler, proof server, wallet synchronization or deployment.
- YAD provides desktop dialogs; **this is not the cPanel Studio web app**.
