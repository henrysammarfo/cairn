# Grok Bot Handoff — Cairn & Standing Build Playbook

Last updated: **2026-12-24 (Africa/Accra, UTC+0)**  
Purpose: Zero-secret, self-contained handoff so any fresh Grok Bot account can clone `henrysammarfo/cairn` and pick up immediately without restarting or losing any rule.

> **Security:** This file intentionally contains **no** private keys, tokens, passwords, recovery codes, or personal contact details. Authenticate GitHub/SSH/Stellar keys separately on the new account.

---

## 0. Current State (Dec 24, 2026) - Pick Up Here

> Sections 1, 5, and 6 below are history from Day 1 and Day 2. Where they disagree with this section, this section wins.

- **Latest commit on `main` (Private repo `henrysammarfo/cairn`):** `1f31e24a889a9816688aaadee1d3b7dbf6571999` (Stage 7). Local clone `/workspace/cairn` matches `origin/main` (checked Dec 24, 2026, 08:28 GMT).
- **Live app:** https://cairn-c8q.pages.dev (Cloudflare Pages project `cairn`, production deployment `9bfe9c9b-9d2a-4462-8b59-1471d4384ff9`, bundle `assets/index-CMCduHFG.js`, D1 binding `cairn-db` intact). On Dec 24, 2026 at 08:28 GMT, `/`, `/app`, `/docs`, `/security`, `/privacy`, `/terms`, `/api/health`, and `/api/chain/status` all returned HTTP 200, and `/api/chain/status` reported Stellar Testnet on Protocol 30 at ledger 6,415,445.
- **Commit history after Day 2:** `d16de35` Day 3 README + fixes; `7bf08f1` live URL in README; `e793fe4` Day 4 D1 auth/RPC backend, 12-section landing, legal pages, Mintlify docs, live E2E; `a50369d` Day 5 pre-submission polish; `78c0e21` v3 multi-wallet auto-detection (Varial + Stellar Wallets Kit V3), slide-over drawers, SVG/Mermaid diagrams, 360-1920px responsiveness; `dfc092a` Stage 3A single Open app CTA; `87dafee` Stage 3C SEP-0010 sign-in fallback; `418fe97` Stage 4 cross-device D1 persistence, vault labels, CSV export, logout-all; `7910df3` Stage 5 mobile breadcrumb, on-chain vs off-chain labels, vault restore across devices; `13bc6d2` + `07ea876` Stage 6 full on-chain vault, team, payout, upgrade, and loan controls in `/app/vaults`; `1f31e24` Stage 7 Safari/iOS blank-screen hardening and lazy routes.
- **Checks recorded at Stage 6/7:** 50/50 Rust, 17/17 SDK, 8/8 API, 19 static checks, 4/4 live `pnpm e2e:live`, 10/10 live Testnet smoke transactions.
- **Decisions locked:** Logo Option A (Stacked Stones) and the v2 UI approved by Henry. Pollar is kept out of the build. The Dec 22 Testnet rent spike is not a design driver. Marketing navbar uses only **Open app**; `/app` is readable without a wallet, and actions without a wallet prompt connect.
- **DoraHacks Build card:** https://dorahacks.io/build/56185 (draft, not submitted for review). Submission packet with all copy, proof links, and checklist: `/workspace/cairn-submission-packet.md` (on the original box). Cover image: `/workspace/cairn-v3-qa/cairn-dorahacks-cover.png`.
- **Didit KYC:** required only for the prize payee after winning (within 14 days of notice); it does not block submission.
- **Only remaining steps (all need Henry's explicit approval):**
  1. Keep the repo Private until about 1 hour before the deadline.
  2. Flip `henrysammarfo/cairn` Private to Public right before submitting.
  3. Submit for Review on DoraHacks before **Tue Dec 29, 2026, 20:00 UTC** (target Mon Dec 28).
- **Friend blueprint (separate lane, delivered Dec 23, 23:40 GMT):** `/workspace/stellar-full-orbit-friend-blueprint.md`. Nothing pending.
- **Next hackathon after Cairn:** Henry has not chosen yet.

---

## 1. Day 1 State Snapshot (History)

- **Product:** **Cairn** (replaces working title `ClearVault`; zero collision verified).
- **Hackathon:** **Stellar Hacks: Full Orbit** (`$10,000` XLM; `$3,000 / $2,000 / $1,250 / $1,000 / $750` + `5×$400`).
  - **Rubric:** Working Product **30** (*tie-breaker*), Innovation **25**, Market Fit **25**, Code Quality **20**.
  - **Deadline:** **Tue Dec 29, 2026, 20:00 UTC** (target early submit **Mon Dec 28, 2026**).
- **GitHub Repo (Private):** `https://github.com/henrysammarfo/cairn`
  - **Default branch:** `main`
  - **Day 1 code commit:** `0edc0e03fdbfd42cc5a2aff948b7f0867ff733a1` (65 files)
  - **UI/UX v2 spec:** `docs/UI_UX_V2_SPEC.md`
  - **Business model & SCF roadmap:** `docs/BUSINESS_MODEL_AND_SCF_ROADMAP.md`
- **Local paths (on original box):**
  - Repo clone: `/workspace/cairn`
  - Bundle backup: `/workspace/cairn-bundles/cairn-day1-0edc0e0.bundle` (87,000 bytes, SHA-256 `c56b2b4c4c962fff16bf766de1cd83245ccffc57e8c14e4734c53eea57f266f7`)
  - Research archive: `/workspace/stellar-full-orbit/`, `/workspace/uiux-research/`, `/workspace/x-acc2/`, `/workspace/ng-winners/`
- **Day 1 Backend Status (GREEN locally, undeployed):**
  - Versions: `soroban-sdk 30.0.0`, `stellar-cli 30.0.1`, `stellar-xdr 30.0.0`, `@stellar/stellar-sdk 17.4.0`, `rustc 1.100.1`, `Node 22.24.0`, `pnpm 10.33.4`.
  - Checks passed: `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `stellar contract build`, `cargo test --workspace` (**50 passed, 0 failed**: `cairn-rwa-token` 11, `cairn-account` 19, `cairn-lien` 12, `cairn-lien-v1` 1, `cairn-factory` 7), `pnpm typecheck`, `pnpm test` (**12 `@cairn/sdk` tests**), `pnpm verify`.
  - `pnpm verify:testnet` intentionally exits `1` while undeployed.
  - Optimized Wasm sizes & SHA-256:
    - `cairn_rwa_token.wasm`: 9,580 B (`d94622056a2b29d6782bd7c178c560e40a0ebd680d60507a5d28334e2b9f02d2`)
    - `cairn_account.wasm`: 15,471 B (`ff37a9646de1b80c5caf92cba3e4bd4dc26a183a7143bf0ad9c14feeae94d99d`)
    - `cairn_account_v2.wasm`: 15,471 B (`6caa210662243f2bd087c3169fcea504c8b7518b87a135bb267fbbf81df53ad1`)
    - `cairn_lien_v1.wasm`: 9,598 B (`3921d58cc71d86e99034e58356d29470e5581fc00563c7f7d399854a07c89264`)
    - `cairn_lien.wasm`: 9,930 B (`d0f0faf640c66a04dcb246f040e546e12e5bc5ab9294ad10c8428970294a7042`)
    - `cairn_factory.wasm`: 5,765 B (`03f514ab8831bee3c074f07088bbdc9f078b0f0ecee345e84d833c7e6688d44b`)
- **Day 1 UI Status (ON HOLD):**
  - Bare 8-route wireframe exists in `apps/web`.
  - Earlier v1 preview PNGs were **rejected** as too dense, wordy, jargon-heavy, and wrong dark/light polarity (`#0B0F17` / `#FAFAFB` instead of `#000000` / `#FFFFFF`).
  - **Do NOT ship v1 UI.** Rebuild `apps/web` strictly from `docs/UI_UX_V2_SPEC.md`.
- **Hosting status:** Vercel paused until Jan 10, 2027. Use **Cloudflare Pages**, **Netlify**, or **GitHub Pages** (zero Vercel).
- **Daily routine on original bot:** `daily-hackathon-and-bounty-brief` (08:20 AM GMT, Africa/Accra, perpetual). Recreate on new account if switching permanently.
- **Note on X accounts:** Use only `@henrysammarfo_2` (`account 2`), `@tryopalasia` (`account 3`), and `@_henrysammarfo` (`account 4`). **Never** use `@mahama_jessica` (`default`).

---

## 2. Standing User Rules (Non-Negotiable)

1. **Zero out-of-pocket spend:** Never recommend hackathons/bounties requiring buying gear, staking, deposits, paying to test, mandatory paid hosting, or paid APIs.
2. **Conserve usage heavily:** Keep research targeted so capacity stays available to build, test, and submit.
3. **Global winners, 1st-place bar:** Study Grand Prize and 1st-place winners globally — never over-focus on Nigerian builders / SuperteamNG.
4. **Strictly current-year (2026) ecosystem:** Verify every API/SDK/CAP feature against official 2026 docs. Reject thin single-page "paste a wallet/contract ID and view numbers" utilities.
5. **Collision mindset + rival-edge absorption:** Inspect competing submissions' code/docs; if a rival has a clean, simple, reusable edge we lack, absorb and simplify it cleanly.
6. **Real business model & SCF roadmap:** Ground every flagship build in a genuine, honest revenue/adoption roadmap (no fake users, LOIs, or awards).
7. **Full Orbit README / demo video:** Judges are NOT watching ~1,000 demo videos — prioritize a skip-proof, plain, verifiable `README.md`, clean clone-and-run sandbox, and live Testnet proofs over heavy video effort.
8. **Respect repo privacy:** Keep `henrysammarfo/cairn` **Private** until final submission.
9. **Time zone:** `Africa/Accra` (UTC+0 / GMT).
10. **No localStorage for auth, wallets, sessions, or app state:** use secure server-side sessions (HttpOnly cookies); balances, settings, and progress must survive sign-out/sign-in and match across devices.
11. **100% live:** no mock, seeded, or simulated balances or transactions; every action, RPC read, API call, and E2E test runs live on-chain.
12. **Owner approval gate:** Henry personally reviews and approves the final logo and final UI before they lock. Logos and icons must be professional and never AI-looking.
13. **Responsiveness and wallets:** elite responsiveness at 360-390px phones, 768px tablets, laptops, and 80/100/125% zoom; smooth slide-over side drawer (never a vertical dropdown hamburger); multi-wallet auto-detection (Stellar Wallets Kit V3 + Varial, formerly Freighter).
14. **Full QA before done:** QA in a real browser as first-timer, average user, pro user, technical OG, and off-path tester, including wallet connect/sign/sign-out, and fix every bug. Landing pages need full crafted sections plus marketing, privacy, terms, and docs pages; core actions must be fully wired.
15. **Focus:** do not inflate minor side issues into priorities.
16. **Continuity:** keep rules, skills, and progress in this transferable handoff so another Grok Bot account can continue without Henry restating instructions.

---

## 3. Reusable Skills (Copy Straight Into Any New Grok Bot Account)

### Skill A: `World-Class UI/UX Design Bar`
*Description:* Use this before designing, previewing, writing, or reviewing any web app UI, landing page, dashboard, or screen so every surface matches grand-winner simplicity, contrast, and clarity.

1. **Research before designing (same rigor as backend docs).**
   - Review the user's saved UI/UX bookmarks, design tips, and tutorials first — never skip them.
   - Study **only Grand Prize and 1st-place hackathon winners** (plus top real-world product sites and inspiration galleries like Pinterest, Godly, or Motion Sites AI). Do not benchmark against runner-ups or generic hackathon templates.
   - When using a prompt-based inspiration site such as Motion Sites AI (`https://motionsites.ai`; free official skill at `https://github.com/Motionsites-AI/claude-skill`), follow its layout, spacing, motion, and typography structure closely while replacing the brand, copy, and product visuals cleanly.
2. **Theme polarity (non-negotiable).**
   - **Dark mode** uses a **pitch black (`#000000`)** canvas — not washed-out gray or slate.
   - **Light mode** uses a **pure crisp white (`#FFFFFF`)** canvas.
   - Keep surface layers subtle, borders razor-clean hairlines, and text high-contrast on both modes.
3. **Plain, simple, first-glance copy.**
   - Every main user-facing surface (landing page, nav, app screens, cards, buttons, empty/error states) uses short, simple, everyday words that a normal person understands at first glance.
   - Headlines: 3–8 words. Subheads: ≤20 words. CTAs: 1–3 words.
   - Move protocol jargon, spec IDs (`CAP-85`, `CAP-86`, `CAP-71`, `CAP-84`, `SEP-41`, `MuxedAddress`), hashes, raw contract addresses, and deep technical proofs into `/docs` or a collapsed `"Technical details"` disclosure.
4. **Feel & usability.**
   - Breathable, cohesive, cool, effortless, fun to use — generous whitespace, one clear focal point per viewport, one obvious primary action, and fast, tasteful motion respecting `prefers-reduced-motion`.
   - Zero sloppy hackathon-template chrome, zero overlapping pills or cramped tables, zero duplicated timestamps or dead controls.
5. **Visual verification before shipping.**
   - Screenshot every route at desktop (`1440×900`) and mobile (`375×812`) in both pitch-black dark and pure-white light modes, inspect every image, and fix the 2 weakest rubric points before showing the user.

### Skill B: `First-Place Hackathon Build`
*Description:* Use this when researching, scoping, auditing rivals, building, or documenting a hackathon project so every decision targets 1st-place / grand-prize quality with zero wasted usage.

1. Enforce zero-spend & conserve usage heavily during research. Study global Grand/1st-place winners.
2. Verify current-year ecosystem features strictly against official docs. Never pitch thin single-page address-viewer utilities.
3. Audit rival code/docs; absorb good simple reusable edges; respect from-scratch rules and disclose prior work honestly.
4. Max out every rubric category (especially working product tie-breaker). Include an honest business model & grant roadmap (no fake traction).
5. Apply `World-Class UI/UX Design Bar` on every surface.
6. Ship a plain, scannable, skip-proof `README.md` with verifiable links and a clean judge sandbox, plus keep this zero-secret `GROKBOT_HANDOFF.md` updated.

---

## 4. Key UI/UX v2 Findings (Summary — Full Spec in `docs/UI_UX_V2_SPEC.md`)

- **Why v1 was rejected:** 16-word hero headline (vs 3–8 words on winners), 12/18/22 jargon hits (Landing/Architecture/Upgrades), 461 words + ~8 competing blocks on Landing, slate `#0B0F17` dark mode / `#FAFAFB` light mode instead of `#000000` / `#FFFFFF`.
- **Grand/1st-place winners inspected:**
  - Nora Finance (Grand Champion, Colosseum World's Fair): `https://norafinance.xyz` (8-word hero)
  - Cards402 (1st, Stellar Hacks: Agents): `https://cards402.com` (5-word hero)
  - Alloy (1st, HackMeridian 2026 Scale): `https://alloy-stellar.vercel.app` (6-word hero)
  - Olio (1st, APAC Stellar Hackathon): `https://oliopay.xyz` (3-word hero, read from text)
- **Motion Sites AI:** `https://motionsites.ai` (Viktor Oddy); free official skill `https://github.com/Motionsites-AI/claude-skill` (spec-before-code + screenshot & fix 2 weakest points).
- **Henry's UI/UX bookmark:** `@UxDamini_` free motion skill (`https://uxdamini-skills.pages.dev`, timing rules pulled from `/assets/`). Outside bookmarks: liked `@VullnetAdemaj` list of 15 design sites; timeline had MotionSites GitHub + `asciiui.site`.
- **New Cairn v2 Hero:** **"Lock part of your treasury. Keep the rest moving."** / *"Pledge only the shares you choose. The rest stays free to use."* / CTA: **Open app**.

---

## 5. Day 2 Checklist (When Henry Gives the Go-Ahead)

1. Rebuild `apps/web` to match `docs/UI_UX_V2_SPEC.md` (pitch black `#000000` / crisp white `#FFFFFF`, plain minimal copy across all 8 routes, protocol terms moved strictly into `/docs` and collapsed `"Technical details"`, Motion timing + `prefers-reduced-motion`).
2. Run the UI/UX v2 quality gate (desktop + mobile screenshots in both themes, `rg` jargon check on user-facing components, `rgb(0,0,0)` / `rgb(255,255,255)` computed check, MotionSites rubric ≥8 avg / nothing <7).
3. Deploy all 4 contracts + v2/v1 variants to **Stellar Testnet** and populate `deployments/testnet.manifest.json`.
4. Run all 7 live attacks + CAP-85/86 v1→v2 fleet upgrade; capture 15+ verifiable `stellar.expert` links.
5. Pass `pnpm verify:testnet`.
6. Deploy frontend to **Cloudflare Pages** (zero Vercel).
7. Write skip-proof, no-video `README.md` with verifiable Testnet links and clone-and-run judge instructions.
8. Flip repo visibility only at final submission; submit DoraHacks BUIDL by **Mon Dec 28, 2026** (ahead of **Tue Dec 29, 2026, 20:00 UTC**).


---

## 6. Day 2 Completed Status (Dec 23, 2026)

- **Owner sign-off (`t36u`):** Approved **Option A (Stacked Stones)** geometric vector SVG logo and all 11 v2 UI screens, with pro geometric vector logos + single monoline SVG icon set (zero AI logos, zero emojis as UI icons) and owner approval gate before shipping UI changes.
- **Stellar Protocol 30 Testnet deployment (zero real money spent — Friendbot only):**
  - `rwaToken`: `CCNEQ4BQZWVYZWLT3M7UF4W3JKJKJFCSXXSKWVV634O3KU6AITL7LPOD`
  - `factory`: `CDLXONCRLVOWX7LMTO5EYMAUTQ3NPXXB5ODJPB4FCBBFUFKX6Q5TFGLQ`
  - `account` (Vault A, upgraded v1→v2 via CAP-85): `CCDMCIULKIZPFNHTOLA554GTU56ABUO2LQ75SXLJO3B6B52TYUHGFAE6`
  - `accountV2`: `CC22LZPWPOVWOQ3UURWMX2A2DGWQA2HTGTYILYBUK5X6H64EJSPCUIK7`
  - `lienV1`: `CAKMK4H4AD6KOQ3O5UN45TOVACZYWFQJG3MPOYLLSKCZXM7YWKSSXFVJ`
  - `lien` (upgraded v1→v2 via CAP-85/86): `CBEX3I5AY7S34WL2QZRAJDJYG7CRPPK4TA4QSNTFIK3CVPNR5PGKO5DF`
  - Live CAP-85/86 `upgrade_fleet` tx: `a23e32d9ed0b41a6d90467f84a51479189ea9caaac87fb0311ad01a6d9b05aa4`
  - All 7 adversarial attacks executed on-chain and verified `FAILED` with exact expected `ContractError` codes (#4, #5, #11, #4, #7, #9, #15). All hashes recorded in `deployments/testnet.manifest.json`.
  - `cargo test` (31/31), `pnpm test` (12/12), `pnpm verify` (19/19), and `pnpm verify:testnet` (live RPC) all pass.
- **`apps/web` v2 rebuild:**
  - Pitch-black `#000000` dark / crisp `#FFFFFF` light, Option A logo + `favicon.svg`, Lucide monoline SVGs, both polish fixes (open padlock on **Free to use**, `—` on unlocked `$0` pledge), wired to `deployments/testnet.manifest.json`, Cloudflare Pages–ready (`dist/` + `_redirects` + `wrangler.toml`, zero Vercel).
- **Remaining for final submission:**
  1. Deploy `apps/web/dist` to Cloudflare Pages (zero Vercel).
  2. Polish `README.md` with live Cloudflare Pages URL + verifiable Testnet explorer table.
  3. Flip repo public at submission and submit DoraHacks BUIDL ahead of Tue Dec 29, 2026 20:00 UTC.
