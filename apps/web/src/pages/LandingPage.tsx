import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { Link } from "react-router-dom";
import { Icon, type IconName } from "../components/Icons";
import { Reveal } from "../components/Motion";
import { SiteFooter, SiteNav } from "../components/SiteChrome";
import { TESTNET_MANIFEST, shortHash, txUrl } from "../data/testnet";
import type { Theme } from "../lib/api";

const ATTACK_COPY: Record<number, { title: string; detail: string; errorName: string }> = {
  1: {
    title: "Wrong account reuse",
    detail: "A signed approval from Vault A was replayed on Vault B.",
    errorName: "UnknownDelegate",
  },
  2: {
    title: "Reusing an old approval",
    detail: "A revoked helper tried to spend after an instant epoch bump.",
    errorName: "EpochRevoked",
  },
  3: {
    title: "Spending past the limit",
    detail: "A helper tried to move funds beyond its daily spending cap.",
    errorName: "CapExceeded",
  },
  4: {
    title: "Moving locked funds",
    detail: "A transfer attempted to pull shares that were pledged as collateral.",
    errorName: "InsufficientUnfrozenBalance",
  },
  5: {
    title: "Cashing out without approval",
    detail: "An unverified address tried to liquidate regulated treasury shares.",
    errorName: "LiquidatorNotVerified",
  },
  6: {
    title: "Using an old price",
    detail: "A liquidation call passed a stale price feed past its freshness window.",
    errorName: "OraclePriceStale",
  },
  7: {
    title: "Running outdated code",
    detail: "A call targeted an old contract hash right after a fleet upgrade.",
    errorName: "WasmHashMismatch",
  },
};

const STEPS: {
  id: number;
  num: string;
  title: string;
  summary: string;
  bullets: string[];
  badge: string;
}[] = [
  {
    id: 0,
    num: "01",
    title: "Lock shares",
    summary: "Pick the exact dollar amount you want to pledge. The rest of your treasury never stops moving.",
    bullets: [
      "Lock $2,500 of a $10,000 balance while $7,500 stays ready for payroll and bills",
      "Enforced on-chain by partial-share freeze rules, not off-chain promises",
      "Release locked shares back to free balance the moment a pledge closes",
    ],
    badge: "Partial-share lock",
  },
  {
    id: 1,
    num: "02",
    title: "Add safe helpers",
    summary: "Give teammates and payout bots clear daily limits — and pause or revoke everyone in one click.",
    bullets: [
      "Separate daily caps for people and automated bots",
      "Helpers can only touch free funds, never your locked collateral",
      "Instant one-step revocation invalidates old approvals immediately",
    ],
    badge: "Scoped permissions",
  },
  {
    id: 2,
    num: "03",
    title: "Upgrade anytime",
    summary: "Roll out contract upgrades across every vault in a single transaction without losing active pledges.",
    bullets: [
      "Live Testnet proof upgraded Vault A and Lien v1 to v2 in one transaction",
      "Existing pledges stay intact and readable with zero manual migration",
      "Outdated code hashes are automatically rejected on-chain after upgrade",
    ],
    badge: "Zero-downtime fleet upgrade",
  },
];

const PERSONAS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: "layers",
    title: "Treasury teams",
    body: "Borrow against part of your yield-bearing treasury while keeping daily operating cash liquid.",
  },
  {
    icon: "shieldCheck",
    title: "RWA issuers & desks",
    body: "Keep KYC and compliance checks enforced on every pledge and liquidation without freezing whole wallets.",
  },
  {
    icon: "bot",
    title: "AI & payout bots",
    body: "Give automated agents strict daily spending caps on free funds with instant emergency revocation.",
  },
  {
    icon: "code",
    title: "Stellar developers",
    body: "Clone a clean Protocol 30 workspace with 50 passing Rust tests, SDK verifiers, and live Testnet proofs.",
  },
];

