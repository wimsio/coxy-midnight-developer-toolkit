# Contributing to Coxy Midnight Developer Toolkit

Thank you for helping make Midnight development accessible to students, educators and builders. **Coxygen Global Pty Ltd** is the project steward. AI assistance is optional; contributors are responsible for understanding and testing the code they submit.

## 1. Before you begin

Read [README.md](README.md), the [Beginner Tutorial](docs/FRESH-STUDENT-TUTORIAL.md), [Technical Specification](docs/SPECIFICATION-v2.2.2.md), [Testing Guide](docs/TESTING.md), [Security Policy](SECURITY.md) and [Code of Conduct](CODE_OF_CONDUCT.md).

The working code includes:

- **Bash CLI and numbered menu:** `start.sh`, `coxy-issuer.sh`, `scripts/command-menu.sh`, `scripts/student-journey.sh`.
- **Desktop interface:** `gui.sh`, `gui/interaction.sh`, YAD/GTK.
- **Midnight integration:** `modules/` (Preview wallet, DUST, deployment, state inspection and verification).
- **Templates and compilation:** `templates/`, Compact `.compact` source, `managed/` generated artifacts in the student workspace.
- **Environment support:** `Dockerfile`, `compose.yaml`, `flake.nix` and `nix/`.

## 2. Run the project locally

Use Ubuntu Linux or Ubuntu under Windows WSL2; consult the user manual for recommended hardware, exact Node/Compact versions and optional YAD, Docker or Nix setup. **Do not use `sudo` for the toolkit or test suite.**

```bash
# From the repository root, after reviewing/installing prerequisites:
npm test
bash scripts/release-verify.sh
npm pack --dry-run
bash start.sh --menu
bash gui.sh --check           # Requires an appropriate local display/YAD setup
```

Installation automation does not remove the need to review toolchain download locations, installer checksums or Node lifecycle scripts. Docker and Nix runtime acceptance must be reported separately when actually performed. Run blockchain acceptance only on Midnight **Preview** with a disposable funded test wallet and explicit approval.

## 3. Your normal contribution workflow

1. **Choose one task.** Check existing issues before reporting a bug or proposing a feature. Discuss external interfaces, new dependencies and changes to wallet/transaction-state formats in advance.
2. **Create a branch** from the documented default branch, e.g. `fix/dust-reconciliation`, `feat/gui-state-view`, `docs/nix-setup`.
3. **Reproduce safely.** Use a synthetic contract or test fixture, isolated user profile and mock SDK/indexer where appropriate. Never copy a student's vault or actual private state into tests.
4. **Implement a focused change.** Keep the existing CLI and GUI flows compatible; avoid edits to unrelated installation or compiler behavior.
5. **Add tests.** A regression test should fail before the fix and pass afterward. Unit tests must execute the real JavaScript/Bash functions or commands relevant to the bug, not only mocks of the entire application.
6. **Verify and document.** Run `npm test`, targeted tests and packaging checks. Mark unavailable real GUI/Docker/Nix/Preview checks explicitly **NOT RUN**. Update the changelog and user guide for user-visible changes.
7. **Open a pull request.** Include expected versus actual behavior, compatibility impact, screenshots only with scrubbed details, checks run, outstanding uncertainty and rollback considerations.
8. **Request independent review.** The author does not approve their own security-sensitive work; maintainers confirm the review and merge criteria.

## 4. Coding and architecture expectations

- Use small Bash functions and JavaScript modules with clear inputs, outputs and exit status.
- Prefer fixed argument arrays over string-built commands; **never use `eval` on student input**.
- Validate template names, contract identifiers, paths and network parameters at entry points.
- Keep read-only state inspection separate from any transaction-signing or execution path.
- Keep wallet encryption, approval handling, transaction journaling, SDK calls, GUI wiring and documentation decoupled where practical.
- Document **why** a safety guard exists, especially around retries, pending submissions, source/ABI checks and independent state verification.
- Minimize dependencies; audit transitive dependencies and Node install scripts. Commit and review lockfiles when dependencies change.
- Keep logging structured and sanitized; offer actionable error explanations without printing wallet secrets or full SDK objects.
- Preserve reproducible environment and test instructions for developers who do **not** use AI.

## 5. Tests and evidence

| Change type | Expected evidence |
| --- | --- |
| Documentation or CLI help | Link/command check and reviewed prose |
| Bash menu or resume logic | Noninteractive/PTY tests for selection, cancellation and checkpoint restoration |
| YAD GUI behavior | Fake-YAD automated tests plus real Ubuntu/WSLg desktop check when possible |
| Compact compiler/template | Compile and check generated module/metadata with supported Compact version |
| Wallet and recovery | Offline cryptographic tests with synthetic keys; no sharing of actual vaults |
| DUST registration, deployment, `storeMessage` | Offline failure-path tests **and** separate controlled Preview acceptance before claiming real on-chain success |
| Docker/Nix | Explicit build/runtime test and locked dependency review; do not claim verified if not run |
| Security-sensitive code or publishing | Independent qualified review and provenance/permission checks |

Never submit passwords, wallet seeds, 24 words, private-state stores, maintenance keys, access tokens, real logs or customer data. Treat public contract addresses and transaction IDs as linkable metadata; sanitize or use synthetic examples.

## 6. Commits and review

Inspect `git diff --cached` and stage only intended files; never add `node_modules`, `managed`, encrypted wallet files or other local outputs. Commit messages should describe one functional purpose. Reviewers may request a smaller PR, threat-model note or compatibility test where needed.

Report vulnerabilities **privately** through [SECURITY.md](SECURITY.md), not in public issues. For collaboration decisions, see [GOVERNANCE.md](GOVERNANCE.md) and [MAINTAINERS.md](MAINTAINERS.md).
