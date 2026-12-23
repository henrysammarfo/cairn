import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { CairnLogo } from "../components/Logo";
import { Icon, type IconName } from "../components/Icons";
import { SlideDrawer } from "../components/SlideDrawer";
import { useToast, plainError } from "../components/Toast";
import { api, type SavedTxRecord, type Theme, type VaultLabelRecord } from "../lib/api";
import { useWallet } from "../lib/wallet";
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
  findMyVaultOnTestnet,
  readVaultOwnershipOnTestnet,
  toggleVaultFreezeOnTestnet,
} from "../lib/tx";
import { TESTNET_MANIFEST, accountUrl, contractUrl, shortHash, txUrl } from "../data/testnet";

type TabId = "overview" | "vaults" | "safety" | "wallet";

const NAV_ITEMS: { id: TabId; label: string; icon: IconName }[] = [
  { id: "overview", label: "Overview", icon: "home" },
  { id: "vaults", label: "Vaults & Loans", icon: "layers" },
  { id: "safety", label: "Safety Checks", icon: "shieldCheck" },
  { id: "wallet", label: "Wallet & Activity", icon: "wallet" },
];

const TX_KIND_LABELS: Record<string, string> = {
  deploy_vault: "Created vault",
  bump_epoch: "Reset helper access",
  freeze_vault: "Paused vault",
  unfreeze_vault: "Resumed vault",
};

function plainTxKind(kind: string): string {
  if (TX_KIND_LABELS[kind]) return TX_KIND_LABELS[kind];
  const words = kind.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Transaction";
}

const ATTACK_LABELS: Record<number, { title: string; summary: string }> = {
  1: { title: "Spending locked funds", summary: "Transferring more than the unlocked share is blocked." },
  2: { title: "Over-limit helper payout", summary: "Helper payouts above the set cap are blocked." },
  3: { title: "Wrong payment destination", summary: "Sending to an unapproved address is blocked." },
  4: { title: "Revoked helper key", summary: "Helper keys stop working immediately after an access reset." },
  5: { title: "Unapproved buyer liquidation", summary: "Only verified buyers can close an underwater loan." },
  6: { title: "Closing a healthy loan", summary: "Healthy loans cannot be liquidated early." },
  7: { title: "Outdated helper after update", summary: "Old helper approvals stop working after a vault update." },
};

