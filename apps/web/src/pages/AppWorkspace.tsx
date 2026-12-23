import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, Route, Routes } from "react-router-dom";
import { CairnLogo } from "../components/Logo";
import { Icon } from "../components/Icons";
import { TESTNET_MANIFEST, contractUrl, shortHash, txUrl } from "../data/testnet";
import {
  api,
  connectFreighterAndSignIn,
  type AccountInfo,
  type SavedTxRecord,
  type Theme,
} from "../lib/api";
import {
  fetchLiveTestnetSnapshot,
  fetchLiveWalletSnapshot,
  formatTokenUnits,
  verifyAttackLiveOnRpc,
  type LiveAttackCheckResult,
  type LiveTestnetSnapshot,
  type LiveWalletSnapshot,
} from "../lib/stellar";
import {
  bumpVaultEpochOnTestnet,
  deployPersonalVaultOnTestnet,
  toggleVaultFreezeOnTestnet,
} from "../lib/tx";

const SAFETY_CHECKS = [
  { id: 1, label: "Wrong account reuse", code: "#4 UnknownDelegate" },
  { id: 2, label: "Reusing an old approval", code: "#5 EpochRevoked" },
  { id: 3, label: "Spending past the limit", code: "#11 CapExceeded" },
  { id: 4, label: "Moving locked funds", code: "#4 InsufficientUnfrozenBalance" },
  { id: 5, label: "Cashing out without approval", code: "#7 LiquidatorNotVerified" },
  { id: 6, label: "Using an old price", code: "#9 OraclePriceStale" },
  { id: 7, label: "Running outdated code", code: "#15 WasmHashMismatch" },
] as const;

