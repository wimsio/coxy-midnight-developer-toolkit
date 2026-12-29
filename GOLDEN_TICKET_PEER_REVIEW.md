# GOLDEN TICKET v2 — Independent Peer Review & ZKP/Security Audit

- **Target Repository:** `wimsio/coxy-midnight-developer-toolkit` (`v2.2.3`)
- **Pinned Audit Baseline:** Commit `1fcef94144a2ecf13965faee5e0d3dd0f91f00bdc0f0984b9959cccf4878ca27` (`1fcef94`)
- **Auditor:** Rondu Bethea II (`DIGIWONKA` / PLG OMNIcorp Inc. — Midnight Nightforce Builder)
- **Review Date:** December 28, 2026
- **Protocol:** OMNIcorp **GOLDEN TICKET v2** Peer Review & Security Dossier (`ORT REVIEW 001` baseline, Compact 0.29 ZKP circuit & `disclose()` data-flow audit, CSPRNG/vault cryptography, and loopback/container threat modeling)

---

## Executive Scorecard & Verdict

| Audit Dimension | Grade | Status | Key Verification |
| :--- | :--- | :--- | :--- |
| **ZKP & Compact Circuitry** | **A-** | `VERIFIED` | Compact `0.29` / Compiler `0.37.0`; private witness preimage binding via `persistentHash` |
| **CSPRNG & Vault Crypto** | **A** | `VERIFIED` | `scrypt` (`N=32768`), `AES-256-GCM`, `@scure/bip39`, zeroized memory buffers |
| **Proof Server & Network** | **A** | `HARDENED` | Loopback-bound proof server port `6300`, `cap_drop: ["ALL"]`, `no-new-privileges` |
| **Operator Studio & Execution** | **B+** | `ADVISORY` | Strict CSP/CSRF/Origin & loopback port `8765` bind; 4 hardening advisories noted below |

**Overall Verdict:** **PASS — GOLDEN TICKET CLEARED FOR NIGHTFORCE TESTNET & EDUCATIONAL ONBOARDING**

`wimsio/coxy-midnight-developer-toolkit` demonstrates strong local security engineering. Unlike typical beginner CLI/GUI wrappers that bind all network interfaces, interpolate unescaped shell arguments, or persist raw seeds in plaintext, this toolkit enforces strict loopback threat boundaries, POSIX single-quote escaping, memory buffer zeroization, and atomic symlink-checked builds.

---

## 1. Zero-Knowledge Proof (ZKP) & Compact Circuit Analysis

### 1.1 Shielded Issuer Contract (`contract/coxy-preview-shielded-test-ledger9-v2.compact`)
- **Zero-Address Identity Binding:** Avoids storing a raw wallet address on-chain. Declares two private `Bytes<32>` witnesses (`issuerMinterSecret()` and `issuerNonceSeed()`) and seals an immutable commitment in the constructor using domain-separated hashing (`persistentHash` with domain tag `"coxy:preview:issuer-auth:v1"`). During `mintToIssuer`, the circuit proves knowledge of the secret preimage inside ZK without exposing `issuerMinterSecret` on the public ledger.
- **Deterministic Domain-Separated Witness Derivation (`modules/issuer-vault.mjs`):** `witnessState(seed)` derives 32-byte witness keys deterministically from the 32/64-byte vault seed via `HMAC-SHA256` (`coxy:issuer:v2:preview:minter` and `coxy:issuer:v2:preview:nonce`) and freezes the resulting witness object (`Object.freeze`).
- **`disclose()` Data-Flow & Privacy Leakage Audit:**
  - **Protected:** `issuerMinterSecret()`, `issuerNonceSeed()`, and the recipient `ZswapCoinPublicKey` (`ownPublicKey()` inside `sendImmediateShielded`) remain shielded.
  - **Intentional Public Disclosures (`ZK-01` — Informational):** Inside `mintToIssuer`, `disclose(amount)`, `disclose(nonceIndex)`, and `const freshNonce = disclose(evolveNonce(disclose(nonceIndex), issuerNonceSeed()))` are explicitly disclosed to the public ledger alongside `mintCount`. While `issuerNonceSeed` remains hidden behind `evolveNonce`, disclosing both `amount` and `freshNonce` makes per-mint volume and the coin's minting nonce publicly observable on Preview. This is well-documented and appropriate for a Preview test-token issuer, though production asset adaptations should keep mint amounts private where required and enforce an audited global supply cap (currently capped at `1000` raw units *per call*).

### 1.2 Classroom Template Boundary (`modules/student-deploy.mjs` & `templates/*.compact`)
- `vote.compact`, `auction.compact`, `escrow.compact`, `counter.compact`, and `hello.compact` are clearly scoped as non-custodial classroom models with public `disclose()` state and zero witnesses.
- `student-deploy.mjs` actively scans `contract/index.d.ts` (`/\bwitness\s*\(/i`) to block unreviewed witness injection on the student deployment path, enforces a 5-template allowlist, and verifies SHA-256 digests against `.coxy-build.json` prior to dynamic `import()`.

---

## 2. Cryptographic Posture, CSPRNG & Zero-PII Baseline

