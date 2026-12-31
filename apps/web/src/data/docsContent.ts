import { TESTNET_MANIFEST, contractUrl, shortHash, txUrl } from "./testnet";

export type DocTabId = "guides" | "architecture" | "security" | "reference";

export type DocBlock =
  | { type: "p"; text: string }
  | { type: "h2"; id: string; text: string }
  | { type: "callout"; variant: "info" | "tip" | "warning"; title: string; body: string }
  | { type: "steps"; items: { title: string; body: string; code?: string }[] }
  | { type: "cards"; items: { title: string; description: string; to: string }[] }
  | { type: "code"; lang: string; title?: string; code: string }
  | { type: "table"; headers: string[]; rows: { cells: string[]; link?: { label: string; href: string } }[] }
  | { type: "healthWidget" };

export interface DocPage {
  slug: string;
  tab: DocTabId;
  group: string;
  title: string;
  description: string;
  blocks: DocBlock[];
}

export const DOC_TABS: { id: DocTabId; label: string; defaultSlug: string }[] = [
  { id: "guides", label: "Guides", defaultSlug: "index" },
  { id: "architecture", label: "Architecture", defaultSlug: "concepts/partial-liens" },
  { id: "security", label: "Security", defaultSlug: "security/sessions-and-isolation" },
  { id: "reference", label: "API & Reference", defaultSlug: "reference/api" },
];

const contractRows = Object.entries(TESTNET_MANIFEST.contracts).map(([name, slot]) => ({
  cells: [
    name,
    shortHash(slot.id, 8, 6),
    slot.wasmBytes ? `${slot.wasmBytes.toLocaleString()} B` : "—",
    shortHash(slot.wasmHash, 6, 4),
  ],
  link: slot.id ? { label: "Explorer", href: contractUrl(slot.id) } : undefined,
}));

const attackRows = TESTNET_MANIFEST.attacks.map((a) => ({
  cells: [`#${a.id}`, a.name, `ContractError(#${a.contractErrorCode})`, String(a.ledger ?? "—")],
  link: a.tx ? { label: shortHash(a.tx, 6, 4), href: txUrl(a.tx) } : undefined,
}));

