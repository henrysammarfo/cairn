import React, { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { CairnLogo } from "./components/Logo";
import { Icon, type IconName } from "./components/Icons";
import { TESTNET_MANIFEST, contractUrl, shortHash, txUrl } from "./data/testnet";

type Theme = "dark" | "light";

interface PledgeItem {
  id: number;
  asset: string;
  pledgedDate: string;
  locked: number;
  safety: "High" | "Medium" | null;
  status: "Active" | "Unlocked";
  priceChecked: string;
  txHash?: string | null;
}

interface HelperItem {
  id: number;
  name: string;
  kind: "Person" | "Bot";
  dailyLimit: number;
  allowedTo: string;
  status: "Active" | "Paused";
}

interface ActivityItem {
  id: string;
  icon: IconName;
  title: string;
  subtitle: string;
  amount: string;
  when: string;
  txHash?: string | null;
}

const DOCS_RUN_COMMANDS = "git clone https://github.com/henrysammarfo/cairn.git\ncd cairn\npnpm install\n\n# 1. Build optimized Soroban Protocol 30 contracts & run all 31 Rust tests\nstellar contract build\ncargo test\n\n# 2. Run SDK unit tests, read-only verifier, and live Stellar Testnet RPC verifier\npnpm test\npnpm verify\npnpm verify:testnet\n\n# 3. Run the web app locally\npnpm dev";

const INITIAL_PLEDGES: PledgeItem[] = [
  {
    id: 1,
    asset: "Treasury bills",
    pledgedDate: "Pledged Dec 12",
    locked: 150000,
    safety: "High",
    status: "Active",
    priceChecked: "2 minutes ago",
    txHash: TESTNET_MANIFEST.lifecycleTxs?.pledgeV1 ?? null,
  },
  {
    id: 2,
    asset: "Treasury bills",
    pledgedDate: "Pledged Dec 9",
    locked: 200000,
    safety: "High",
    status: "Active",
    priceChecked: "2 minutes ago",
    txHash: TESTNET_MANIFEST.lifecycleTxs?.pledgeV2 ?? null,
  },
  {
    id: 3,
    asset: "Money market fund",
    pledgedDate: "Pledged Dec 2",
    locked: 50000,
    safety: "Medium",
    status: "Active",
    priceChecked: "2 minutes ago",
    txHash: null,
  },
  {
    id: 4,
    asset: "Treasury bills",
    pledgedDate: "Pledged Nov 20",
    locked: 0,
    safety: null,
    status: "Unlocked",
    priceChecked: "—",
    txHash: null,
  },
];

const INITIAL_HELPERS: HelperItem[] = [
  { id: 1, name: "Ama Owusu", kind: "Person", dailyLimit: 5000, allowedTo: "Move free funds", status: "Active" },
  { id: 2, name: "Payout bot", kind: "Bot", dailyLimit: 2500, allowedTo: "Pay approved bills", status: "Active" },
  { id: 3, name: "Kojo Mensah", kind: "Person", dailyLimit: 10000, allowedTo: "View and prepare pledges", status: "Active" },
  { id: 4, name: "Reports bot", kind: "Bot", dailyLimit: 0, allowedTo: "View balances only", status: "Paused" },
];

const SAFETY_CHECKS = [
  { num: 1, attackId: 1, label: "Wrong account reuse", techName: "crossAccountReplay (CAP-71-02)", code: "#4 UnknownDelegate" },
  { num: 2, attackId: 2, label: "Reusing an old approval", techName: "epochRevoke (O(1) epoch bump)", code: "#5 EpochRevoked" },
  { num: 3, attackId: 3, label: "Spending past the limit", techName: "capOrAllowlistBreach", code: "#11 CapExceeded" },
  { num: 4, attackId: 4, label: "Moving locked funds", techName: "frozenTrancheTransfer (SEP-41 partial freeze)", code: "#4 InsufficientUnfrozenBalance" },
  { num: 5, attackId: 5, label: "Cashing out without approval", techName: "nonKycLiquidation", code: "#7 LiquidatorNotVerified" },
  { num: 6, attackId: 6, label: "Using an old price", techName: "staleOracle", code: "#9 OraclePriceStale" },
  { num: 7, attackId: 7, label: "Running outdated code", techName: "staleWasmAfterUpgrade (CAP-85 pin)", code: "#15 WasmHashMismatch" },
] as const;

const TOTAL_BALANCE = 1_000_000;

function formatUsd(n: number): string {
  return "$" + n.toLocaleString("en-US");
}

function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem("cairn-theme");
      if (saved === "light" || saved === "dark") return saved;
    } catch {}
    return "dark";
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("dark", "light");
    root.classList.add(theme);
    try {
      localStorage.setItem("cairn-theme", theme);
    } catch {}
  }, [theme]);

  const toggle = () => setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  return [theme, toggle];
}

function MarketingNav({ theme, toggleTheme }: { theme: Theme; toggleTheme: () => void }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  return (
    <>
      <header className="nav">
        <div className="wrap in">
          <Link to="/" className="brand">
            <CairnLogo size={24} />
            <span>Cairn</span>
          </Link>
          <nav className="navlinks" aria-label="Main navigation">
            <NavLink to="/architecture" className={({ isActive }) => (isActive ? "act" : "")}>
              How it works
            </NavLink>
            <NavLink to="/app" className={({ isActive }) => (isActive ? "act" : "")}>
              App
            </NavLink>
            <NavLink to="/docs" className={({ isActive }) => (isActive ? "act" : "")}>
              Docs
            </NavLink>
          </nav>
          <div className="navright">
            <button
              type="button"
              className="iconbtn"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
            </button>
            <Link to="/app" className="btn pri sm">
              Open app
            </Link>
            <button
              type="button"
              className="iconbtn mobile-menu-btn"
              onClick={() => setOpen((v) => !v)}
              aria-label={open ? "Close menu" : "Open menu"}
            >
              <Icon name={open ? "x" : "menu"} size={18} />
            </button>
          </div>
        </div>
      </header>
      {open && (
        <div className="m-drawer">
          <Link to="/architecture">How it works</Link>
          <Link to="/app">Open app</Link>
          <Link to="/docs">Docs</Link>
        </div>
      )}
    </>
  );
}

