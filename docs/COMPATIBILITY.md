# Compatibility, architecture and threat boundaries (2026-12-06)

## Versions pinned for Midnight Preview Ledger 9

| Component | Version | Source |
|---|---|---|
| Compact compiler | `0.37.0` (language `0.29.0`) | https://docs.midnight.network/relnotes/support-matrix |
| Compact runtime | `@midnight-ntwrk/compact-runtime@0.22.0` | same |
| Compact JS | `@midnightntwrk/compact-js@6.1.0` | same |
| Platform JS | `@midnightntwrk/platform-js@4.0.0` | same |
| Wallet SDK | `@midnightntwrk/wallet-sdk@2.0.1` | same |
| Midnight.js | `@midnightntwrk/midnight-js@6.0.0` | same |
| Proof server | `midnightntwrk/proof-server:9.0.2` | same |
| Node.js | 22.12+ on Node 22, or Node 24 LTS | https://docs.midnight.network/guides/node-server-wallet |

The package.json at the *toolkit repository root* is a publishable npm launcher with **no runtime dependencies**. Midnight SDK dependencies are installed separately into the student's **issuer-app** via `coxy-issuer.sh setup`. This avoids bundling privileged wallet SDKs into the global CLI and reduces dependency conflicts.

## Boundaries

```text
                         [Toolkit Git/npm distribution]
                                       |
                              start.sh / start.ps1
                                       |
                                scripts/preflight.sh
                             /       |        \
                       Node/npm    Compact     Docker/WSL2
                             \       |        /
                              Student menu
                            /      |       \
                          new    compile    test
                                    |
                              managed/NAME/
                             (JS, keys, ZKIR)
                                    |
                      optional funded Preview wallet
                                    |
                             deploy NAME --execute
                                    |
                        Midnight.js + indexer + proof
                                    |
                      confirmed contract state / address
```

**No step in setup or compile should broadcast a blockchain transaction.** `--execute` plus local typed confirmation is required for Preview transactions. In addition to wallet seed encryption, Midnight.js private state and contract maintenance-signing authority must be backed up. A missing maintenance key cannot be recovered from a public chain.

## Docker & Nix

`Dockerfile` is a **compilation** image with Node 24 + Compact 0.37, and `compose.yaml` can start the proof server separately. It **does not contain a Midnight node and indexer**. The Dockerfile fetches a publisher-hosted installer script at build time; for a controlled classroom release, vendor-review the installer and pin both its SHA-256 and the base image digest. Until then this build is convenient but not fully reproducible.

`flake.nix` provides a Nix shell with Node 24, curl, git, bash, Docker client etc. `nix develop` requires Nix to be installed beforehand. **The flake ships without a lockfile in this candidate**, so the instructor must run `nix flake lock` once, review it, and commit it before using the term 'reproducible'. Compact is still a separately versioned user-cache download. The Nix shell does not install/run the Docker daemon.

## Known blockers and nonclaims

1. The public `midnightntwrk/example-hello-world` `main` package.json currently lists `@midnight-ntwrk/midnight-js-*` 5.0.0 and Wallet SDK 2.0.0. It is not the tested current Ledger 9 client matrix; `local-hello` fails before running an incompatible deployment. Obtain an approved current fork rather than silently rewriting its package tree.
2. The original issuer wallet + provider adapter was inherited from Coxy v2.0.1 and remains **live Preview unverified**. The generic template deployer is also unverified. This package is an integration candidate, not a promise of successful transactions.
3. Windows WSL2 requires Ubuntu installation and Docker Desktop WSL integration separately. Windows native Compact is unsupported.
4. Installing npm globally does not remove the need for Node.js on a new OS. Cloning GitHub does not remove the need for Git. The Ubuntu ZIP bootstrap handles the initial gap.
5. The vote, auction and escrow templates are public classroom state models with no access control, identity checks or real asset custody. They must not be used with actual funds.

## Public endpoints

Preview indexer: `https://indexer.preview.midnight.network/api/v4/graphql`  
Preview RPC: `https://rpc.preview.midnight.network`  
Public faucet: `https://midnight-tmnight-preview.nethermind.dev/`  
Proof server: `http://127.0.0.1:6300` **local only**.

Reference: https://docs.midnight.network/relnotes/network