export function AppWorkspace({
  theme,
  onToggleTheme,
  onSyncTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
  onSyncTheme: (t: Theme) => void;
}) {
  const [snapshot, setSnapshot] = useState<LiveTestnetSnapshot | null>(null);
  const [rpcLoading, setRpcLoading] = useState(true);
  const [rpcError, setRpcError] = useState<string | null>(null);

  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [walletLive, setWalletLive] = useState<LiveWalletSnapshot | null>(null);
  const [savedTxs, setSavedTxs] = useState<SavedTxRecord[]>([]);
  const [deployedVaultId, setDeployedVaultId] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [liveChecks, setLiveChecks] = useState<Record<number, LiveAttackCheckResult>>({});

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  }, []);

  const refreshChain = useCallback(async () => {
    setRpcLoading(true);
    setRpcError(null);
    try {
      const snap = await fetchLiveTestnetSnapshot();
      setSnapshot(snap);
    } catch (err: any) {
      setRpcError(err?.message || "Failed to fetch live Stellar Testnet state.");
    } finally {
      setRpcLoading(false);
    }
  }, []);

  const refreshWalletData = useCallback(async (acct: AccountInfo) => {
    const [wSnap, txRes] = await Promise.all([
      fetchLiveWalletSnapshot(acct.walletAddress).catch(() => null),
      api.listTxs().catch(() => ({ txs: [] })),
    ]);
    if (wSnap) setWalletLive(wSnap);
    setSavedTxs(txRes.txs || []);
  }, []);

  useEffect(() => {
    refreshChain();
    api
      .me()
      .then((res) => {
        if (res.authenticated && res.account) {
          setAccount(res.account);
          onSyncTheme(res.account.theme);
          refreshWalletData(res.account);
        }
      })
      .catch(() => {});
  }, [refreshChain, refreshWalletData, onSyncTheme]);

  const handleConnectFreighter = async () => {
    setBusy(true);
    try {
      const acct = await connectFreighterAndSignIn();
      setAccount(acct);
      onSyncTheme(acct.theme);
      await refreshWalletData(acct);
      showToast(`Signed in as ${acct.displayName} (HttpOnly session)`);
    } catch (err: any) {
      showToast(err?.message || "Freighter connection failed");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await api.logout();
      setAccount(null);
      setWalletLive(null);
      setSavedTxs([]);
      setDeployedVaultId(null);
      showToast("Signed out — D1 session revoked");
    } catch (err: any) {
      showToast(err?.message || "Sign out failed");
    } finally {
      setBusy(false);
    }
  };

  const handleThemeSwitch = async () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    onToggleTheme();
    if (account) {
      try {
        await api.saveTheme(next);
      } catch {}
    }
  };

  const handleFriendbot = async () => {
    if (!account) {
      showToast("Connect Freighter first to fund your Testnet wallet.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.fundFriendbot(account.walletAddress);
      if (res.alreadyFunded) {
        showToast("Wallet is already funded on Stellar Testnet.");
      } else {
        showToast("Funded 10,000 test XLM via Stellar Friendbot!");
      }
      await refreshWalletData(account);
    } catch (err: any) {
      showToast(err?.message || "Friendbot funding failed");
    } finally {
      setBusy(false);
    }
  };

  const handleDeployVault = async () => {
    if (!account) {
      showToast("Connect Freighter first to deploy a live Vault.");
      return;
    }
    setBusy(true);
    try {
      const res = await deployPersonalVaultOnTestnet(account.walletAddress);
      const vid = res.returnValue ? String(res.returnValue) : null;
      if (vid) setDeployedVaultId(vid);
      await refreshWalletData(account);
      await refreshChain();
      showToast(vid ? `Deployed live Vault ${shortHash(vid, 6, 4)}` : "Deployed live Vault on Testnet!");
    } catch (err: any) {
      showToast(err?.message || "Vault deployment failed");
    } finally {
      setBusy(false);
    }
  };

  const handleBumpEpoch = async () => {
    if (!account || !deployedVaultId) return;
    setBusy(true);
    try {
      const res = await bumpVaultEpochOnTestnet(account.walletAddress, deployedVaultId);
      await refreshWalletData(account);
      showToast(`Bumped epoch live -> epoch ${String(res.returnValue ?? "updated")}`);
    } catch (err: any) {
      showToast(err?.message || "Epoch bump failed");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleFreeze = async (freeze: boolean) => {
    if (!account || !deployedVaultId) return;
    setBusy(true);
    try {
      await toggleVaultFreezeOnTestnet(account.walletAddress, deployedVaultId, freeze);
      await refreshWalletData(account);
      showToast(freeze ? "Vault frozen live on-chain" : "Vault unfrozen live on-chain");
    } catch (err: any) {
      showToast(err?.message || "Vault update failed");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyAttack = async (attackId: number) => {
    setBusy(true);
    try {
      const res = await verifyAttackLiveOnRpc(attackId);
      setLiveChecks((prev) => ({ ...prev, [attackId]: res }));
      showToast(`Live RPC verified: ${res.status} at ledger ${res.ledger} (${res.latencyMs}ms)`);
    } catch (err: any) {
      showToast(err?.message || "Live RPC check failed");
    } finally {
      setBusy(false);
    }
  };

  const vaultA = snapshot?.vaultA;
  const totalNum = vaultA ? Number(vaultA.totalBalance) : 0;
  const frozenNum = vaultA ? Number(vaultA.frozenBalance) : 0;
  const lockedPct = totalNum > 0 ? Math.round((frozenNum / totalNum) * 100) : 0;
  const freePct = totalNum > 0 ? 100 - lockedPct : 0;

  return (
    <div className="app-shell">
      <aside className={`app-sidebar ${mobileNav ? "is-open" : ""}`}>
        <div className="app-sidebar-top">
          <Link to="/" className="brand">
            <CairnLogo size={22} />
            <span>Cairn</span>
          </Link>
          <button
            type="button"
            className="icon-btn app-mobile-close"
            onClick={() => setMobileNav(false)}
            aria-label="Close navigation"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="account-chip">
          <div className="account-chip-row">
            <span className="status-dot" />
            <strong>{account ? account.displayName : "Live Read-Only RPC"}</strong>
          </div>
          <span className="muted mono" style={{ fontSize: 12 }}>
            {snapshot
              ? `Protocol ${snapshot.protocolVersion} · Ledger ${snapshot.latestLedger.toLocaleString()}`
              : "Connecting to Testnet…"}
          </span>
        </div>

        {!account ? (
          <button
            type="button"
            className="btn pri sm"
            style={{ width: "100%" }}
            onClick={handleConnectFreighter}
            disabled={busy}
          >
            <Icon name="wallet" size={15} />
            <span>{busy ? "Signing in…" : "Connect Freighter"}</span>
          </button>
        ) : (
          <button
            type="button"
            className="btn sec sm"
            style={{ width: "100%" }}
            onClick={handleFriendbot}
            disabled={busy}
          >
            <Icon name="zap" size={15} />
            <span>Fund 10,000 test XLM</span>
          </button>
        )}

        <nav className="app-nav" aria-label="Workspace navigation">
          <NavLink to="/app" end className={({ isActive }) => `app-nav-link ${isActive ? "is-active" : ""}`} onClick={() => setMobileNav(false)}>
            <Icon name="home" size={16} /><span>Live Overview</span>
          </NavLink>
          <NavLink to="/app/liens" className={({ isActive }) => `app-nav-link ${isActive ? "is-active" : ""}`} onClick={() => setMobileNav(false)}>
            <Icon name="lock" size={16} /><span>On-Chain Liens</span>
          </NavLink>
          <NavLink to="/app/roles" className={({ isActive }) => `app-nav-link ${isActive ? "is-active" : ""}`} onClick={() => setMobileNav(false)}>
            <Icon name="users" size={16} /><span>Your Live Vault</span>
          </NavLink>
          <NavLink to="/app/safety" className={({ isActive }) => `app-nav-link ${isActive ? "is-active" : ""}`} onClick={() => setMobileNav(false)}>
            <Icon name="shieldCheck" size={16} /><span>Live Safety Checks</span>
          </NavLink>
          <NavLink to="/app/audit" className={({ isActive }) => `app-nav-link ${isActive ? "is-active" : ""}`} onClick={() => setMobileNav(false)}>
            <Icon name="fileText" size={16} /><span>Contracts &amp; Proofs</span>
          </NavLink>
        </nav>

        <div className="app-sidebar-foot">
          <Link to="/docs" className="app-foot-btn">
            <Icon name="bookOpen" size={15} /><span>Docs</span>
          </Link>
          <button type="button" className="app-foot-btn" onClick={refreshChain} disabled={rpcLoading}>
            <Icon name="refresh" size={15} /><span>{rpcLoading ? "Refreshing…" : "Refresh RPC"}</span>
          </button>
          <button type="button" className="app-foot-btn" onClick={handleThemeSwitch}>
            <Icon name={theme === "dark" ? "sun" : "moon"} size={15} />
            <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
          </button>
          {account && (
            <button type="button" className="app-foot-btn" onClick={handleLogout} disabled={busy}>
              <Icon name="logOut" size={15} /><span>Sign out</span>
            </button>
          )}
        </div>
      </aside>

      <div className="app-main-wrap">
        <header className="app-mobile-bar">
          <button type="button" className="icon-btn" onClick={() => setMobileNav(true)} aria-label="Open menu">
            <Icon name="menu" size={19} />
          </button>
          <Link to="/" className="brand">
            <CairnLogo size={20} />
            <span>Cairn</span>
          </Link>
          <button type="button" className="btn pri xs" onClick={account ? handleFriendbot : handleConnectFreighter} disabled={busy}>
            {account ? "Friendbot" : "Connect"}
          </button>
        </header>

        <main className="app-main">
          {rpcError && (
            <div className="gate-error" style={{ marginBottom: 20 }} role="alert">
              <Icon name="alertCircle" size={16} />
              <span>{rpcError}</span>
            </div>
          )}

          <Routes>
            <Route
              index
              element={
                <div className="fade-in">
                  <div className="app-header-row">
                    <div>
                      <span className="pill accent">
                        <span className="status-dot" /> Live Stellar Protocol 30 Testnet RPC
                      </span>
                      <h1 className="app-h1">Treasury overview</h1>
                      <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                        Every balance and version below is queried fresh from{" "}
                        <code>soroban-testnet.stellar.org</code> — zero mock data.
                      </p>
                    </div>
                    <button type="button" className="btn sec sm" onClick={refreshChain} disabled={rpcLoading}>
                      <Icon name="refresh" size={15} /> {rpcLoading ? "Querying RPC…" : "Refresh live"}
                    </button>
                  </div>

                  <div className="kpi-grid">
                    <div className="kpi-card">
                      <span className="kpi-lbl">Vault A total RWA</span>
                      <div className="kpi-val tnum">
                        {vaultA ? formatTokenUnits(vaultA.totalBalance) : "—"}
                      </div>
                      <span className="muted mono" style={{ fontSize: 12 }}>
                        {vaultA ? `v${vaultA.version ?? "?"} · epoch ${vaultA.epoch ?? "?"}` : "Loading…"}
                      </span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-lbl"><Icon name="lock" size={14} /> Frozen as collateral</span>
                      <div className="kpi-val tnum">
                        {vaultA ? formatTokenUnits(vaultA.frozenBalance) : "—"}
                      </div>
                      <span className="muted tnum" style={{ fontSize: 12 }}>{lockedPct}% locked on-chain</span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-lbl"><Icon name="unlock" size={14} /> Free to use</span>
                      <div className="kpi-val tnum">
                        {vaultA ? formatTokenUnits(vaultA.unfrozenBalance) : "—"}
                      </div>
                      <span className="muted tnum" style={{ fontSize: 12 }}>{freePct}% liquid now</span>
                    </div>
                  </div>

                  <div className="split-bar" style={{ marginBottom: 28 }}>
                    <div className="split-locked" style={{ width: `${lockedPct}%` }} />
                    <div className="split-free" style={{ width: `${freePct}%` }} />
                  </div>

                  <div className="sec-grid" style={{ marginBottom: 28 }}>
                    <div className="sec-card">
                      <div className="attack-head">
                        <strong>Live Fleet &amp; Oracle State</strong>
                        <span className="pill accent">
                          Ledger {snapshot ? snapshot.latestLedger.toLocaleString() : "—"}
                        </span>
                      </div>
                      <div className="mock-box">
                        <div className="mock-row">
                          <span>Factory beacon epoch</span>
                          <span className="mono tnum">{snapshot?.factoryBeaconEpoch ?? "—"}</span>
                          <span className="pill">CAP-85</span>
                        </div>
                        <div className="mock-row">
                          <span>Lien contract version</span>
                          <span className="mono tnum">v{snapshot?.lienVersion ?? "—"}</span>
                          <span className="pill accent">Upgraded</span>
                        </div>
                        <div className="mock-row">
                          <span>Vault A / Vault B</span>
                          <span className="mono tnum">
                            v{snapshot?.vaultA.version ?? "?"} / v{snapshot?.vaultB.version ?? "?"}
                          </span>
                          <span className="pill">{snapshot?.vaultA.verified ? "KYC OK" : "Live"}</span>
                        </div>
                      </div>
                    </div>

                    <div className="sec-card">
                      <div className="attack-head">
                        <strong>{account ? "Connected Freighter Wallet" : "Sign Live Transactions"}</strong>
                        <span className="pill">{account ? "HttpOnly Session" : "Optional"}</span>
                      </div>
                      {!account ? (
                        <>
                          <p>
                            Connect Freighter on Stellar Testnet to fund 10,000 test XLM via Friendbot
                            and deploy your own live Cairn Vault contract on-chain.
                          </p>
                          <button type="button" className="btn pri sm" onClick={handleConnectFreighter} disabled={busy}>
                            <Icon name="wallet" size={15} /> Connect Freighter wallet
                          </button>
                        </>
                      ) : (
                        <>
                          <p className="mono" style={{ fontSize: 12.5 }}>{account.walletAddress}</p>
                          <div className="mini-status-line">
                            <span>Testnet XLM: <strong className="tnum">{walletLive?.xlmBalance ?? "Not funded yet"}</strong></span>
                            <button type="button" className="btn pri xs" onClick={handleDeployVault} disabled={busy}>
                              <Icon name="plus" size={13} /> Deploy live Vault
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {savedTxs.length > 0 && (
                    <div className="app-section">
                      <div className="app-section-head">
                        <h2>Your submitted on-chain transactions</h2>
                        <span className="muted" style={{ fontSize: 13 }}>Indexed in D1 · Verified on Stellar Testnet</span>
                      </div>
                      <div className="activity-list">
                        {savedTxs.map((tx) => (
                          <div key={tx.id} className="activity-row">
                            <span className="bento-icon"><Icon name="checkCircle" size={15} /></span>
                            <div className="activity-mid">
                              <strong>{tx.summary}</strong>
                              <span className="mono muted">{tx.kind} · {shortHash(tx.tx_hash, 8, 6)}</span>
                            </div>
                            <a href={txUrl(tx.tx_hash)} target="_blank" rel="noreferrer" className="link sm-link">
                              Explorer <Icon name="arrowUpRight" size={13} />
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              }
            />

            <Route
              path="liens"
              element={
                <div className="fade-in">
                  <div className="app-header-row">
                    <div>
                      <h1 className="app-h1">Live On-Chain Liens</h1>
                      <p className="muted">
                        Read directly from Lien v2 (<code>{shortHash(TESTNET_MANIFEST.contracts.lien?.id, 8, 6)}</code>) via{" "}
                        <code>get_lien(1)</code> and <code>get_lien(2)</code>.
                      </p>
                    </div>
                    <button type="button" className="btn sec sm" onClick={refreshChain} disabled={rpcLoading}>
                      <Icon name="refresh" size={15} /> Refresh
                    </button>
                  </div>

                  <div className="table-wrap">
                    <table className="compare-table">
                      <thead>
                        <tr>
                          <th>Lien ID</th>
                          <th>Borrower</th>
                          <th>Locked Amount</th>
                          <th>Status</th>
                          <th>Origin TX</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(snapshot?.liens || []).length === 0 ? (
                          <tr>
                            <td colSpan={5} className="muted">
                              {rpcLoading ? "Querying Soroban Testnet RPC…" : "No active liens returned."}
                            </td>
                          </tr>
                        ) : (
                          snapshot!.liens.map((l) => {
                            const originTx =
                              l.id === 1
                                ? TESTNET_MANIFEST.lifecycleTxs?.pledgeV1
                                : TESTNET_MANIFEST.lifecycleTxs?.pledgeV2;
                            return (
                              <tr key={l.id}>
                                <td className="mono">#{l.id}</td>
                                <td className="mono">{shortHash(l.borrower, 8, 6)}</td>
                                <td className="tnum">{l.active ? formatTokenUnits(l.amount) : "—"}</td>
                                <td>
                                  <span className={`pill ${l.active ? "accent" : ""}`}>
                                    {l.active ? "Active (On-chain)" : "Released"}
                                  </span>
                                </td>
                                <td>
                                  {originTx ? (
                                    <a href={txUrl(originTx)} target="_blank" rel="noreferrer" className="link sm-link">
                                      View TX <Icon name="arrowUpRight" size={13} />
                                    </a>
                                  ) : "—"}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              }
            />

            <Route
              path="roles"
              element={
                <div className="fade-in">
                  <div className="app-header-row">
                    <div>
                      <h1 className="app-h1">Your Live Vault (Freighter)</h1>
                      <p className="muted">
                        Deploy your own real Cairn Vault v2 contract on Stellar Testnet and test live O(1) epoch revocation.
                      </p>
                    </div>
                  </div>

                  {!account ? (
                    <div className="callout-box">
                      <Icon name="wallet" size={18} className="accent-ic" />
                      <div>
                        <strong>Connect Freighter to deploy &amp; sign live transactions</strong>
                        <p>
                          Sign a single-use SEP-0043 Ed25519 challenge to start a secure HttpOnly session, fund 10,000 test
                          XLM with Friendbot, and deploy your own Vault contract on Stellar Testnet.
                        </p>
                        <div style={{ marginTop: 14 }}>
                          <button type="button" className="btn pri sm" onClick={handleConnectFreighter} disabled={busy}>
                            <Icon name="wallet" size={15} /> Connect Freighter
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="sec-grid">
                      <div className="sec-card">
                        <span className="pill accent">Step 1 · Friendbot</span>
                        <h3>Fund Testnet XLM</h3>
                        <p>
                          Current Horizon balance: <strong className="tnum">{walletLive?.xlmBalance ?? "0"} XLM</strong>
                        </p>
                        <button type="button" className="btn sec sm" onClick={handleFriendbot} disabled={busy}>
                          <Icon name="zap" size={15} /> Fund 10,000 test XLM
                        </button>
                      </div>

                      <div className="sec-card">
                        <span className="pill accent">Step 2 · Live Contract</span>
                        <h3>Deploy your own Vault v2</h3>
                        <p>
                          Instantiates <code>cairn_account_v2</code> directly from the verified Testnet WASM hash with your
                          wallet as <code>root_admin</code>.
                        </p>
                        <button type="button" className="btn pri sm" onClick={handleDeployVault} disabled={busy}>
                          <Icon name="plus" size={15} /> {busy ? "Submitting…" : "Deploy live Vault"}
                        </button>
                        {deployedVaultId && (
                          <div className="mini-status-line" style={{ marginTop: 8 }}>
                            <a href={contractUrl(deployedVaultId)} target="_blank" rel="noreferrer" className="link sm-link mono">
                              {shortHash(deployedVaultId, 8, 6)} <Icon name="arrowUpRight" size={13} />
                            </a>
                            <div className="row-actions">
                              <button type="button" className="btn sec xs" onClick={handleBumpEpoch} disabled={busy}>
                                Bump epoch
                              </button>
                              <button type="button" className="btn sec xs" onClick={() => handleToggleFreeze(true)} disabled={busy}>
                                Freeze
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              }
            />

            <Route
              path="safety"
              element={
                <div className="fade-in">
                  <div className="app-header-row">
                    <div>
                      <h1 className="app-h1">Live RPC Safety Checks</h1>
                      <p className="muted">
                        Click any check to query <code>getTransaction</code> live against{" "}
                        <code>soroban-testnet.stellar.org</code> — zero cached or mocked responses.
                      </p>
                    </div>
                  </div>
                  <div className="attack-grid">
                    {SAFETY_CHECKS.map((chk) => {
                      const proof = TESTNET_MANIFEST.attacks.find((a) => a.id === chk.id);
                      const live = liveChecks[chk.id];
                      return (
                        <div key={chk.id} className="attack-card">
                          <div className="attack-head">
                            <span className="pill accent">
                              {live ? `RPC: ${live.status} (${live.latencyMs}ms)` : "Blocked on-chain"}
                            </span>
                            <span className="mono attack-code">{chk.code}</span>
                          </div>
                          <h3>{chk.label}</h3>
                          <p>
                            {live
                              ? `Verified live at ledger ${live.ledger} · ${live.verifiedLiveAt.slice(11, 19)} UTC`
                              : `Ledger ${proof?.ledger ?? "—"} · Ready for live RPC check`}
                          </p>
                          <div className="attack-foot">
                            <button type="button" className="btn sec xs" onClick={() => handleVerifyAttack(chk.id)} disabled={busy}>
                              <Icon name="play" size={12} /> Verify live on RPC
                            </button>
                            {proof?.tx && (
                              <a href={txUrl(proof.tx)} target="_blank" rel="noreferrer" className="link sm-link">
                                Explorer <Icon name="arrowUpRight" size={13} />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              }
            />

            <Route
              path="audit"
              element={
                <div className="fade-in">
                  <div className="app-header-row">
                    <div>
                      <h1 className="app-h1">Live Testnet Contracts &amp; Proofs</h1>
                      <p className="muted">All 6 Protocol 30 Soroban contracts deployed on Stellar Testnet.</p>
                    </div>
                  </div>
                  <div className="table-wrap">
                    <table className="compare-table">
                      <thead>
                        <tr>
                          <th>Contract</th>
                          <th>ID</th>
                          <th>WASM</th>
                          <th>Explorer</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(TESTNET_MANIFEST.contracts).map(([k, v]) => (
                          <tr key={k}>
                            <td className="mono">{k}</td>
                            <td className="mono">{shortHash(v.id, 8, 6)}</td>
                            <td className="mono muted">{v.wasmBytes ? `${v.wasmBytes.toLocaleString()} B` : "—"}</td>
                            <td>
                              {v.id && (
                                <a href={contractUrl(v.id)} target="_blank" rel="noreferrer" className="link sm-link">
                                  View on explorer <Icon name="arrowUpRight" size={13} />
                                </a>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              }
            />
          </Routes>
        </main>
      </div>

      {toast && <div className="toast fade-in" role="status">{toast}</div>}
    </div>
  );
}
