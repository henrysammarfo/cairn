import React from "react";
import { Link } from "react-router-dom";
import { SiteFooter, SiteNav } from "../components/SiteChrome";
import { Icon } from "../components/Icons";
import { ArchitectureDiagram } from "../components/ArchitectureDiagram";
import { TESTNET_MANIFEST, contractUrl, shortHash, txUrl } from "../data/testnet";
import type { Theme } from "../lib/api";

function PageWrap({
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
    <div className="page-shell">
      <SiteNav theme={theme} onToggleTheme={onToggleTheme} />
      <main className="marketing-main">
        <div className="container">
          <div className="page-header">
            <span className="section-kicker">{kicker}</span>
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

export function ArchitecturePage({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const contracts = Object.entries(TESTNET_MANIFEST.contracts || {});

  return (
    <PageWrap
      theme={theme}
      onToggleTheme={onToggleTheme}
      kicker="How it works"
      title="Simple on the surface. Strict on-chain."
      subtitle="Cairn separates locked loan collateral from your working balance so teams can borrow, pay vendors, and update vaults without moving funds."
    >
      <ArchitectureDiagram
        variant="system"
        mode="plain"
        caption="Every balance and safety rule lives directly on Stellar Testnet. Need full contract specifications? Open the developer docs."
      />

      <div className="editorial-grid-3" style={{ marginTop: 32 }}>
        <div className="editorial-card">
          <h3>1. Two-layer lock protection</h3>
          <p>
            When you pledge part of your treasury for a loan, both your vault and the underlying
            asset enforce the locked amount. Overspending is impossible, while the free share moves
            normally.
          </p>
        </div>
        <div className="editorial-card">
          <h3>2. Scoped team helpers</h3>
          <p>
            Assign finance teammates or automation scripts clear per-payment and daily caps. If a
            key is lost or a role changes, one click resets all helper access at once.
          </p>
        </div>
        <div className="editorial-card">
          <h3>3. Safe fleet updates</h3>
          <p>
            Organizations can update all standard vaults together without migrating balances, while
            high-security vaults can pin to a fixed version until manually upgraded.
          </p>
        </div>
      </div>

      <details className="tech-details" style={{ marginTop: 32 }}>
        <summary>
          <span>Technical details: live Stellar Testnet contracts ({contracts.length})</span>
          <Icon name="chevronDown" size={16} />
        </summary>
        <div className="table-scroll" style={{ marginTop: 16 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Contract</th>
                <th>Address</th>
                <th>Size</th>
                <th>Explorer</th>
              </tr>
            </thead>
            <tbody>
              {contracts.map(([name, slot]) => (
                <tr key={name}>
                  <td className="mono">{name}</td>
                  <td className="mono">{shortHash(slot.id, 8, 8)}</td>
                  <td className="tabular">{slot.wasmBytes ? `${slot.wasmBytes.toLocaleString()} B` : "—"}</td>
                  <td>
                    {slot.id ? (
                      <a href={contractUrl(slot.id)} target="_blank" rel="noreferrer" className="link-inline">
                        View <Icon name="arrowUpRight" size={13} />
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <div className="inline-cta-row">
        <Link to="/app" className="btn pri">
          Open app
          <Icon name="arrowRight" size={15} />
        </Link>
        <Link to="/docs" className="btn ghost">
          Read developer docs
        </Link>
      </div>
    </PageWrap>
  );
}

const SECURITY_ATTACK_LABELS: Record<number, string> = {
  1: "Cross-vault replay",
  2: "Old team key after reset",
  3: "Exceeds spending cap",
  4: "Frozen share transfer",
  5: "Unverified buyer liquidation",
  6: "Outdated price feed",
  7: "Old contract version",
};

export function SecurityPage({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const attacks = TESTNET_MANIFEST.attacks || [];

  return (
    <PageWrap
      theme={theme}
      onToggleTheme={onToggleTheme}
      kicker="Security"
      title="Proven by live on-chain tests, not promises."
      subtitle="Every rule in Cairn is enforced directly by smart contracts on Stellar—and verified against seven real attack attempts."
    >
      <div className="editorial-grid-3">
        <div className="editorial-card">
          <h3>Zero browser storage</h3>
          <p>
            Wallet connections stay strictly in memory. Cairn never saves private keys, seed
            phrases, or fake balances in your browser storage.
          </p>
        </div>
        <div className="editorial-card">
          <h3>Your wallet, your keys</h3>
          <p>
            Connect Varial (formerly Freighter), xBull, Albedo, Rabet, LOBSTR, or any compatible
            Stellar wallet. Every on-chain action requires your explicit wallet approval.
          </p>
        </div>
        <div className="editorial-card">
          <h3>Isolated session history</h3>
          <p>
            Signed-in sessions use secure server cookies and store only your own verified
            transaction links—completely isolated per wallet address.
          </p>
        </div>
      </div>

      <section className="marketing-block">
        <h2>7 / 7 Live Attack Checks on Stellar Testnet</h2>
        <p className="marketing-lead">
          Each test below was submitted as a real transaction on Stellar Testnet and rejected
          on-chain before any funds could move.
        </p>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Attack scenario</th>
                <th>Outcome</th>
                <th>Transaction proof</th>
              </tr>
            </thead>
            <tbody>
              {attacks.map((atk) => (
                <tr key={atk.id}>
                  <td className="mono">{atk.id}</td>
                  <td className="table-primary">{SECURITY_ATTACK_LABELS[atk.id] || atk.name}</td>
                  <td>
                    <span className="pill accent">Blocked on-chain</span>
                  </td>
                  <td>
                    {atk.tx ? (
                      <a href={txUrl(atk.tx)} target="_blank" rel="noreferrer" className="mono link-inline">
                        {shortHash(atk.tx, 6, 6)}
                        <Icon name="arrowUpRight" size={13} />
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="marketing-block">
        <h2>Responsible disclosure</h2>
        <p className="marketing-lead">
          Found an issue in Cairn&apos;s contracts or web app? Open a private security advisory on{" "}
          <a href="https://github.com/henrysammarfo/cairn" target="_blank" rel="noreferrer" className="link-inline">
            GitHub
          </a>{" "}
          or review our full technical threat model in the{" "}
          <Link to="/docs/security/threat-model" className="link-inline">
            security docs
          </Link>
          .
        </p>
      </section>
    </PageWrap>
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
    <PageWrap
      theme={theme}
      onToggleTheme={onToggleTheme}
      kicker="Pricing"
      title="Free on Testnet. Transparent for Mainnet."
      subtitle="Zero real-money deposits required to explore, test, or integrate Cairn today."
    >
      <div className="editorial-grid-3">
        <div className="editorial-card">
          <span className="pill accent">Available now</span>
          <h3 style={{ marginTop: 14 }}>Open Testnet</h3>
          <div className="price-num">$0</div>
          <p>Full access to live Stellar Testnet contracts, multi-wallet support, and open-source code.</p>
          <ul className="check-list">
            <li><Icon name="check" size={15} /><span>Create live Testnet vaults</span></li>
            <li><Icon name="check" size={15} /><span>10,000 free test XLM faucet</span></li>
            <li><Icon name="check" size={15} /><span>All 7 on-chain safety checks</span></li>
          </ul>
          <Link to="/app" className="btn pri" style={{ marginTop: 20, width: "100%" }}>
            Open app
          </Link>
        </div>

        <div className="editorial-card">
          <span className="pill">Post-audit</span>
          <h3 style={{ marginTop: 14 }}>Treasury Teams</h3>
          <div className="price-num">0.05%</div>
          <p>Flat protocol fee only when new collateral is locked on Mainnet. Free transfers and helper rules.</p>
          <ul className="check-list">
            <li><Icon name="check" size={15} /><span>Unlimited vaults &amp; helper caps</span></li>
            <li><Icon name="check" size={15} /><span>Pinned or fleet-wide updates</span></li>
            <li><Icon name="check" size={15} /><span>Dedicated monitoring alerts</span></li>
          </ul>
          <Link to="/docs" className="btn ghost" style={{ marginTop: 20, width: "100%" }}>
            Read docs
          </Link>
        </div>

        <div className="editorial-card">
          <span className="pill">Enterprise</span>
          <h3 style={{ marginTop: 14 }}>Custodians &amp; Issuers</h3>
          <div className="price-num">Custom</div>
          <p>Dedicated compliance rules, custom buyer allowlists, and direct engineering support.</p>
          <ul className="check-list">
            <li><Icon name="check" size={15} /><span>Custom asset compliance hooks</span></li>
            <li><Icon name="check" size={15} /><span>Private audit &amp; SLA support</span></li>
            <li><Icon name="check" size={15} /><span>Self-hosted infrastructure option</span></li>
          </ul>
          <Link to="/architecture" className="btn ghost" style={{ marginTop: 20, width: "100%" }}>
            See how it works
          </Link>
        </div>
      </div>
    </PageWrap>
  );
}

export function ChangelogPage({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  return (
    <PageWrap
      theme={theme}
      onToggleTheme={onToggleTheme}
      kicker="Changelog"
      title="Recent releases"
      subtitle="Every milestone shipped live on Stellar Testnet."
    >
      <div className="changelog-list">
        <article className="changelog-item">
          <div className="changelog-meta">
            <span className="pill accent">v3.0</span>
            <span>December 2026</span>
          </div>
          <h3>Multi-wallet auto-detection, slide-over navigation &amp; interactive diagrams</h3>
          <p>
            Added automatic detection for Varial (formerly Freighter), xBull, Albedo, Rabet, LOBSTR,
            Hana, Scopuly, HOT Wallet, Klever, OneKey, and Bitget Wallet. Upgraded mobile and laptop
            zoom layouts, replaced dropdown menus with smooth slide-over drawers, and added
            interactive architecture diagrams.
          </p>
        </article>

        <article className="changelog-item">
          <div className="changelog-meta">
            <span className="pill">v2.0</span>
            <span>December 2026</span>
          </div>
          <h3>Live Stellar Testnet dashboard &amp; zero-storage sessions</h3>
          <p>
            Removed all mock or pre-filled data. Every balance, vault status, and safety check now
            reads live from Stellar Testnet with wallet-signed server sessions and one-click free
            test funds.
          </p>
        </article>

        <article className="changelog-item">
          <div className="changelog-meta">
            <span className="pill">v1.0</span>
            <span>December 2026</span>
          </div>
          <h3>Core smart contracts &amp; 7/7 live attack verification</h3>
          <p>
            Deployed all six Cairn smart contracts to Stellar Testnet and verified all seven
            adversarial attack scenarios live on-chain.
          </p>
        </article>
      </div>
    </PageWrap>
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
    <PageWrap
      theme={theme}
      onToggleTheme={onToggleTheme}
      kicker="Legal"
      title="Privacy policy"
      subtitle="Plain-English summary of what Cairn stores and what stays strictly in your wallet."
    >
      <div className="legal-prose">
        <h2>1. What we store</h2>
        <p>
          When you sign in with Varial (formerly Freighter) or any compatible Stellar wallet, Cairn
          stores only your public Stellar address, a temporary sign-in challenge, an encrypted
          session cookie, your dark/light theme preference, and the public transaction hashes you
          submit through the app.
        </p>

        <h2>2. What we never do</h2>
        <p>
          Cairn never asks for or accesses your secret key or recovery phrase. Cairn never writes
          wallet credentials, private session tokens, or balance data to your browser&apos;s local
          storage. We do not sell user data or run third-party ad trackers.
        </p>

        <h2>3. Data isolation &amp; signing out</h2>
        <p>
          Your saved transaction history is isolated strictly to your own signed-in wallet address.
          Clicking Disconnect or Sign out immediately clears your active session cookie and ends
          your server session.
        </p>

        <h2>4. Public blockchain data</h2>
        <p>
          Transactions you sign and submit to Stellar Testnet are recorded on a public blockchain
          ledger and can be viewed by anyone on public Stellar block explorers.
        </p>
      </div>
    </PageWrap>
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
    <PageWrap
      theme={theme}
      onToggleTheme={onToggleTheme}
      kicker="Legal"
      title="Terms of use"
      subtitle="Clear terms for using Cairn on Stellar Testnet."
    >
      <div className="legal-prose">
        <h2>1. Stellar Testnet — zero cash value</h2>
        <p>
          Cairn currently operates on Stellar Testnet using free test tokens with no monetary value.
          Do not send real Mainnet assets to Testnet contract addresses.
        </p>

        <h2>2. Non-custodial &amp; no financial advice</h2>
        <p>
          Cairn is non-custodial open-source software. You control your own Stellar wallet (Varial,
          xBull, Albedo, Rabet, LOBSTR, or any compatible wallet) and approve every transaction
          yourself. Nothing on this site is financial, legal, or investment advice.
        </p>

        <h2>3. Acceptable use</h2>
        <p>
          You may inspect, test, and run Cairn freely on Stellar Testnet. Do not attempt to abuse
          the free test-funds endpoint or disrupt service availability for other testers.
        </p>

        <h2>4. Open-source license &amp; warranty disclaimer</h2>
        <p>
          Cairn is provided &ldquo;as is&rdquo; under the MIT License without warranties of any
          kind. Review the open-source repository before integrating any contract into production
          systems.
        </p>
      </div>
    </PageWrap>
  );
}

export function NotFoundPage({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  return (
    <PageWrap
      theme={theme}
      onToggleTheme={onToggleTheme}
      kicker="404"
      title="Page not found"
      subtitle="The page you asked for does not exist or may have moved."
    >
      <div className="not-found-actions" style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 8 }}>
        <Link to="/" className="btn pri md">
          <Icon name="arrowLeft" size={15} />
          <span>Back to home</span>
        </Link>
        <Link to="/app" className="btn ghost md">
          <span>Open app</span>
          <Icon name="arrowRight" size={15} />
        </Link>
      </div>
    </PageWrap>
  );
}