export const DOC_PAGES: DocPage[] = [
  {
    slug: "index",
    tab: "guides",
    group: "Get Started",
    title: "Introduction",
    description: "Partial-share treasury locking, scoped helpers, and CAP-85 fleet upgrades on Stellar Protocol 30.",
    blocks: [
      {
        type: "p",
        text: "Cairn lets a team lock only the exact slice of its Stellar treasury needed to back a loan—so the rest stays free for payroll and bills. These docs cover both the everyday workflow and the full Stellar Protocol 30 smart-contract specification.",
      },
      {
        type: "callout",
        variant: "info",
        title: "Try Cairn immediately with $0 deposit",
        body: "Open /app to read live Stellar Protocol 30 Testnet contracts immediately with zero login wall. Connect Varial (formerly Freighter), xBull, Albedo, or any compatible Stellar wallet via our memory-only Stellar Wallets Kit V3 modal and click Get 10,000 test XLM to deploy your own live Vault v2 on-chain.",
      },
      { type: "h2", id: "what-cairn-solves", text: "What Cairn solves" },
      {
        type: "p",
        text: "Institutional treasury teams holding yield-bearing RWA tokens usually face an all-or-nothing choice: lock an entire wallet into a lending vault or keep assets idle. Cairn introduces per-tranche partial freezes directly inside a SEP-41 RWA token so only the pledged amount is frozen while the remaining balance stays free for daily operations.",
      },
      {
        type: "cards",
        items: [
          {
            title: "2-Minute Quickstart",
            description: "Inspect live Testnet state or run pnpm e2e:live end-to-end against soroban-testnet.stellar.org.",
            to: "/docs/quickstart",
          },
          {
            title: "Sessions & Isolation",
            description: "How Cairn eliminates localStorage using HttpOnly SHA-256 cookies and CSRF checks.",
            to: "/docs/security/sessions-and-isolation",
          },
          {
            title: "Live Attack Proofs",
            description: "Inspect all 7 adversarial transactions blocked on Stellar Protocol 30 Testnet.",
            to: "/docs/security/attack-proofs",
          },
          {
            title: "Same-Origin API Reference",
            description: "Full endpoint table, cookie rules, and live /api/health verifier.",
            to: "/docs/reference/api",
          },
        ],
      },
      { type: "h2", id: "architecture-at-a-glance", text: "Architecture at a glance" },
      {
        type: "table",
        headers: ["Layer", "Technology", "Responsibility"],
        rows: [
          { cells: ["Web UI", "React 19 + Vite (Cloudflare Pages)", "Pitch-black #000000 / pure-white #FFFFFF UI, zero localStorage"] },
          { cells: ["Session & Auth API", "Cloudflare Pages Functions + D1", "HttpOnly SHA-256 sessions, CSRF guard, strict WHERE account_id = ?"] },
          { cells: ["Protocol Contracts", "6 Soroban Rust/WASM Contracts", "Partial-share freeze, O(1) epochs, KYC liquidation, CAP-85 upgrades"] },
        ],
      },
    ],
  },
  {
    slug: "quickstart",
    tab: "guides",
    group: "Get Started",
    title: "Quickstart",
    description: "Inspect live Stellar Protocol 30 Testnet contracts immediately or run pnpm e2e:live locally in 2 minutes.",
    blocks: [
      {
        type: "p",
        text: "You can inspect live Stellar Testnet vaults right in your browser with no sign-up, or connect any Stellar wallet to claim free test XLM and deploy your own vault in under two minutes.",
      },
      {
        type: "steps",
        items: [
          {
            title: "Inspect live Testnet state or connect any Stellar wallet",
            body: "Click Open app to read live Vault A, Vault B, Lien #1 & #2, and Factory state directly from soroban-testnet.stellar.org. Click Connect wallet to auto-detect Varial (formerly Freighter), xBull, Albedo, Rabet, LOBSTR, and more, then claim 10,000 test XLM to deploy your own live Vault.",
          },
          {
            title: "Clone and install dependencies",
            body: "Requires Node 22+ (Node 24 recommended for built-in SQLite API tests) and pnpm 10.",
            code: "git clone https://github.com/henrysammarfo/cairn.git\ncd cairn\npnpm install",
          },
          {
            title: "Run all verification suites",
            body: "Runs the 50 Rust contract tests, TypeScript SDK unit tests, Cloudflare D1 API isolation tests, and live Stellar Testnet RPC verifier.",
            code: "cargo test --workspace\npnpm test\npnpm test:api\npnpm verify\npnpm verify:testnet\npnpm e2e:live",
          },
        ],
      },
      {
        type: "callout",
        variant: "tip",
        title: "Verify the live backend right here",
        body: "Use the button below to call GET /api/health on the same origin.",
      },
      { type: "healthWidget" },
    ],
  },
  {
    slug: "guides/local-sandbox",
    tab: "guides",
    group: "Deployment",
    title: "Local Development Setup",
    description: "Run the web frontend alongside Cloudflare Pages Functions and a local D1 database.",
    blocks: [
      { type: "h2", id: "prerequisites", text: "Prerequisites" },
      {
        type: "p",
        text: "Because Cairn uses real same-origin /api/* routes instead of fake browser localStorage, running the interactive app locally requires Wrangler Pages Dev (or running the unit test suite against Node 24's built-in SQLite D1 shim).",
      },
      { type: "h2", id: "run-with-wrangler", text: "Run with Wrangler Pages Dev" },
      {
        type: "code",
        lang: "bash",
        title: "Build & start local Pages + D1",
        code: "pnpm --filter @cairn/web build\nnpx wrangler d1 execute cairn-db --local --file=db/schema.sql\nnpx wrangler pages dev apps/web/dist --d1 DB=cairn-db",
      },
      { type: "h2", id: "run-api-tests", text: "Run zero-setup API tests" },
      {
        type: "code",
        lang: "bash",
        title: "In-memory SQLite D1 isolation suite",
        code: "node --test tests/api.test.ts",
      },
    ],
  },
  {
    slug: "guides/deploy-cloudflare",
    tab: "guides",
    group: "Deployment",
    title: "Deploy on Cloudflare Pages + D1",
    description: "Provision D1, apply db/schema.sql, bind DB, and deploy Cairn with zero Vercel dependency.",
    blocks: [
      {
        type: "steps",
        items: [
          {
            title: "Create the D1 database",
            body: "Create a Cloudflare D1 database named cairn-db in your Cloudflare account.",
            code: "npx wrangler d1 create cairn-db",
          },
          {
            title: "Apply the schema",
            body: "Run db/schema.sql to create accounts, sessions, auth_challenges, pledges, helpers, and activities with indexes.",
            code: "npx wrangler d1 execute cairn-db --remote --file=db/schema.sql",
          },
          {
            title: "Bind DB and deploy",
            body: "Bind the D1 database as DB on your Cloudflare Pages project and deploy apps/web/dist together with apps/web/functions.",
            code: "pnpm --filter @cairn/web build\nnpx wrangler pages deploy apps/web/dist --project-name cairn",
          },
        ],
      },
    ],
  },
  {
    slug: "concepts/partial-liens",
    tab: "architecture",
    group: "Core Concepts",
    title: "Partial-Share Liens",
    description: "How Cairn locks only the pledged portion of a SEP-41 RWA token balance.",
    blocks: [
      { type: "h2", id: "how-freezes-work", text: "How partial freezes work" },
      {
        type: "p",
        text: "Instead of sweeping an entire treasury balance into an escrow contract, Cairn's SEP-41 RWA token tracks a per-account frozen_balance alongside total_balance. Only the Lien contract authorized by the Vault can increase or release frozen_balance.",
      },
      {
        type: "code",
        lang: "rust",
        title: "Core unfrozen balance invariant",
        code: "// OpenZeppelin stellar-tokens v0.9.0-rc.2 RWA (SEP-57) native partial freeze:\nlet free = RWA::get_free_tokens(e, from);\nif amount > free {\n    panic_with_error!(e, RWAError::InsufficientFreeTokens); // #303\n}",
      },
      {
        type: "callout",
        variant: "info",
        title: "Verified on Stellar Testnet",
        body: "Attempting to transfer locked shares failed on-chain at ledger 6404977 with ContractError(#4).",
      },
    ],
  },
  {
    slug: "concepts/delegates-and-epochs",
    tab: "architecture",
    group: "Core Concepts",
    title: "Delegates & O(1) Epochs",
    description: "Scoped daily spending caps for teammates and bots with instant single-write revocation.",
    blocks: [
      { type: "h2", id: "scoped-helpers", text: "Scoped helper roles" },
      {
        type: "p",
        text: "Vault accounts separate master ownership from day-to-day operators. Each delegate (Person or Bot) has an explicit daily cap and allowed action scope, and can never touch frozen collateral.",
      },
      { type: "h2", id: "o1-revocation", text: "Instant O(1) epoch revocation" },
      {
        type: "p",
        text: "Every delegate authorization embeds the vault's current epoch counter. Calling bump_epoch() increments that single u64, instantly invalidating all prior approvals without iterating over a list of delegates.",
      },
      {
        type: "code",
        lang: "rust",
        title: "Epoch check on delegate execution",
        code: "if role.epoch != vault_epoch {\n    return Err(ContractError::EpochRevoked); // #5\n}\nif spent_today + amount > role.daily_cap {\n    return Err(ContractError::CapExceeded); // #11\n}",
      },
    ],
  },
  {
    slug: "concepts/fleet-upgrades",
    tab: "architecture",
    group: "Core Concepts",
    title: "CAP-85 Fleet Upgrades",
    description: "Upgrade Vault and Lien contracts atomically in one transaction without losing active pledges.",
    blocks: [
      { type: "h2", id: "atomic-upgrade", text: "Single-transaction fleet upgrades" },
      {
        type: "p",
        text: "Cairn's Factory contract coordinates upgrading both Vault and Lien WASM hashes together so contract interfaces never drift out of sync. Existing pledges written under v1 remain readable under v2 with zero manual migration.",
      },
      {
        type: "table",
        headers: ["Milestone", "Transaction / Contract", "Status"],
        rows: [
          {
            cells: ["Live v1 → v2 Fleet Upgrade", shortHash(TESTNET_MANIFEST.lifecycleTxs?.upgradeFleet, 8, 6), "Succeeded on Testnet"],
            link: TESTNET_MANIFEST.lifecycleTxs?.upgradeFleet
              ? { label: "Explorer", href: txUrl(TESTNET_MANIFEST.lifecycleTxs.upgradeFleet) }
              : undefined,
          },
          {
            cells: ["Post-upgrade Pledge #2", shortHash(TESTNET_MANIFEST.lifecycleTxs?.pledgeV2, 8, 6), "Succeeded on v2"],
            link: TESTNET_MANIFEST.lifecycleTxs?.pledgeV2
              ? { label: "Explorer", href: txUrl(TESTNET_MANIFEST.lifecycleTxs.pledgeV2) }
              : undefined,
          },
        ],
      },
    ],
  },
  {
    slug: "security/sessions-and-isolation",
    tab: "security",
    group: "Web & On-Chain Security",
    title: "Sessions & Account Isolation",
    description: "Zero localStorage, HttpOnly SHA-256 session cookies, CSRF Origin guards, and strict D1 row isolation.",
    blocks: [
      {
        type: "callout",
        variant: "info",
        title: "Zero localStorage policy",
        body: "Cairn does not call localStorage or sessionStorage anywhere in apps/web. Session state lives exclusively in Cloudflare D1 and HttpOnly cookies.",
      },
      { type: "h2", id: "cookie-attributes", text: "Cookie & hashing model" },
      {
        type: "code",
        lang: "http",
        title: "Session cookie header set by /api/auth/verify",
        code: "Set-Cookie: cairn_session=<64-hex-csprng>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800",
      },
      {
        type: "p",
        text: "Only SHA-256(token) is stored in sessions.id_hash. Even if database rows were inspected, raw session tokens cannot be recovered. Signing out deletes the hashed row immediately and sets Max-Age=0.",
      },
      { type: "h2", id: "account-isolation", text: "Strict per-account D1 isolation" },
      {
        type: "p",
        text: "Every authenticated endpoint resolves account_id strictly from the hashed cairn_session cookie — never from request JSON or URL parameters. Every SELECT, UPDATE, and DELETE on pledges, helpers, and activities binds WHERE account_id = ?.",
      },
      { type: "h2", id: "csrf-and-headers", text: "CSRF Origin guard & response headers" },
      {
        type: "p",
        text: "All non-GET/HEAD requests verify that the Origin header matches the same origin (or localhost during local dev). Every /api/* response returns X-Content-Type-Options: nosniff, X-Frame-Options: DENY, Referrer-Policy: strict-origin-when-cross-origin, and Cache-Control: no-store.",
      },
    ],
  },
  {
    slug: "security/threat-model",
    tab: "security",
    group: "Web & On-Chain Security",
    title: "Threat Model",
    description: "Every web session and smart-contract threat boundary and how Cairn defends it.",
    blocks: [
      {
        type: "table",
        headers: ["Attack class", "Layer", "Defense"],
        rows: [
          { cells: ["XSS token exfiltration", "Web", "HttpOnly; Secure; SameSite=Lax cookie + zero localStorage"] },
          { cells: ["Cross-site request forgery", "API", "Strict Origin validation on all non-GET/HEAD /api/* calls"] },
          { cells: ["Cross-account IDOR", "D1", "Parameterized WHERE id = ? AND account_id = ? on every query"] },
          { cells: ["Wallet signature replay", "Auth", "Atomic single-use 5-minute nonce consumed via UPDATE ... WHERE used_at IS NULL"] },
          { cells: ["Frozen share theft", "Soroban", "SEP-41 unfrozen balance invariant (ContractError #4)"] },
          { cells: ["Stale oracle / non-KYC liquidation", "Soroban", "Oracle freshness check (#9) + KYC allowlist check (#7)"] },
        ],
      },
    ],
  },
  {
    slug: "security/attack-proofs",
    tab: "security",
    group: "Web & On-Chain Security",
    title: "Live Testnet Attack Proofs",
    description: "All 7 adversarial attacks executed and rejected on Stellar Protocol 30 Testnet.",
    blocks: [
      {
        type: "p",
        text: "Every row below links directly to the real Stellar Testnet transaction on stellar.expert confirming the contract rejected the attack with the expected error code.",
      },
      {
        type: "table",
        headers: ["#", "Attack", "Contract Error", "Ledger", "Transaction"],
        rows: attackRows,
      },
    ],
  },
  {
    slug: "reference/api",
    tab: "reference",
    group: "Reference",
    title: "Same-Origin API Reference",
    description: "Complete specification of Cairn's Cloudflare Pages Functions /api/* endpoints.",
    blocks: [
      { type: "h2", id: "live-health", text: "Live health check" },
      { type: "healthWidget" },
      { type: "h2", id: "endpoints", text: "Endpoints" },
      {
        type: "table",
        headers: ["Method", "Endpoint", "Auth", "Purpose"],
        rows: [
          { cells: ["GET", "/api/health", "Public", "Returns { ok: true, mode: 'd1', protocol: 30 }"] },
          { cells: ["GET", "/api/auth/me", "Cookie", "Checks active cairn_session cookie"] },
          { cells: ["GET", "/api/chain/status", "Public", "Live getLatestLedger health check against soroban-testnet.stellar.org"] },
          { cells: ["POST", "/api/auth/challenge", "Public", "Generates single-use 5-min nonce for Stellar G... wallet"] },
          { cells: ["POST", "/api/auth/verify", "Public", "Verifies SEP-0043 Ed25519 signature + issues session cookie"] },
          { cells: ["POST", "/api/auth/logout", "Cookie", "Deletes hashed session row + clears cookie"] },
          { cells: ["POST", "/api/faucet", "Public/Auth", "Validates G... StrKey and proxies Stellar Testnet Friendbot (10,000 test XLM)"] },
          { cells: ["GET", "/api/txs", "Required", "Lists real submitted Stellar Testnet tx hashes owned by the session account"] },
          { cells: ["POST", "/api/txs", "Required", "Records a real 64-hex submitted Stellar Testnet tx hash in D1"] },
          { cells: ["PATCH", "/api/preferences", "Required", "Persists dark/light theme in D1 + cairn_theme cookie"] },
        ],
      },
    ],
  },
  {
    slug: "reference/contracts",
    tab: "reference",
    group: "Reference",
    title: "Contract Reference",
    description: "Deployed Stellar Protocol 30 Testnet contract IDs, WASM sizes, and hashes.",
    blocks: [
      {
        type: "table",
        headers: ["Contract", "Contract ID", "WASM Size", "SHA-256", "Explorer"],
        rows: contractRows,
      },
    ],
  },
  {
    slug: "reference/errors",
    tab: "reference",
    group: "Reference",
    title: "Contract Error Codes",
    description: "Exact Soroban ContractError codes enforced by Cairn smart contracts.",
    blocks: [
      {
        type: "table",
        headers: ["Code", "Symbol", "Trigger condition"],
        rows: [
          { cells: ["#4 / #303", "UnknownDelegate (#4) / OZ RWA InsufficientFreeTokens (#303)", "Cross-account replay (#4) or moving frozen OZ SEP-57 collateral (#303)"] },
          { cells: ["#5", "EpochRevoked", "Delegate call signed under an invalidated epoch"] },
          { cells: ["#7", "LiquidatorNotVerified", "Liquidation attempt from a non-KYC address"] },
          { cells: ["#9", "OraclePriceStale", "Price feed timestamp outside freshness window"] },
          { cells: ["#11", "CapExceeded", "Helper transfer exceeds daily spending cap"] },
          { cells: ["#15", "WasmHashMismatch", "Call targets stale WASM hash after fleet upgrade"] },
        ],
      },
    ],
  },
];

export function findDocPage(slug: string): DocPage {
  const clean = slug.replace(/^\/+|\/+$/g, "") || "index";
  return DOC_PAGES.find((p) => p.slug === clean) ?? DOC_PAGES[0]!;
}
