# Cairn

**Cairn runs a company's tokenized treasury as one loop inside a single Protocol 30 vault: it locks only the pledged slice as collateral and keeps the rest free, lets staff and payout bots spend only within limits the owner sets (CAP-71), and upgrades every vault and pledge contract at once (CAP-85/86) while pledges made before the upgrade stay readable.**

A standalone pledge registry only records which shares are locked. Cairn also controls who can spend the free balance, and it carries existing pledges through a v1 → v2 fleet upgrade without migration breakage.

**Live web app:** [cairn-c8q.pages.dev](https://cairn-c8q.pages.dev) (deployed on Cloudflare Pages). The contracts are live on **Stellar Testnet (Protocol 30)**, and every claim below links to a public explorer page.

## 5-minute judge check (no wallet needed)

1. **Open the live app:** [cairn-c8q.pages.dev](https://cairn-c8q.pages.dev). [Open the app](https://cairn-c8q.pages.dev/app) reads live Testnet state with no login. The [security page](https://cairn-c8q.pages.dev/security) lists the proofs.
2. **Locked vs free:** live reads show **1,200,000 RWA** total, **500,000 RWA** locked as collateral (Lien #1: `400,000`, Lien #2: `100,000`), and **700,000 RWA** free to spend. Details: [treasury totals](#live-reconciled-testnet-treasury-totals).
3. **7 attacks rejected on-chain:** [different vault](https://stellar.expert/explorer/testnet/tx/2f3d012652ffe734f769473e7259f9fff70128d6791c6e731ae9446b2725a23b) · [after revocation](https://stellar.expert/explorer/testnet/tx/e14b359402c185ec991ade6e292203581bc4c9176ca6539fe06e66a7b022786f) · [past the limit](https://stellar.expert/explorer/testnet/tx/3b233b0a7dfe426775f4ec2123a5b3fe63b6751d567228d49d1bcc904e338cfe) · [move locked shares](https://stellar.expert/explorer/testnet/tx/5afbf99f8fbab20ca22f32e34fff334a67219c4cc9b97993ce8c934e493b432b) · [unapproved buyer](https://stellar.expert/explorer/testnet/tx/9b3af447ba70e54c1dcafe262c3d0f00ae8b1420d21913f92ae21819f9bdf387) · [stale price](https://stellar.expert/explorer/testnet/tx/b83d551c0d99c14e24c5055e9862977136bfc817b0c12be8b52aef1ff09105fc) · [old approval after upgrade](https://stellar.expert/explorer/testnet/tx/002c88f13c7da7546ef1a40522dca6df38520ffca8c5dec61671b049277eea16). Full table: [7 attacks blocked](#7-attacks-blocked-on-chain).
4. **v1 → v2 fleet upgrade:** [Pledge #1 created on v1](https://stellar.expert/explorer/testnet/tx/9f81abc26ed38cc724f7a6c7e2ec80ed0863462a214ded03b48919eb49572f79) · [fleet upgrade](https://stellar.expert/explorer/testnet/tx/a23e32d9ed0b41a6d90467f84a51479189ea9caaac87fb0311ad01a6d9b05aa4) · [Pledge #2 created on v2](https://stellar.expert/explorer/testnet/tx/0e1378e142f2349a6cd810818aa7e5fd5577a9678f13c0ac3dda0384e6448baa). Pledge #1 stayed readable after the upgrade. Details: [upgrade from v1 to v2](#upgrade-from-v1-to-v2).
5. **Re-check it yourself** (no keys, no paid services, no real money):

```bash
pnpm install
pnpm verify:testnet   # read-only live check of contracts, the v1 → v2 upgrade, and the 7 attacks
pnpm e2e:live         # fresh Friendbot wallet, new vault, epoch bump, 7/7 attacks rejected
```

## What is proven, and what is not

| Tier | Claim |
|---|---|
| `VERIFIED-LIVE` | On Stellar Testnet (Protocol 30): the deployed contracts, the live locked-vs-free totals, the 7 rejected attacks, and the v1 → v2 fleet upgrade that kept Pledge #1 readable. Each links to a public explorer page below, and `pnpm verify:testnet` re-checks them against the live RPC. |
| `TESTNET-CUSTOM` | `cairn-rwa-token` is Cairn's own Testnet RWA token, and its price is set by the token admin. It is **not** installed as a module on an existing mainnet SEP-57 issuer token. Everything here runs on Stellar Testnet with free test funds. |
| `NOT-CLAIMED` | No mainnet deployment, no real customer funds, and no existing users, partners, or revenue. Confidential settlement is only an interface stub and is not implemented. |

**From scratch:** Cairn was built 100% from scratch after Stellar Hacks: Full Orbit opened on Dec 14, 2026. No pre-hackathon code was reused, and there was no prior Instaward.

## Live Stellar Testnet proof (Protocol 30)

All IDs and hashes come from [`deployments/testnet.manifest.json`](deployments/testnet.manifest.json). Deployment used free Testnet Friendbot funds only, so nothing was spent.

### Contracts

| Contract | What it does | Contract ID | Deploy transaction |
|---|---|---|---|
| `cairn-rwa-token` | Tokenized T-Bill shares with partial freeze, identity check, and price feed | [`CCNEQ4…LPOD`](https://stellar.expert/explorer/testnet/contract/CCNEQ4BQZWVYZWLT3M7UF4W3JKJKJFCSXXSKWVV634O3KU6AITL7LPOD) | [`041985c4…541e`](https://stellar.expert/explorer/testnet/tx/041985c4593de2d9014f521a26f1d49ce9d39538dd9a140d8a5a7046a41e541e) |
| `cairn-factory` | Creates vaults and upgrades the whole fleet in one call | [`CDLXON…FGLQ`](https://stellar.expert/explorer/testnet/contract/CDLXONCRLVOWX7LMTO5EYMAUTQ3NPXXB5ODJPB4FCBBFUFKX6Q5TFGLQ) | [`6c2df553…84c1`](https://stellar.expert/explorer/testnet/tx/6c2df553df516d449c3f83504371f8f7092ba0d14ca21cae178ca24f86d284c1) |
| `cairn-account` (Vault A) | Treasury vault: roles, spending limits, delegated approvals, code pinning | [`CCDMCI…FAE6`](https://stellar.expert/explorer/testnet/contract/CCDMCIULKIZPFNHTOLA554GTU56ABUO2LQ75SXLJO3B6B52TYUHGFAE6) | [`43165d6f…6e01`](https://stellar.expert/explorer/testnet/tx/43165d6f235d3819c019e047bc897ffb142da6770cb4b83ff8942ccff6e16e01) |
| `cairn-account-v2` | Vault A deployed directly with the v2 code (reference) | [`CC22LZ…UIK7`](https://stellar.expert/explorer/testnet/contract/CC22LZPWPOVWOQ3UURWMX2A2DGWQA2HTGTYILYBUK5X6H64EJSPCUIK7) | [`81e8c2db…1609`](https://stellar.expert/explorer/testnet/tx/81e8c2dbda3327d0b74eb79a2642cacd4318bef0ebbbf2a761de89dd041c1609) |
| `cairn-lien-v1` | First version of the pledge contract | [`CAKMK4…XFVJ`](https://stellar.expert/explorer/testnet/contract/CAKMK4H4AD6KOQ3O5UN45TOVACZYWFQJG3MPOYLLSKCZXM7YWKSSXFVJ) | [`b5677f35…78ab`](https://stellar.expert/explorer/testnet/tx/b5677f355b0b8e518cfe94f52abf0602efc3a8bcd5e05d8f8623f3acdf0278ab) |
| `cairn-lien` (v2) | Pledge contract after the upgrade: adds max loan-to-value and legal document hash | [`CBEX3I…O5DF`](https://stellar.expert/explorer/testnet/contract/CBEX3I5AY7S34WL2QZRAJDJYG7CRPPK4TA4QSNTFIK3CVPNR5PGKO5DF) | [`b33cf43b…d20c`](https://stellar.expert/explorer/testnet/tx/b33cf43b3558157321af8f32a1d6359ac44ad7825d162fb1d13ded87815dd20c) |
| Vault B (`cairn-account`) | Second vault, used to prove an approval for one vault cannot be replayed on another | [`CD7CPN…LO5Z`](https://stellar.expert/explorer/testnet/contract/CD7CPNC5TLT3W3SFSDM6ZMEPTW2IN2BIKTWCAHK4RBRLA5A3EOQXLO5Z) | [`e876d6c3…4bea`](https://stellar.expert/explorer/testnet/tx/e876d6c373ee8c6fe182ea3524301b97f09f3f36dcc40ed983f9a39c56184bea) |

### Live reconciled Testnet treasury totals

Reads live from Stellar Testnet RPC across Vault A (`CCDMCI…FAE6`), Vault B (`CD7CPN…LO5Z`), and the Borrower Treasury (`GBHDI2…QMFCJS`): **1,200,000 RWA** total, **500,000 RWA** locked as collateral (42% — Lien #1: `400,000`, Lien #2: `100,000`), and **700,000 RWA** free to spend.

### Upgrade from v1 to v2

One `factory.upgrade_fleet` transaction upgraded Vault A and the pledge contract from v1 to v2. Pledge #1, created before the upgrade, stayed readable, and pledge #2 was created afterwards on v2.

| Step | Transaction |
|---|---|
| Pledge #1 created on v1 | [`9f81abc2…2f79`](https://stellar.expert/explorer/testnet/tx/9f81abc26ed38cc724f7a6c7e2ec80ed0863462a214ded03b48919eb49572f79) |
| **Fleet upgrade v1 → v2** (`upgrade_fleet`) | [`a23e32d9…5aa4`](https://stellar.expert/explorer/testnet/tx/a23e32d9ed0b41a6d90467f84a51479189ea9caaac87fb0311ad01a6d9b05aa4) |
| Pledge #2 created on v2 | [`0e1378e1…8baa`](https://stellar.expert/explorer/testnet/tx/0e1378e142f2349a6cd810818aa7e5fd5577a9678f13c0ac3dda0384e6448baa) |

### 7 attacks blocked on-chain

Each attack was sent to Testnet and rejected by the contract. On Stellar, a rejected contract call is recorded as a failed transaction, which is the expected result here.

| # | Attack | Result | Contract error | Ledger | Transaction |
|---|---|---|---|---|---|
| 1 | Reuse an approval on a different vault | Blocked | `#4` | 6,404,975 | [`2f3d0126…a23b`](https://stellar.expert/explorer/testnet/tx/2f3d012652ffe734f769473e7259f9fff70128d6791c6e731ae9446b2725a23b) |
| 2 | Reuse an approval after the owner revoked it | Blocked | `#5` | 6,404,923 | [`e14b3594…786f`](https://stellar.expert/explorer/testnet/tx/e14b359402c185ec991ade6e292203581bc4c9176ca6539fe06e66a7b022786f) |
| 3 | Spend past the approved limit | Blocked | `#11` | 6,404,976 | [`3b233b0a…8cfe`](https://stellar.expert/explorer/testnet/tx/3b233b0a7dfe426775f4ec2123a5b3fe63b6751d567228d49d1bcc904e338cfe) |
| 4 | Move shares that are locked as collateral | Blocked | `#4` | 6,404,977 | [`5afbf99f…432b`](https://stellar.expert/explorer/testnet/tx/5afbf99f8fbab20ca22f32e34fff334a67219c4cc9b97993ce8c934e493b432b) |
| 5 | Liquidate to a buyer who is not approved (KYC) | Blocked | `#7` | 6,404,978 | [`9b3af447…f387`](https://stellar.expert/explorer/testnet/tx/9b3af447ba70e54c1dcafe262c3d0f00ae8b1420d21913f92ae21819f9bdf387) |
| 6 | Liquidate using an outdated price | Blocked | `#9` | 6,404,980 | [`b83d551c…05fc`](https://stellar.expert/explorer/testnet/tx/b83d551c0d99c14e24c5055e9862977136bfc817b0c12be8b52aef1ff09105fc) |
| 7 | Use an old approval after the code was upgraded | Blocked | `#15` | 6,404,928 | [`002c88f1…ea16`](https://stellar.expert/explorer/testnet/tx/002c88f13c7da7546ef1a40522dca6df38520ffca8c5dec61671b049277eea16) |

`pnpm verify:testnet` re-checks all of this against the live Testnet RPC. It confirms the network is on Protocol 30, that all deploy transactions and the upgrade succeeded, and that all 7 attack transactions failed in the recorded ledgers. Older transactions that the RPC no longer keeps are read live from free Stellar Testnet Horizon.

## Live links

| What | URL |
|---|---|
| Web app (landing page) | https://cairn-c8q.pages.dev |
| Live Testnet app | https://cairn-c8q.pages.dev/app |
| Documentation | https://cairn-c8q.pages.dev/docs |
| Security & 7/7 proofs | https://cairn-c8q.pages.dev/security |
| Backend health (Cloudflare D1 + Protocol 30) | https://cairn-c8q.pages.dev/api/health |
| Live ledger status from Testnet RPC | https://cairn-c8q.pages.dev/api/chain/status |

## Run it live end-to-end (judges and AI agents)

You need Rust 1.91 or newer (with the `wasm32v1-none` target), Node 22.12 or newer (Node 24 recommended for `pnpm test:api`), and pnpm 10. No API keys, no paid services, no wallet, and no real money are needed. Every live command talks to the public Stellar Testnet RPC and uses free Friendbot test XLM. Nothing in this repo contains a secret key.

```bash
git clone https://github.com/henrysammarfo/cairn.git
cd cairn

# 1. Contracts: build and run the Rust tests
rustup target add wasm32v1-none
cargo build --target wasm32v1-none --release   # or: stellar contract build (stellar-cli 30.x)
cargo test --workspace                        # 50/50 Rust tests

# 2. SDK, type checks, and static verifiers
pnpm install
pnpm typecheck
pnpm test            # 17/17 SDK tests
pnpm test:api        # 8/8 Cloudflare D1 auth, SEP-0010 fallback, cross-device sync, labels & isolation tests
pnpm verify          # 19 static contract and WASM-hash checks

# 3. Re-check the recorded Testnet proofs (read-only, public RPC)
pnpm verify:testnet

# 4. Full live end-to-end run on Stellar Protocol 30 Testnet
#    Creates a fresh wallet, funds it with 10,000 test XLM from Friendbot,
#    deploys a new Vault v2 from the verified on-chain code, bumps its epoch,
#    and confirms all 7 attacks are still rejected on-chain.
pnpm e2e:live

# 5. Web app
pnpm build
pnpm --filter @cairn/web preview   # open http://127.0.0.1:4173
```

What the live commands prove:

- `pnpm verify:testnet` reads the live ledger and checks every contract, the v1 to v2 upgrade, and the 7 blocked attacks listed above.
- `pnpm e2e:live` sends new transactions every time it runs and prints each fresh transaction hash and ledger number with a `stellar.expert` link. Nothing is replayed from saved responses.

In the browser, [cairn-c8q.pages.dev/app](https://cairn-c8q.pages.dev/app) reads live Testnet state with no login. To send your own transactions, click **Connect wallet** to connect **Varial (formerly Freighter)**, xBull, Albedo, Rabet, LOBSTR, or any compatible Stellar wallet on Testnet (powered by memory-only `@stellar-wallets-kit/core` + `@stellar-wallets-kit/modules`), click **Get 10,000 test XLM**, and approve each transaction in your wallet. Balances, pledges, and vault state always come from Stellar Testnet, never from the database. Sign-in supports both **SEP-0043 `signMessage`** and an automatic **SEP-0010 sequence-`0` `ManageData("cairn_auth", nonce)` `signTransaction` fallback** so Albedo and every Stellar wallet work seamlessly. Cloudflare D1 only stores sign-in sessions (as SHA-256 hashes, with one-click sign-out across all devices), single-use sign-in challenges, cross-device theme preference, personal per-wallet vault labels & notes, and the hashes of transactions you submitted (exportable as CSV).

Notes:

- `pnpm verify` fails if a contract forgets to extend its storage lifetime (TTL), if a muxed address is read the wrong way, if a delegated approval is not pinned to exact contract code, or if a built `.wasm` file no longer matches the hash in the manifest.
- `cargo build --target wasm32v1-none --release` needs no Stellar CLI. If you rebuild with a different compiler version, the `.wasm` hashes can differ from the manifest. The deployed on-chain hashes are listed in the manifest.
- Anti-clone policy: `henrysammarfo/cairn` stays **Private** until ~1 hour before the Tuesday, Dec 29, 2026 (20:00 UTC) submission deadline. Once flipped public for judging, the clone command above works for anyone.
- To deploy your own copy to Testnet, use your own Testnet key funded by Friendbot. The repo does not ship deploy keys.

## What's new in 2026 (Protocol 30)

Cairn is built around features that Stellar shipped for smart accounts and regulated assets:

- **Scoped delegated approvals (CAP-71):** a helper, staff member, or payout bot can act for the vault only within the role, per-transaction limit, rolling limit, and recipient list the owner set. The owner can cancel every old approval at once.
- **Fleet upgrades (CAP-85):** one factory call upgrades every vault and pledge contract that points at the shared code reference. A single vault can opt out and pin its own code.
- **Safe data upgrades (CAP-86):** pledges created on v1 stay readable after the v2 upgrade, without rewriting stored data.
- **Muxed addresses (CAP-84):** department routing reads the underlying account before the muxed ID, so funds cannot be misrouted.
- **Partial freeze for regulated tokens:** only the pledged shares are locked. The rest of the balance stays transferable.

### How it fits together

```mermaid
flowchart LR
  W["Any Stellar Wallet<br/>Varial (formerly Freighter) · xBull · Albedo · +8"]
  API["Cairn Web + Pages Functions<br/>Memory-only Kit · HttpOnly D1 Sessions"]
  F["cairn_factory<br/>CAP-85 Beacon & Fleet"]
  V["cairn_account_v2<br/>Vaults · Delegates · O(1) Epoch"]
  L["cairn_lien v2 + cairn_rwa_token<br/>Partial Freeze · CAP-86 · KYC Guard"]
  RPC[("Stellar Protocol 30 Testnet<br/>soroban-testnet.stellar.org")]

  W -->|"SEP-0043 sign-in & TX signing"| API
  API -->|"Real saved_txs & HttpOnly cookie"| W
  W -->|"Signed Soroban TXs"| F
  F -->|"Deploy & atomic upgrade"| V
  V -->|"Partial collateral lock & checks"| L
  L -->|"Live state & 7/7 attack proofs"| RPC
  RPC -.->|"Live RPC reads (zero mocks)"| API
```


```text
cairn-factory ── upgrades (CAP-85) ──> cairn-account  (vault: roles, limits, delegated approvals, code pin)
      │                                      │
      └──────── upgrades (CAP-85) ──> cairn-lien     (pledges: partial freeze, KYC liquidation, price checks)
                                             │
                                      cairn-rwa-token (tokenized T-Bill shares)
```

| Folder | Contents |
|---|---|
| `contracts/` | Soroban contracts (Rust, `soroban-sdk 30.0.0`) |
| `packages/sdk/` | `@cairn/sdk`: code-pin helpers, delegated calls, error decoding, attack helpers |
| `apps/web/` | React web app plus Cloudflare Pages Functions (`/api/*`) backed by D1 for sessions only |
| `db/schema.sql` | D1 schema: `accounts`, `sessions`, `auth_challenges`, `saved_txs`, `vault_labels` |
| `docs/mintlify/` | Mintlify documentation source (`docs.json` + `.mdx`) |
| `deployments/testnet.manifest.json` | Live Testnet contract IDs, WASM hashes, and transaction hashes |
| `scripts/verify-testnet.mjs` | Read-only live Testnet verifier |
| `scripts/e2e-live-testnet.mjs` | Live end-to-end Testnet runner (`pnpm e2e:live`) |

More detail:

- Documentation: [cairn-c8q.pages.dev/docs](https://cairn-c8q.pages.dev/docs)
- Design spec: [`docs/UI_UX_V2_SPEC.md`](docs/UI_UX_V2_SPEC.md)
- Business model and SCF roadmap: [`docs/BUSINESS_MODEL_AND_SCF_ROADMAP.md`](docs/BUSINESS_MODEL_AND_SCF_ROADMAP.md)

## Original work and disclosures

- Built 100% from scratch after **Stellar Hacks: Full Orbit** opened on Dec 14, 2026, on `soroban-sdk 30.0.0`. No pre-hackathon code was reused, and there was no prior Instaward.
- Open-source tools used as-is: Soroban SDK 30.0.0, Stellar CLI 30.x, `@stellar/stellar-sdk`, React 19, Vite, TypeScript, Lucide-style monoline icons, and Cloudflare Pages with Pages Functions and D1. Multi-wallet auto-detection uses `@stellar-wallets-kit/core` + `@stellar-wallets-kit/modules` + `@stellar/varial-sdk` (supporting Varial [formerly Freighter], xBull, Albedo, Rabet, LOBSTR, Hana, Scopuly, HOT Wallet, Klever, OneKey, and Bitget) in memory-only mode with zero `localStorage`.
- The partial-freeze, identity-check, and price-feed logic in `cairn-rwa-token` is written in-house instead of using the OpenZeppelin Stellar contracts, because the latest OpenZeppelin Stellar crates (`stellar-tokens` / `stellar-access` 0.8.0) target `soroban-sdk ^28`.
- Confidential settlement (ERC-7984) is only a Phase 2 interface stub (`contracts/interfaces/src/confidential_adapter.rs`). It is not implemented.
- The business model describes planned revenue. It does not claim users, partners, or revenue that exist today.

## License

MIT
