# Security Policy — Coxy Midnight Developer Toolkit

**Project steward:** Coxygen Global Pty Ltd  
**Scope:** Bash CLI, YAD desktop GUI, Compact tooling, Node.js/Midnight SDK adapters, wallet onboarding, DUST registration, Preview deployment, post-deployment calls, Docker/Nix and release packaging.

This policy applies to **Coxy Midnight Developer Toolkit**, and does not authorize changes to separate applications. It describes security expectations; it is **not** a claim that all controls are fully implemented, externally audited or production-ready.

## 1. Supported versions

| Release | Current position | Security support commitment |
| --- | --- | --- |
| v2.2.3 | Locally packaged distribution candidate, including desktop interaction and Docker/Nix configurations | TODO: maintenance owner, supported status and review date |
| v2.2.2 | Working Midnight Preview deployment/interactions baseline | TODO: determine maintenance coverage and end date |
| Older versions | Historical release history in [CHANGELOG.md](CHANGELOG.md) | Not independently declared; confirm before promising fixes |

**Before publication:** maintainers must announce the actual supported version(s), effective date, private reporting contact and realistic response targets. Do not infer a support promise from an npm version, download or green test result.

## 2. Report vulnerabilities privately

Use **GitHub private vulnerability reporting only if enabled for the actual repository**, or a separately verified confidential reporting channel.

- **Primary confidential contact:** TODO: monitored security reporting URL or approved address.
- **Independent backup contact:** TODO: verified alternate.
- **Acknowledgement/update targets:** TODO: publish after maintainer approval.

If no channel is yet operational, a public issue may ask **only how to reach maintainers privately**. Do not disclose exploit details or secrets in that issue. Never ask a student to share wallet credentials as proof.

Include the affected release or commit, component, expected safety invariant, observed behavior, impact and a minimal **synthetic** reproduction. Confirm what was tested and what was inferred.

## 3. Sensitive material — do not submit

**Never send to maintainers, GitHub, issue trackers, CI or ChatGPT:** passwords, PINs, recovery words, mnemonics, seeds, wallet/private keys, signing/maintenance keys, encrypted wallet vault files, contract private-state stores, credentials, access tokens, cookies, `.env` files or complete runtime logs. Public addresses and transaction IDs can still reveal user activity and should be minimized.

Never commit local files such as `wallet.enc.json`, `contract-private-state/`, `student-interactions/`, `.coxy-workspace`, `managed/`, backup archives or local sync data. Use `.gitignore` as a safety net, not the only protection. Review `git diff --cached` and `npm pack --dry-run` before distribution.

## 4. Toolkit-specific threat boundaries

### 4.1 Local wallet and recovery

- Encrypted wallet material stays in the student's local vault, outside the Git repository and publicly served directories.
- The legacy 32-byte raw-seed wallet **does not** have a 24-word BIP-39 recovery phrase; do not invent one.
- Keep encrypted wallet backups and **separate contract private-state/maintenance-key backups** in secure offline locations.
- Password retries must not expose input or damage the encrypted vault. Password loss or damaged vaults require documented recovery, not bypassing authentication.

### 4.2 Transactions and independent verification

- Read-only wallet and state inspection must never sign or broadcast a transaction.
- NIGHT-to-DUST registration, contract deployment and state-changing `storeMessage` calls require **explicit local approval** bound to the exact contract, network and operation.
- On timeout, RPC disconnect or unclear acknowledgement, preserve durable pending journals and use read-only reconciliation; **never blindly resubmit** a transaction.
- A submission response alone is not confirmation. Verify the indexed transaction and, when relevant, independently read back the expected contract state before reporting success.
- Check source SHA-256, compiled artifacts, verifier keys, network and deployed contract record before state-changing interaction.

### 4.3 CLI, GUI and hosting

- Bash and YAD must use validated choices and fixed argument arrays; do not pass student input to `eval` or unrestricted shell commands.
- YAD is a **local** GTK desktop interface. Wallet passwords, recovery and signing approval belong in a separate trusted local terminal, never in YAD form fields or GUI logs.
- Docker must be non-root where feasible, restrict host mounts, and keep the proof server bound to localhost unless a reviewed design requires otherwise. Access to the Docker daemon is highly privileged.
- Nix and container images are **not fully reproducible** until lockfiles, source provenance and image/installer checksums are pinned and tested.
- Preview testnet deployments are public and may reveal transaction patterns. Classroom escrow, voting and auction samples are **not audited asset-custody contracts**.

### 4.4 Dependencies and release authority

- Prefer reviewed, fixed dependency versions and lockfiles. Verify installer provenance, transitive dependencies and lifecycle scripts before enabling them.
- Run checks in CI without allowing untrusted pull requests to access release credentials.
- Publish through controlled GitHub/npm ownership and review; release artifact hashes must correspond to the exact tag. No automated production deployment is authorized by this document.

## 5. Maintainer vulnerability-handling procedure

1. Acknowledge privately; appoint a responsible maintainer and independent reviewer.
2. Reproduce with isolated accounts, disposable testnets and synthetic data.
3. Assess affected versions, permissions, user impact and practical containment.
4. Implement a minimal fix with a regression test and threat-boundary review.
5. Verify compatibility, especially wallets, private state, published Compact artifacts and existing on-chain transactions.
6. Coordinate user instructions and disclosure; publish a sanitized advisory after the review decision.

Do not promise absolute secrecy or an inflexible disclosure date. Only those handling the report should access sensitive evidence, and it should remain in their authorized systems.

## 6. Incident response and recovery

Stop affected capabilities when safe; preserve operational evidence under the responsible operator's normal access controls. Verify both local state and remote chain state before resuming. **Rolling back code cannot reverse a confirmed on-chain transaction.** Record the cause, fix, limitations and independent acceptance result without disclosing secrets.

References: [Contribution workflow](CONTRIBUTING.md), [Governance](GOVERNANCE.md), [Testing](docs/TESTING.md), [Distribution guide](docs/PUBLISHING-v2.2.3.md), and [GitHub private reporting help](https://docs.github.com/en/code-security/security-advisories/working-with-repository-security-advisories).
