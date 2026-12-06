# Coxy Midnight Developer Toolkit v2.2.1 — Numbered Command Center

## What changed

You no longer need to remember or retype long Bash commands such as
`bash start.sh --resume my-hello-five` or `bash ./coxy-issuer.sh wallet-ready`.
Use a local terminal on Ubuntu (or WSL2 Ubuntu):

```bash
bash start.sh --menu
```

You can also enter `bash start.sh` and choose **Command Center** at welcome:
- **3** when there is no saved checkpoint
- **4** when there is a saved checkpoint

The Command Center accepts only **numeric choices**. It returns to the menu
after a command succeeds or fails. **0** safely exits. It is compatible with the
existing graphical interface (`bash start.sh --gui`) and does not replace it.

## Command Center choices

| Number | Action | Underlying Bash command | On-chain? |
|---|---|---|---|
| **1** | Resume compiled contract / Stage H–I | `bash start.sh --resume NAME` | Does not submit without a new approval |
| **2** | Check wallet, tNIGHT and DUST | `bash ./coxy-issuer.sh wallet-ready` | No |
| **3** | Check previously submitted DUST registration | `bash ./coxy-issuer.sh registration-status` | No |
| **4** | Register NIGHT for DUST | `bash ./coxy-issuer.sh register-dust --execute` | **Yes, after separate explicit approval** |
| **5** | Resume exact saved lesson stage | `bash start.sh --resume` | Follows usual stage approval rules |
| **6** | Start a fresh Guided lesson | `bash start.sh --new` | No automatic transactions |
| **7** | Start a fresh Express lesson | `bash start.sh --express` | No automatic transactions |
| **8** | Show public wallet address and faucet | `bash ./coxy-issuer.sh wallet-funding` | No |
| **9** | List contracts and builds | `bash ./coxy-issuer.sh contracts` | No |
| **10** | Start YAD desktop interface | `bash start.sh --gui` | No automatic transactions |
| **11** | Developer precheck | `bash start.sh --check` | No |
| **0** | Exit to shell | None | No |

**Option 1** lists existing *valid compiled* student contracts, with the last
saved contract offered first. Select a number or Enter for the default. Names
are validated before being sent to Stage H/I; the toolkit does not interpret
input as Bash commands. If no valid compiled build exists, option 1 returns to
the menu instead of pretending deployment is possible.

**Options 6 and 7** ask for `1 = Continue / 0 = Cancel` before replacing the
*checkpoint*. They never delete source files, builds, wallets, transaction
journals or private-state backups. When using option 4, selecting the option
itself is **not** approval; the real blockchain command must receive its
own explicit visible `1` (default `0`) before signing/submitting.

## Upgrade an existing v2.2.0 Git checkout

Download `Coxy-Midnight-v2.2.1-Command-Center.patch` into `~/Downloads`.
In your *toolkit Git checkout* (not your separate `issuer-app` folder):

```bash
cd ~/midnight/cli/Coxy-Midnight-Toolkit-v2.2.0/coxy-midnight-developer-toolkit
git status
git apply --check ~/Downloads/Coxy-Midnight-v2.2.1-Command-Center.patch
git apply ~/Downloads/Coxy-Midnight-v2.2.1-Command-Center.patch
npm test
bash start.sh --menu
```

The patch is for clean **v2.2.0** source. If `git apply --check` fails,
do not force it or discard your edits. Use the complete v2.2.1 ZIP as a separate
installation or review the local Git differences first.

The Command Center invokes the toolkit launcher with the saved workspace
path. It does not require repeating `setup`, reinstalling the compiler,
rebuilding contracts, or copying the encrypted wallet. There is no need to run
`upgrade-local` merely to add the menu.

## Alternate entry points

```bash
bash ./coxy-issuer.sh quick-menu
bash ./coxy-issuer.sh menu
npm run menu
```

On Windows with Ubuntu under WSL2 and WSLg, the PowerShell wrapper accepts
`./start.ps1 -Menu`. The full text interface also works without YAD/GTK.

## Test coverage and limits

- Offline tests passed for numbered contract selection, saved-stage resume,
  read-only commands, GUI routing, restarting with cancellation, failed actions
  returning safely to the menu, no compiled contract, and separate DUST approval.
- Real Windows WSL2, YAD windows, Preview network, registering NIGHT and
  deploying contracts are **not** exercised by these offline tests.
- Only wallet password prompts use hidden input. Never provide recovery words
  or private signing information through the command menu or support logs.
