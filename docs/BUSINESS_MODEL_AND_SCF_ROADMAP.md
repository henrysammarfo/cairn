# Cairn business model and SCF roadmap

This note is grant-planning material. It records who Cairn is for, how it can earn revenue later, and which Stellar Community Fund (SCF) milestones are verifiable. It does **not** claim users, letters of intent, revenue, or partners that do not exist today.

## Value proposition

Cairn lets a treasury pledge only part of a tokenized T-Bill balance as loan collateral, keep the unfrozen shares transferable, and let staff or payout bots move funds under scoped delegation that is pinned to the exact contract WASM hash and fleet beacon epoch.

Issuers can upgrade compliance logic across a fleet through CAP-85 external refs. A vault owner can opt out with `pin_to_wasm`. CAP-86 sparse maps let a v1 lien survive a v2 schema without a storage rewrite.

## Ideal customer profile

- Stellar RWA issuers who need partial-balance freeze, KYC-gated liquidation, and a documented legal-document hash.
- Corporate treasuries that hold tokenized T-Bills and want working-capital liens without handing root keys to operators.
- Fintechs that run automated treasury or bot payouts and need per-tx caps, rolling windows, recipient allowlists, and instant epoch revocation.

Customers switch when a single-key vault, a full-balance freeze, or an unpinned delegated session is no longer acceptable to treasury, audit, or the issuer.

## Revenue model

The core contracts and `@cairn/sdk` stay MIT-licensed so issuers and developers can adopt without a procurement cycle.

Paid layers, none of which exist as a live product today:

| Offer | What a customer would pay for |
|---|---|
| Managed compliance and monitoring dashboard | Hosted Testnet/Mainnet watch of TTL health, oracle freshness, WASM pin drift, and freeze state |
| SLA attestation and audit alerts | Signed daily attestations and pager alerts when a pin, epoch, or oracle guard trips |
| Multi-org SSO and policy governance | Org login, role templates, and approval workflows on top of the open contracts |
| Enterprise fleet-upgrade ops | Assisted CAP-85 beacon rolls, pin reviews, and incident response |

No price list is published. Pricing waits on a working Testnet pilot and real issuer conversations.

## What is built today (Day 1, 23 Dec 2026)

- Four Protocol 30 Soroban contracts plus v1/v2 WASM variants: `cairn-rwa-token`, `cairn-account`, `cairn-lien`, `cairn-factory`.
- Shared interfaces, TTL hygiene, CAP-71-01/02 delegated auth, CAP-84 muxed routing, CAP-85 external refs, CAP-86 sparse lien maps, and WASM-hash / beacon-epoch pins.
- 50 Rust tests, including the adversarial attack matrix.
- `@cairn/sdk` helpers for pin, delegated payout, error decoding, and the 7 named attack simulations.
- A read-only verifier that fails if TTL extension, `MuxedAddress::address()`, or delegated-call pins are missing.
- An undeployed `deployments/testnet.manifest.json` schema.

Not built today: live Testnet contract IDs, Cloudflare Pages production deploy, paid dashboard, SSO, Mainnet, audit, or any customer deployment.

## SCF grant-ready roadmap

Each milestone lists a verification gate a reviewer can check without trusting a slide.

### 1. Activation (hackathon Days 1–2)

**Done on Day 1:** contracts compile on `soroban-sdk 30.0.0`, `cargo test --workspace` is green, WASM sizes and SHA-256 checksums are recorded, SDK and verifier run locally.

**Still needs Day 2 work:** deploy to Stellar Testnet, write real IDs into the manifest, and attach `stellar.expert` links. No grant funds are required for this step.

### 2. Testnet pilot

**Needs:** a public Cloudflare Pages sandbox with a no-wallet judge path, live execution of the 7 attacks, and a CAP-85/86 v1→v2 upgrade with an active lien surviving.

**Verification:** every README proof row links to a real Testnet tx. The read-only verifier fails if the manifest is still empty.

**Partners / funding:** optional. A pilot can run on Testnet with $0 spend. An issuer sandbox key or feedback session would help, and none is claimed here.

### 3. Mainnet audit and launch

**Needs:** independent contract audit, Mainnet deploy checklist, incident runbooks, and a decision on which paid monitoring surfaces to build.

**Verification:** published audit report, Mainnet contract IDs, and a public status page.

**Partners / funding:** this step needs SCF or equivalent funding plus an auditor. Neither is secured in this repository.

### 4. 100+ active orgs and developers

**Needs:** published `@cairn/sdk` on npm, a documented CLI, issuer and treasury templates, and direct onboarding with RWA issuers.

**Verification:** public package downloads and named production deployments that those orgs agree to list. Until those exist, the count is zero.

**Partners / funding:** this step needs real issuer and fintech partners. The repository does not invent them.

## Honest constraints

- Traction today is the open codebase and the local test suite.
- Confidential ERC-7984 settlement is a Phase-2 trait only (`ConfidentialSettlementAdapter`).
- SCF language here is a milestone plan, not a submitted or awarded grant.
