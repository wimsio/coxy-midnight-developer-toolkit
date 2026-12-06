# Upgrade from Coxy Midnight Developer Toolkit v2.1.4 to v2.1.5

**Purpose:** make wallet creation a dedicated Stage H and move deployment to Stage I. This upgrade preserves existing wallet vaults and project files. It adds new BIP-39 mnemonic support for *new* wallets only.

## Option A: apply the small Git patch to a clean v2.1.4 checkout

Download `Coxy-Midnight-v2.1.5-Wallet-Onboarding.patch` to `~/Downloads`. Then, from your local toolkit Git root:

```bash
git status
# Confirm your current version/branch is based on v2.1.4 and working tree is clean.
git apply --check ~/Downloads/Coxy-Midnight-v2.1.5-Wallet-Onboarding.patch
git apply ~/Downloads/Coxy-Midnight-v2.1.5-Wallet-Onboarding.patch
npm test
bash start.sh
```

If `git apply --check` fails, do not force it. Keep the existing Git checkout unchanged and use the complete v2.1.5 ZIP in a separate folder or compare your changes first.

## Option B: complete package for new students

Extract the ZIP into a normal non-web Linux/WSL2 directory, open a terminal in `coxy-midnight-developer-toolkit/`, then run:

```bash
bash start.sh
```

Select **1 Guided** or **2 Express**. Compiler/project stages are A-G. **H** is wallet onboarding. **I** is Preview deployment. Express does not create an encrypted wallet or broadcast a transaction without your choice.

## Wallet controls

```bash
bash coxy-issuer.sh wallet-init       # create or preserve a wallet
bash coxy-issuer.sh wallet-info       # public address, recovery type, private-data locations
bash coxy-issuer.sh wallet-recovery   # show 24 words LOCALLY (new wallets only)
bash coxy-issuer.sh wallet-verify     # decrypt and check address; password stays local
bash coxy-issuer.sh wallet-funding    # public address + official Preview faucet
bash coxy-issuer.sh wallet-backup /media/YOUR_USER/USB/issuer.enc.json  # optional
```

The encrypted vault is stored by default at:

`~/.local/share/coxy-midnight-issuer/preview/wallet.enc.json`

*Existing* vaults use a raw 32-byte master seed and have no standard BIP-39 24 words; never try to fabricate a phrase for them. Newly created wallets use BIP-39 and encrypt the underlying entropy with a password. Do not place recovery words, wallet passwords or private-state backups in Git, issues, logs or support chats.

The separately encrypted `contract-private-state/` directory contains contract administration and maintenance signing-key material; wallet mnemonic recovery alone does not restore this directory.

## Testing boundaries

Offline Bash/JavaScript tests and mocked student flow: PASS. Real BIP-39 SDK version compatibility, wallet restoration, Linux/Windows WSL2 acceptance, testnet funding, DUST registration and Preview deployment: **not verified here**. See `docs/WALLET-ONBOARDING.md`.
