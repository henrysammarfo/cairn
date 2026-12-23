import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { SiteFooter, SiteNav } from "../components/SiteChrome";
import { Icon } from "../components/Icons";
import { Reveal } from "../components/Motion";
import { ArchitectureDiagram } from "../components/ArchitectureDiagram";
import { TESTNET_MANIFEST, txUrl, shortHash } from "../data/testnet";
import type { Theme } from "../lib/api";

const fmt = new Intl.NumberFormat("en-US");

const STEPS = [
  {
    id: "lock",
    num: "01",
    title: "Lock only what the loan needs",
    summary:
      "Need to back a loan with 25% of your treasury? Lock just that 25%. The remaining 75% stays completely free for payroll, vendor bills, and daily operations.",
    bullets: [
      "Both your vault and the asset itself enforce the locked share",
      "Unlocked funds move normally without extra approvals",
      "Repay the loan and the locked share opens back up right away",
    ],
  },
  {
    id: "helpers",
    num: "02",
    title: "Give teammates clear spending limits",
    summary:
      "Let finance teammates or automated tools handle routine payouts with strict per-payment and daily caps—without ever handing over full treasury keys.",
    bullets: [
      "Set exact per-payment and rolling daily spending limits",
      "Lock payments to approved department destinations",
      "Reset all helper access in one click if a key is ever lost",
    ],
  },
  {
    id: "upgrade",
    num: "03",
    title: "Upgrade vaults without migrating funds",
    summary:
      "Keep dozens of team vaults up to date at once without moving balances or rewriting active loan terms. Vaults that need a frozen version can opt to stay pinned.",
    bullets: [
      "Active loan records stay intact across version updates",
      "Sensitive vaults can pin to a fixed version until ready",
      "Old helper approvals stop working automatically after an update",
    ],
  },
];

const ATTACK_EXPLANATIONS: Record<number, { title: string; plain: string }> = {
  1: { title: "Spending locked funds", plain: "Tried to transfer funds already backing an active loan." },
  2: { title: "Over-limit helper payout", plain: "A helper tried to send more than their allowed payment cap." },
  3: { title: "Wrong payment destination", plain: "Tried to route a department payout to an unapproved address." },
  4: { title: "Using a revoked helper key", plain: "Tried to spend after the vault owner clicked reset access." },
  5: { title: "Unapproved buyer liquidation", plain: "An unverified account tried to claim underwater loan collateral." },
  6: { title: "Closing a healthy loan early", plain: "Tried to liquidate a loan that was still safely backed." },
  7: { title: "Outdated helper after update", plain: "A helper approved on an older vault version tried to spend after an update." },
};

const COMPARE_ROWS = [
  {
    feature: "Lock part of a balance, keep the rest free",
    cairn: "Yes — exact amount",
    multisig: "No — whole account",
    legacy: "No — separate transfer",
  },
  {
    feature: "Per-payment & daily helper limits",
    cairn: "Built in on-chain",
    multisig: "Manual co-signing",
    legacy: "Limited",
  },
  {
    feature: "Instant one-click helper access reset",
    cairn: "One click, all keys",
    multisig: "Remove one by one",
    legacy: "Manual rotation",
  },
  {
    feature: "Update all vaults without moving funds",
    cairn: "Yes, with opt-in pinning",
    multisig: "Migrate manually",
    legacy: "Re-deploy & migrate",
  },
  {
    feature: "Works with any Stellar wallet",
    cairn: "Varial, xBull, Albedo & more",
    multisig: "Varies",
    legacy: "Single wallet lock-in",
  },
];

const FAQS = [
  {
    q: "Which Stellar wallets work with Cairn?",
    a: "Cairn auto-detects Varial (formerly Freighter), xBull, Albedo, Rabet, LOBSTR, Hana, Scopuly, HOT Wallet, Klever, OneKey, and Bitget Wallet. Click Connect wallet in the top bar to pick yours.",
  },
  {
    q: "Do I need real money to test Cairn?",
    a: "No. Cairn runs live on Stellar Testnet with free test funds. You can open the app immediately to inspect live on-chain vaults, or connect any wallet and claim 10,000 free test XLM in one click.",
  },
  {
    q: "Does Cairn store anything in my browser?",
    a: "No. Cairn uses zero browser storage for wallet state or balances. Your wallet connection stays in memory only, paired with a secure session cookie while signed in.",
  },
  {
    q: "Are the numbers in the app real or simulated?",
    a: "100% real. Every balance, locked amount, vault status, and safety proof in Cairn is read directly from live Stellar Testnet contracts and links to the public block explorer.",
  },
];

