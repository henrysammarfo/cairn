# Cairn

**Cairn runs a company's tokenized treasury as one loop inside a single Protocol 30 vault: it locks only the pledged slice as collateral on an OpenZeppelin SEP-57 RWA token while keeping the rest free, prices collateral from a live Reflector SEP-40 feed, bounds staff and payout bots with on-chain limits (CAP-71), and upgrades every vault and pledge contract at once (CAP-85/86) while pre-upgrade pledges stay readable.**

**Live web app:** [cairn-c8q.pages.dev](https://cairn-c8q.pages.dev) (Cloudflare Pages). All contracts are live on **Stellar Testnet (Protocol 30)**, and every claim below links to a public explorer transaction.

## Why Cairn beats the old way (live Testnet comparison)

| What a treasury team has to do | The old way | Cairn on Protocol 30 (live proof) |
|---|---|---|
| **Borrow against part of a 1,200,000 RWA treasury** | Sweep the entire balance into a separate escrow contract. Payroll, vendor bills, and operating cash are trapped until the loan closes. | **Partial lock on OpenZeppelin SEP-57 RWA.** Only the pledged slice is frozen in place (**500,000 RWA** locked across [Pledge #1](https://stellar.expert/explorer/testnet/tx/9430bf9b68f061645affeba0aefed92be42bdccc54894089031ff1a965d108fe) and [Pledge #2](https://stellar.expert/explorer/testnet/tx/26bf1d9b9455071891c9ce89aa14e35c465b79fa33566ac137f05ade0d4626e4); **700,000 RWA** stays free to spend). Trying to move locked shares is rejected on-chain by OpenZeppelin `RWAError::InsufficientFreeTokens (#303)` ([proof](https://stellar.expert/explorer/testnet/tx/29829f6feec436f2462b405876ea1eab3217f218a27913f147914ad2dfd15936)). |
| **Upgrade vaults and loan contracts from v1 to v2** | Deploy new contracts one by one, migrate every borrower's active loan, and hope no stale bot signature runs against new code. | **One CAP-85/86 fleet upgrade.** [One `upgrade_fleet` transaction](https://stellar.expert/explorer/testnet/tx/8988ab1d6435dae1cc29854c38621f190de41da6a0004585be5bf6f2e735025e) upgrades Vault A and the pledge contract from v1 to v2 together. [Pledge #1](https://stellar.expert/explorer/testnet/tx/9430bf9b68f061645affeba0aefed92be42bdccc54894089031ff1a965d108fe) (created on v1) stays readable on v2, [Pledge #2](https://stellar.expert/explorer/testnet/tx/26bf1d9b9455071891c9ce89aa14e35c465b79fa33566ac137f05ade0d4626e4) adds v2 fields, and any v1-pinned bot approval is rejected on-chain with `#15 WasmHashMismatch` ([proof](https://stellar.expert/explorer/testnet/tx/3b6dcdf0360751ff6af0abc8ae44d13cf7420a14987d67d419055e940d6cfa45)). |
| **Price collateral and guard against stale quotes** | Admin-set token price that a team can forget or manipulate. | **Live Reflector SEP-40 oracle.** `cairn-oracle-adapter` reads live 14-decimal USDC quotes from Reflector's official Testnet oracle ([`CCYOZJ…RN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63)), normalizes to 7 decimals, and rejects stale quotes on-chain with `#9 OraclePriceStale` ([proof](https://stellar.expert/explorer/testnet/tx/0d70b8a635b4629cc3fb01097ee3c8677bd3a7e83423191f94300f165a6dba9b)). |
| **Revoke a compromised payout bot** | Rotate keys across every wallet and wait for every pending approval to expire. | **One O(1) epoch bump.** [`bump_epoch`](https://stellar.expert/explorer/testnet/tx/9852da8af4e58a761b3210cc05b11a734fbe59acc7e79368ba20a2273eb441a5) invalidates every prior delegated session immediately ([proof](https://stellar.expert/explorer/testnet/tx/8d453735010951f13d97856e27dbeabd7e561b777b0cb173436ca6484d8109b8)). |

## 5-minute judge check (no wallet needed)

1. **Open the live app:** [cairn-c8q.pages.dev](https://cairn-c8q.pages.dev). [Open the app](https://cairn-c8q.pages.dev/app) reads live Testnet state with no login. The [security page](https://cairn-c8q.pages.dev/security) lists every proof.
2. **Locked vs free (live on OpenZeppelin SEP-57 RWA):** live reads show **1,200,000 CRWA** total, **500,000 CRWA** locked as collateral (Lien #1: `400,000`, Lien #2: `100,000`), and **700,000 CRWA** free to spend.
3. **7 attacks rejected on-chain:** [different vault](https://stellar.expert/explorer/testnet/tx/724815359cb246c87dce9a429128de791df97117f0834bde1ac551a596a06690) · [after revocation](https://stellar.expert/explorer/testnet/tx/8d453735010951f13d97856e27dbeabd7e561b777b0cb173436ca6484d8109b8) · [past the limit](https://stellar.expert/explorer/testnet/tx/36e6137236e89c9bc14999a3ac319bfee362d66839315ad2cee1193ced06cc48) · [move locked shares — OZ #303](https://stellar.expert/explorer/testnet/tx/29829f6feec436f2462b405876ea1eab3217f218a27913f147914ad2dfd15936) · [unapproved buyer](https://stellar.expert/explorer/testnet/tx/bd97c8a90e641a395b3e923fa604ce63e9f59f7e206ab57a82b76d6b0883d4b7) · [stale Reflector price — #9](https://stellar.expert/explorer/testnet/tx/0d70b8a635b4629cc3fb01097ee3c8677bd3a7e83423191f94300f165a6dba9b) · [old approval after upgrade — #15](https://stellar.expert/explorer/testnet/tx/3b6dcdf0360751ff6af0abc8ae44d13cf7420a14987d67d419055e940d6cfa45).
4. **v1 → v2 fleet upgrade:** [Pledge #1 on v1](https://stellar.expert/explorer/testnet/tx/9430bf9b68f061645affeba0aefed92be42bdccc54894089031ff1a965d108fe) · [`upgrade_fleet` v1 → v2](https://stellar.expert/explorer/testnet/tx/8988ab1d6435dae1cc29854c38621f190de41da6a0004585be5bf6f2e735025e) · [Pledge #2 on v2](https://stellar.expert/explorer/testnet/tx/26bf1d9b9455071891c9ce89aa14e35c465b79fa33566ac137f05ade0d4626e4). Pledge #1 stayed readable after the upgrade.
5. **Re-check it yourself** (no keys, no paid services, no real money):

```bash
pnpm install
pnpm verify:testnet   # read-only live check of all 8 contracts, the v1 → v2 upgrade, and all 7 attacks
pnpm e2e:live         # fresh Friendbot wallet, new vault, epoch bump, 7/7 attacks rejected
```

## What is proven, and what is not

| Tier | Claim |
|---|---|
| `VERIFIED-LIVE` | On Stellar Testnet (Protocol 30): all 8 deployed contracts, the OpenZeppelin `stellar-contracts v0.9.0-rc.2` RWA (SEP-57) collateral token, live Reflector SEP-40 USDC price reads from `CCYOZJ…RN63`, the 1,200,000 / 500,000 / 700,000 locked-vs-free totals, all 7 rejected attacks, and the v1 → v2 fleet upgrade keeping Pledge #1 readable. |
| `TESTNET-PROTOTYPE` | `cairn-rwa-token` uses **OpenZeppelin `stellar-contracts v0.9.0-rc.2`**, which is an **unaudited release candidate** (published Dec 30, 2026, targeting `soroban-sdk 30.0.0`). For testnet simplicity, it is paired with a lean OpenZeppelin-ABI `cairn-rwa-compliance` (`IdentityVerifier` + `Compliance`) contract instead of a 5-contract ONCHAINID stack; swapping to an issuer's full ONCHAINID stack is a single `set_identity_verifier` + `set_compliance` call. Everything runs on Stellar Testnet with free test funds. |
| `NOT-CLAIMED` | No mainnet deployment, no real customer funds, no Blend lending pool integration (Blend's official testnet deployment manifest only publishes v2.0, not v2.1, and pull-transfer collateral pools conflict with in-place partial freeze), and no existing users, partners, or revenue. Confidential settlement is only an interface stub and is not implemented. |

**From scratch:** Cairn was built 100% from scratch after Stellar Hacks: Full Orbit opened on Dec 14, 2026. No pre-hackathon code was reused, and there was no prior Instaward.

## Live Stellar Testnet proof (Protocol 30)

All IDs and hashes come from [`deployments/testnet.manifest.json`](deployments/testnet.manifest.json). Deployment used free Testnet Friendbot funds only, so nothing was spent.

### Contracts

| Contract | What it does | Contract ID | Deploy transaction |
|---|---|---|---|
| `cairn-rwa-token` | **OpenZeppelin `v0.9.0-rc.2` RWA (SEP-57)** token: native partial freeze, compliance & identity checks, AccessControl, Pausable | [`CDMMOY…MNS5`](https://stellar.expert/explorer/testnet/contract/CDMMOYQZMQDJNZUTGSN4QMARAUDCV6C4ZMCE5NGTIRKOQVVWNRPPMNS5) | [`d6a6a819…a150`](https://stellar.expert/explorer/testnet/tx/d6a6a819b842ac2e1c3da644e6293d79f7fc82178382732395ad14aaab9da150) |
| `cairn-rwa-compliance` | Lean OpenZeppelin-ABI `IdentityVerifier` + `Compliance` contract for KYC checks | [`CDHEQW…MRDT`](https://stellar.expert/explorer/testnet/contract/CDHEQWFG5QN3FWQWU3SGOG6PMFVUAZOK5SOCTLMIGAN7WCBBFN3IMRDT) | [`e8262a1b…fc36`](https://stellar.expert/explorer/testnet/tx/e8262a1b50eaccadefa90ab8d99ec248b3403510812dafb825a9c9578af7fc36) |
| `cairn-oracle-adapter` | **Reflector SEP-40** price feed adapter reading live Testnet USDC quotes from [`CCYOZJ…RN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) | [`CD5AI2…3KXN`](https://stellar.expert/explorer/testnet/contract/CD5AI2GYZY4J5OQXZ7T2ZFM6B22KNYT3TIVAD5WX4HAV6RPUXHKP3KXN) | [`e3e50255…8a2a`](https://stellar.expert/explorer/testnet/tx/e3e502551ae9035960e0755bbe8952558f23af3c248a2475f08011d93b7f8a2a) |
| `cairn-factory` | Creates vaults and upgrades the whole fleet in one call (CAP-85) | [`CDMEAJ…TIZ5`](https://stellar.expert/explorer/testnet/contract/CDMEAJYPVPZCSY6YU4POY55YZ4XEO5YPOPNXYJNNP7G6HTEULQTITIZ5) | [`b1845a5a…002b`](https://stellar.expert/explorer/testnet/tx/b1845a5a14cd06251853bba7583f57585476d93db8dc3268516040845573002b) |
| `cairn-account` (Vault A) | Treasury vault: roles, spending limits, delegated approvals (CAP-71), code pinning, upgraded v1 → v2 | [`CCQMMT…AAJB`](https://stellar.expert/explorer/testnet/contract/CCQMMTHD3GEN6IQMJENNK336JH22AEBLWVOYPNSILD7PWDE5PXZNAAJB) | [`d1a9086b…0f1c`](https://stellar.expert/explorer/testnet/tx/d1a9086b5741ca1b9d42d9f84947d91afc0a2f687561f3c87a8b138c25820f1c) |
| `cairn-account-v2` | Direct v2 vault reference deployment | [`CAYIAG…CWJS`](https://stellar.expert/explorer/testnet/contract/CAYIAG2VJMLYR6S4GKXOXLP3YNOYQR7A47NHRN3MB5F4DU25B43RCWJS) | [`a2079cf8…bc46`](https://stellar.expert/explorer/testnet/tx/a2079cf86379fa960c7fcc19514b413e7406b7f80b7be8808cd1994788cbbc46) |
| `cairn-lien-v1` | First version of the pledge contract (reference) | [`CAYZER…7DZL`](https://stellar.expert/explorer/testnet/contract/CAYZERFOPB4PQNDP35XLNV24AL22SURPJ45SENH6X5CALSLABR7K7DZL) | [`10d476fb…8cfa`](https://stellar.expert/explorer/testnet/tx/10d476fba26363bddb50a7f38d6990478ce869b5f91af8a4e806bdb406558cfa) |
| `cairn-lien` (v1 → v2) | Fleet pledge contract: upgraded from v1 to v2 in place; calls OZ `freeze_partial_tokens` & Reflector adapter | [`CCQ74Z…3SYH`](https://stellar.expert/explorer/testnet/contract/CCQ74Z7MH6IZHM2CCFRYKT6APCBZZHELMRVBYPTLR3RGN2T3SZY73SYH) | [`8a2da164…0cdb`](https://stellar.expert/explorer/testnet/tx/8a2da1649172f6fbc3828e7b6f823dbc41dc577bd4be17b7bf2a461b5e850cdb) |
| Vault B (`cairn-account`) | Second vault used to prove cross-vault replay is rejected | [`CDGBBM…7KSR`](https://stellar.expert/explorer/testnet/contract/CDGBBMS44MY7DVTVIEMJVRYNUVEYNXBBZ6M5FX3NKRE2FAIZLE3L7KSR) | [`8bf06a60…f21a`](https://stellar.expert/explorer/testnet/tx/8bf06a608a0d48e3a6077137f13fc4de0173608424c288fa1c5a150c99cbf21a) |

### Upgrade from v1 to v2

One `factory.upgrade_fleet` transaction upgraded Vault A and the pledge contract from v1 to v2. Pledge #1, created before the upgrade, stayed readable, and Pledge #2 was created afterwards on v2.

| Step | Transaction |
|---|---|
| Pledge #1 created on v1 (400,000 CRWA) | [`9430bf9b…08fe`](https://stellar.expert/explorer/testnet/tx/9430bf9b68f061645affeba0aefed92be42bdccc54894089031ff1a965d108fe) |
| **Fleet upgrade v1 → v2** (`upgrade_fleet`) | [`8988ab1d…025e`](https://stellar.expert/explorer/testnet/tx/8988ab1d6435dae1cc29854c38621f190de41da6a0004585be5bf6f2e735025e) |
| Pledge #2 created on v2 (100,000 CRWA) | [`26bf1d9b…26e4`](https://stellar.expert/explorer/testnet/tx/26bf1d9b9455071891c9ce89aa14e35c465b79fa33566ac137f05ade0d4626e4) |

### 7 attacks blocked on-chain

Each attack was sent live to Stellar Testnet and rejected by the contracts. On Stellar, a rejected contract call is recorded as a failed transaction, which is the expected result here.

| # | Attack | Result | Contract error | Ledger | Transaction |
|---|---|---|---|---|---|
| 1 | Reuse an approval on a different vault | Blocked | `cairn-account #4` | 6,539,724 | [`72481535…6690`](https://stellar.expert/explorer/testnet/tx/724815359cb246c87dce9a429128de791df97117f0834bde1ac551a596a06690) |
| 2 | Reuse an approval after the owner revoked it | Blocked | `cairn-account #5` | 6,539,725 | [`8d453735…09b8`](https://stellar.expert/explorer/testnet/tx/8d453735010951f13d97856e27dbeabd7e561b777b0cb173436ca6484d8109b8) |
| 3 | Spend past the approved limit | Blocked | `cairn-account #11` | 6,539,726 | [`36e61372…cc48`](https://stellar.expert/explorer/testnet/tx/36e6137236e89c9bc14999a3ac319bfee362d66839315ad2cee1193ced06cc48) |
| 4 | Move shares locked as collateral | Blocked | **OpenZeppelin RWA `#303`** | 6,539,740 | [`29829f6f…5936`](https://stellar.expert/explorer/testnet/tx/29829f6feec436f2462b405876ea1eab3217f218a27913f147914ad2dfd15936) |
| 5 | Liquidate to a buyer who is not KYC-approved | Blocked | `cairn-lien #7` | 6,539,741 | [`bd97c8a9…d4b7`](https://stellar.expert/explorer/testnet/tx/bd97c8a90e641a395b3e923fa604ce63e9f59f7e206ab57a82b76d6b0883d4b7) |
| 6 | Pledge using an outdated Reflector SEP-40 price | Blocked | `cairn-oracle-adapter #9` | 6,539,743 | [`0d70b8a6…ba9b`](https://stellar.expert/explorer/testnet/tx/0d70b8a635b4629cc3fb01097ee3c8677bd3a7e83423191f94300f165a6dba9b) |
| 7 | Use an old v1 approval after the v1 → v2 upgrade | Blocked | `cairn-account #15` | 6,539,746 | [`3b6dcdf0…fa45`](https://stellar.expert/explorer/testnet/tx/3b6dcdf0360751ff6af0abc8ae44d13cf7420a14987d67d419055e940d6cfa45) |

`pnpm verify:testnet` re-checks all of this against the live Testnet RPC. Older transactions that the RPC no longer keeps are read live from free Stellar Testnet Horizon.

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

You need Rust 1.91+ (with `wasm32v1-none`), Stellar CLI 30+, Node 22.12+ (Node 24 recommended for `pnpm test:api`), and pnpm 10. No API keys, no paid services, no wallet, and no real money are needed.

```bash
git clone https://github.com/henrysammarfo/cairn.git
cd cairn

# 1. Contracts: build WASMs and run all Rust tests
rustup target add wasm32v1-none
stellar contract build      # builds all 8 Protocol 30 WASMs (including OZ v0.9.0-rc.2 RWA & Reflector adapter)
cargo test --workspace      # 46/46 Rust tests

# 2. SDK, type checks, and static verifiers
pnpm install
pnpm typecheck
pnpm test                   # 17/17 SDK tests
pnpm test:api               # 8/8 Cloudflare D1 auth, SEP-0010 fallback, cross-device sync & isolation tests
pnpm verify                 # 23 static contract, TTL, muxed, pin, and WASM-hash checks

# 3. Re-check the recorded Testnet proofs (read-only, public RPC + Horizon fallback)
pnpm verify:testnet

# 4. Full live end-to-end run on Stellar Protocol 30 Testnet
pnpm e2e:live

# 5. Web app
pnpm build
pnpm --filter @cairn/web preview   # open http://127.0.0.1:4173
```

- Anti-clone policy: `henrysammarfo/cairn` stays **Private** until right before the **Fri Jan 1, 2027, 17:00 UTC (5:00 PM GMT)** extended submission deadline. Once flipped public for judging, the clone command above works for anyone.
- Zero `localStorage` or `sessionStorage` is used for auth, wallets, sessions, or app state; sessions use server-side HttpOnly cookies backed by Cloudflare D1.

## Original work and disclosures

- Built 100% from scratch after **Stellar Hacks: Full Orbit** opened on Dec 14, 2026, on `soroban-sdk 30.0.0`. No pre-hackathon code was reused, and there was no prior Instaward.
- **OpenZeppelin `stellar-contracts v0.9.0-rc.2` (unaudited release candidate):** `cairn-rwa-token` directly imports `stellar-tokens`, `stellar-access`, `stellar-contract-utils`, and `stellar-macros` from `OpenZeppelin/stellar-contracts` tag `v0.9.0-rc.2` (published Dec 30, 2026 for audit purposes). It is unaudited and for testnet demonstration only.
- **Reflector SEP-40 Oracle:** `cairn-oracle-adapter` queries Reflector's official Testnet CEX/DEX SEP-40 oracle (`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`) live on-chain for USDC/USD quotes.
- Open-source tools used as-is: Soroban SDK 30.0.0, Stellar CLI 30.x, `@stellar/stellar-sdk`, React 19, Vite, TypeScript, Cloudflare Pages + D1, and memory-only `@stellar-wallets-kit/core` + `@stellar-wallets-kit/modules` + `@stellar/varial-sdk`.
- Confidential settlement (ERC-7984) is only a Phase 2 interface stub (`contracts/interfaces/src/confidential_adapter.rs`). It is not implemented.
- The business model describes planned revenue. It does not claim users, partners, or revenue that exist today.

## License

MIT