const COMPARISON_ROWS: { feature: string; cairn: string; multisig: string; vault: string }[] = [
  {
    feature: "Lock only part of a token balance",
    cairn: "Yes — exact share",
    multisig: "No",
    vault: "All-or-nothing",
  },
  {
    feature: "Keep remaining treasury free for daily bills",
    cairn: "Yes — instant",
    multisig: "Manual splits",
    vault: "Frozen until repaid",
  },
  {
    feature: "Daily caps for teammates & bots",
    cairn: "Built-in",
    multisig: "Full key power",
    vault: "None",
  },
  {
    feature: "Instant one-click revocation of old approvals",
    cairn: "Yes — O(1) epoch",
    multisig: "Rotate signers",
    vault: "Manual unwind",
  },
  {
    feature: "Upgrade vaults without migrating pledges",
    cairn: "Yes — 1 tx",
    multisig: "Redeploy",
    vault: "Unwind & re-lock",
  },
  {
    feature: "Try live on Testnet with $0 real money",
    cairn: "Yes — Friendbot XLM",
    multisig: "Manual setup",
    vault: "Manual setup",
  },
];

const ROADMAP = [
  {
    stage: "Now · Dec 2026",
    title: "Protocol 30 Testnet Live",
    body: "6 optimized contracts live on Stellar Testnet, 7/7 attacks blocked on-chain, live RPC app + Friendbot.",
    active: true,
  },
  {
    stage: "Q1 2027",
    title: "External Security Audit",
    body: "Independent Soroban audit covering partial-freeze liens, epoch revocation, and CAP-85 fleet upgrades.",
    active: false,
  },
  {
    stage: "Q2 2027",
    title: "Mainnet Launch",
    body: "Production deployment on Stellar Mainnet with regulated RWA token issuers and institutional custody adapters.",
    active: false,
  },
  {
    stage: "H2 2027",
    title: "100+ Teams & SCF",
    body: "Open-source core funded via Stellar Community Fund plus optional managed institutional SLAs.",
    active: false,
  },
];

const FAQS = [
  {
    q: "Do I need to spend real money to try Cairn?",
    a: "No. Opening /app immediately reads live Stellar Protocol 30 Testnet state with zero login wall. To sign real on-chain transactions, connect Freighter and click Fund 10,000 test XLM via Stellar Friendbot ($0 real money).",
  },
  {
    q: "How do sessions and cookies work? Do you use localStorage?",
    a: "Zero localStorage or sessionStorage is used anywhere in Cairn. Sessions are stored in Cloudflare D1 as SHA-256 hashes of random 32-byte tokens and sent via HttpOnly, Secure, SameSite=Lax cookies that JavaScript cannot read.",
  },
  {
    q: "How is my account isolated from other people testing Cairn?",
    a: "Every Freighter wallet sign-in gets its own isolated account ID in Cloudflare D1. Every single API query filters strictly by the authenticated session's account_id — never from request parameters.",
  },
  {
    q: "Is a Freighter wallet required?",
    a: "No for browsing — /app loads live Stellar Testnet balances, liens, and safety proofs read-only without a wallet. Connect Freighter only when you want to sign real on-chain Testnet transactions.",
  },
  {
    q: "What happens if I clear my browser cookies or sign out?",
    a: "Signing out deletes your hashed session row from Cloudflare D1 immediately and expires the HttpOnly cookie. Reconnect Freighter anytime to sign a fresh Ed25519 challenge.",
  },
  {
    q: "Are the smart contracts actually live on Stellar?",
    a: "Yes. All 6 Soroban Protocol 30 contracts, the v1-to-v2 fleet upgrade, and all 7 blocked adversarial transactions are live on Stellar Testnet and linked directly to stellar.expert.",
  },
  {
    q: "Is Cairn open source?",
    a: "Yes. Cairn is MIT-licensed with Rust smart contracts, TypeScript SDK, Cloudflare D1 backend, and Mintlify documentation in a clean monorepo.",
  },
];

function fmtUsd(n: number): string {
  return "$" + n.toLocaleString("en-US");
}

