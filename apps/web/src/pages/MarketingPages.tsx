import React from "react";
import { Link } from "react-router-dom";
import { Icon } from "../components/Icons";
import { SiteFooter, SiteNav } from "../components/SiteChrome";
import { TESTNET_MANIFEST, contractUrl, shortHash, txUrl } from "../data/testnet";
import type { Theme } from "../lib/api";

function PageShell({
  theme,
  onToggleTheme,
  kicker,
  title,
  subtitle,
  children,
}: {
  theme: Theme;
  onToggleTheme: () => void;
  kicker: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="site-shell">
      <SiteNav theme={theme} onToggleTheme={onToggleTheme} />
      <main className="page-main">
        <div className="container">
          <div className="page-hero fade-in">
            <span className="section-kicker">{kicker}</span>
            <h1>{title}</h1>
            <p className="page-sub">{subtitle}</p>
          </div>
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

const CONTRACT_LABELS: Record<string, { name: string; role: string }> = {
  rwaToken: { name: "RWA Token (SEP-41)", role: "Partial-share freeze + KYC gate" },
  factory: { name: "Vault Factory (CAP-85)", role: "Fleet deployment + 1-tx upgrades" },
  account: { name: "Vault Account v1", role: "Delegated roles + epoch revocation" },
  accountV2: { name: "Vault Account v2", role: "Upgraded vault WASM target" },
  lienV1: { name: "Lien Contract v1", role: "Initial partial collateral lock" },
  lien: { name: "Lien Contract v2", role: "Upgraded collateral + oracle checks" },
};

export function ArchitecturePage({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const entries = Object.entries(TESTNET_MANIFEST.contracts);

  return (
    <PageShell
      theme={theme}
      onToggleTheme={onToggleTheme}
      kicker="Product & Architecture"
      title="Three clean layers from browser to Stellar Protocol 30."
      subtitle="Zero localStorage in the browser, strict per-account isolation in Cloudflare D1, and verified Soroban contracts on Stellar Testnet."
    >
      <section className="arch-layers">
        <div className="arch-layer-card">
          <div className="arch-layer-head">
            <span className="bento-icon"><Icon name="globe" size={18} /></span>
            <div>
              <span className="mono muted">Layer 01</span>
              <h3>Browser &amp; Same-Origin Cookie</h3>
            </div>
          </div>
          <p>
            Static React UI served on Cloudflare Pages. Sends only an <code>HttpOnly; Secure; SameSite=Lax</code> session
            cookie and a preference cookie for theme polarity. Zero <code>localStorage</code> or <code>sessionStorage</code>.
          </p>
        </div>

        <div className="arch-arrow"><Icon name="chevronDown" size={18} /></div>

        <div className="arch-layer-card">
          <div className="arch-layer-head">
            <span className="bento-icon"><Icon name="database" size={18} /></span>
            <div>
              <span className="mono muted">Layer 02</span>
              <h3>Cloudflare Pages Functions + D1</h3>
            </div>
          </div>
          <p>
            Same-origin <code>/api/*</code> routes verify CSRF Origin headers, hash incoming session tokens with SHA-256,
            and scope every SQL query strictly to <code>WHERE account_id = ?</code>. Stores only real Freighter wallet sessions
            and real submitted Testnet transaction hashes — zero mock balances.
          </p>
        </div>

        <div className="arch-arrow"><Icon name="chevronDown" size={18} /></div>

        <div className="arch-layer-card">
          <div className="arch-layer-head">
            <span className="bento-icon"><Icon name="layers" size={18} /></span>
            <div>
              <span className="mono muted">Layer 03</span>
              <h3>Stellar Protocol 30 Soroban Contracts</h3>
            </div>
          </div>
          <p>
            Six optimized Rust/WASM contracts enforcing partial-share freezes, O(1) epoch revocation,
            daily helper caps, KYC-gated liquidations, oracle freshness, and single-transaction CAP-85 fleet upgrades.
          </p>
        </div>
      </section>

      <section className="content-block">
        <h2>Live Testnet Contracts</h2>
        <p className="muted">
          Deployed on Stellar Testnet ({TESTNET_MANIFEST.deployedAt?.slice(0, 10)}) with zero real-money spend (Friendbot only).
        </p>

        <div className="table-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <th>Contract</th>
                <th>Role</th>
                <th>Contract ID</th>
                <th>WASM</th>
                <th>Explorer</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(([key, slot]) => {
                const meta = CONTRACT_LABELS[key] || { name: key, role: "Protocol contract" };
                return (
                  <tr key={key}>
                    <td><strong>{meta.name}</strong></td>
                    <td className="muted">{meta.role}</td>
                    <td className="mono tnum">{shortHash(slot.id, 8, 6)}</td>
                    <td className="mono tnum muted">{slot.wasmBytes ? `${slot.wasmBytes.toLocaleString()} B` : "—"}</td>
                    <td>
                      {slot.id && (
                        <a href={contractUrl(slot.id)} target="_blank" rel="noreferrer" className="link sm-link">
                          Inspect <Icon name="arrowUpRight" size={13} />
                        </a>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </PageShell>
  );
}

export function SecurityPage({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  return (
    <PageShell
      theme={theme}
      onToggleTheme={onToggleTheme}
      kicker="Security Architecture"
      title="Isolated sessions, zero localStorage, and 7/7 on-chain proofs."
      subtitle="Every security claim below is backed by automated unit tests and live Stellar Testnet transaction hashes."
    >
      <div className="sec-grid">
        <div className="sec-card">
          <span className="bento-icon"><Icon name="key" size={18} /></span>
          <h3>HttpOnly SHA-256 Sessions</h3>
          <p>
            Every sign-in generates 32 CSPRNG bytes. The browser receives an <code>HttpOnly; Secure; SameSite=Lax</code> cookie
            that JavaScript cannot read; Cloudflare D1 stores only <code>SHA-256(token)</code>.
          </p>
        </div>
        <div className="sec-card">
          <span className="bento-icon"><Icon name="shieldCheck" size={18} /></span>
          <h3>CSRF Origin Guard</h3>
          <p>
            All state-changing <code>/api/*</code> requests strictly validate the <code>Origin</code> header against same-origin
            allowlists and reject missing or cross-site origins with HTTP 403.
          </p>
        </div>
        <div className="sec-card">
          <span className="bento-icon"><Icon name="database" size={18} /></span>
          <h3>Strict D1 Account Isolation</h3>
          <p>
            <code>account_id</code> is never accepted from request bodies or query strings. Every D1 query — session lookup in{" "}
            <code>sessions</code>, account preferences in <code>accounts</code>, and your saved transaction log in{" "}
            <code>saved_txs</code> — binds the authenticated session&apos;s <code>account_id</code> via parameterized SQL.
            D1 holds no balances or pledges; those are always read live from Stellar Testnet.
          </p>
        </div>
        <div className="sec-card">
          <span className="bento-icon"><Icon name="wallet" size={18} /></span>
          <h3>SEP-0043 Ed25519 Wallet Auth</h3>
          <p>
            Optional Freighter sign-in uses a single-use 5-minute nonce consumed atomically in D1 after WebCrypto Ed25519
            signature verification — blocking nonce replay completely.
          </p>
        </div>
      </div>

      <section className="content-block">
        <h2>Zero Browser Storage Policy</h2>
        <div className="callout-box">
          <Icon name="checkCircle" size={18} className="accent-ic" />
          <div>
            <strong>Zero localStorage. Zero sessionStorage.</strong>
            <p>
              Auth tokens, balances, pledges, helpers, and wallet addresses are never written to browser storage. Even dark/light
              theme polarity uses a first-party cookie (<code>cairn_theme</code>) synced to your server account preference.
            </p>
          </div>
        </div>
      </section>

      <section className="content-block">
        <h2>7 / 7 Live Adversarial Proofs on Stellar Testnet</h2>
        <div className="table-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Attack scenario</th>
                <th>Result</th>
                <th>Error code</th>
                <th>Ledger</th>
                <th>Explorer</th>
              </tr>
            </thead>
            <tbody>
              {TESTNET_MANIFEST.attacks.map((a) => (
                <tr key={a.id}>
                  <td className="mono tnum">{a.id}</td>
                  <td className="mono">{a.name}</td>
                  <td><span className="pill accent">Blocked</span></td>
                  <td className="mono tnum">ContractError(#{a.contractErrorCode})</td>
                  <td className="mono tnum muted">{a.ledger}</td>
                  <td>
                    {a.tx && (
                      <a href={txUrl(a.tx)} target="_blank" rel="noreferrer" className="link sm-link">
                        {shortHash(a.tx, 6, 4)} <Icon name="arrowUpRight" size={13} />
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="content-block">
        <h2>Vulnerability Disclosure</h2>
        <p className="muted">
          If you discover a security issue in Cairn&apos;s contracts, SDK, or Pages Functions API, please report it privately
          using GitHub Security Advisories on{" "}
          <a href="https://github.com/henrysammarfo/cairn" target="_blank" rel="noreferrer" className="inline-link">
            github.com/henrysammarfo/cairn
          </a>
          . Please do not test against third-party accounts or public Mainnet funds.
        </p>
      </section>
    </PageShell>
  );
}

export function PricingPage({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  return (
    <PageShell
      theme={theme}
      onToggleTheme={onToggleTheme}
      kicker="Transparent Pricing"
      title="Free to test. Free to self-host. Honest about Mainnet."
      subtitle="No deposits, no credit cards, and no invented enterprise tiers. Cairn is open source today with a clear post-audit institutional roadmap."
    >
      <div className="pricing-grid">
        <div className="pricing-card">
          <span className="pill accent">Available now</span>
          <h3>Live Testnet App</h3>
          <div className="pricing-price tnum">$0</div>
          <p className="muted">Inspect live Protocol 30 contracts and deploy your own Vault on Stellar Testnet.</p>
          <ul className="step-bullets">
            <li><Icon name="check" size={15} className="accent-ic" /><span>Live Soroban Testnet RPC reads</span></li>
            <li><Icon name="check" size={15} className="accent-ic" /><span>10,000 test XLM via Friendbot</span></li>
            <li><Icon name="check" size={15} className="accent-ic" /><span>Freighter SEP-0043 HttpOnly auth</span></li>
            <li><Icon name="check" size={15} className="accent-ic" /><span>100% live on-chain execution</span></li>
          </ul>
          <Link to="/app" className="btn pri" style={{ width: "100%" }}>
            Open live Testnet app
          </Link>
        </div>

        <div className="pricing-card">
          <span className="pill">MIT License</span>
          <h3>Open-Source Self-Host</h3>
          <div className="pricing-price tnum">$0</div>
          <p className="muted">Clone the monorepo, deploy contracts and D1 on your own infrastructure.</p>
          <ul className="step-bullets">
            <li><Icon name="check" size={15} className="accent-ic" /><span>All 6 Soroban Protocol 30 contracts</span></li>
            <li><Icon name="check" size={15} className="accent-ic" /><span>TypeScript SDK &amp; live verifiers</span></li>
            <li><Icon name="check" size={15} className="accent-ic" /><span>Cloudflare Pages + D1 schema</span></li>
            <li><Icon name="check" size={15} className="accent-ic" /><span>Mintlify docs source included</span></li>
          </ul>
          <Link to="/docs/quickstart" className="btn sec" style={{ width: "100%" }}>
            Clone &amp; run locally
          </Link>
        </div>

        <div className="pricing-card">
          <span className="pill">Post-Audit Roadmap</span>
          <h3>Managed Institutional</h3>
          <div className="pricing-price">Custom / bps</div>
          <p className="muted">Planned for Stellar Mainnet after independent external security audit.</p>
          <ul className="step-bullets">
            <li><Icon name="check" size={15} className="accent-ic" /><span>Dedicated compliance &amp; KYC adapters</span></li>
            <li><Icon name="check" size={15} className="accent-ic" /><span>Managed oracle freshness monitoring</span></li>
            <li><Icon name="check" size={15} className="accent-ic" /><span>Fleet upgrade governance tooling</span></li>
            <li><Icon name="check" size={15} className="accent-ic" /><span>Transparent basis-point settlement fee</span></li>
          </ul>
          <Link to="/docs" className="btn sec" style={{ width: "100%" }}>
            Read the roadmap
          </Link>
        </div>
      </div>
    </PageShell>
  );
}

const CHANGELOG_ENTRIES = [
  {
    date: "Dec 23, 2026 · Day 4",
    tag: "Production Backend & Full Site",
    sha: "HEAD",
    items: [
      "Built same-origin Cloudflare Pages Functions + D1 backend (/api/*) with strict account_id isolation.",
      "Replaced browser localStorage completely with HttpOnly; Secure; SameSite=Lax SHA-256 session cookies and cairn_theme cookie.",
      "Added 100% live Stellar Testnet RPC reader, Friendbot faucet proxy, permissionless Vault v2 deployment via Freighter, and pnpm e2e:live runner.",
      "Upgraded landing page to 12 crafted sections with interactive treasury split slider, 3-step tabs, 7/7 live attack matrix, comparison table, roadmap, and FAQ.",
      "Shipped dedicated Architecture, Security, Pricing, Changelog, Privacy, and Terms pages plus Mintlify-grade documentation portal with ⌘K search.",
    ],
  },
  {
    date: "Dec 23, 2026 · Day 3",
    tag: "Cloudflare Pages Launch & Visual Polish",
    sha: "7bf08f1",
    items: [
      "Deployed live web application to Cloudflare Pages at cairn-c8q.pages.dev.",
      "Locked desktop hero to two clean lines, fixed light-mode sidebar label, and verified 375px mobile tables.",
      "Published skip-proof README with 24 verified Stellar Testnet explorer links.",
    ],
  },
  {
    date: "Dec 23, 2026 · Day 2",
    tag: "Stellar Protocol 30 Testnet Proofs",
    sha: "0a20561",
    items: [
      "Deployed all 6 optimized Soroban contracts plus Vault B on Stellar Testnet via Friendbot ($0 spent).",
      "Executed live v1-to-v2 CAP-85 fleet upgrade in one transaction preserving existing pledges.",
      "Verified all 7 adversarial attacks blocked on-chain with exact ContractError codes and ledger numbers.",
    ],
  },
  {
    date: "Dec 23, 2026 · Day 1",
    tag: "Core Rust Contracts & SDK Workspace",
    sha: "0edc0e0",
    items: [
      "Initialized Cargo + pnpm monorepo with RWA token, delegated account, lien, and factory contracts.",
      "Completed 50 Rust unit/integration tests and TypeScript SDK verifier suite.",
    ],
  },
];

export function ChangelogPage({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  return (
    <PageShell
      theme={theme}
      onToggleTheme={onToggleTheme}
      kicker="Release Log"
      title="Changelog"
      subtitle="Every milestone shipped on Cairn, in reverse chronological order."
    >
      <div className="changelog-list">
        {CHANGELOG_ENTRIES.map((entry) => (
          <article key={entry.date} className="changelog-item">
            <div className="changelog-meta">
              <span className="mono">{entry.date}</span>
              <span className="pill">{entry.tag}</span>
              <span className="mono muted">{entry.sha}</span>
            </div>
            <ul className="step-bullets">
              {entry.items.map((it) => (
                <li key={it}>
                  <Icon name="check" size={15} className="accent-ic" />
                  <span>{it}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </PageShell>
  );
}

export function PrivacyPage({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  return (
    <PageShell
      theme={theme}
      onToggleTheme={onToggleTheme}
      kicker="Legal"
      title="Privacy Policy"
      subtitle="Effective December 23, 2026. Plain-English summary of the minimal data Cairn stores to run your session."
    >
      <div className="legal-prose">
        <section>
          <h2>1. What we store</h2>
          <p>
            Cairn is designed to collect the absolute minimum needed to keep your Testnet wallet session
            isolated and working reliably:
          </p>
          <ul>
            <li>
              <strong>Session cookie (<code>cairn_session</code>):</strong> An opaque 32-byte random token sent as an{" "}
              <code>HttpOnly; Secure; SameSite=Lax</code> cookie. Our Cloudflare D1 database stores only the SHA-256 hash
              of that token, expiry timestamp, and basic User-Agent string.
            </li>
            <li>
              <strong>Theme cookie (<code>cairn_theme</code>):</strong> Stores only <code>dark</code> or <code>light</code>{" "}
              so the page renders without flashing on reload.
            </li>
            <li>
              <strong>Wallet &amp; transaction metadata:</strong> Only when you connect Freighter: your public Stellar Testnet <code>G...</code> address, theme preference, and real on-chain transaction hashes you submit through Cairn.
            </li>
          </ul>
        </section>

        <section>
          <h2>2. What we never do</h2>
          <ul>
            <li>We do not store auth tokens, wallet addresses, balances, or personal data in browser <code>localStorage</code> or <code>sessionStorage</code>.</li>
            <li>We do not run third-party ad trackers, behavioral analytics pixels, or cross-site cookies.</li>
            <li>We never ask for or see your Stellar secret key or recovery phrase.</li>
          </ul>
        </section>

        <section>
          <h2>3. Data isolation &amp; deletion</h2>
          <p>
            Every account row in Cloudflare D1 is isolated by a unique <code>account_id</code>. Clicking{" "}
            <strong>Sign out</strong> deletes your session row from D1 and clears the <code>cairn_session</code> cookie
            immediately. Expired sessions are invalidated automatically after 7 days. Disconnecting Freighter only stops
            sharing your wallet with the browser; it does not change anything on-chain.
          </p>
        </section>

        <section>
          <h2>4. Public blockchain data</h2>
          <p>
            Transactions you sign with Freighter, and the Stellar Testnet proofs linked on <code>stellar.expert</code>, are
            public ledger records on the Stellar Testnet network. They are permanent and cannot be edited or deleted by
            Cairn or by signing out.
          </p>
        </section>
      </div>
    </PageShell>
  );
}

export function TermsPage({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  return (
    <PageShell
      theme={theme}
      onToggleTheme={onToggleTheme}
      kicker="Legal"
      title="Terms of Use"
      subtitle="Effective December 23, 2026. Clear terms for using the Cairn live Stellar Testnet app and open-source software."
    >
      <div className="legal-prose">
        <section>
          <h2>1. Stellar Testnet — zero cash value</h2>
          <p>
            Cairn operates on Stellar Protocol 30 Testnet using Friendbot test XLM and Testnet RWA tokens. Testnet assets have zero real-world monetary value and require zero real-money deposits.
          </p>
        </section>

        <section>
          <h2>2. Non-custodial &amp; no financial advice</h2>
          <p>
            Cairn does not take custody of real funds, does not provide investment, legal, or tax advice, and does not
            guarantee lending terms. Optional Freighter sign-in only verifies ownership of a public Stellar Testnet address
            via an off-chain message signature.
          </p>
        </section>

        <section>
          <h2>3. Acceptable use</h2>
          <p>
            Do not attempt to disrupt the Cloudflare Pages service, bypass CSRF protections, or abuse automated endpoints.
            Security research should be reported responsibly via GitHub Security Advisories.
          </p>
        </section>

        <section>
          <h2>4. Open-source license &amp; warranty disclaimer</h2>
          <p>
            Cairn&apos;s source code is provided under the MIT License, &ldquo;as is&rdquo; without warranty of any kind.
            Smart contracts currently run on Stellar Testnet and have not yet completed an external Mainnet audit.
          </p>
        </section>
      </div>
    </PageShell>
  );
}