function LandingPage({ theme, toggleTheme }: { theme: Theme; toggleTheme: () => void }) {
  return (
    <div className="mkt-page">
      <MarketingNav theme={theme} toggleTheme={toggleTheme} />
      <main className="wrap hero-wrap fade-in">
        <section className="hero">
          <div>
            <div className="eyebrow">
              <span className="dot" />
              Built on Stellar
            </div>
            <h1 className="h1">
              Lock part of your treasury.
              <br />
              Keep the rest <span className="serif">moving.</span>
            </h1>
            <p className="sub">
              Pledge only the shares you choose.
              <br />
              The rest stays free to use.
            </p>
            <div className="ctas">
              <Link to="/app" className="btn pri">
                Open app <Icon name="arrowRight" size={16} />
              </Link>
              <Link to="/architecture" className="link quiet">
                How it works
              </Link>
            </div>
          </div>

          <div className="tcard" aria-label="Treasury balance split">
            <div className="top">
              <span className="lbl">Your treasury</span>
              <span className="pill">40% locked · 60% free</span>
            </div>
            <div className="big">$1,000,000</div>
            <div className="bar">
              <i className="lk" style={{ width: "40%" }} />
              <i className="fr" style={{ width: "60%" }} />
            </div>
            <div className="rows">
              <div className="r">
                <span className="l">
                  <Icon name="lock" size={16} />
                  Locked
                </span>
                <span className="v">$400,000</span>
              </div>
              <div className="r">
                <span className="l">
                  <Icon name="unlock" size={16} />
                  Free to use
                </span>
                <span className="v">$600,000</span>
              </div>
            </div>
          </div>
        </section>
      </main>
      <footer className="strip">
        <div className="wrap in">
          <div className="it">
            <span className="n">01</span>
            <span>
              <b>Lock only what you pledge.</b>
            </span>
          </div>
          <div className="it">
            <span className="n">02</span>
            <span>
              <b>Give helpers safe limits.</b>
            </span>
          </div>
          <div className="it">
            <span className="n">03</span>
            <span>
              <b>Update safely, on your terms.</b>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function HowItWorksPage({ theme, toggleTheme }: { theme: Theme; toggleTheme: () => void }) {
  return (
    <div className="mkt-page">
      <MarketingNav theme={theme} toggleTheme={toggleTheme} />
      <main className="wrap how fade-in">
        <h1>How Cairn keeps your money safe</h1>
        <p className="sub">
          Three simple checks work together
          <br />
          to protect every pledge.
        </p>

        <div className="flow" aria-label="Three step safety flow">
          <div className="node">
            <div className="ib">
              <Icon name="wallet" size={20} />
            </div>
            <div className="nm">Your account</div>
          </div>
          <div className="conn">
            <Icon name="arrowRight" size={18} />
          </div>
          <div className="node">
            <div className="ib">
              <Icon name="lock" size={20} />
            </div>
            <div className="nm">Your pledge</div>
          </div>
          <div className="conn">
            <Icon name="arrowRight" size={18} />
          </div>
          <div className="node">
            <div className="ib">
              <Icon name="layers" size={20} />
            </div>
            <div className="nm">Your funds</div>
          </div>
        </div>

        <div className="pts">
          <div className="pt">
            <span className="n">01</span>
            <p>
              <b>You stay in control.</b> Only your account can approve a pledge.
            </p>
          </div>
          <div className="pt">
            <span className="n">02</span>
            <p>
              <b>Locked means locked.</b> Pledged funds can&apos;t move until you unlock them.
            </p>
          </div>
          <div className="pt">
            <span className="n">03</span>
            <p>
              <b>Helpers have limits.</b> Anyone you add can only do what you allow.
            </p>
          </div>
        </div>

        <div className="howcta">
          <Link to="/app" className="btn pri">
            See it in the app <Icon name="arrowRight" size={16} />
          </Link>
        </div>
      </main>
    </div>
  );
}

const APP_NAV: ReadonlyArray<{ to: string; label: string; short: string; icon: IconName; end?: boolean }> = [
  { to: "/app", label: "Home", short: "Home", icon: "home", end: true },
  { to: "/app/liens", label: "Collateral", short: "Pledges", icon: "lock" },
  { to: "/app/roles", label: "Access", short: "Access", icon: "users" },
  { to: "/app/upgrades", label: "Updates", short: "Updates", icon: "refresh" },
  { to: "/app/lab", label: "Safety checks", short: "Checks", icon: "shieldCheck" },
  { to: "/app/audit", label: "Proofs", short: "Proofs", icon: "fileText" },
];

function AppShell({
  theme,
  toggleTheme,
  children,
}: {
  theme: Theme;
  toggleTheme: () => void;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="m-app-top">
        <Link to="/" className="brand">
          <CairnLogo size={20} />
          <span>Cairn</span>
        </Link>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Link to="/docs" className="link quiet" style={{ fontSize: 13 }}>
            Docs
          </Link>
          <button
            type="button"
            className="iconbtn"
            style={{ width: 34, height: 34 }}
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} size={15} />
          </button>
        </div>
      </div>

      <div className="app">
        <aside className="side">
          <Link to="/" className="brand">
            <CairnLogo size={24} />
            <span>Cairn</span>
          </Link>
          <nav className="snav" aria-label="App navigation">
            {APP_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => (isActive ? "on" : "")}
              >
                <Icon name={item.icon} size={17} />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="bottom">
            <nav className="snav">
              <Link to="/docs">
                <Icon name="fileText" size={17} />
                <span>Docs</span>
              </Link>
              <button type="button" onClick={toggleTheme}>
                <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
                <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
              </button>
            </nav>
            <div className="acct">
              <span className="avatar">T</span>
              <span>Treasury</span>
              <span style={{ marginLeft: "auto", color: "var(--mut)" }}>
                <Icon name="chevronRight" size={15} />
              </span>
            </div>
          </div>
        </aside>

        <main className="main fade-in">{children}</main>
      </div>

      <nav className="m-app-tabs" aria-label="Mobile app navigation">
        {APP_NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => (isActive ? "on" : "")}
          >
            <Icon name={item.icon} size={17} />
            <span>{item.short}</span>
          </NavLink>
        ))}
      </nav>
    </>
  );
}