export function LandingPage({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const [lockedPreview, setLockedPreview] = useState(4000);
  const [activeStep, setActiveStep] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [liveLedger, setLiveLedger] = useState<number | null>(null);

  useEffect(() => {
    api.chainStatus().then((s) => {
      if (s.ok && s.latestLedger) setLiveLedger(s.latestLedger);
    }).catch(() => {});
  }, []);

  const totalPreview = 10000;
  const freePreview = totalPreview - lockedPreview;
  const lockedPct = Math.round((lockedPreview / totalPreview) * 100);
  const freePct = 100 - lockedPct;

  const step = STEPS[activeStep]!;

  return (
    <div className="site-shell">
      <SiteNav theme={theme} onToggleTheme={onToggleTheme} />

      <main>
        {/* 2. HERO */}
        <section className="hero-section">
          <div className="container hero-grid">
            <div className="hero-copy fade-in">
              <div className="eyebrow">
                <span className="status-dot" />
                <span>Live on Stellar Protocol 30 Testnet</span>
              </div>
              <h1 className="hero-title">
                <span className="hero-line">Lock part of your treasury.</span>
                <span className="hero-line">Keep the rest moving.</span>
              </h1>
              <p className="hero-sub">
                Pledge only the shares you choose. The rest stays free for payroll, bills, and
                helpers with daily limits — 100% live on Stellar Protocol 30 Testnet.
              </p>
              <div className="hero-ctas">
                <Link to="/app" className="btn pri">
                  Open live Testnet app <Icon name="arrowRight" size={16} />
                </Link>
                <Link to="/docs" className="btn sec">
                  Read the docs
                </Link>
              </div>
              <div className="hero-footnote">
                <Icon name="shieldCheck" size={15} />
                <span>100% live Testnet RPC · Zero mocks · HttpOnly cookie auth · Zero localStorage</span>
              </div>
            </div>

            <div className="hero-card-wrap fade-in">
              <div className="preview-card">
                <div className="preview-head">
                  <div>
                    <div className="preview-kicker">Interactive treasury split</div>
                    <div className="preview-total tnum">{fmtUsd(totalPreview)}</div>
                  </div>
                  <span className="pill accent">Split calculator</span>
                </div>

                <div className="split-bar" aria-label="Treasury split">
                  <div className="split-locked" style={{ width: `${lockedPct}%` }} />
                  <div className="split-free" style={{ width: `${freePct}%` }} />
                </div>

                <div className="preview-metrics">
                  <div className="preview-metric">
                    <div className="preview-metric-label">
                      <Icon name="lock" size={14} />
                      <span>Locked as collateral</span>
                    </div>
                    <div className="preview-metric-val tnum">{fmtUsd(lockedPreview)}</div>
                    <div className="preview-metric-sub tnum">{lockedPct}% pledged</div>
                  </div>
                  <div className="preview-metric">
                    <div className="preview-metric-label">
                      <Icon name="unlock" size={14} />
                      <span>Free to use</span>
                    </div>
                    <div className="preview-metric-val tnum">{fmtUsd(freePreview)}</div>
                    <div className="preview-metric-sub tnum">{freePct}% liquid now</div>
                  </div>
                </div>

                <div className="slider-box">
                  <div className="slider-row">
                    <span>Drag to preview partial lock</span>
                    <span className="mono tnum">{fmtUsd(lockedPreview)} locked</span>
                  </div>
                  <input
                    type="range"
                    min={500}
                    max={9000}
                    step={500}
                    value={lockedPreview}
                    onChange={(e) => setLockedPreview(Number(e.target.value))}
                    className="range-input"
                    aria-label="Preview locked treasury amount"
                  />
                </div>

                <div className="preview-footer">
                  <span className="preview-note">Example split. Active helpers can only touch the {fmtUsd(freePreview)} free balance.</span>
                  <Link to="/app" className="link sm-link try-live-link">
                    Try live <Icon name="arrowRight" size={14} />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. LIVE TESTNET PROOF STRIP */}
        <section className="proof-strip">
          <div className="container proof-strip-grid">
            <Link to="/architecture" className="proof-stat">
              <span className="proof-val">Protocol 30</span>
              <span className="proof-lbl">Stellar Soroban</span>
            </Link>
            <Link to="/architecture" className="proof-stat">
              <span className="proof-val tnum">6 live contracts</span>
              <span className="proof-lbl">Verified on stellar.expert</span>
            </Link>
            <Link to="/security" className="proof-stat">
              <span className="proof-val tnum">7 / 7 blocked</span>
              <span className="proof-lbl">Adversarial attacks on-chain</span>
            </Link>
            <Link to="/docs" className="proof-stat">
              <span className="proof-val tnum">50 / 50 tests</span>
              <span className="proof-lbl">Rust + SDK + D1 API</span>
            </Link>
            <Link to="/app" className="proof-stat">
              <span className="proof-val tnum">{liveLedger ? `Ledger ${liveLedger.toLocaleString()}` : "Live RPC"}</span>
              <span className="proof-lbl">Queried fresh on load</span>
            </Link>
          </div>
        </section>

        {/* 4. PROBLEM -> SOLUTION BENTO GRID */}
        <section className="section">
          <div className="container">
            <Reveal>
              <div className="section-head">
                <span className="section-kicker">Why Cairn</span>
                <h2>Stop freezing your whole treasury for one loan.</h2>
                <p>
                  Traditional vaults force an all-or-nothing choice. Cairn separates locked shares,
                  free cash, helper permissions, and contract upgrades cleanly.
                </p>
              </div>
            </Reveal>

            <div className="bento-grid">
              <Reveal className="bento-card bento-wide" delayMs={0}>
                <div className="bento-top">
                  <span className="bento-icon"><Icon name="lock" size={18} /></span>
                  <h3>Partial-share locking</h3>
                </div>
                <p>
                  Lock the exact amount a lender asks for while the rest of your balance stays
                  immediately spendable.
                </p>
                <div className="bento-visual">
                  <div className="mini-bar-row">
                    <span>Treasury bills</span>
                    <span className="mono tnum">$2,500 locked · $7,500 free</span>
                  </div>
                  <div className="mini-bar">
                    <div className="mini-bar-fill" style={{ width: "25%" }} />
                  </div>
                </div>
              </Reveal>

              <Reveal className="bento-card" delayMs={60}>
                <div className="bento-top">
                  <span className="bento-icon"><Icon name="users" size={18} /></span>
                  <h3>Scoped helper limits</h3>
                </div>
                <p>
                  Give finance leads and payout bots strict daily caps on free funds without ever
                  sharing master keys.
                </p>
                <div className="bento-visual">
                  <div className="mini-chip-row">
                    <span className="mini-chip"><Icon name="user" size={13} /> Ama · $1,500/day</span>
                    <span className="mini-chip"><Icon name="bot" size={13} /> Bot · $500/day</span>
                  </div>
                </div>
              </Reveal>

              <Reveal className="bento-card" delayMs={120}>
                <div className="bento-top">
                  <span className="bento-icon"><Icon name="zap" size={18} /></span>
                  <h3>Instant epoch revocation</h3>
                </div>
                <p>
                  Bump your account epoch once to invalidate every old approval immediately — no
                  per-helper cleanup loop.
                </p>
                <div className="bento-visual">
                  <div className="mini-status-line">
                    <span className="mono">epoch 1 → epoch 2</span>
                    <span className="pill accent">Old keys blocked</span>
                  </div>
                </div>
              </Reveal>

              <Reveal className="bento-card bento-wide" delayMs={180}>
                <div className="bento-top">
                  <span className="bento-icon"><Icon name="refresh" size={18} /></span>
                  <h3>Fleet upgrades that keep pledges alive</h3>
                </div>
                <p>
                  Upgrade every vault and lien contract together in one transaction while existing
                  pledges stay readable and intact.
                </p>
                <div className="bento-visual">
                  <div className="mini-status-line">
                    <span className="mono">v1 → v2 · tx {shortHash(TESTNET_MANIFEST.lifecycleTxs?.upgradeFleet)}</span>
                    <a
                      href={txUrl(TESTNET_MANIFEST.lifecycleTxs?.upgradeFleet || "")}
                      target="_blank"
                      rel="noreferrer"
                      className="link sm-link"
                    >
                      Verify on explorer <Icon name="arrowUpRight" size={13} />
                    </a>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* 5. INTERACTIVE 3-STEP WALKTHROUGH */}
        <section className="section section-border">
          <div className="container">
            <Reveal>
              <div className="section-head">
                <span className="section-kicker">How it works</span>
                <h2>Three steps from idle balance to active treasury.</h2>
              </div>
            </Reveal>

            <div className="steps-tabs" role="tablist" aria-label="How Cairn works">
              {STEPS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={activeStep === s.id}
                  className={`step-tab ${activeStep === s.id ? "is-active" : ""}`}
                  onClick={() => setActiveStep(s.id)}
                >
                  <span className="mono step-num">{s.num}</span>
                  <span>{s.title}</span>
                </button>
              ))}
            </div>

            <div className="step-panel fade-in" key={step.id}>
              <div className="step-panel-copy">
                <span className="pill">{step.badge}</span>
                <h3>{step.title}</h3>
                <p className="step-summary">{step.summary}</p>
                <ul className="step-bullets">
                  {step.bullets.map((b) => (
                    <li key={b}>
                      <Icon name="check" size={16} className="accent-ic" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                <Link to="/app" className="btn pri sm">
                  Inspect step {step.num} live <Icon name="arrowRight" size={15} />
                </Link>
              </div>

              <div className="step-panel-mock">
                <div className="illus-label">Illustrative example, not a live balance</div>
                {activeStep === 0 && (
                  <div className="mock-box">
                    <div className="mock-row head">
                      <span>Asset</span>
                      <span>Locked</span>
                      <span>Status</span>
                    </div>
                    <div className="mock-row">
                      <span>Treasury bills</span>
                      <span className="tnum">$2,500</span>
                      <span className="pill accent">Active</span>
                    </div>
                    <div className="mock-row">
                      <span>Money market fund</span>
                      <span className="tnum">$1,500</span>
                      <span className="pill accent">Active</span>
                    </div>
                    <div className="mock-row">
                      <span>Free operating cash</span>
                      <span className="tnum">$6,000</span>
                      <span className="pill">Liquid</span>
                    </div>
                  </div>
                )}
                {activeStep === 1 && (
                  <div className="mock-box">
                    <div className="mock-row head">
                      <span>Helper</span>
                      <span>Daily cap</span>
                      <span>State</span>
                    </div>
                    <div className="mock-row">
                      <span>Ama Owusu (Person)</span>
                      <span className="tnum">$1,500</span>
                      <span className="pill accent">Active</span>
                    </div>
                    <div className="mock-row">
                      <span>Payout bot (Bot)</span>
                      <span className="tnum">$500</span>
                      <span className="pill accent">Active</span>
                    </div>
                    <div className="mock-row">
                      <span>Old signer (Epoch 1)</span>
                      <span className="tnum">—</span>
                      <span className="pill">Revoked</span>
                    </div>
                  </div>
                )}
                {activeStep === 2 && (
                  <div className="mock-box">
                    <div className="mock-row head">
                      <span>Contract</span>
                      <span>Version</span>
                      <span>State</span>
                    </div>
                    <div className="mock-row">
                      <span>Vault A</span>
                      <span className="mono">v1 → v2</span>
                      <span className="pill accent">Upgraded</span>
                    </div>
                    <div className="mock-row">
                      <span>Lien contract</span>
                      <span className="mono">v1 → v2</span>
                      <span className="pill accent">Upgraded</span>
                    </div>
                    <div className="mock-row">
                      <span>Pledge #1</span>
                      <span className="tnum">Preserved</span>
                      <span className="pill">Zero downtime</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 6. ON-CHAIN SECURITY MATRIX (ALL 7 LIVE ATTACKS) */}
        <section className="section section-border">
          <div className="container">
            <Reveal>
              <div className="section-head">
                <span className="section-kicker">Verified on Stellar Testnet</span>
                <h2>Seven real attacks tried. Seven blocked on-chain.</h2>
                <p>
                  Every failure mode below was executed against our live Protocol 30 contracts and
                  rejected with an exact contract error code.
                </p>
              </div>
            </Reveal>

            <div className="attack-grid">
              {TESTNET_MANIFEST.attacks.map((atk, idx) => {
                const copy = ATTACK_COPY[atk.id] || {
                  title: atk.name,
                  detail: "Blocked by on-chain contract invariant.",
                  errorName: "ContractError",
                };
                return (
                  <Reveal key={atk.id} className="attack-card" delayMs={idx * 40}>
                    <div className="attack-head">
                      <span className="pill accent">
                        <Icon name="shieldCheck" size={13} /> Blocked on-chain
                      </span>
                      <span className="mono attack-code">
                        #{atk.contractErrorCode} {copy.errorName}
                      </span>
                    </div>
                    <h3>{copy.title}</h3>
                    <p>{copy.detail}</p>
                    <div className="attack-foot">
                      <span className="mono muted tnum">Ledger {atk.ledger}</span>
                      {atk.tx && (
                        <a
                          href={txUrl(atk.tx)}
                          target="_blank"
                          rel="noreferrer"
                          className="link sm-link"
                        >
                          View on explorer <Icon name="arrowUpRight" size={13} />
                        </a>
                      )}
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. WHO CAIRN IS FOR */}
        <section className="section section-border">
          <div className="container">
            <Reveal>
              <div className="section-head">
                <span className="section-kicker">Built for real teams</span>
                <h2>One treasury model, four ways teams use it.</h2>
              </div>
            </Reveal>

            <div className="persona-grid">
              {PERSONAS.map((p, idx) => (
                <Reveal key={p.title} className="persona-card" delayMs={idx * 50}>
                  <span className="bento-icon"><Icon name={p.icon} size={18} /></span>
                  <h3>{p.title}</h3>
                  <p>{p.body}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 8. COMPARISON TABLE */}
        <section className="section section-border">
          <div className="container">
            <Reveal>
              <div className="section-head">
                <span className="section-kicker">Comparison</span>
                <h2>How Cairn compares to multi-sig and legacy vaults.</h2>
              </div>
            </Reveal>

            <div className="table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Capability</th>
                    <th className="col-cairn">Cairn</th>
                    <th>Traditional Multi-Sig</th>
                    <th>All-or-Nothing Vaults</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature}>
                      <td>{row.feature}</td>
                      <td className="col-cairn">
                        <span className="inline-check">
                          <Icon name="check" size={15} className="accent-ic" />
                          <span>{row.cairn}</span>
                        </span>
                      </td>
                      <td className="muted">{row.multisig}</td>
                      <td className="muted">{row.vault}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 9. HONEST ROADMAP & OPEN BUSINESS MODEL */}
        <section className="section section-border">
          <div className="container">
            <Reveal>
              <div className="section-head">
                <span className="section-kicker">Roadmap &amp; sustainability</span>
                <h2>Transparent path from Testnet to institutional Mainnet.</h2>
                <p>
                  The Testnet app and open-source self-hosted stack are always $0. Post-audit Mainnet
                  revenue comes from optional managed institutional tiers and basis-point settlement
                  tooling — never hidden fees.
                </p>
              </div>
            </Reveal>

            <div className="roadmap-grid">
              {ROADMAP.map((r, idx) => (
                <Reveal key={r.stage} className={`roadmap-card ${r.active ? "is-active" : ""}`} delayMs={idx * 50}>
                  <span className="mono roadmap-stage">{r.stage}</span>
                  <h3>{r.title}</h3>
                  <p>{r.body}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 10. FAQ ACCORDION */}
        <section className="section section-border">
          <div className="container container-narrow">
            <Reveal>
              <div className="section-head center">
                <span className="section-kicker">Questions</span>
                <h2>Plain answers on sessions, security, and testing.</h2>
              </div>
            </Reveal>

            <div className="faq-list">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className={`faq-item ${isOpen ? "is-open" : ""}`}>
                    <button
                      type="button"
                      className="faq-trigger"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                    >
                      <span>{item.q}</span>
                      <Icon name="chevronDown" size={18} className="faq-chevron" />
                    </button>
                    {isOpen && <div className="faq-body">{item.a}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 11. FINAL HIGH-CONTRAST CTA BAND */}
        <section className="cta-band">
          <div className="container cta-band-in">
            <div>
              <h2>Test Cairn in ten seconds.</h2>
              <p>
                Inspect live Stellar Protocol 30 contracts immediately, or connect Freighter and
                fund 10,000 test XLM with Friendbot to deploy your own live Vault.
              </p>
            </div>
            <div className="hero-ctas">
              <Link to="/app" className="btn pri">
                Open live Testnet app <Icon name="arrowRight" size={16} />
              </Link>
              <Link to="/docs" className="btn sec">
                Read the docs
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* 12. MULTI-COLUMN FOOTER */}
      <SiteFooter />
    </div>
  );
}
