import { useMemo, useState, type ReactNode } from "react";
import { NavLink, Route, Routes, useNavigate } from "react-router-dom";
import {
  ATTACKS,
  decodeContractError,
  simulateAllAttacks,
  simulateAttack,
  type AttackId,
  type AttackSimulation,
} from "@cairn/sdk";

const DAY1 =
  "Day 1 local build. No Testnet contract IDs exist yet. Balances, hashes, and explorer links stay empty until a real deploy.";

function ThemeToggle() {
  const [dark, setDark] = useState(() => {
    const stored = window.localStorage.getItem("cairn-theme");
    const next = stored === "dark";
    document.documentElement.setAttribute("data-theme", next ? "dark" : "light");
    return next;
  });
  return (
    <button
      className="btn btn-secondary"
      type="button"
      onClick={() => {
        const next = !dark;
        setDark(next);
        document.documentElement.setAttribute("data-theme", next ? "dark" : "light");
        window.localStorage.setItem("cairn-theme", next ? "dark" : "light");
      }}
    >
      {dark ? "Light" : "Dark"}
    </button>
  );
}

function TopNav() {
  const navigate = useNavigate();
  return (
    <header className="topnav">
      <NavLink to="/" className="brand">
        <span className="mark" />
        Cairn
      </NavLink>
      <nav className="navlinks">
        <NavLink to="/architecture">Architecture</NavLink>
        <NavLink to="/app/lab">Attack Lab</NavLink>
        <NavLink to="/app/audit">Testnet Proofs</NavLink>
      </nav>
      <div className="row">
        <span className="pill">Testnet not deployed</span>
        <ThemeToggle />
        <button className="btn btn-primary" type="button" onClick={() => navigate("/app")}>
          Launch Console
        </button>
      </div>
    </header>
  );
}

function Landing() {
  return (
    <>
      <section className="hero">
        <div>
          <h1>Pledge tokenized T-Bills as collateral. Keep the unfrozen shares moving. Pin every delegated signature to exact contract code.</h1>
          <p className="lede">
            Cairn is an institutional treasury and partial-freeze lien desk on Stellar Protocol 30.
            Judges can inspect the local attack lab with no wallet. Live Testnet proofs land on Day 2.
          </p>
          <div className="row">
            <NavLink className="btn btn-primary" to="/app/lab">
              Open Attack Lab
            </NavLink>
            <NavLink className="btn btn-secondary" to="/architecture">
              Read Architecture
            </NavLink>
          </div>
        </div>
        <aside className="card">
          <h2>Local proof widget</h2>
          <p className="muted">{DAY1}</p>
          <p className="mono">network: Stellar Testnet</p>
          <p className="mono">manifest.deployed: false</p>
          <p className="mono">rust tests: 50 passing</p>
          <span className="badge">7 attack helpers ready</span>
        </aside>
      </section>
      <section className="section grid-2">
        <article className="card">
          <h2>Partial-freeze liens</h2>
          <p className="muted">Only the pledged T-Bill tranche is frozen. Unfrozen shares stay transferable.</p>
        </article>
        <article className="card">
          <h2>CAP-71 delegation + WASM pin</h2>
          <p className="muted">Payout bots sign with V2 credentials. The live executable hash and beacon epoch are bound into the call.</p>
        </article>
        <article className="card">
          <h2>CAP-85 / CAP-86 fleet upgrades</h2>
          <p className="muted">Issuers can roll a fleet beacon. A pinned vault keeps its WASM. v1 liens read new fields as None.</p>
        </article>
        <article className="card">
          <h2>Honest scope</h2>
          <p className="muted">Confidential ERC-7984 settlement is a Phase-2 trait. This page does not claim live Testnet metrics.</p>
        </article>
      </section>
    </>
  );
}