export function LandingPage({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const [total, setTotal] = useState(100_000);
  const [lockedPct, setLockedPct] = useState(25);
  const [activeStep, setActiveStep] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const { locked, free } = useMemo(() => {
    const l = Math.round((total * lockedPct) / 100);
    return { locked: l, free: total - l };
  }, [total, lockedPct]);

  const attacks = TESTNET_MANIFEST.attacks || [];
  const step = STEPS[activeStep]!;

  return (
    <div className="page-shell">
      <SiteNav theme={theme} onToggleTheme={onToggleTheme} />

      <main>
        {/* 1. HERO */}
        <section className="hero-section">
          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="hero-eyebrow">Live on Stellar Testnet</div>
              <h1 className="hero-title">
                Lock part of your
                <br />
                treasury.
              </h1>
              <p className="hero-sub">
                Back a loan with just the exact share you need. Keep the rest of your balance free
                for payroll, vendors, and daily operations—with clear spending limits for your team.
              </p>
              <div className="hero-actions">
                <Link to="/app" className="btn pri lg">
                  Open app
                  <Icon name="arrowRight" size={16} />
                </Link>
                <Link to="/architecture" className="btn ghost lg">
                  How it works
                </Link>
              </div>
              <div className="hero-meta">
                <span>Works with Varial (formerly Freighter), xBull, Albedo &amp; more</span>
                <span className="hero-meta-sep" aria-hidden="true">·</span>
                <span>Zero fake balances</span>
              </div>
            </div>

            {/* Interactive Treasury Split Calculator */}
            <div className="hero-calc-card">
              <div className="calc-head">
                <span className="calc-label">Interactive treasury split</span>
                <span className="pill accent">Live model</span>
              </div>

              <div className="calc-numbers">
                <div className="calc-stat">
                  <span className="calc-stat-label">Locked for loan</span>
                  <strong className="calc-stat-value tabular">{fmt.format(locked)}</strong>
                  <span className="calc-stat-sub">{lockedPct}% protected</span>
                </div>
                <div className="calc-stat">
                  <span className="calc-stat-label">Free to spend</span>
                  <strong className="calc-stat-value tabular">{fmt.format(free)}</strong>
                  <span className="calc-stat-sub">{100 - lockedPct}% liquid now</span>
                </div>
              </div>

              <div className="calc-bar" aria-label={`${lockedPct}% locked, ${100 - lockedPct}% free`}>
                <div className="calc-bar-locked" style={{ width: `${lockedPct}%` }} />
                <div className="calc-bar-free" style={{ width: `${100 - lockedPct}%` }} />
              </div>

              <div className="calc-controls">
                <label className="calc-slider-row">
                  <div className="calc-slider-head">
                    <span>Treasury size</span>
                    <span className="mono tabular">{fmt.format(total)} RWA</span>
                  </div>
                  <input
                    type="range"
                    min={10_000}
                    max={500_000}
                    step={10_000}
                    value={total}
                    onChange={(e) => setTotal(Number(e.target.value))}
                  />
                </label>

                <label className="calc-slider-row">
                  <div className="calc-slider-head">
                    <span>Share locked as collateral</span>
                    <span className="mono tabular">{lockedPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={90}
                    step={5}
                    value={lockedPct}
                    onChange={(e) => setLockedPct(Number(e.target.value))}
                  />
                </label>
              </div>

              <div className="calc-foot">
                <span className="calc-foot-note">
                  Transferring more than {fmt.format(free)} is blocked on-chain.
                </span>
                <Link to="/app" className="calc-try-link">
                  <span>Try live</span>
                  <Icon name="arrowRight" size={14} />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 2. PROOF STRIP */}
        <section className="proof-strip">
          <div className="container proof-strip-grid">
            <div className="proof-item">
              <strong className="tabular">6</strong>
              <span>Live verified contracts on Stellar Testnet</span>
            </div>
            <div className="proof-item">
              <strong className="tabular">7 / 7</strong>
              <span>Real attack attempts blocked on-chain</span>
            </div>
            <div className="proof-item">
              <strong className="tabular">11+</strong>
              <span>Auto-detected Stellar wallets supported</span>
            </div>
            <div className="proof-item">
              <strong className="tabular">0</strong>
              <span>Browser storage keys or fake balances</span>
            </div>
          </div>
        </section>

        {/* 3. WHY CAIRN */}
        <section className="section">
          <div className="container">
            <Reveal>
              <div className="section-head">
                <span className="section-kicker">Why Cairn</span>
                <h2>Stop freezing your whole treasury for one loan.</h2>
                <p>
                  Most crypto treasuries force an all-or-nothing choice: lock the entire account or
                  move assets into a separate escrow. Cairn keeps everything in one vault with exact,
                  on-chain boundaries.
                </p>
              </div>
            </Reveal>

            <div className="editorial-grid-3">
              <div className="editorial-card">
                <div className="editorial-icon">
                  <Icon name="lock" size={18} />
                </div>
                <h3>Partial locking</h3>
                <p>
                  Pledge 20,000 of a 100,000 treasury balance. The remaining 80,000 stays unlocked
                  and ready for daily payments with zero friction.
                </p>
              </div>

              <div className="editorial-card">
                <div className="editorial-icon">
                  <Icon name="users" size={18} />
                </div>
                <h3>Scoped helper limits</h3>
                <p>
                  Grant teammates or finance scripts strict per-transaction and daily caps. Reset
                  all helper access in a single click whenever roles change.
                </p>
              </div>

              <div className="editorial-card">
                <div className="editorial-icon">
                  <Icon name="layers" size={18} />
                </div>
                <h3>Clean fleet upgrades</h3>
                <p>
                  Roll out vault improvements across your entire organization without migrating
                  funds—while letting sensitive vaults stay pinned until ready.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4. HOW IT WORKS */}
        <section className="section section-border">
          <div className="container">
            <Reveal>
              <div className="section-head">
                <span className="section-kicker">How it works</span>
                <h2>Three steps from idle balance to active treasury.</h2>
              </div>
            </Reveal>

            <div className="steps-layout">
              <div className="steps-tabs" role="tablist" aria-label="How Cairn works">
                {STEPS.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={activeStep === idx}
                    className={`step-tab ${activeStep === idx ? "is-active" : ""}`}
                    onClick={() => setActiveStep(idx)}
                  >
                    <span className="step-tab-num mono">{item.num}</span>
                    <span className="step-tab-title">{item.title}</span>
                  </button>
                ))}
              </div>

              <div className="step-panel">
                <span className="step-panel-num mono">Step {step.num}</span>
                <h3>{step.title}</h3>
                <p>{step.summary}</p>
                <ul className="check-list">
                  {step.bullets.map((b) => (
                    <li key={b}>
                      <Icon name="check" size={15} />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 5. ARCHITECTURE FLOW */}
        <section className="section section-border">
          <div className="container">
            <Reveal>
              <div className="section-head">
                <span className="section-kicker">Architecture</span>
                <h2>Built end-to-end for verifiable safety.</h2>
                <p>
                  Every action flows from your wallet directly to Stellar. Click any layer below to
                  see what it enforces.
                </p>
              </div>
            </Reveal>

            <ArchitectureDiagram variant="system" mode="plain" />
          </div>
        </section>

        {/* 6. 7/7 VERIFIED SAFETY PROOFS */}
        <section className="section section-border">
          <div className="container">
            <Reveal>
              <div className="section-head">
                <span className="section-kicker">Proven on Stellar Testnet</span>
                <h2>Seven real attacks tried. Seven blocked on-chain.</h2>
                <p>
                  We didn&apos;t just write unit tests—we executed every failure mode live on Stellar
                  Testnet and linked every public transaction below.
                </p>
              </div>
            </Reveal>

            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>What was attempted</th>
                    <th>Result</th>
                    <th>Explorer proof</th>
                  </tr>
                </thead>
                <tbody>
                  {attacks.map((atk) => {
                    const info = ATTACK_EXPLANATIONS[atk.id] || { title: atk.name, plain: atk.name };
                    return (
                      <tr key={atk.id}>
                        <td className="mono">{atk.id}</td>
                        <td>
                          <div className="table-primary">{info.title}</div>
                          <div className="table-secondary">{info.plain}</div>
                        </td>
                        <td>
                          <span className="pill accent">Blocked</span>
                        </td>
                        <td>
                          {atk.tx ? (
                            <a
                              href={txUrl(atk.tx)}
                              target="_blank"
                              rel="noreferrer"
                              className="mono link-inline"
                            >
                              {shortHash(atk.tx, 6, 6)}
                              <Icon name="arrowUpRight" size={13} />
                            </a>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 7. COMPARISON */}
        <section className="section section-border">
          <div className="container">
            <Reveal>
              <div className="section-head">
                <span className="section-kicker">Comparison</span>
                <h2>How Cairn compares to traditional setups.</h2>
              </div>
            </Reveal>

            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Capability</th>
                    <th>Cairn</th>
                    <th>Standard multi-sig</th>
                    <th>Legacy lockbox</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARE_ROWS.map((row) => (
                    <tr key={row.feature}>
                      <td className="table-primary">{row.feature}</td>
                      <td>
                        <strong className="compare-win">{row.cairn}</strong>
                      </td>
                      <td className="table-secondary">{row.multisig}</td>
                      <td className="table-secondary">{row.legacy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 8. FAQ */}
        <section className="section section-border">
          <div className="container narrow">
            <Reveal>
              <div className="section-head center">
                <span className="section-kicker">Questions</span>
                <h2>Plain answers before you dive in.</h2>
              </div>
            </Reveal>

            <div className="faq-list">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className={`faq-item ${isOpen ? "is-open" : ""}`}>
                    <button
                      type="button"
                      className="faq-q"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                    >
                      <span>{item.q}</span>
                      <Icon name={isOpen ? "minus" : "plus"} size={16} />
                    </button>
                    {isOpen && <p className="faq-a">{item.a}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 9. FINAL CTA */}
        <section className="cta-band">
          <div className="container cta-band-in">
            <div>
              <h2>Try Cairn live in ten seconds.</h2>
              <p>
                Inspect real Stellar Testnet vaults right away, or connect any Stellar wallet to
                create your own vault with free test funds.
              </p>
            </div>
            <div className="cta-band-actions">
              <Link to="/app" className="btn pri lg">
                Open app
                <Icon name="arrowRight" size={16} />
              </Link>
              <Link to="/docs" className="btn ghost lg">
                Docs
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
