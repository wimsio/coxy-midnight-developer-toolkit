## Returning to Stage H (v2.1.9)

Use `bash start.sh --resume` to continue a saved session. The toolkit always rechecks live Preview funding before offering Stage I, even if a previous check was successful. To inspect an unresolved registration without submitting another transaction, run `bash ./coxy-issuer.sh registration-status`. When the network returns an unknown status, no new registration should be submitted until confirmed. The local journal is not sufficient proof of blockchain confirmation.

# Stage H: Your first Midnight Preview wallet

**Audience:** new developers using Ubuntu Linux or Ubuntu on Windows WSL2. This is for **testnet Preview**, not a production wallet. Do not fund it with real assets.

Before Stage H, the toolkit helps you create and compile a `.compact` smart contract. **Compiling does not require any wallet**, and does not deploy anything. Stage H prepares the wallet you may use later to deploy a contract.

## H1. Create or keep a wallet

From your toolkit Git folder, run `bash start.sh`. Complete stages A through G. When Stage H opens, choose **1 — Create encrypted wallet**. If you already have one, the toolkit keeps it unchanged.

You can also run the wallet command from the toolkit project directory:

```bash
bash ./coxy-issuer.sh wallet-init
```

If this is a new wallet, your machine will generate private entropy, derive its testnet wallet address, encrypt that entropy and save the encrypted vault. **It never sends the secrets to ChatGPT or a server.** When asked, create a strong password of at least 16 characters and confirm it. The password input is deliberately hidden; it never belongs in command-line arguments or screenshots.

**Existing wallets:** versions through v2.1.4 used an encrypted 32-byte raw master seed. Such wallets have **NO standard 24-word BIP-39 recovery phrase**. The toolkit never alters or converts them automatically. Do not assume newly generated recovery words will restore an existing legacy wallet. Preserve the encrypted vault and password.

**New wallets:** v2.1.5 creates a standard **BIP-39 English 24-word phrase** from 32 bytes of secure entropy, derives the 64-byte mnemonic seed through BIP-39, and uses the Midnight HD key roles for account 0. Your encrypted wallet stores the underlying entropy, not a plaintext phrase. The phrase can be reconstructed locally from the encrypted vault after entering its password.

## H2. Recovery words: write them down privately

Only for a new BIP-39 wallet:

```bash
bash ./coxy-issuer.sh wallet-recovery
```

The tool will ask you to enter `1` before revealing anything, then request your local encryption password. It displays all 24 words **only in your local terminal**. Check that you are not sharing your screen, streaming video, recording the terminal or using a public computer. Write the words down in order on paper or another offline medium. Press Enter to clear the terminal. **Clearing the display cannot guarantee that terminal scrollback was erased.** No support person should ever request your words. Do not type them into chat, a website, a GitHub issue or email.

If you lose both the recovery phrase and the encrypted vault/password, wallet recovery may be impossible. For contract administration, you must additionally preserve private contract-state and maintenance key backups.

## H3. Understand where wallet data lives

Run:

```bash
bash ./coxy-issuer.sh wallet-info
```

The terminal shows paths specific to your computer. By default:

| Item | Default location | Contains |
| --- | --- | --- |
| Encrypted wallet vault | `~/.local/share/coxy-midnight-issuer/preview/wallet.enc.json` | Encrypted raw master seed (older wallet) or encrypted BIP-39 entropy (new wallet), public address and metadata |
| Contract private state | `~/.local/share/coxy-midnight-issuer/preview/contract-private-state/` | Encrypted contract state and maintenance signing-key material created during deployment |
| Wallet sync checkpoint | `~/.local/share/coxy-midnight-issuer/preview/wallet-sync-state.json` | Cached synchronization state, which is not the seed and cannot substitute for the vault |
| Student source | Your selected `contract/NAME.compact` folder | Public smart-contract code, not wallet secrets |
| Compiled artifacts | Your selected `managed/NAME/` folder | Public compiler outputs and proving files, not wallet signing keys |

There is **no plaintext private-key file** to browse. Private signing keys are derived in memory when the wallet unlocks. Never put the vault or private-state storage under `public_html`, a shared folder or Git.

## H4. Optional encrypted backup to USB

If you have a USB drive mounted as `/media/YOUR_USER/MY_USB`, you *may* copy the encrypted vault:

```bash
bash ./coxy-issuer.sh wallet-backup /media/YOUR_USER/MY_USB/issuer-preview.enc.json
```