- **CSPRNG Enforcement:** Zero `Math.random()` usage in cryptographic paths. Salts (`16B`), GCM IVs (`12B`), pairing codes (`15B` hex), session tokens (`32B` hex), and CSRF tokens (`24B` hex) exclusively use `node:crypto` `randomBytes()`.
- **Vault & Private State Encryption (`modules/student-wallet.mjs`, `modules/issuer-vault.mjs`):**
  - Uses `scryptSync(pw, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 })` paired with authenticated `aes-256-gcm`.
  - Enforces minimum 16-character passwords (`PRIVATE_STATE_PASSWORD_MISSING`) for `levelPrivateStateProvider`.
  - **Memory Hygiene:** Derived symmetric keys are wiped in `finally { key.fill(0); }` blocks, and Midnight HD wallet derivation (`@scure/bip39` 24-word mnemonics -> `@midnightntwrk/wallet-sdk` `Roles.Zswap`, `Roles.NightExternal`, `Roles.Dust`) clears sensitive key material via `hd.hdWallet.clear()`.
  - **Filesystem Symlink & Permission Hardening:** Vault creation enforces `O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW` with `0o600` file permissions and `0o700` directory modes (`umask 077` in `coxy-issuer.sh`).
- **Post-Quantum & Zero-PII Alignment:** Local at-rest key storage (`AES-256-GCM` + `SHA-256` commitments + 256-bit BIP-39 entropy) maintains 256-bit symmetric post-quantum resistance and a strict **Zero-PII** local-only footprint.

---

## 3. Network, Container & Operator Studio Hardening

- **Proof Server & Docker Isolation (`compose.yaml` & `modules/issuer-engine.mjs`):**
  - `COXY_PROOF_SERVER_URL` defaults strictly to the local loopback interface on port `6300`, and `compose.yaml` binds `midnightntwrk/proof-server:9.0.2` exclusively to loopback port `6300`, mitigating LAN/WAN proof-generation DoS and witness sniffing.
  - The `toolkit` service drops all Linux capabilities (`cap_drop: ["ALL"]`), enforces `security_opt: ["no-new-privileges:true"]`, and bounds process creation via `pids_limit: 256`.
- **Local Operator Studio (`developer/operator-studio/server.mjs`):**
  - Binds strictly to the loopback interface on port `8765` (overridable port validated within `1024..65535`).
  - Validates the HTTP `Host` header against the exact loopback host+port allowlist (anti-DNS-rebinding) and checks `Origin` on POST endpoints.
  - Rate-limits local pairing (`< 6` failures per 60s window) using constant-time `timingSafeEqual`.
  - Sets `Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `HttpOnly; SameSite=Strict` 2-hour session cookies, and `x-coxy-csrf` header verification.
  - Wraps PTY execution via `script(1)` through POSIX single-quote escaping (`shellQuote`), preventing shell metacharacter injection.

---

## 4. Hardening Advisories for Upcoming Releases

1. **[MEDIUM — `SEC-01`] Gate `COXY_STUDIO_TEST_PAIR_CODE` Override (`developer/operator-studio/server.mjs`):**
   - *Observation:* `const pairCode = process.env.COXY_STUDIO_TEST_PAIR_CODE || randomBytes(15).toString('hex');` permits an environment variable to set a static pairing code without verifying test-harness execution or minimum entropy.
   - *Recommendation:* Require `NODE_ENV === 'test'` (or an explicit `--allow-test-pair-code` CLI flag) and enforce a minimum 30-hex-character length check before honoring `COXY_STUDIO_TEST_PAIR_CODE`.
2. **[LOW — `SEC-02`] Remote Prover TLS Enforcement & Compiler Binary Ownership Check (`modules/issuer-engine.mjs` & `server.mjs`):**
   - *Observation:* Overriding `COXY_PROOF_SERVER_URL` to a non-loopback `http` endpoint would transmit private circuit witnesses to `httpClientProofProvider` over cleartext HTTP.
   - *Recommendation:* Enforce `https` whenever `COXY_PROOF_SERVER_URL` resolves to a non-loopback host (allowing loopback or internal Docker `proof-server` only when explicitly configured), and verify `COXY_STUDIO_COMPACT_BIN` is not group/world-writable.
3. **[LOW — `ZK-02`] Companion Nullifier Set & Global Supply Cap Template (`contract/`):**
   - *Observation:* `assert(disclose(nonceIndex) > lastNonceIndex)` is clean for a single-issuer monotonic counter, but sequential nonces cause contention reverts in multi-party circuits.
   - *Recommendation:* Add an educational v3 companion template demonstrating a `Set<Bytes<32>>` nullifier ledger pattern and a global `MAX_SUPPLY` ceiling.
4. **[LOW — `OPS-01`] Immutable Digest Pinning for Proof Server Container (`compose.yaml`):**
   - *Observation:* `compose.yaml` references `midnightntwrk/proof-server:9.0.2` by mutable tag while the repository otherwise maintains strict `SHA256SUMS.txt` integrity verification.
   - *Recommendation:* Pin `midnightntwrk/proof-server:9.0.2` by immutable `@sha256` image digest.