function sanitizeCsvCell(raw: string): string {
  const s = String(raw ?? "").replace(/\r?\n/g, " ");
  const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export function AppWorkspace({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const { account, walletName, openModal, disconnect } = useWallet();
  const location = useLocation();
  const navigate = useNavigate();
  const tab: TabId = (() => {
    const seg = location.pathname.replace(/^\/app\/?/, "").split("/")[0]?.toLowerCase() || "";
    if (seg === "vaults" || seg === "safety" || seg === "wallet") return seg;
    const qp = new URLSearchParams(location.search).get("tab")?.toLowerCase();
    if (qp === "vaults" || qp === "safety" || qp === "wallet") return qp;
    return "overview";
  })();
  const setTab = useCallback(
    (next: TabId) => {
      navigate(next === "overview" ? "/app" : `/app/${next}`);
    },
    [navigate]
  );
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [snapshot, setSnapshot] = useState<LiveTestnetSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [walletLive, setWalletLive] = useState<LiveWalletSnapshot | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  const activeWalletRef = useRef<string | null>(null);
  const [savedTxs, setSavedTxs] = useState<SavedTxRecord[]>([]);
  const [vaultLabels, setVaultLabels] = useState<VaultLabelRecord[]>([]);
  const [labelTarget, setLabelTarget] = useState<string>(TESTNET_MANIFEST.contracts.account?.id || "");
  const [labelName, setLabelName] = useState<string>("");
  const [labelNote, setLabelNote] = useState<string>("");
  const [editingAddress, setEditingAddress] = useState<string | null>(null);
  const [myVaultId, setMyVaultId] = useState<string | null>(null);
  const [myVaultFrozen, setMyVaultFrozen] = useState(false);
  const [myVaultLookupDone, setMyVaultLookupDone] = useState(false);
  const [accountDataLoaded, setAccountDataLoaded] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [liveChecks, setLiveChecks] = useState<Record<number, LiveAttackCheckResult>>({});
  const [checkingId, setCheckingId] = useState<number | null>(null);

  const { push } = useToast();
  const notify = (kind: "ok" | "err", text: string) => push(kind, text);

  const loadNetwork = useCallback(async (): Promise<boolean> => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchLiveTestnetSnapshot();
      setSnapshot(data);
      return true;
    } catch (e: any) {
      setLoadError(plainError(e, "Could not load live data from Stellar Testnet. Please try again."));
    } finally {
      setLoading(false);
    }
    return false;
  }, []);

  useEffect(() => {
    void loadNetwork();
  }, [loadNetwork]);

  const loadAccountData = useCallback(async (addr: string) => {
    activeWalletRef.current = addr;
    setWalletLoading(true);
    setWalletError(null);
    try {
      const [liveResult, txRes, labelRes] = await Promise.allSettled([
        fetchLiveWalletSnapshot(addr),
        api.listTxs(),
        api.listLabels(),
      ]);
      if (activeWalletRef.current !== addr) return;
      if (liveResult.status === "fulfilled") {
        setWalletLive(liveResult.value);
      } else {
        setWalletError("Could not read live Testnet balance. Tap Refresh to retry.");
      }
      if (txRes.status === "fulfilled") {
        setSavedTxs(txRes.value.txs || []);
      }
      if (labelRes.status === "fulfilled") {
        setVaultLabels(labelRes.value.labels || []);
      }
    } finally {
      if (activeWalletRef.current === addr) {
        setWalletLoading(false);
        setAccountDataLoaded(true);
      }
    }
  }, []);

  useEffect(() => {
    if (account?.walletAddress) {
      void loadAccountData(account.walletAddress);
    } else {
      activeWalletRef.current = null;
      setWalletLive(null);
      setWalletLoading(false);
      setWalletError(null);
      setSavedTxs([]);
      setVaultLabels([]);
      setEditingAddress(null);
      setLabelName("");
      setLabelNote("");
      setMyVaultId(null);
      setMyVaultFrozen(false);
      setMyVaultLookupDone(false);
      setAccountDataLoaded(false);
    }
  }, [account, loadAccountData]);

  // Restore this wallet's own vault (and its live paused state) after reload,
  // sign-out/sign-in, or sign-in on another phone, from its synced activity.
  useEffect(() => {
    const addr = account?.walletAddress;
    if (!addr || myVaultId || myVaultLookupDone) return;
    if (walletLoading || !accountDataLoaded) return;
    let cancelled = false;
    void findMyVaultOnTestnet(addr, savedTxs).then((found) => {
      if (cancelled || activeWalletRef.current !== addr) return;
      if (found) {
        setMyVaultId(found.id);
        setMyVaultFrozen(found.frozen === true);
      }
      setMyVaultLookupDone(true);
    });
    return () => {
      cancelled = true;
    };
  }, [account, savedTxs, walletLoading, accountDataLoaded, myVaultId, myVaultLookupDone]);

  const labelByAddress = useMemo(() => {
    const map = new Map<string, VaultLabelRecord>();
    for (const item of vaultLabels) map.set(item.target_address.toUpperCase(), item);
    return map;
  }, [vaultLabels]);

  const handleSaveLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    const addr = requireWallet("Connect a wallet first to save personal vault labels.");
    if (!addr) return;
    const target = labelTarget.trim().toUpperCase();
    const name = labelName.trim();
    const note = labelNote.trim();
    if (!/^[GC][A-Z2-7]{55}$/.test(target)) {
      notify("err", "Choose a live vault or enter a valid Stellar C... or G... address.");
      return;
    }
    if (!name) {
      notify("err", "Enter a short label for this vault.");
      return;
    }
    setBusyAction("saveLabel");
    try {
      const res = await api.saveLabel({ targetAddress: target, label: name, note });
      setVaultLabels(res.labels || []);
      setLabelName("");
      setLabelNote("");
      setEditingAddress(null);
      notify("ok", `Saved label "${name}" to your wallet across devices.`);
    } catch (err: any) {
      notify("err", plainError(err, "Could not save vault label."));
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteLabel = async (targetAddress: string, labelTitle: string) => {
    const addr = requireWallet("Connect a wallet first to manage saved labels.");
    if (!addr) return;
    setBusyAction(`del:${targetAddress}`);
    try {
      const res = await api.deleteLabel(targetAddress);
      setVaultLabels(res.labels || []);
      if (editingAddress === targetAddress) {
        setEditingAddress(null);
        setLabelName("");
        setLabelNote("");
      }
      notify("ok", `Deleted label "${labelTitle}".`);
    } catch (err: any) {
      notify("err", plainError(err, "Could not delete vault label."));
    } finally {
      setBusyAction(null);
    }
  };

  const handleEditLabel = (item: VaultLabelRecord) => {
    setLabelTarget(item.target_address);
    setLabelName(item.label);
    setLabelNote(item.note);
    setEditingAddress(item.target_address);
  };

  const handleLogoutAll = async () => {
    if (!account) return;
    setBusyAction("logoutAll");
    try {
      const res = await api.logoutAll();
      await disconnect();
      push(
        "ok",
        res.revokedCount > 1
          ? `Signed out across all ${res.revokedCount} devices.`
          : "Signed out of all active devices."
      );
    } catch (err: any) {
      notify("err", plainError(err, "Could not revoke active sessions."));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyAddress = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify("ok", "Wallet address copied.");
    } catch {
      notify("err", "Could not copy address in this browser.");
    }
  };

  const handleExportCsv = () => {
    const rows: string[][] = [
      ["RecordType", "Timestamp", "ActionOrLabel", "TargetOrHash", "Details"],
      ...savedTxs.map((tx) => ["Transaction", tx.created_at, plainTxKind(tx.kind), tx.tx_hash, tx.summary]),
      ...vaultLabels.map((lbl) => ["VaultLabel", lbl.updated_at, lbl.label, lbl.target_address, lbl.note]),
    ];
    if (rows.length === 1) {
      push("info", "No saved transactions or vault labels to export yet.");
      return;
    }
    const csv = rows.map((r) => r.map(sanitizeCsvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = `cairn-activity-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(blobUrl);
    notify("ok", "Exported activity and vault labels as CSV.");
  };

  const requireWallet = (reason: string): string | null => {
    if (!account) {
      push("info", reason);
      openModal();
      return null;
    }
    return account.walletAddress;
  };

  const handleFaucet = async () => {
    const addr = requireWallet("Connect a wallet first to fund your wallet with 10,000 test XLM.");
    if (!addr) return;
    setBusyAction("faucet");
    try {
      const res = await api.faucet(addr);
      notify("ok", res.alreadyFunded ? "Your wallet already has test XLM on Stellar Testnet." : "Added 10,000 test XLM to your wallet.");
      await loadAccountData(addr);
    } catch (e: any) {
      notify("err", plainError(e, "Could not request free test funds right now."));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateVault = async () => {
    const addr = requireWallet("Connect a wallet first to create your vault on Stellar Testnet.");
    if (!addr) return;
    setBusyAction("deploy");
    try {
      const res = await deployPersonalVaultOnTestnet(addr);
      const createdId = typeof res.returnValue === "string" ? res.returnValue : null;
      if (createdId) setMyVaultId(createdId);
      setMyVaultFrozen(false);
      setMyVaultLookupDone(true);
      notify("ok", `Live vault created on Stellar Testnet (${shortHash(res.txHash, 6, 4)}).`);
      await Promise.all([loadAccountData(addr), loadNetwork()]);
    } catch (e: any) {
      notify("err", plainError(e, "Could not create vault."));
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetAccess = async () => {
    const addr = requireWallet("Connect a wallet first to reset helper access.");
    if (!addr) return;
    const targetVault = myVaultId;
    if (!targetVault) {
      push("info", "Create your own vault first. Helper access can only be reset on a vault you own.");
      return;
    }
    setBusyAction("reset");
    try {
      const res = await bumpVaultEpochOnTestnet(addr, targetVault);
      notify("ok", `Helper access reset on-chain (${shortHash(res.txHash, 6, 4)}).`);
      await Promise.all([loadAccountData(addr), loadNetwork()]);
    } catch (e: any) {
      notify("err", plainError(e, "Could not reset helper access. Create your own vault first to sign owner actions."));
    } finally {
      setBusyAction(null);
    }
  };

  const handleTogglePause = async () => {
    const addr = requireWallet("Connect a wallet first to pause this vault.");
    if (!addr) return;
    const targetVault = myVaultId;
    if (!targetVault) {
      push("info", "Create your own vault first. Only a vault you own can be paused or resumed.");
      return;
    }
    setBusyAction("pause");
    try {
      const live = await readVaultOwnershipOnTestnet(targetVault);
      const nextFrozen = !(live.frozen ?? myVaultFrozen);
      const res = await toggleVaultFreezeOnTestnet(addr, targetVault, nextFrozen);
      setMyVaultFrozen(nextFrozen);
      notify("ok", `Vault ${nextFrozen ? "paused" : "resumed"} on-chain (${shortHash(res.txHash, 6, 4)}).`);
      await Promise.all([loadAccountData(addr), loadNetwork()]);
    } catch (e: any) {
      notify("err", plainError(e, "Could not update vault status. Create your own vault first to sign owner actions."));
    } finally {
      setBusyAction(null);
    }
  };

  const handleVerifyAttack = async (attackId: number) => {
    setCheckingId(attackId);
    try {
      const res = await verifyAttackLiveOnRpc(attackId);
      setLiveChecks((prev) => ({ ...prev, [attackId]: res }));
      notify("ok", `Check #${attackId} verified live on ledger ${res.ledger?.toLocaleString() || "latest"}.`);
    } catch (e: any) {
      notify("err", plainError(e, "Could not verify attack transaction."));
    } finally {
      setCheckingId(null);
    }
  };

  const vaultA = snapshot?.vaultA;
  const vaultB = snapshot?.vaultB;
  const borrowerAccount = snapshot?.borrowerAccount;
  const trackedHolders = [vaultA, vaultB, borrowerAccount].filter((v): v is NonNullable<typeof v> => Boolean(v));
  const totalBalance = trackedHolders.reduce((sum, v) => sum + v.totalBalance, 0n);
  const totalLocked = trackedHolders.reduce((sum, v) => sum + v.frozenBalance, 0n);
  const totalFree = trackedHolders.reduce((sum, v) => sum + v.unfrozenBalance, 0n);
  const activeLienCount = (snapshot?.liens || []).filter((l) => l.active).length;
  const lockedPct = totalBalance > 0n ? Math.round(Number((totalLocked * 1000n) / totalBalance) / 10) : 0;
  const explorerHref = (id: string) => (id.startsWith("G") ? accountUrl(id) : contractUrl(id));

  const currentNavLabel = NAV_ITEMS.find((i) => i.id === tab)?.label || "Overview";

  const sidebarContent = (
    <div className="app-side-inner">
      <div className="app-side-group">
        <div className="app-side-label">Workspace</div>
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`app-nav-item ${tab === item.id ? "is-active" : ""}`}
            onClick={() => {
              setTab(item.id);
              setDrawerOpen(false);
            }}
          >
            <Icon name={item.icon} size={16} />
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      <div className="app-side-group">
        <div className="app-side-label">Resources</div>
        <Link to="/docs" className="app-nav-item" onClick={() => setDrawerOpen(false)}>
          <Icon name="bookOpen" size={16} />
          <span>Docs</span>
        </Link>
        <Link to="/architecture" className="app-nav-item" onClick={() => setDrawerOpen(false)}>
          <Icon name="globe" size={16} />
          <span>How it works</span>
        </Link>
        <Link to="/" className="app-nav-item" onClick={() => setDrawerOpen(false)}>
          <Icon name="arrowLeft" size={16} />
          <span>Back to home</span>
        </Link>
      </div>

      <div className="app-side-foot">
        <div className="app-net-pill">
          <span className="status-dot" />
          <span>Stellar Testnet · Live</span>
        </div>
        <div className="app-side-foot-row">
          <button
            type="button"
            className="btn ghost xs"
            onClick={onToggleTheme}
            style={{ flex: 1 }}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} size={13} />
            <span>{theme === "dark" ? "Light" : "Dark"}</span>
          </button>
          <button
            type="button"
            className="btn ghost xs"
            onClick={() => {
              setDrawerOpen(false);
              openModal();
            }}
            style={{ flex: 1 }}
          >
            <Icon name="wallet" size={13} />
            <span>{account ? shortHash(account.walletAddress, 3, 3) : "Wallet"}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="app-layout">
      {/* Desktop Left Sidebar */}
      <aside className="app-sidebar" aria-label="Dashboard navigation">
        <div className="app-sidebar-brand">
          <Link to="/" className="brand">
            <CairnLogo size={22} />
            <span>Cairn</span>
          </Link>
        </div>
        {sidebarContent}
      </aside>

      {/* Mobile/Tablet Left Slide-Over Drawer */}
      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        side="left"
        headerSlot={
          <Link to="/" className="brand" onClick={() => setDrawerOpen(false)}>
            <CairnLogo size={22} />
            <span>Cairn</span>
          </Link>
        }
      >
        {sidebarContent}
      </SlideDrawer>

      {/* Main Content Area */}
      <div className="app-main-wrap">
        {/* Crisp 56px Sticky Top Bar */}
        <header className="app-topbar">
          <div className="app-topbar-left">
            <button
              type="button"
              className="icon-btn app-mobile-trigger"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open workspace navigation"
            >
              <Icon name="menu" size={19} />
            </button>
            <div className="app-crumb">
              <span className="app-crumb-root">Cairn</span>
              <span className="app-crumb-sep">/</span>
              <strong className={`app-crumb-current ${tab === "wallet" ? "has-short" : ""}`}>
                <span className="app-crumb-full">{currentNavLabel}</span>
                {tab === "wallet" && <span className="app-crumb-short">Wallet</span>}
              </strong>
            </div>
            {snapshot && (
              <span className="app-ledger-badge mono tabular">
                Ledger {snapshot.latestLedger.toLocaleString()}
              </span>
            )}
          </div>

          <div className="app-topbar-right">
            <button
              type="button"
              className="btn ghost sm app-faucet-btn"
              onClick={() => void handleFaucet()}
              disabled={busyAction === "faucet"}
            >
              <Icon name="plus" size={14} />
              <span>{busyAction === "faucet" ? "Sending…" : "Get 10,000 test XLM"}</span>
            </button>

            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                void loadNetwork().then((ok) => {
                  if (ok) push("ok", "Live balances refreshed from Stellar Testnet.");
                });
              }}
              aria-label="Refresh live balances"
              title="Refresh live balances"
            >
              <Icon name="refresh" size={15} />
            </button>

            <button
              type="button"
              className={`btn ${account ? "ghost" : "pri"} sm`}
              onClick={openModal}
            >
              <Icon name="wallet" size={14} />
              <span>
                {account
                  ? `${walletName || "Wallet"} · ${shortHash(account.walletAddress, 4, 4)}`
                  : "Connect wallet"}
              </span>
            </button>
          </div>
        </header>

        <main className="app-content">
          {loadError && (
            <div className="app-alert">
              <Icon name="alertTriangle" size={16} />
              <span>{loadError}</span>
              <button type="button" className="btn ghost xs" onClick={() => void loadNetwork()}>
                Retry
              </button>
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {tab === "overview" && (
            <div className="app-stack">
              <div className="app-page-head">
                <div>
                  <h1>Treasury overview</h1>
                  <p>Live balances and lock status read straight from Stellar Testnet.</p>
                </div>
                <div className="app-head-actions">
                  <button
                    type="button"
                    className="btn pri sm"
                    onClick={() => void handleCreateVault()}
                    disabled={busyAction === "deploy"}
                  >
                    <Icon name="plus" size={14} />
                    <span>{busyAction === "deploy" ? "Creating…" : "Create my vault"}</span>
                  </button>
                </div>
              </div>

              {/* Bento KPI Row */}
              <div className="kpi-grid">
                <div className="kpi-card">
                  <span className="kpi-label">Total Treasury</span>
                  <strong className="kpi-val tabular">
                    {loading ? "—" : formatTokenUnits(totalBalance)}
                  </strong>
                  <span className="kpi-sub">RWA tokens across {trackedHolders.length || 3} live accounts</span>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Locked for Loans</span>
                  <strong className="kpi-val tabular">
                    {loading ? "—" : formatTokenUnits(totalLocked)}
                  </strong>
                  <span className="kpi-sub">{lockedPct}% locked across {activeLienCount || 2} active loans</span>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Free to Spend</span>
                  <strong className="kpi-val tabular">
                    {loading ? "—" : formatTokenUnits(totalFree)}
                  </strong>
                  <span className="kpi-sub">Liquid for payroll &amp; bills</span>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Safety rules</span>
                  <strong className="kpi-val tabular">
                    {loading ? "—" : `v${vaultA?.version ?? 2}`}
                  </strong>
                  <span className="kpi-sub">
                    Team keys reset {vaultA?.epoch ?? 3} times · Fleet v{snapshot?.factoryBeaconEpoch ?? 2}
                  </span>
                </div>
              </div>

              {/* Split bar + quick actions */}
              <div className="app-grid-2">
                <section className="app-card">
                  <div className="app-card-head">
                    <h2>Locked vs. free share</h2>
                    <span className="app-card-pills">
                      {snapshot && (
                        <span className="pill ledger-chip mono tabular">Ledger {snapshot.latestLedger.toLocaleString()}</span>
                      )}
                      <span className="pill accent">Live on-chain</span>
                    </span>
                  </div>
                  <div className="calc-bar" style={{ marginTop: 14 }}>
                    <div className="calc-bar-locked" style={{ width: `${Math.max(lockedPct, 4)}%` }} />
                    <div className="calc-bar-free" style={{ width: `${Math.max(100 - lockedPct, 4)}%` }} />
                  </div>
                  <div className="split-legend">
                    <span>
                      <i className="legend-dot is-locked" /> Locked: {loading ? "—" : formatTokenUnits(totalLocked)} RWA
                    </span>
                    <span>
                      <i className="legend-dot is-free" /> Free: {loading ? "—" : formatTokenUnits(totalFree)} RWA
                    </span>
                  </div>
                  <p className="app-card-note">
                    Locked shares cannot be transferred until their backing loan is repaid. Unlocked
                    shares stay ready to spend immediately.
                  </p>
                </section>

                <section className="app-card">
                  <div className="app-card-head">
                    <h2>Live vault controls</h2>
                    <span className="app-card-pills">
                      <span className="pill accent">Enforced on-chain</span>
                      {myVaultId && <span className="pill">Your vault ready</span>}
                    </span>
                  </div>
                  <p className="app-card-note" style={{ marginTop: 4 }}>
                    Sign real transactions on Stellar Testnet with your connected wallet. Every vault
                    creation, helper access reset, and pause or resume runs directly inside the Stellar
                    smart contracts, and no database can override those rules.
                  </p>
                  {account && (
                    <p className="app-card-note vault-target-note">
                      {myVaultId ? (
                        <>
                          Acting on your vault{" "}
                          <a href={contractUrl(myVaultId)} target="_blank" rel="noreferrer" className="mono link-inline">
                            {shortHash(myVaultId, 6, 4)}
                          </a>{" "}
                          · currently{" "}
                          <strong>{myVaultFrozen ? "Paused" : "Active"}</strong> on-chain
                        </>
                      ) : myVaultLookupDone && !walletLoading ? (
                        "No vault found for this wallet yet. Create my vault first, then reset helper access or pause it."
                      ) : (
                        "Checking Stellar Testnet for your vault…"
                      )}
                    </p>
                  )}
                  <div className="action-btn-grid">
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => void handleCreateVault()}
                      disabled={busyAction !== null}
                    >
                      <Icon name="plus" size={14} />
                      <span>{busyAction === "deploy" ? "Creating…" : "Create my vault"}</span>
                    </button>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => void handleResetAccess()}
                      disabled={busyAction !== null}
                    >
                      <Icon name="rotateCcw" size={14} />
                      <span>{busyAction === "reset" ? "Resetting…" : "Reset helper access"}</span>
                    </button>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => void handleTogglePause()}
                      disabled={busyAction !== null}
                    >
                      <Icon name={myVaultFrozen ? "play" : "pause"} size={14} />
                      <span>{myVaultFrozen ? "Resume vault" : "Pause vault"}</span>
                    </button>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => void handleFaucet()}
                      disabled={busyAction !== null}
                    >
                      <Icon name="zap" size={14} />
                      <span>Get 10,000 test XLM</span>
                    </button>
                  </div>
                </section>
              </div>

              {/* Active Vaults Table */}
              <section className="app-card">
                <div className="app-card-head">
                  <h2>Live Stellar Testnet vaults</h2>
                  <button type="button" className="btn ghost xs" onClick={() => setTab("vaults")}>
                    View all
                  </button>
                </div>
                <div className="table-scroll" style={{ marginTop: 14 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Vault</th>
                        <th>Total</th>
                        <th>Locked</th>
                        <th>Free</th>
                        <th>Status</th>
                        <th>Explorer</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trackedHolders.map((v) => {
                        const custom = labelByAddress.get(v.id.toUpperCase());
                        return (
                        <tr key={v.id}>
                          <td>
                            <div className="table-primary">{custom ? custom.label : v.label}</div>
                            <div className="table-secondary mono">
                              {custom ? `${v.label} · ${shortHash(v.id, 6, 6)}` : shortHash(v.id, 6, 6)}
                            </div>
                            {custom?.note && <div className="table-secondary">{custom.note}</div>}
                          </td>
                          <td className="mono tabular">{formatTokenUnits(v.totalBalance)}</td>
                          <td className="mono tabular">{formatTokenUnits(v.frozenBalance)}</td>
                          <td className="mono tabular">{formatTokenUnits(v.unfrozenBalance)}</td>
                          <td>
                            <span className={`pill ${v.frozen ? "bad" : "accent"}`}>
                              {v.frozen ? "Paused" : "Active"}
                            </span>
                          </td>
                          <td>
                            <a href={explorerHref(v.id)} target="_blank" rel="noreferrer" className="link-inline">
                              Inspect <Icon name="arrowUpRight" size={13} />
                            </a>
                          </td>
                        </tr>
                        );
                      })}
                      {loading && (
                        <tr>
                          <td colSpan={6} className="table-secondary">Loading live Stellar Testnet state…</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: VAULTS & LOANS */}
          {tab === "vaults" && (
            <div className="app-stack">
              <div className="app-page-head">
                <div>
                  <h1>Vaults &amp; active loans</h1>
                  <p>Inspect every live vault balance and locked loan share on Stellar Testnet.</p>
                </div>
                <button
                  type="button"
                  className="btn pri sm"
                  onClick={() => void handleCreateVault()}
                  disabled={busyAction === "deploy"}
                >
                  <Icon name="plus" size={14} />
                  <span>{busyAction === "deploy" ? "Creating…" : "Create my vault"}</span>
                </button>
              </div>

              <div className="app-grid-2">
                {trackedHolders.map((v) => {
                  const custom = labelByAddress.get(v.id.toUpperCase());
                  return (
                  <section key={v.id} className="app-card">
                    <div className="app-card-head">
                      <div>
                        <h2>{custom ? custom.label : v.label}</h2>
                        <span className="mono table-secondary">
                          {custom ? `${v.label} · ${shortHash(v.id, 8, 8)}` : shortHash(v.id, 8, 8)}
                        </span>
                        {custom?.note && <div className="table-secondary" style={{ marginTop: 2 }}>{custom.note}</div>}
                      </div>
                      <span className={`pill ${v.frozen ? "bad" : "accent"}`}>
                        {v.frozen ? "Paused" : "Active"}
                      </span>
                    </div>
                    <div className="vault-metrics">
                      <div>
                        <span>Total balance</span>
                        <strong className="mono tabular">{formatTokenUnits(v.totalBalance)} RWA</strong>
                      </div>
                      <div>
                        <span>Locked for loans</span>
                        <strong className="mono tabular">{formatTokenUnits(v.frozenBalance)} RWA</strong>
                      </div>
                      <div>
                        <span>Free to spend</span>
                        <strong className="mono tabular">{formatTokenUnits(v.unfrozenBalance)} RWA</strong>
                      </div>
                      <div>
                        <span>Safety rules</span>
                        <strong className="mono tabular">
                          {v.version !== null
                            ? `v${v.version} · ${v.epoch ?? 1} reset${(v.epoch ?? 1) === 1 ? "" : "s"}`
                            : v.verified
                              ? "Verified holder"
                              : "Standard"}
                        </strong>
                      </div>
                    </div>
                    <div className="inline-cta-row" style={{ marginTop: 16 }}>
                      <a href={explorerHref(v.id)} target="_blank" rel="noreferrer" className="btn ghost xs">
                        View on Stellar Expert <Icon name="arrowUpRight" size={13} />
                      </a>
                      {account && (
                        <button
                          type="button"
                          className="btn ghost xs"
                          onClick={() => {
                            setLabelTarget(v.id);
                            setLabelName(custom?.label || "");
                            setLabelNote(custom?.note || "");
                            setEditingAddress(custom ? v.id : null);
                            setTab("wallet");
                          }}
                        >
                          <Icon name="sliders" size={13} />
                          <span>{custom ? "Edit label" : "Add label"}</span>
                        </button>
                      )}
                    </div>
                  </section>
                  );
                })}
              </div>

              <section className="app-card">
                <div className="app-card-head">
                  <h2>On-chain loan collateral records</h2>
                  <span className="pill">{snapshot?.liens.length ?? 0} active · {formatTokenUnits(totalLocked)} RWA locked</span>
                </div>
                <div className="table-scroll" style={{ marginTop: 14 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Borrower</th>
                        <th>Borrowed</th>
                        <th>Collateral locked</th>
                        <th>Max LTV</th>
                        <th>State</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(snapshot?.liens || []).map((l) => (
                        <tr key={l.id}>
                          <td className="mono">#{l.id}</td>
                          <td>
                            <a href={explorerHref(l.borrower)} target="_blank" rel="noreferrer" className="mono link-inline">
                              {shortHash(l.borrower, 6, 6)} <Icon name="arrowUpRight" size={12} />
                            </a>
                          </td>
                          <td className="mono tabular">{formatTokenUnits(l.borrowedAmount)} RWA</td>
                          <td className="mono tabular">{formatTokenUnits(l.collateralAmount)} RWA</td>
                          <td className="mono tabular">{l.maxLtvBps ? `${Math.round(l.maxLtvBps / 100)}%` : "Standard"}</td>
                          <td>
                            <span className={`pill ${l.active ? "accent" : ""}`}>
                              {l.active ? "Active" : "Closed"}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {!loading && (snapshot?.liens.length ?? 0) === 0 && (
                        <tr>
                          <td colSpan={6} className="table-secondary">No active loan records found.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 3: SAFETY CHECKS */}
          {tab === "safety" && (
            <div className="app-stack">
              <div className="app-page-head">
                <div>
                  <h1>Live safety checks</h1>
                  <p>Verify all seven real attack scenarios directly against Stellar Testnet.</p>
                </div>
              </div>

              <section className="app-card">
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Scenario</th>
                        <th>Status</th>
                        <th>Live check</th>
                        <th>Explorer</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(TESTNET_MANIFEST.attacks || []).map((atk) => {
                        const info = ATTACK_LABELS[atk.id] || { title: atk.name, summary: atk.name };
                        const checked = liveChecks[atk.id];
                        return (
                          <tr key={atk.id}>
                            <td className="mono">{atk.id}</td>
                            <td>
                              <div className="table-primary">{info.title}</div>
                              <div className="table-secondary">{info.summary}</div>
                            </td>
                            <td>
                              <span className="pill accent">
                                {checked ? `Verified · ${checked.latencyMs}ms` : "Blocked"}
                              </span>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn ghost xs"
                                onClick={() => void handleVerifyAttack(atk.id)}
                                disabled={checkingId === atk.id}
                              >
                                {checkingId === atk.id ? "Checking…" : "Verify live"}
                              </button>
                            </td>
                            <td>
                              {atk.tx ? (
                                <a href={txUrl(atk.tx)} target="_blank" rel="noreferrer" className="mono link-inline">
                                  {shortHash(atk.tx, 6, 4)} <Icon name="arrowUpRight" size={13} />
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
              </section>
            </div>
          )}

          {/* TAB 4: WALLET & ACTIVITY */}
          {tab === "wallet" && (
            <div className="app-stack">
              <div className="app-page-head">
                <div>
                  <h1>Wallet &amp; activity</h1>
                  <p>Manage your connected Stellar wallet, free test funds, and confirmed transactions.</p>
                </div>
                <button type="button" className="btn pri sm" onClick={openModal}>
                  <Icon name="wallet" size={14} />
                  <span>{account ? "Switch wallet" : "Connect wallet"}</span>
                </button>
              </div>

              <section className="app-card">
                <div className="app-card-head">
                  <h2>Connected wallet</h2>
                  {account ? (
                    <span className="pill accent">{walletName || "Stellar Wallet"}</span>
                  ) : (
                    <span className="pill">Read-only mode</span>
                  )}
                </div>

                {account ? (
                  <div className="vault-metrics" style={{ marginTop: 16 }}>
                    <div>
                      <span>Address</span>
                      <strong className="mono">{shortHash(account.walletAddress, 8, 8)}</strong>
                    </div>
                    <div>
                      <span>Test XLM balance</span>
                      <strong className="mono tabular">
                        {walletLoading && !walletLive
                          ? "Loading…"
                          : walletError && !walletLive
                            ? "Unavailable"
                            : walletLive?.xlmBalance
                              ? `${Number(walletLive.xlmBalance).toLocaleString()} XLM`
                              : "Not funded yet"}
                      </strong>
                    </div>
                    <div>
                      <span>Your RWA balance</span>
                      <strong className="mono tabular">
                        {walletLoading && !walletLive
                          ? "Loading…"
                          : walletError && !walletLive
                            ? "Unavailable"
                            : `${formatTokenUnits(walletLive?.rwaTotal ?? 0n)} RWA`}
                      </strong>
                    </div>
                    <div>
                      <span>Session</span>
                      <strong>Synced across devices · zero local storage</strong>
                    </div>
                  </div>
                ) : (
                  <p className="app-card-note" style={{ marginTop: 12 }}>
                    You are viewing live Stellar Testnet data in read-only mode. Click{" "}
                    <strong>Connect wallet</strong> in the top bar whenever you want to sign live
                    transactions with Varial (formerly Freighter), xBull, Albedo, or any compatible
                    Stellar wallet.
                  </p>
                )}

                {walletError && account && (
                  <p className="app-card-note" style={{ marginTop: 10 }}>
                    {walletError}
                  </p>
                )}

                {account && (
                  <div className="inline-cta-row" style={{ marginTop: 18 }}>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => void handleFaucet()}
                      disabled={busyAction === "faucet"}
                    >
                      <Icon name="plus" size={14} />
                      <span>{busyAction === "faucet" ? "Sending…" : "Get 10,000 test XLM"}</span>
                    </button>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => void handleCopyAddress(account.walletAddress)}
                    >
                      <Icon name="copy" size={14} />
                      <span>Copy address</span>
                    </button>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => void loadAccountData(account.walletAddress)}
                      disabled={walletLoading}
                    >
                      <Icon name="refresh" size={14} />
                      <span>{walletLoading ? "Refreshing…" : "Refresh balance"}</span>
                    </button>
                    <button
                      type="button"
                      className="btn bad sm"
                      onClick={() => {
                        void disconnect().then(() => push("info", "Wallet disconnected."));
                      }}
                    >
                      <Icon name="logOut" size={14} />
                      <span>Disconnect</span>
                    </button>
                  </div>
                )}
              </section>

              <section className="app-card">
                <div className="app-card-head">
                  <h2>Settings &amp; session security</h2>
                  <span className="app-card-pills">
                    <span className="pill">Off-chain settings · Web session</span>
                    {account && <span className="pill">Synced to wallet</span>}
                  </span>
                </div>
                <div className="settings-list" style={{ marginTop: 14 }}>
                  <div className="settings-row">
                    <div>
                      <div className="table-primary">Appearance</div>
                      <div className="table-secondary">
                        {account
                          ? `Saved as ${theme === "dark" ? "Dark" : "Light"} mode — applies automatically on every phone or browser you sign in to.`
                          : "Choose Dark or Light mode. Sign in with a wallet to sync your choice across devices."}
                      </div>
                    </div>
                    <button type="button" className="btn ghost sm" onClick={onToggleTheme}>
                      <Icon name={theme === "dark" ? "sun" : "moon"} size={14} />
                      <span>{theme === "dark" ? "Switch to Light" : "Switch to Dark"}</span>
                    </button>
                  </div>

                  <div className="settings-row">
                    <div>
                      <div className="table-primary">Export activity &amp; labels</div>
                      <div className="table-secondary">
                        Download your verified transaction history and personal vault labels as a clean CSV file.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={handleExportCsv}
                      disabled={!account || (savedTxs.length === 0 && vaultLabels.length === 0)}
                    >
                      <Icon name="fileText" size={14} />
                      <span>Export CSV</span>
                    </button>
                  </div>

                  <div className="settings-row">
                    <div>
                      <div className="table-primary">Sign out all devices</div>
                      <div className="table-secondary">
                        Ends your Cairn web logins on every phone and browser (no fee). To revoke staff or
                        bot keys inside the smart contract itself, use{" "}
                        <button type="button" className="link-inline link-button" onClick={() => setTab("overview")}>
                          Reset helper access
                        </button>{" "}
                        in Overview.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn bad sm"
                      onClick={() => void handleLogoutAll()}
                      disabled={!account || busyAction === "logoutAll"}
                    >
                      <Icon name="shieldCheck" size={14} />
                      <span>{busyAction === "logoutAll" ? "Revoking…" : "Sign out all devices"}</span>
                    </button>
                  </div>
                </div>
              </section>

              <section className="app-card">
                <div className="app-card-head">
                  <div>
                    <div className="app-card-head-inline">
                      <h2>Personal vault labels &amp; notes</h2>
                      <span className="pill">Private · off-chain</span>
                    </div>
                    <p className="app-card-note" style={{ marginTop: 4 }}>
                      Give any vault a friendly name (like "Payroll Treasury"). Private to your wallet and never published on the blockchain. Synced across your devices and never alters on-chain data.
                    </p>
                  </div>
                  <span className="pill">{vaultLabels.length} saved</span>
                </div>

                {account ? (
                  <>
                    <form className="label-form" onSubmit={(e) => void handleSaveLabel(e)}>
                      <div className="label-form-grid">
                        <label className="field-group">
                          <span>Vault or address</span>
                          <select
                            className="field-input"
                            value={
                              trackedHolders.some((h) => h.id === labelTarget) || (myVaultId && myVaultId === labelTarget)
                                ? labelTarget
                                : "__custom__"
                            }
                            onChange={(e) => {
                              if (e.target.value !== "__custom__") setLabelTarget(e.target.value);
                            }}
                          >
                            {trackedHolders.map((h) => (
                              <option key={h.id} value={h.id}>
                                {h.label} ({shortHash(h.id, 6, 4)})
                              </option>
                            ))}
                            {myVaultId && (
                              <option value={myVaultId}>Your deployed vault ({shortHash(myVaultId, 6, 4)})</option>
                            )}
                            <option value="__custom__">Custom Stellar C… or G… address</option>
                          </select>
                        </label>
                        <label className="field-group">
                          <span>Address (C… or G…)</span>
                          <input
                            type="text"
                            className="field-input mono"
                            value={labelTarget}
                            onChange={(e) => setLabelTarget(e.target.value)}
                            placeholder="CCDMCI…"
                            maxLength={56}
                            required
                          />
                        </label>
                        <label className="field-group">
                          <span>Friendly label</span>
                          <input
                            type="text"
                            className="field-input"
                            value={labelName}
                            onChange={(e) => setLabelName(e.target.value)}
                            placeholder="e.g. Payroll Treasury"
                            maxLength={48}
                            required
                          />
                        </label>
                        <label className="field-group">
                          <span>Optional note</span>
                          <input
                            type="text"
                            className="field-input"
                            value={labelNote}
                            onChange={(e) => setLabelNote(e.target.value)}
                            placeholder="e.g. Q4 operating reserve"
                            maxLength={160}
                          />
                        </label>
                      </div>
                      <div className="inline-cta-row" style={{ marginTop: 12 }}>
                        <button
                          type="submit"
                          className="btn pri sm"
                          disabled={busyAction === "saveLabel"}
                        >
                          <Icon name="check" size={14} />
                          <span>
                            {busyAction === "saveLabel"
                              ? "Saving…"
                              : editingAddress
                                ? "Update label"
                                : "Save label"}
                          </span>
                        </button>
                        {editingAddress && (
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={() => {
                              setEditingAddress(null);
                              setLabelName("");
                              setLabelNote("");
                            }}
                          >
                            Cancel edit
                          </button>
                        )}
                      </div>
                    </form>

                    <div className="table-scroll" style={{ marginTop: 16 }}>
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Label</th>
                            <th>Address</th>
                            <th>Note</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {vaultLabels.map((item) => (
                            <tr key={item.target_address}>
                              <td className="table-primary">{item.label}</td>
                              <td className="mono">{shortHash(item.target_address, 6, 6)}</td>
                              <td className="table-secondary">{item.note || "—"}</td>
                              <td>
                                <div className="inline-cta-row">
                                  <button
                                    type="button"
                                    className="btn ghost xs"
                                    onClick={() => handleEditLabel(item)}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    className="btn bad xs"
                                    onClick={() => void handleDeleteLabel(item.target_address, item.label)}
                                    disabled={busyAction === `del:${item.target_address}`}
                                  >
                                    <Icon name="trash" size={12} />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                          {vaultLabels.length === 0 && (
                            <tr>
                              <td colSpan={4} className="table-secondary">
                                No personal vault labels saved yet. Add one above to organize your vaults across devices.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <p className="app-card-note" style={{ marginTop: 12 }}>
                    Connect your Stellar wallet to create, edit, or delete personal vault labels synced across all your devices.
                  </p>
                )}
              </section>

              <section className="app-card">
                <div className="app-card-head">
                  <h2>Your confirmed transactions</h2>
                  <span className="pill">{savedTxs.length} saved</span>
                </div>
                <div className="table-scroll" style={{ marginTop: 14 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Action</th>
                        <th>Summary</th>
                        <th>Explorer</th>
                      </tr>
                    </thead>
                    <tbody>
                      {savedTxs.map((tx) => (
                        <tr key={tx.tx_hash}>
                          <td>{plainTxKind(tx.kind)}</td>
                          <td>{tx.summary}</td>
                          <td>
                            <a href={txUrl(tx.tx_hash)} target="_blank" rel="noreferrer" className="mono link-inline">
                              {shortHash(tx.tx_hash, 6, 6)} <Icon name="arrowUpRight" size={13} />
                            </a>
                          </td>
                        </tr>
                      ))}
                      {savedTxs.length === 0 && (
                        <tr>
                          <td colSpan={3} className="table-secondary">
                            No transactions signed from this wallet yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
