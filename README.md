# Cairn

**Cairn lets corporate treasuries pledge tokenized T-Bills as collateral with partial freezes, while staff and payout bots act under scoped delegation pinned to exact contract code.**

Day 1 status: contracts and local tests are live in this repo. Testnet IDs, Cloudflare Pages, and live attack transactions are Day 2. This README does not invent hashes.

| Claim | Day 1 result | Live Testnet proof |
|---|---|---|
| Protocol 30 contracts | `soroban-sdk 30.0.0`, `stellar-cli 30.0.1` | Not deployed |
| Adversarial Rust tests | 50 passing (`cargo test --workspace`) | Day 2 |
| 7 named attacks | Guarded in Rust; SDK helpers return local specs | Day 2 |
| WASM pin + beacon epoch | Account `#15` / `#16` / `#19` | Day 2 |
| CAP-84 muxed routing | `address()` before `id()` | Day 2 |

## For judges — verify locally in one pass

No wallet is required for this path.

```bash
# Rust 1.91+, Node 22.12+, pnpm, stellar-cli 30.0.1
stellar contract build
cargo test --workspace
pnpm install
pnpm test
pnpm verify
```

`pnpm verify` is a read-only check. It fails if any contract source skips `extend_ttl`, if a `MuxedAddress` reads `id()` before `address()`, or if delegated calls are unpinned.

## What works now vs Phase 2

| Surface | Status |
|---|---|
| `cairn-rwa-token` SEP-41 + partial freeze + identity + oracle | Built, unit-tested |
| `cairn-account` CAP-71-01/02, RBAC, caps, CAP-84, WASM pin | Built, unit-tested |
| `cairn-lien` v1/v2 partial-freeze liens, KYC liquidation, stale oracle | Built, unit-tested |
| `cairn-factory` CAP-85 fleet deploy/upgrade, `pin_to_wasm` | Built, unit-tested |
| `@cairn/sdk` pin helpers, error decode, 7 attack simulators | Built, unit-tested |
| Live Testnet deploy + explorer manifest | Day 2 |
| Cloudflare Pages sandbox | Day 2+ (config only on Day 1) |
| Confidential ERC-7984 settlement | Phase 2 trait only |

Built from scratch for Stellar Hacks: Full Orbit (December 2026).

## Architecture

```text
cairn-factory  --CAP-85 ExternalRef-->  cairn-account (CAP-71, CAP-84, WASM pin)
       |                                      |
       +-------- CAP-85 ExternalRef ---->  cairn-lien (partial freeze, KYC, oracle)
                                              |
                                       cairn-rwa-token (tTBILL)
```

## Packages

- `contracts/` — Soroban workspace
- `packages/sdk` — `@cairn/sdk`
- `apps/web` — Day 1 design-token shell, Testnet-pinned, no fake contract IDs
- `deployments/testnet.manifest.json` — empty until Day 2
- `scripts/verify-testnet.mjs` — Day 2 skeleton; exits 1 while undeployed

## Roadmap

Business model, ICP, revenue, and SCF milestones: [docs/BUSINESS_MODEL_AND_SCF_ROADMAP.md](docs/BUSINESS_MODEL_AND_SCF_ROADMAP.md).

## License

MIT