function Architecture() {
  return (
    <section className="section">
      <h1>Architecture</h1>
      <p className="muted">
        Factory deploys account and lien vaults through CAP-85 external refs. The account enforces CAP-71
        delegation, CAP-84 routing, and WASM-hash pins. The lien vault freezes a partial T-Bill tranche.
      </p>
      <div className="card" style={{ marginTop: 16 }}>
        <pre className="mono" style={{ margin: 0, whiteSpace: "pre-wrap" }}>
{`cairn-factory --CAP-85--> cairn-account --partial freeze--> cairn-rwa-token
                 \\------> cairn-lien ---- KYC + oracle ----/`}
        </pre>
      </div>
      <div className="table-wrap" style={{ marginTop: 16 }}>
        <table className="table">
          <thead>
            <tr>
              <th>Attack</th>
              <th>Guard</th>
              <th>Rust test</th>
            </tr>
          </thead>
          <tbody>
            {ATTACKS.map((attack) => (
              <tr key={attack.id}>
                <td>{attack.title}</td>
                <td className="mono">
                  {attack.contract} #{attack.expectedCode} {attack.expectedName}
                </td>
                <td className="mono">{attack.rustTest}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="shell">
      <aside className="sidebar">
        <NavLink to="/app" end>
          Overview
        </NavLink>
        <NavLink to="/app/roles">Delegated Roles</NavLink>
        <NavLink to="/app/liens">Collateral Liens</NavLink>
        <NavLink to="/app/upgrades">Fleet Upgrades</NavLink>
        <NavLink to="/app/lab">
          Attack Lab <span className="badge">7 local</span>
        </NavLink>
        <NavLink to="/app/audit">Audit & Proofs</NavLink>
      </aside>
      <div>
        <div className="banner">{DAY1} Network is pinned to Stellar Testnet.</div>
        {children}
      </div>
    </div>
  );
}

function Overview() {
  return (
    <AppShell>
      <main className="page">
        <h1>Treasury overview</h1>
        <p className="muted">KPI cards stay blank until Day 2 reads live Testnet state.</p>
        <div className="kpis" style={{ marginTop: 16 }}>
          {[
            ["Total T-Bill collateral", "—"],
            ["Frozen under liens", "—"],
            ["Active delegated roles", "—"],
            ["Oracle and beacon", "undeployed"],
          ].map(([label, value]) => (
            <article className="card" key={label}>
              <div className="kpi-label">{label}</div>
              <div className="kpi-value">{value}</div>
            </article>
          ))}
        </div>
      </main>
    </AppShell>
  );
}

function Roles() {
  return (
    <AppShell>
      <main className="page">
        <h1>Delegated roles</h1>
        <p className="muted">
          Role grants require a non-zero WASM hash. Epoch bump revokes every standing delegate in one write.
        </p>
        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table className="table">
            <thead>
              <tr>
                <th>Delegate</th>
                <th>Cap</th>
                <th>WASM pin</th>
                <th>Epoch</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={4} className="muted">
                  No live roles. Deploy the factory and account on Day 2 to populate this table.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </main>
    </AppShell>
  );
}

function Liens() {
  return (
    <AppShell>
      <main className="page">
        <h1>Collateral liens</h1>
        <p className="muted">
          A pledge freezes only the posted tranche. Liquidation requires a KYC claim and a fresh oracle quote.
        </p>
        <div className="card" style={{ marginTop: 16 }}>
          <span className="badge">Empty</span>
          <p className="muted">No active liens on a live contract yet.</p>
        </div>
      </main>
    </AppShell>
  );
}

function Upgrades() {
  return (
    <AppShell>
      <main className="page">
        <h1>Fleet upgrades</h1>
        <p className="muted">
          Local WASM builds already produce distinct account v1 and v2 hashes. The live beacon swap is Day 2.
        </p>
        <div className="grid-2" style={{ marginTop: 16 }}>
          <article className="card">
            <h2>Account v1</h2>
            <p className="mono">cairn_account.wasm</p>
            <span className="badge">local build</span>
          </article>
          <article className="card">
            <h2>Account v2</h2>
            <p className="mono">cairn_account_v2.wasm</p>
            <span className="badge">local build</span>
          </article>
        </div>
      </main>
    </AppShell>
  );
}

function Lab() {
  const [results, setResults] = useState<AttackSimulation[]>([]);
  const decoded = useMemo(
    () =>
      results.map((result) =>
        decodeContractError(result.contract, `Error(Contract, #${result.expectedCode})`),
      ),
    [results],
  );

  function runOne(id: AttackId) {
    setResults((current) => {
      const next = current.filter((item) => item.id !== id);
      return [...next, simulateAttack(id)].sort((a, b) => a.id - b.id);
    });
  }

  return (
    <AppShell>
      <main className="page">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div>
            <h1>Attack lab</h1>
            <p className="muted">
              These buttons run the SDK helpers. They show the expected on-chain error. They do not submit a Testnet transaction.
            </p>
          </div>
          <button className="btn btn-primary" type="button" onClick={() => setResults(simulateAllAttacks())}>
            Simulate all 7 attacks
          </button>
        </div>
        <div className="grid-2" style={{ marginTop: 16 }}>
          {ATTACKS.map((attack) => {
            const result = results.find((item) => item.id === attack.id);
            const explain = decoded.find((item) => item.code === attack.expectedCode && item.contract === attack.contract);
            return (
              <article className="card attack" key={attack.id}>
                <strong>
                  {attack.id}. {attack.title}
                </strong>
                <p className="muted">{attack.summary}</p>
                <button className="btn btn-secondary" type="button" onClick={() => runOne(attack.id)}>
                  Break it
                </button>
                {result ? (
                  <>
                    <span className="badge badge-ok">Local spec: {result.verdict}</span>
                    <p className="mono">
                      Error(Contract, #{result.expectedCode}) {explain?.name}
                    </p>
                    <p className="muted">{explain?.message}</p>
                    <p className="mono">rust: {result.rustTest}</p>
                  </>
                ) : null}
              </article>
            );
          })}
        </div>
      </main>
    </AppShell>
  );
}

function Audit() {
  return (
    <AppShell>
      <main className="page">
        <h1>Audit and proofs</h1>
        <p className="muted">
          The proof ledger stays empty until Day 2 writes real transaction hashes into the manifest.
        </p>
        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table className="table">
            <thead>
              <tr>
                <th>Operation</th>
                <th>Tx</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Testnet deploy</td>
                <td className="mono">null</td>
                <td>undeployed</td>
              </tr>
            </tbody>
          </table>
        </div>
      </main>
    </AppShell>
  );
}

export function App() {
  return (
    <>
      <TopNav />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/architecture" element={<Architecture />} />
        <Route path="/app" element={<Overview />} />
        <Route path="/app/roles" element={<Roles />} />
        <Route path="/app/liens" element={<Liens />} />
        <Route path="/app/upgrades" element={<Upgrades />} />
        <Route path="/app/lab" element={<Lab />} />
        <Route path="/app/audit" element={<Audit />} />
      </Routes>
    </>
  );
}