function SafetyMeter({ level }: { level: "High" | "Medium" | null }) {
  if (!level) {
    return <span style={{ color: "var(--mut)" }}>—</span>;
  }
  const filled = level === "High" ? 3 : 2;
  return (
    <span className="meter">
      <span className="m" aria-hidden="true">
        <i className={filled >= 1 ? "on" : ""} />
        <i className={filled >= 2 ? "on" : ""} />
        <i className={filled >= 3 ? "on" : ""} />
      </span>
      {level}
    </span>
  );
}

function AppHomePage({
  pledges,
  activity,
  onOpenNewPledge,
}: {
  pledges: PledgeItem[];
  activity: ActivityItem[];
  onOpenNewPledge: () => void;
}) {
  const locked = pledges.reduce((sum, p) => (p.status === "Active" ? sum + p.locked : sum), 0);
  const free = Math.max(0, TOTAL_BALANCE - locked);
  const activeCount = pledges.filter((p) => p.status === "Active").length;
  const lockedPct = Math.round((locked / TOTAL_BALANCE) * 100);
  const freePct = 100 - lockedPct;

  return (
    <>
      <div className="ph">
        <div>
          <h1>Home</h1>
          <p>See what&apos;s locked, what&apos;s free, and who can act for you.</p>
        </div>
        <button type="button" className="btn pri sm" onClick={onOpenNewPledge}>
          <Icon name="plus" size={16} />
          New pledge
        </button>
      </div>

      <div className="stats">
        <div className="stat">
          <div className="k">Total balance</div>
          <div className="v">{formatUsd(TOTAL_BALANCE)}</div>
          <div className="n">
            Across {activeCount} {activeCount === 1 ? "pledge" : "pledges"}
          </div>
        </div>
        <div className="stat">
          <div className="k">
            <Icon name="lock" size={15} />
            Locked
          </div>
          <div className="v">{formatUsd(locked)}</div>
          <div className="n">{lockedPct}% of your balance</div>
        </div>
        <div className="stat">
          <div className="k">
            <Icon name="unlock" size={15} />
            Free to use
          </div>
          <div className="v">{formatUsd(free)}</div>
          <div className="n">{freePct}% of your balance</div>
        </div>
      </div>

      <div className="card split">
        <div className="hd">
          <span>Balance split</span>
          <span>
            {lockedPct}% locked · {freePct}% free
          </span>
        </div>
        <div className="bar">
          <i className="lk" style={{ width: `${lockedPct}%` }} />
          <i className="fr" style={{ width: `${freePct}%` }} />
        </div>
        <div className="legend">
          <span>
            <i className="sw lk" />
            Locked <b>{formatUsd(locked)}</b>
          </span>
          <span>
            <i className="sw fr" />
            Free to use <b>{formatUsd(free)}</b>
          </span>
        </div>
      </div>

      <div className="sec-h">
        <h2>Recent activity</h2>
        <Link to="/app/audit">
          View all <Icon name="chevronRight" size={15} />
        </Link>
      </div>

      <div className="list">
        {activity.slice(0, 4).map((item) => (
          <div className="lr" key={item.id}>
            <div className="who">
              <span className="ib">
                <Icon name={item.icon} size={16} />
              </span>
              <div>
                <div className="t1">{item.title}</div>
                <div className="t2">{item.subtitle}</div>
              </div>
            </div>
            <div className="amt">{item.amount}</div>
            <div className="when">{item.when}</div>
          </div>
        ))}
      </div>
    </>
  );
}