Change the path to match your machine. The target folder must already exist; the toolkit refuses to overwrite any file. **A USB drive is optional**, not required to compile or develop contracts. Keep the password separate from the encrypted backup. For a contract that has already deployed, back up its private state and maintenance signing keys separately as well.

You can verify your vault and password locally:

```bash
bash ./coxy-issuer.sh wallet-verify
```

## H5. View the public address and get free test NIGHT

```bash
bash ./coxy-issuer.sh wallet-funding
```

This prints your `mn_addr_preview1...` public **unshielded** wallet address and the Midnight Preview test faucet:

https://midnight-tmnight-preview.nethermind.dev/

Only paste this **public address** into the faucet. Do not paste a shielded address or your recovery words. Test NIGHT is needed for DUST generation, which pays transaction fees.

## H6. Synchronize and register NIGHT for DUST

After the faucet funds your address, run:

```bash
bash ./coxy-issuer.sh sync
```

Wallet synchronization may take time, especially after network changes; a warning does not establish that syncing succeeded. Once NIGHT UTXOs arrive, explicitly authorize DUST registration:

```bash
bash ./coxy-issuer.sh register-dust --execute
```

This can submit a real Preview transaction. Registering DUST is **not automatic** during setup and is not the same as receiving NIGHT.

## H7. Stage I deploys the compiled contract

After wallet creation, backup/recovery education, test NIGHT funding and DUST readiness, Stage I offers a separate `1 = approve / 0 = cancel` decision. **0 is the safe default.** Deployment remains experimental and is not marked complete until independent on-chain confirmation is observed.

## Restore on a separate, empty profile

Use this only for **a wallet originally created with the new 24-word BIP-39 method**. Restore never replaces an existing encrypted wallet. Work with a separate vault profile such as:

```bash
export COXY_ISSUER_VAULT_DIR="$HOME/.local/share/coxy-midnight-issuer/preview-student"
bash ./coxy-issuer.sh wallet-restore
```

The wallet command asks for the 24 words **hidden in the local terminal**, validates the checksum, and requests a new local encryption password. Verify that the restored public address is the one you expected before funding it. Never pass mnemonic words in `WALLET_MNEMONIC` arguments, bash history, tickets or chat messages.

**Important testing limitation:** the new mnemonic wallet path has passed offline structural/safety checks, but actual key-derivation compatibility, restoration, synchronization and Preview deployment still require acceptance testing on a fresh Linux/WSL2 machine with the real Midnight wallet SDK.

## v2.1.7 — FUNDING IS A PAUSE, NOT AN AUTOMATIC TRANSACTION

Stage H prints the public address and faucet. If you have not received Preview
tNIGHT yet, select **0** to leave the DUST check pending. After funding, run
`bash start.sh --resume my-hello` using the contract you compiled. This skips
A-G and returns to wallet checks. Choose **1** to synchronize and check DUST.
If DUST is missing but unregistered NIGHT exists, register NIGHT for DUST
with a separate **visible 1/0** approval; check again after it is confirmed.
Only after DUST is verified can Stage I offer deployment, and deployment still
requires explicit approval. The encrypted vault may exist before the faucet
transaction arrives, and a copied wallet address is not evidence of funding.

## Three password attempts (v2.1.7)

When unlocking an encrypted Preview wallet, the terminal allows up to **three** password entries. Wrong passwords are not echoed. After the first or second unsuccessful attempt, it displays the number of attempts remaining and lets you try again. Three failures stop **that command only**; no registration, deployment, mint or transfer is submitted. Use `bash start.sh --resume CONTRACT_NAME` when ready to return to wallet funding.

If the vault metadata is malformed or unsafe, the command fails immediately instead of requesting more passwords. A wrong password and modified encrypted data can produce the same cryptographic authentication failure; the toolkit cannot reliably tell them apart. This is not a permanent lockout: keep the encryption password strong and protect encrypted backups.

## Displaying verified tNIGHT and tDUST (v2.1.8)

After the wallet has synchronized with Preview, Stage H shows the **public address and actual tNIGHT balance** on adjacent lines, followed by tDUST and registration status. The SDK represents unshielded NIGHT in STAR (1,000,000 STAR = 1 tNIGHT); the balance is not inferred from UTXO count. If synchronization is pending, the balance is labeled **unavailable**, never zero by assumption. To view the read-only status after funding:

```bash
bash ./coxy-issuer.sh wallet-ready
```

If you are using an upgraded toolkit with an older local `issuer-app`, first run `bash ./coxy-issuer.sh upgrade-local` from the toolkit's Git checkout. This preserves the encrypted vault.