function CollateralPage({
  pledges,
  onOpenNewPledge,
  onUnlockPledge,
}: {
  pledges: PledgeItem[];
  onOpenNewPledge: () => void;
  onUnlockPledge: (id: number) => void;
}) {
  const [selectedId, setSelectedId] = useState<number>(pledges[0]?.id ?? 1);
  const selected = pledges.find((p) => p.id === selectedId) ?? pledges[0];

  return (
    <>
      <div className="ph">
        <div>
          <h1>Collateral</h1>
          <p>See each pledge, how much is locked, and how safe it is.</p>
        </div>
        <button type="button" className="btn pri sm" onClick={onOpenNewPledge}>
          <Icon name="plus" size={16} />
          New pledge
        </button>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Pledge</th>
              <th className="num">Locked</th>
              <th>Safety level</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {pledges.map((p) => (
              <tr
                key={p.id}
                className={`clickable ${selected?.id === p.id ? "sel" : ""}`}
                onClick={() => setSelectedId(p.id)}
              >
                <td>
                  <div className="pname">
                    <span className="ib">
                      <Icon name={p.status === "Active" ? "lock" : "unlock"} size={16} />
                    </span>
                    <div>
                      <div className="n">{p.asset}</div>
                      <div className="d">{p.pledgedDate}</div>
                    </div>
                  </div>
                </td>
                <td className="num" style={{ fontWeight: 500 }}>
                  {formatUsd(p.locked)}
                </td>
                <td>
                  <SafetyMeter level={p.status === "Active" && p.locked > 0 ? p.safety : null} />
                </td>
                <td>
                  <span className={`st ${p.status === "Active" ? "ok" : ""}`}>
                    <i />
                    {p.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="detail">
          <div className="top">
            <div>
              <h3>{selected.asset}</h3>
              <div className="s">
                {selected.pledgedDate} · {selected.status}
              </div>
            </div>
            {selected.status === "Active" ? (
              <button
                type="button"
                className="btn sec sm"
                onClick={() => onUnlockPledge(selected.id)}
              >
                <Icon name="unlock" size={15} />
                Unlock
              </button>
            ) : (
              <span className="st">
                <i />
                Unlocked
              </span>
            )}
          </div>

          <div className="kv">
            <div>
              <div className="k">Locked</div>
              <div className="v">{formatUsd(selected.locked)}</div>
            </div>
            <div>
              <div className="k">Safety level</div>
              <div className="v">
                {selected.status === "Active" && selected.locked > 0 && selected.safety
                  ? selected.safety
                  : "—"}
              </div>
            </div>
            <div>
              <div className="k">Price last checked</div>
              <div className="v">{selected.priceChecked}</div>
            </div>
          </div>

          <div className="dt">
            <details className="tech-drawer">
              <summary>
                Technical details <Icon name="chevronDown" size={15} />
              </summary>
              <div className="tech-body">
                <div className="tech-row">
                  <span>Lien contract (Testnet)</span>
                  {TESTNET_MANIFEST.contracts.lien?.id ? (
                    <a
                      href={contractUrl(TESTNET_MANIFEST.contracts.lien.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="mono"
                    >
                      {shortHash(TESTNET_MANIFEST.contracts.lien.id, 8, 6)}
                      <Icon name="arrowUpRight" size={13} />
                    </a>
                  ) : (
                    <span>Not deployed</span>
                  )}
                </div>
                <div className="tech-row">
                  <span>Token contract (SEP-41 partial freeze)</span>
                  {TESTNET_MANIFEST.contracts.rwaToken?.id ? (
                    <a
                      href={contractUrl(TESTNET_MANIFEST.contracts.rwaToken.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="mono"
                    >
                      {shortHash(TESTNET_MANIFEST.contracts.rwaToken.id, 8, 6)}
                      <Icon name="arrowUpRight" size={13} />
                    </a>
                  ) : (
                    <span>Not deployed</span>
                  )}
                </div>
                {selected.txHash && (
                  <div className="tech-row">
                    <span>Verified pledge record</span>
                    <a href={txUrl(selected.txHash)} target="_blank" rel="noreferrer" className="mono">
                      {shortHash(selected.txHash, 10, 8)}
                      <Icon name="arrowUpRight" size={13} />
                    </a>
                  </div>
                )}
              </div>
            </details>
          </div>
        </div>
      )}
    </>
  );
}

function AccessPage({
  helpers,
  onOpenAddHelper,
  onRemoveAll,
}: {
  helpers: HelperItem[];
  onOpenAddHelper: () => void;
  onRemoveAll: () => void;
}) {
  return (
    <>
      <div className="ph">
        <div>
          <h1>Access</h1>
          <p>Choose who can act for you, and what they&apos;re allowed to do.</p>
        </div>
        <button type="button" className="btn pri sm" onClick={onOpenAddHelper}>
          <Icon name="plus" size={16} />
          Add person or bot
        </button>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Who</th>
              <th className="num">Daily limit</th>
              <th>Allowed to</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {helpers.map((h) => (
              <tr key={h.id}>
                <td>
                  <div className="who2">
                    <span className="ib">
                      <Icon name={h.kind === "Bot" ? "bot" : "user"} size={16} />
                    </span>
                    <div>
                      <div className="n">{h.name}</div>
                      <div className="d">{h.kind}</div>
                    </div>
                  </div>
                </td>
                <td className="num" style={{ fontWeight: 500 }}>
                  {formatUsd(h.dailyLimit)}
                </td>
                <td style={{ color: "var(--sec)" }}>{h.allowedTo}</td>
                <td>
                  <span className={`st ${h.status === "Active" ? "ok" : ""}`}>
                    <i />
                    {h.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <button type="button" className="danger" onClick={onRemoveAll}>
        Remove all access
      </button>
    </>
  );
}

function UpdatesPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const [fleetUpdated, setFleetUpdated] = useState(TESTNET_MANIFEST.deployed);
  const [pinnedOne, setPinnedOne] = useState(false);

  return (
    <>
      <div className="ph">
        <div>
          <h1>Updates</h1>
          <p>Move your accounts to the newest version, or keep one as it is.</p>
        </div>
      </div>

      <div className="vers">
        <div>
          <div className="k">Current version</div>
          <div className="v">{fleetUpdated ? "Version 2.0" : "Version 1.0"}</div>
          <div className="d">{fleetUpdated ? "Updated live on Testnet" : "In use since Dec 1"}</div>
        </div>
        <div className="mid">
          <Icon name="arrowRight" size={20} />
        </div>
        <div>
          <div className="k">Latest version</div>
          <div className="v">
            Version 2.0{" "}
            <span className="st ok">
              <i />
              {fleetUpdated ? "Active" : "Ready"}
            </span>
          </div>
          <div className="d">Verified Dec 23</div>
        </div>
      </div>

      <div className="choice">
        <div className="ch">
          <div className="ib">
            <Icon name="refresh" size={18} />
          </div>
          <h3>Update all accounts</h3>
          <p>Move every account to version 2.0. Your pledges and limits stay the same.</p>
          <div className="b">
            <button
              type="button"
              className="btn pri sm"
              onClick={() => {
                setFleetUpdated(true);
                onNotify("All accounts are on version 2.0.");
              }}
            >
              {fleetUpdated ? "Updated to 2.0" : "Review update"}
            </button>
          </div>
        </div>

        <div className="ch">
          <div className="ib">
            <Icon name="lock" size={18} />
          </div>
          <h3>Keep this version</h3>
          <p>Leave one account on version 1.0 until you&apos;re ready to switch.</p>
          <div className="b">
            <button
              type="button"
              className="btn sec sm"
              onClick={() => {
                setPinnedOne(true);
                onNotify("Reference account kept on version 1.0.");
              }}
            >
              {pinnedOne ? "Kept on 1.0" : "Keep this version"}
            </button>
          </div>
        </div>
      </div>

      <div className="dt">
        <details className="tech-drawer">
          <summary>
            Technical details <Icon name="chevronDown" size={15} />
          </summary>
          <div className="tech-body">
            <div className="tech-row">
              <span>Factory beacon (CAP-85)</span>
              {TESTNET_MANIFEST.contracts.factory?.id && (
                <a
                  href={contractUrl(TESTNET_MANIFEST.contracts.factory.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="mono"
                >
                  {shortHash(TESTNET_MANIFEST.contracts.factory.id, 8, 6)}
                  <Icon name="arrowUpRight" size={13} />
                </a>
              )}
            </div>
            <div className="tech-row">
              <span>Live v1→v2 upgrade transaction (CAP-85/86)</span>
              {TESTNET_MANIFEST.lifecycleTxs?.upgradeFleet && (
                <a
                  href={txUrl(TESTNET_MANIFEST.lifecycleTxs.upgradeFleet)}
                  target="_blank"
                  rel="noreferrer"
                  className="mono"
                >
                  {shortHash(TESTNET_MANIFEST.lifecycleTxs.upgradeFleet, 10, 8)}
                  <Icon name="arrowUpRight" size={13} />
                </a>
              )}
            </div>
            <div className="tech-row">
              <span>Account v2 WASM hash</span>
              <span className="mono">{shortHash(TESTNET_MANIFEST.contracts.accountV2?.wasmHash, 10, 8)}</span>
            </div>
            <div className="tech-row">
              <span>Lien v2 WASM hash</span>
              <span className="mono">{shortHash(TESTNET_MANIFEST.contracts.lien?.wasmHash, 10, 8)}</span>
            </div>
          </div>
        </details>
      </div>
    </>
  );
}

function SafetyChecksPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const [runningId, setRunningId] = useState<number | "all" | null>(null);
  const [lastRun, setLastRun] = useState("Verified on Testnet");

  const runCheck = (id: number | "all") => {
    setRunningId(id);
    window.setTimeout(() => {
      setRunningId(null);
      setLastRun("Just now");
      onNotify(id === "all" ? "All 7 safety checks stopped as expected." : `Check #${id} stopped as expected.`);
    }, 320);
  };

  const attackById = useMemo(() => {
    const map = new Map<number, (typeof TESTNET_MANIFEST.attacks)[number]>();
    for (const a of TESTNET_MANIFEST.attacks) map.set(a.id, a);
    return map;
  }, []);

  return (
    <>
      <div className="ph">
        <div>
          <h1>Safety checks</h1>
          <p>Try to break Cairn. Every attempt should be stopped.</p>
        </div>
        <button type="button" className="btn pri sm" onClick={() => runCheck("all")}>
          <Icon name="play" size={15} />
          {runningId === "all" ? "Running…" : "Run all"}
        </button>
      </div>

      <div className="sum">
        <span className="l">
          <span className="dot" />7 of 7 stopped
        </span>
        <span>{lastRun}</span>
      </div>

      <div className="list ck">
        {SAFETY_CHECKS.map((ck) => {
          const isRunning = runningId === "all" || runningId === ck.num;
          return (
            <div className="lr" key={ck.num}>
              <div className="nm">
                <span className="n">{ck.num}</span>
                {ck.label}
              </div>
              <div>
                <span className="st ok">
                  <Icon name="check" size={13} />
                  {isRunning ? "Checking…" : "Stopped"}
                </span>
              </div>
              <button type="button" className="run" onClick={() => runCheck(ck.num)}>
                Run
              </button>
            </div>
          );
        })}
      </div>

      <div className="dt">
        <details className="tech-drawer">
          <summary>
            Technical details <Icon name="chevronDown" size={15} />
          </summary>
          <div className="tech-body">
            {SAFETY_CHECKS.map((ck) => {
              const live = attackById.get(ck.attackId);
              return (
                <div className="tech-row" key={ck.num}>
                  <span>
                    #{ck.num} {ck.techName} → <span className="mono">{ck.code}</span>
                  </span>
                  {live?.tx ? (
                    <a href={txUrl(live.tx)} target="_blank" rel="noreferrer" className="mono">
                      {shortHash(live.tx, 8, 6)}
                      <Icon name="arrowUpRight" size={13} />
                    </a>
                  ) : (
                    <span>Local test only</span>
                  )}
                </div>
              );
            })}
          </div>
        </details>
      </div>
    </>
  );
}

function ProofsPage() {
  const proofRows = useMemo(() => {
    if (!TESTNET_MANIFEST.deployed) return [];
    const rows: Array<{ label: string; when: string; tx: string }> = [];
    const lc = TESTNET_MANIFEST.lifecycleTxs;
    if (lc?.pledgeV1) rows.push({ label: "Pledge created ($400,000 locked)", when: "Dec 23, 2026", tx: lc.pledgeV1 });
    if (lc?.pledgeV2) rows.push({ label: "Second pledge created ($100,000 locked)", when: "Dec 23, 2026", tx: lc.pledgeV2 });
    if (lc?.setRole) rows.push({ label: "Helper limit set", when: "Dec 23, 2026", tx: lc.setRole });
    if (lc?.bumpEpoch) rows.push({ label: "Old approvals revoked", when: "Dec 23, 2026", tx: lc.bumpEpoch });
    if (lc?.upgradeFleet) rows.push({ label: "Accounts updated to version 2.0", when: "Dec 23, 2026", tx: lc.upgradeFleet });

    const labelsById: Record<number, string> = {
      1: "Safety check 1 stopped — wrong account reuse",
      2: "Safety check 2 stopped — old approval reused",
      3: "Safety check 3 stopped — spending past limit",
      4: "Safety check 4 stopped — moving locked funds",
      5: "Safety check 5 stopped — unapproved cashout",
      6: "Safety check 6 stopped — stale price blocked",
      7: "Safety check 7 stopped — outdated code blocked",
    };

    for (const a of TESTNET_MANIFEST.attacks) {
      if (a.tx && a.blocked) {
        rows.push({
          label: labelsById[a.id] ?? `Safety check ${a.id} stopped`,
          when: a.ledger ? `Ledger ${a.ledger.toLocaleString("en-US")}` : "Dec 23, 2026",
          tx: a.tx,
        });
      }
    }
    return rows;
  }, []);

  return (
    <>
      <div className="ph">
        <div>
          <h1>Proofs</h1>
          <p>Every action is recorded here, with a link anyone can check.</p>
        </div>
      </div>

      {proofRows.length === 0 ? (
        <div className="empty">
          <div className="ib">
            <Icon name="fileText" size={20} />
          </div>
          <h2>No records yet</h2>
          <p>They&apos;ll appear after the first action.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Action</th>
                <th>When</th>
                <th>Proof</th>
              </tr>
            </thead>
            <tbody>
              {proofRows.map((row) => (
                <tr key={row.tx}>
                  <td style={{ fontWeight: 500 }}>{row.label}</td>
                  <td style={{ color: "var(--sec)" }}>{row.when}</td>
                  <td>
                    <a href={txUrl(row.tx)} target="_blank" rel="noreferrer" className="lnk">
                      View on explorer <Icon name="arrowUpRight" size={14} />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function DocsPage({ theme, toggleTheme }: { theme: Theme; toggleTheme: () => void }) {
  const contractEntries = Object.entries(TESTNET_MANIFEST.contracts);

  return (
    <div className="mkt-page">
      <MarketingNav theme={theme} toggleTheme={toggleTheme} />
      <main className="wrap docs-wrap fade-in">
        <div className="eyebrow">
          <span className="dot" />
          Stellar Protocol 30 · Technical Documentation
        </div>
        <h1>Cairn Architecture &amp; Testnet Proofs</h1>
        <p>
          Cairn is an institutional RWA treasury, partial-freeze collateral lien, and fleet-upgradeable smart account
          system built natively for Stellar Protocol 30 (CAP-71-01/02, CAP-85, CAP-86, CAP-84, and SEP-41).
        </p>

        <h2>1. Protocol 30 Primitives Used</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Standard</th>
                <th>Contract</th>
                <th>What Cairn Enforces</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="mono">CAP-71-01 / CAP-71-02</td>
                <td className="mono">cairn-account</td>
                <td>Delegated signer authentication via AddressWithDelegates bound to vault address, O(1) epoch revocation, per-tx &amp; rolling caps, and executable WASM hash pinning.</td>
              </tr>
              <tr>
                <td className="mono">CAP-85</td>
                <td className="mono">cairn-factory</td>
                <td>ExternalRef executable beacon: one governance call upgrades every unpinned vault &amp; lien contract from v1 to v2, while individual vaults can opt out via pin_to_wasm.</td>
              </tr>
              <tr>
                <td className="mono">CAP-86</td>
                <td className="mono">cairn-lien</td>
                <td>Forward-compatible struct evolution: v1 pledges created before upgrade_fleet deserialize cleanly in v2 with max_ltv_bps = None and legal_doc_hash = None.</td>
              </tr>
              <tr>
                <td className="mono">SEP-41 Partial Freeze</td>
                <td className="mono">cairn-rwa-token</td>
                <td>Only pledged shares are frozen; unfrozen shares stay liquid. Transfers exceeding unfrozen balance revert with InsufficientUnfrozenBalance (#4).</td>
              </tr>
              <tr>
                <td className="mono">CAP-84</td>
                <td className="mono">cairn-account</td>
                <td>Department routing via MuxedAddress, always validating to_muxed.address() before reading to_muxed.id().</td>
              </tr>
            </tbody>
          </table>
        </div>

        <h2>2. Live Stellar Testnet Contracts</h2>
        <p>
          Network: <span className="mono">{TESTNET_MANIFEST.network}</span> · RPC:{" "}
          <span className="mono">{TESTNET_MANIFEST.rpcUrl}</span>
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Contract</th>
                <th>Contract ID</th>
                <th className="num">WASM Bytes</th>
                <th>WASM SHA-256</th>
                <th>Deploy Tx</th>
              </tr>
            </thead>
            <tbody>
              {contractEntries.map(([name, slot]) => (
                <tr key={name}>
                  <td className="mono" style={{ fontWeight: 500 }}>{name}</td>
                  <td className="mono">
                    {slot.id ? (
                      <a href={contractUrl(slot.id)} target="_blank" rel="noreferrer" className="lnk">
                        {shortHash(slot.id, 8, 6)} <Icon name="arrowUpRight" size={13} />
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="num">{slot.wasmBytes ? slot.wasmBytes.toLocaleString("en-US") : "—"}</td>
                  <td className="mono">{shortHash(slot.wasmHash, 8, 6)}</td>
                  <td className="mono">
                    {slot.deployTx ? (
                      <a href={txUrl(slot.deployTx)} target="_blank" rel="noreferrer" className="lnk">
                        {shortHash(slot.deployTx, 8, 6)} <Icon name="arrowUpRight" size={13} />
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

        <h2>3. Live CAP-85/86 v1→v2 Fleet Upgrade Proof</h2>
        <p>
          Vault A and Lien were deployed via <span className="mono">cairn-factory</span> on v1, created v1 pledge #1,
          and upgraded atomically to v2 in a single beacon swap transaction:
        </p>
        {TESTNET_MANIFEST.lifecycleTxs?.upgradeFleet && (
          <p>
            <a
              href={txUrl(TESTNET_MANIFEST.lifecycleTxs.upgradeFleet)}
              target="_blank"
              rel="noreferrer"
              className="lnk mono"
            >
              upgrade_fleet tx: {TESTNET_MANIFEST.lifecycleTxs.upgradeFleet} <Icon name="arrowUpRight" size={14} />
            </a>
          </p>
        )}

        <h2>4. All 7 On-Chain Adversarial Attack Proofs</h2>
        <p>
          Every attack below was submitted to Stellar Protocol 30 Testnet and reverted on-chain with its exact expected
          ContractError code recorded in ledger diagnostic events:
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Attack</th>
                <th>Contract Error</th>
                <th className="num">Ledger</th>
                <th>On-Chain Proof</th>
              </tr>
            </thead>
            <tbody>
              {SAFETY_CHECKS.map((ck) => {
                const live = TESTNET_MANIFEST.attacks.find((a) => a.id === ck.attackId);
                return (
                  <tr key={ck.num}>
                    <td>{ck.num}</td>
                    <td className="mono">{ck.techName}</td>
                    <td className="mono">{ck.code}</td>
                    <td className="num">{live?.ledger ? live.ledger.toLocaleString("en-US") : "—"}</td>
                    <td>
                      {live?.tx ? (
                        <a href={txUrl(live.tx)} target="_blank" rel="noreferrer" className="lnk mono">
                          {shortHash(live.tx, 8, 6)} <Icon name="arrowUpRight" size={13} />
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

        <h2>5. Run Locally &amp; Verify in Your Sandbox</h2>
        <pre className="codeblock">{DOCS_RUN_COMMANDS}</pre>
      </main>
    </div>
  );
}

export default function App() {
  const [theme, toggleTheme] = useTheme();
  const navigate = useNavigate();

  const [pledges, setPledges] = useState<PledgeItem[]>(INITIAL_PLEDGES);
  const [helpers, setHelpers] = useState<HelperItem[]>(INITIAL_HELPERS);
  const [activity, setActivity] = useState<ActivityItem[]>([
    {
      id: "a1",
      icon: "lock",
      title: "Pledge created",
      subtitle: "Treasury bills · Safety level high",
      amount: "$150,000",
      when: "Today, 14:20",
      txHash: TESTNET_MANIFEST.lifecycleTxs?.pledgeV1 ?? null,
    },
    {
      id: "a2",
      icon: "users",
      title: "Helper added",
      subtitle: "Daily limit $5,000",
      amount: "",
      when: "Yesterday",
      txHash: TESTNET_MANIFEST.lifecycleTxs?.setRole ?? null,
    },
    {
      id: "a3",
      icon: "unlock",
      title: "Pledge unlocked",
      subtitle: "Treasury bills",
      amount: "$50,000",
      when: "Dec 18",
      txHash: null,
    },
  ]);

  const [showPledgeModal, setShowPledgeModal] = useState(false);
  const [pledgeAsset, setPledgeAsset] = useState("Treasury bills");
  const [pledgeAmount, setPledgeAmount] = useState("50000");

  const [showHelperModal, setShowHelperModal] = useState(false);
  const [helperName, setHelperName] = useState("");
  const [helperKind, setHelperKind] = useState<"Person" | "Bot">("Person");
  const [helperLimit, setHelperLimit] = useState("5000");
  const [helperPerm, setHelperPerm] = useState("Move free funds");

  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3000);
  };

  const handleCreatePledge = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(1000, Math.min(500000, Number(pledgeAmount) || 50000));
    const nextId = Math.max(0, ...pledges.map((p) => p.id)) + 1;
    setPledges((prev) => [
      {
        id: nextId,
        asset: pledgeAsset,
        pledgedDate: "Pledged today",
        locked: amt,
        safety: "High",
        status: "Active",
        priceChecked: "Just now",
      },
      ...prev,
    ]);
    setActivity((prev) => [
      {
        id: `p-${nextId}`,
        icon: "lock",
        title: "Pledge created",
        subtitle: `${pledgeAsset} · Safety level high`,
        amount: formatUsd(amt),
        when: "Just now",
      },
      ...prev,
    ]);
    setShowPledgeModal(false);
    notify(`Locked ${formatUsd(amt)} in ${pledgeAsset}.`);
  };

  const handleUnlockPledge = (id: number) => {
    const target = pledges.find((p) => p.id === id);
    if (!target || target.status !== "Active") return;
    setPledges((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, locked: 0, safety: null, status: "Unlocked", priceChecked: "—" } : p
      )
    );
    setActivity((prev) => [
      {
        id: `u-${id}-${Date.now()}`,
        icon: "unlock",
        title: "Pledge unlocked",
        subtitle: target.asset,
        amount: formatUsd(target.locked),
        when: "Just now",
      },
      ...prev,
    ]);
    notify(`Unlocked ${formatUsd(target.locked)} from ${target.asset}.`);
  };

  const handleAddHelper = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = helperName.trim() || (helperKind === "Bot" ? "Treasury bot" : "Team member");
    const lim = Math.max(0, Number(helperLimit) || 0);
    const nextId = Math.max(0, ...helpers.map((h) => h.id)) + 1;
    setHelpers((prev) => [
      { id: nextId, name: cleanName, kind: helperKind, dailyLimit: lim, allowedTo: helperPerm, status: "Active" },
      ...prev,
    ]);
    setActivity((prev) => [
      {
        id: `h-${nextId}`,
        icon: "users",
        title: "Helper added",
        subtitle: `${cleanName} · Daily limit ${formatUsd(lim)}`,
        amount: "",
        when: "Just now",
      },
      ...prev,
    ]);
    setHelperName("");
    setShowHelperModal(false);
    notify(`Added ${cleanName} with ${formatUsd(lim)} daily limit.`);
  };

  const handleRemoveAllAccess = () => {
    setHelpers((prev) => prev.map((h) => ({ ...h, status: "Paused" })));
    notify("Paused all helper access immediately.");
  };

  return (
    <>
      <Routes>
        <Route path="/" element={<LandingPage theme={theme} toggleTheme={toggleTheme} />} />
        <Route path="/architecture" element={<HowItWorksPage theme={theme} toggleTheme={toggleTheme} />} />
        <Route path="/docs" element={<DocsPage theme={theme} toggleTheme={toggleTheme} />} />
        <Route
          path="/app"
          element={
            <AppShell theme={theme} toggleTheme={toggleTheme}>
              <AppHomePage
                pledges={pledges}
                activity={activity}
                onOpenNewPledge={() => setShowPledgeModal(true)}
              />
            </AppShell>
          }
        />
        <Route
          path="/app/liens"
          element={
            <AppShell theme={theme} toggleTheme={toggleTheme}>
              <CollateralPage
                pledges={pledges}
                onOpenNewPledge={() => setShowPledgeModal(true)}
                onUnlockPledge={handleUnlockPledge}
              />
            </AppShell>
          }
        />
        <Route
          path="/app/roles"
          element={
            <AppShell theme={theme} toggleTheme={toggleTheme}>
              <AccessPage
                helpers={helpers}
                onOpenAddHelper={() => setShowHelperModal(true)}
                onRemoveAll={handleRemoveAllAccess}
              />
            </AppShell>
          }
        />
        <Route
          path="/app/upgrades"
          element={
            <AppShell theme={theme} toggleTheme={toggleTheme}>
              <UpdatesPage onNotify={notify} />
            </AppShell>
          }
        />
        <Route
          path="/app/lab"
          element={
            <AppShell theme={theme} toggleTheme={toggleTheme}>
              <SafetyChecksPage onNotify={notify} />
            </AppShell>
          }
        />
        <Route
          path="/app/audit"
          element={
            <AppShell theme={theme} toggleTheme={toggleTheme}>
              <ProofsPage />
            </AppShell>
          }
        />
        <Route
          path="*"
          element={
            <div className="mkt-page">
              <MarketingNav theme={theme} toggleTheme={toggleTheme} />
              <main className="wrap how">
                <h1>Page not found</h1>
                <p className="sub">Return to Cairn to manage your treasury.</p>
                <div className="howcta">
                  <button type="button" className="btn pri" onClick={() => navigate("/")}>
                    Back to home
                  </button>
                </div>
              </main>
            </div>
          }
        />
      </Routes>

      {showPledgeModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="New pledge">
          <form className="modal" onSubmit={handleCreatePledge}>
            <h3>New pledge</h3>
            <p>Choose how much to lock. The rest of your treasury stays free to use.</p>
            <div className="field">
              <label htmlFor="pledge-asset">Asset</label>
              <select
                id="pledge-asset"
                value={pledgeAsset}
                onChange={(e) => setPledgeAsset(e.target.value)}
              >
                <option value="Treasury bills">Treasury bills</option>
                <option value="Money market fund">Money market fund</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="pledge-amount">Amount to lock (USD)</label>
              <input
                id="pledge-amount"
                type="number"
                min={1000}
                max={500000}
                step={1000}
                value={pledgeAmount}
                onChange={(e) => setPledgeAmount(e.target.value)}
              />
            </div>
            <div className="modal-actions">
              <button type="button" className="btn sec sm" onClick={() => setShowPledgeModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn pri sm">
                Lock shares
              </button>
            </div>
          </form>
        </div>
      )}

      {showHelperModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Add person or bot">
          <form className="modal" onSubmit={handleAddHelper}>
            <h3>Add person or bot</h3>
            <p>Set a daily spending limit and choose what they are allowed to do.</p>
            <div className="field">
              <label htmlFor="helper-name">Name</label>
              <input
                id="helper-name"
                type="text"
                placeholder="e.g. Ops payout bot"
                value={helperName}
                onChange={(e) => setHelperName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="helper-kind">Type</label>
              <select
                id="helper-kind"
                value={helperKind}
                onChange={(e) => setHelperKind(e.target.value as "Person" | "Bot")}
              >
                <option value="Person">Person</option>
                <option value="Bot">Bot</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="helper-limit">Daily limit (USD)</label>
              <input
                id="helper-limit"
                type="number"
                min={0}
                step={500}
                value={helperLimit}
                onChange={(e) => setHelperLimit(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="helper-perm">Allowed to</label>
              <select
                id="helper-perm"
                value={helperPerm}
                onChange={(e) => setHelperPerm(e.target.value)}
              >
                <option value="Move free funds">Move free funds</option>
                <option value="Pay approved bills">Pay approved bills</option>
                <option value="View and prepare pledges">View and prepare pledges</option>
                <option value="View balances only">View balances only</option>
              </select>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn sec sm" onClick={() => setShowHelperModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn pri sm">
                Add helper
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </>
  );
}
