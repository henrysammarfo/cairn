import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  formatTxKind,
  isValidHex32,
  isValidStellarAddress,
  isValidSymbol,
  parseTokenUnits,
} from "@cairn/sdk";
import { Icon } from "./Icons";
import { plainError, useToast } from "./Toast";
import { TESTNET_MANIFEST, contractUrl, shortHash, txUrl } from "../data/testnet";
import type { VaultLabelRecord } from "../lib/api";
import {
  formatTokenUnits,
  readVaultRoleById,
  readVaultSnapshotById,
  type LiveRoleSnapshot,
  type LiveTestnetSnapshot,
  type LiveVaultSnapshot,
  type LiveWalletSnapshot,
} from "../lib/stellar";
import {
  allowVaultRecipientOnTestnet,
  bumpVaultEpochOnTestnet,
  liquidateLoanOnTestnet,
  pinVaultOnTestnet,
  pledgeLoanOnTestnet,
  registerVaultDeptOnTestnet,
  repayLoanOnTestnet,
  revokeVaultRoleOnTestnet,
  routeVaultDeptOnTestnet,
  sendVaultPayoutOnTestnet,
  setVaultRoleOnTestnet,
  toggleVaultFreezeOnTestnet,
  upgradeFleetOnTestnet,
  upgradeVaultOnTestnet,
} from "../lib/tx";

export type VaultSubTab = "loans" | "team" | "upgrades";

interface VaultControlsPanelProps {
  accountAddress: string | null;
  snapshot: LiveTestnetSnapshot | null;
  walletLive: LiveWalletSnapshot | null;
  myVaultId: string | null;
  myVaultFrozen: boolean;
  labelByAddress: Map<string, VaultLabelRecord>;
  busyAction: string | null;
  onRequireWallet: (reason: string) => string | null;
  onCreateVault: () => Promise<void>;
  onAfterTx: (addr: string) => Promise<void>;
  onEditLabel: (targetId: string, existing?: VaultLabelRecord) => void;
  onVaultFrozenChange: (frozen: boolean) => void;
}

const WINDOW_OPTIONS = [
  { label: "1 hour", secs: 3600n },
  { label: "24 hours", secs: 86400n },
  { label: "7 days", secs: 604800n },
];

const EXPIRY_OPTIONS = [
  { label: "7 days", secs: 7 * 86400 },
  { label: "30 days", secs: 30 * 86400 },
  { label: "90 days", secs: 90 * 86400 },
];

export function VaultControlsPanel({
  accountAddress,
  snapshot,
  walletLive,
  myVaultId,
  myVaultFrozen,
  labelByAddress,
  busyAction,
  onRequireWallet,
  onCreateVault,
  onAfterTx,
  onEditLabel,
  onVaultFrozenChange,
}: VaultControlsPanelProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { push } = useToast();

  const subTab: VaultSubTab = (() => {
    const v = new URLSearchParams(location.search).get("view")?.toLowerCase();
    if (v === "team" || v === "upgrades") return v;
    return "loans";
  })();

  const setSubTab = useCallback(
    (next: VaultSubTab) => {
      navigate(next === "loans" ? "/app/vaults" : `/app/vaults?view=${next}`);
    },
    [navigate]
  );

  // Live snapshot of the user's own deployed vault (if any)
  const [myVaultSnap, setMyVaultSnap] = useState<LiveVaultSnapshot | null>(null);
  const [selectedVaultId, setSelectedVaultId] = useState<string>("");
  const [selectedVaultLive, setSelectedVaultLive] = useState<LiveVaultSnapshot | null>(null);
  const [localBusy, setLocalBusy] = useState<string | null>(null);

  const loadMyVault = useCallback(async () => {
    if (!myVaultId) {
      setMyVaultSnap(null);
      return;
    }
    try {
      const snap = await readVaultSnapshotById(myVaultId, "Your Vault");
      setMyVaultSnap(snap);
      if (snap.frozen !== null) onVaultFrozenChange(snap.frozen);
    } catch {}
  }, [myVaultId, onVaultFrozenChange]);

  useEffect(() => {
    void loadMyVault();
  }, [loadMyVault]);

  const selectableVaults = useMemo(() => {
    const list: LiveVaultSnapshot[] = [];
    if (myVaultSnap) list.push(myVaultSnap);
    if (snapshot?.vaultA) list.push(snapshot.vaultA);
    if (snapshot?.vaultB) list.push(snapshot.vaultB);
    return list;
  }, [myVaultSnap, snapshot]);

  // Default selected vault: user's own vault first, else Vault A
  useEffect(() => {
    if (myVaultId && (!selectedVaultId || selectedVaultId === snapshot?.vaultA.id)) {
      setSelectedVaultId(myVaultId);
    } else if (!selectedVaultId && snapshot?.vaultA.id) {
      setSelectedVaultId(snapshot.vaultA.id);
    }
  }, [myVaultId, selectedVaultId, snapshot?.vaultA.id]);

  useEffect(() => {
    if (!selectedVaultId) {
      setSelectedVaultLive(null);
      return;
    }
    const existing = selectableVaults.find((v) => v.id === selectedVaultId);
    if (existing) {
      setSelectedVaultLive(existing);
      return;
    }
    let cancelled = false;
    void readVaultSnapshotById(selectedVaultId, "Selected Vault").then((snap) => {
      if (!cancelled) setSelectedVaultLive(snap);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedVaultId, selectableVaults]);

  const isOwnerOfSelected = Boolean(
    accountAddress &&
      selectedVaultLive?.owner &&
      selectedVaultLive.owner.toUpperCase() === accountAddress.toUpperCase()
  );

  const isFactoryGov = Boolean(
    accountAddress &&
      snapshot?.factoryGovernance &&
      snapshot.factoryGovernance.toUpperCase() === accountAddress.toUpperCase()
  );

  const isLienAdmin = Boolean(
    accountAddress &&
      snapshot?.lienAdmin &&
      snapshot.lienAdmin.toUpperCase() === accountAddress.toUpperCase()
  );

  const anyBusy = busyAction !== null || localBusy !== null;

  const refreshAll = async (addr: string) => {
    await Promise.all([onAfterTx(addr), loadMyVault()]);
    if (selectedVaultId) {
      try {
        const fresh = await readVaultSnapshotById(
          selectedVaultId,
          selectedVaultId === myVaultId ? "Your Vault" : selectedVaultLive?.label || "Vault"
        );
        setSelectedVaultLive(fresh);
      } catch {}
    }
  };

  // --- Form states: Loans ---
  const [collateralStr, setCollateralStr] = useState("1000");
  const [borrowStr, setBorrowStr] = useState("500");
  const [maxLtvPct, setMaxLtvPct] = useState("75");
  const [manualLoanId, setManualLoanId] = useState("");

  // --- Form states: Team & Payouts ---
  const [roleDelegate, setRoleDelegate] = useState("");
  const [roleMaxPerTx, setRoleMaxPerTx] = useState("500");
  const [roleWindowCap, setRoleWindowCap] = useState("2000");
  const [roleWindowSecs, setRoleWindowSecs] = useState("86400");
  const [roleExpirySecs, setRoleExpirySecs] = useState(String(30 * 86400));
  const [checkedRole, setCheckedRole] = useState<LiveRoleSnapshot | null | undefined>(undefined);

  const [recipientAddr, setRecipientAddr] = useState("");
  const [deptIdStr, setDeptIdStr] = useState("1");
  const [deptLabel, setDeptLabel] = useState("payroll");
  const [routeDeptIdStr, setRouteDeptIdStr] = useState("1");
  const [routeAmountStr, setRouteAmountStr] = useState("100");
  const [payoutTo, setPayoutTo] = useState("");
  const [payoutAmountStr, setPayoutAmountStr] = useState("100");

  // --- Form states: Upgrades & Safety ---
  const defaultV2Hash = TESTNET_MANIFEST.contracts.accountV2?.wasmHash || "";
  const [upgradeHash, setUpgradeHash] = useState(defaultV2Hash);
  const [fleetAcctHash, setFleetAcctHash] = useState(defaultV2Hash);
  const [fleetLienHash, setFleetLienHash] = useState(TESTNET_MANIFEST.contracts.lien?.wasmHash || "");

  const computedLtvPreview = useMemo(() => {
    try {
      const col = parseTokenUnits(collateralStr);
      const bor = parseTokenUnits(borrowStr);
      const price = snapshot?.oraclePrice && snapshot.oraclePrice > 0n ? snapshot.oraclePrice : 10_000_000n;
      const denom = (col * price) / 10_000_000n;
      if (denom <= 0n) return null;
      return Number((bor * 10000n) / denom) / 100;
    } catch {
      return null;
    }
  }, [collateralStr, borrowStr, snapshot?.oraclePrice]);

  // --- Handlers: Loans ---
  const handleOpenLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    const addr = onRequireWallet("Connect a wallet first to lock collateral and open a loan.");
    if (!addr) return;
    let collateralAmount: bigint;
    let borrowedAmount: bigint;
    try {
      collateralAmount = parseTokenUnits(collateralStr);
      borrowedAmount = parseTokenUnits(borrowStr);
    } catch (err: any) {
      push("err", plainError(err, "Enter valid positive token amounts."));
      return;
    }
    let maxLtvBps: number | null = null;
    if (maxLtvPct.trim()) {
      const pct = Number(maxLtvPct);
      if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
        push("err", "Max loan-to-value must be between 1% and 100%.");
        return;
      }
      maxLtvBps = Math.round(pct * 100);
    }
    setLocalBusy("pledge");
    try {
      const res = await pledgeLoanOnTestnet(
        addr,
        {
          collateralAmount,
          borrowedAmount,
          maxLtvBps,
          expectedWasmHash: snapshot?.lienWasmHash ?? null,
        },
        collateralStr.trim(),
        borrowStr.trim()
      );
      push("ok", `${formatTxKind("pledge_loan")} on-chain (${shortHash(res.txHash, 6, 4)}).`);
      await refreshAll(addr);
    } catch (err: any) {
      push("err", plainError(err, "Could not open loan on Stellar Testnet."));
    } finally {
      setLocalBusy(null);
    }
  };

  const handleRepayLoan = async (loanId: number) => {
    const addr = onRequireWallet("Connect the borrower wallet to repay this loan.");
    if (!addr) return;
    setLocalBusy(`repay:${loanId}`);
    try {
      const res = await repayLoanOnTestnet(addr, BigInt(loanId));
      push("ok", `Repaid Loan #${loanId} and unlocked collateral (${shortHash(res.txHash, 6, 4)}).`);
      await refreshAll(addr);
    } catch (err: any) {
      push("err", plainError(err, "Could not repay this loan."));
    } finally {
      setLocalBusy(null);
    }
  };

  const handleLiquidateLoan = async (loanId: number) => {
    const addr = onRequireWallet("Connect a verified wallet to liquidate an underwater loan.");
    if (!addr) return;
    setLocalBusy(`liq:${loanId}`);
    try {
      const res = await liquidateLoanOnTestnet(addr, BigInt(loanId), snapshot?.lienWasmHash ?? null);
      push("ok", `Liquidated Loan #${loanId} (${shortHash(res.txHash, 6, 4)}).`);
      await refreshAll(addr);
    } catch (err: any) {
      push("err", plainError(err, "Loan cannot be liquidated right now."));
    } finally {
      setLocalBusy(null);
    }
  };

  // --- Handlers: Team & Payouts ---
  const requireOwnedVault = (actionLabel: string): { addr: string; vault: LiveVaultSnapshot } | null => {
    const addr = onRequireWallet(`Connect a wallet first to ${actionLabel}.`);
    if (!addr) return null;
    if (!selectedVaultLive) {
      push("info", "Choose or create a vault first.");
      return null;
    }
    if (!isOwnerOfSelected) {
      push("info", "You can only change rules on a vault you own. Click Create my vault first.");
      return null;
    }
    return { addr, vault: selectedVaultLive };
  };

  const handleCheckRole = async () => {
    if (!selectedVaultId) return;
    if (!isValidStellarAddress(roleDelegate)) {
      push("err", "Enter a valid Stellar wallet address to check.");
      return;
    }
    setLocalBusy("checkRole");
    try {
      const rec = await readVaultRoleById(selectedVaultId, roleDelegate);
      setCheckedRole(rec);
      if (!rec) push("info", "No spending limit is set for that wallet on this vault.");
    } finally {
      setLocalBusy(null);
    }
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    const ctx = requireOwnedVault("add a team spending limit");
    if (!ctx) return;
    if (!isValidStellarAddress(roleDelegate)) {
      push("err", "Enter a valid Stellar address for the team member.");
      return;
    }
    let maxPerTx: bigint;
    let windowCap: bigint;
    try {
      maxPerTx = parseTokenUnits(roleMaxPerTx);
      windowCap = parseTokenUnits(roleWindowCap);
    } catch (err: any) {
      push("err", plainError(err, "Enter valid positive spending limits."));
      return;
    }
    if (windowCap < maxPerTx) {
      push("err", "Period limit must be at least as large as the per-payment limit.");
      return;
    }
    const wasmHash = ctx.vault.wasmHash || defaultV2Hash;
    const beaconEpoch = ctx.vault.beaconEpoch ?? snapshot?.factoryBeaconEpoch ?? 2;
    const expiresAt = BigInt(Math.floor(Date.now() / 1000) + Number(roleExpirySecs));

    setLocalBusy("setRole");
    try {
      const res = await setVaultRoleOnTestnet(ctx.addr, {
        vaultId: ctx.vault.id,
        delegate: roleDelegate.trim().toUpperCase(),
        role: 1,
        maxPerTx,
        windowCap,
        windowSecs: BigInt(roleWindowSecs),
        expiresAt,
        allowedTarget: ctx.vault.id,
        allowedFn: "payout",
        expectedWasmHash: wasmHash,
        beaconEpoch,
      });
      push("ok", `Added team spending limit on-chain (${shortHash(res.txHash, 6, 4)}).`);
      await refreshAll(ctx.addr);
      const updated = await readVaultRoleById(ctx.vault.id, roleDelegate);
      setCheckedRole(updated);
    } catch (err: any) {
      push("err", plainError(err, "Could not save team spending limit."));
    } finally {
      setLocalBusy(null);
    }
  };

  const handleRevokeRole = async () => {
    const ctx = requireOwnedVault("remove a team spending limit");
    if (!ctx) return;
    if (!isValidStellarAddress(roleDelegate)) {
      push("err", "Enter the team member address to remove.");
      return;
    }
    setLocalBusy("revokeRole");
    try {
      const res = await revokeVaultRoleOnTestnet(ctx.addr, ctx.vault.id, roleDelegate.trim().toUpperCase());
      push("ok", `Removed team spending limit on-chain (${shortHash(res.txHash, 6, 4)}).`);
      setCheckedRole(null);
      await refreshAll(ctx.addr);
    } catch (err: any) {
      push("err", plainError(err, "Could not remove team spending limit."));
    } finally {
      setLocalBusy(null);
    }
  };

  const handleAllowRecipient = async (allowed: boolean) => {
    const ctx = requireOwnedVault(allowed ? "allow a recipient" : "block a recipient");
    if (!ctx) return;
    if (!isValidStellarAddress(recipientAddr)) {
      push("err", "Enter a valid Stellar recipient address.");
      return;
    }
    setLocalBusy(allowed ? "allowRec" : "blockRec");
    try {
      const res = await allowVaultRecipientOnTestnet(
        ctx.addr,
        ctx.vault.id,
        recipientAddr.trim().toUpperCase(),
        allowed
      );
      push("ok", `${allowed ? "Allowed" : "Blocked"} recipient on-chain (${shortHash(res.txHash, 6, 4)}).`);
      await refreshAll(ctx.addr);
    } catch (err: any) {
      push("err", plainError(err, "Could not update approved recipients."));
    } finally {
      setLocalBusy(null);
    }
  };

  const handleRegisterDept = async (e: React.FormEvent) => {
    e.preventDefault();
    const ctx = requireOwnedVault("add a department");
    if (!ctx) return;
    if (!/^\d+$/.test(deptIdStr.trim())) {
      push("err", "Department number must be a whole number (like 1 or 7).");
      return;
    }
    if (!isValidSymbol(deptLabel)) {
      push("err", "Use 1 to 32 letters or numbers for the department name.");
      return;
    }
    setLocalBusy("regDept");
    try {
      const res = await registerVaultDeptOnTestnet(
        ctx.addr,
        ctx.vault.id,
        BigInt(deptIdStr.trim()),
        deptLabel.trim()
      );
      push("ok", `Added department #${deptIdStr.trim()} on-chain (${shortHash(res.txHash, 6, 4)}).`);
      await refreshAll(ctx.addr);
    } catch (err: any) {
      push("err", plainError(err, "Could not add department."));
    } finally {
      setLocalBusy(null);
    }
  };

  const handleRouteDept = async (e: React.FormEvent) => {
    e.preventDefault();
    const addr = onRequireWallet("Connect a funded wallet to send a department transfer.");
    if (!addr) return;
    if (!selectedVaultLive) {
      push("info", "Choose a target vault first.");
      return;
    }
    if (!/^\d+$/.test(routeDeptIdStr.trim())) {
      push("err", "Enter a whole department number (like 1 or 7).");
      return;
    }
    let amount: bigint;
    try {
      amount = parseTokenUnits(routeAmountStr);
    } catch (err: any) {
      push("err", plainError(err, "Enter a valid positive amount."));
      return;
    }
    setLocalBusy("routeDept");
    try {
      const res = await routeVaultDeptOnTestnet(
        addr,
        {
          vaultId: selectedVaultLive.id,
          from: addr,
          deptId: BigInt(routeDeptIdStr.trim()),
          amount,
        },
        routeAmountStr.trim()
      );
      push("ok", `Department transfer confirmed on-chain (${shortHash(res.txHash, 6, 4)}).`);
      await refreshAll(addr);
    } catch (err: any) {
      push("err", plainError(err, "Could not complete department transfer."));
    } finally {
      setLocalBusy(null);
    }
  };

  const handlePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const addr = onRequireWallet("Connect an approved helper wallet to send a vault payout.");
    if (!addr) return;
    if (!selectedVaultLive) {
      push("info", "Choose a target vault first.");
      return;
    }
    if (!isValidStellarAddress(payoutTo)) {
      push("err", "Enter a valid Stellar recipient address.");
      return;
    }
    let amount: bigint;
    try {
      amount = parseTokenUnits(payoutAmountStr);
    } catch (err: any) {
      push("err", plainError(err, "Enter a valid positive payout amount."));
      return;
    }
    const wasmHash = selectedVaultLive.wasmHash || defaultV2Hash;
    const beaconEpoch = selectedVaultLive.beaconEpoch ?? snapshot?.factoryBeaconEpoch ?? 2;
    setLocalBusy("payout");
    try {
      const res = await sendVaultPayoutOnTestnet(
        addr,
        {
          vaultId: selectedVaultLive.id,
          to: payoutTo.trim().toUpperCase(),
          amount,
          expectedWasmHash: wasmHash,
          beaconEpoch,
        },
        payoutAmountStr.trim()
      );
      push("ok", `Vault payout sent on-chain (${shortHash(res.txHash, 6, 4)}).`);
      await refreshAll(addr);
    } catch (err: any) {
      push("err", plainError(err, "Could not send payout from this vault."));
    } finally {
      setLocalBusy(null);
    }
  };

  // --- Handlers: Upgrades & Safety ---
  const handleBumpEpochSelected = async () => {
    const ctx = requireOwnedVault("reset helper access");
    if (!ctx) return;
    setLocalBusy("bumpEpoch");
    try {
      const res = await bumpVaultEpochOnTestnet(ctx.addr, ctx.vault.id);
      push("ok", `Helper access reset on-chain (${shortHash(res.txHash, 6, 4)}).`);
      await refreshAll(ctx.addr);
    } catch (err: any) {
      push("err", plainError(err, "Could not reset helper access."));
    } finally {
      setLocalBusy(null);
    }
  };

  const handleToggleFreezeSelected = async () => {
    const ctx = requireOwnedVault("pause or resume this vault");
    if (!ctx) return;
    const nextFrozen = !(ctx.vault.frozen ?? myVaultFrozen);
    setLocalBusy("freeze");
    try {
      const res = await toggleVaultFreezeOnTestnet(ctx.addr, ctx.vault.id, nextFrozen);
      onVaultFrozenChange(nextFrozen);
      push("ok", `Vault ${nextFrozen ? "paused" : "resumed"} on-chain (${shortHash(res.txHash, 6, 4)}).`);
      await refreshAll(ctx.addr);
    } catch (err: any) {
      push("err", plainError(err, "Could not update vault status."));
    } finally {
      setLocalBusy(null);
    }
  };

  const handlePinVault = async () => {
    const ctx = requireOwnedVault("pin this vault's version");
    if (!ctx) return;
    setLocalBusy("pinVault");
    try {
      const res = await pinVaultOnTestnet(ctx.addr, ctx.vault.id);
      push("ok", `Pinned vault version on-chain (${shortHash(res.txHash, 6, 4)}).`);
      await refreshAll(ctx.addr);
    } catch (err: any) {
      push("err", plainError(err, "Could not pin vault version."));
    } finally {
      setLocalBusy(null);
    }
  };

  const handleUpgradeVault = async (e: React.FormEvent) => {
    e.preventDefault();
    const ctx = requireOwnedVault("upgrade this vault");
    if (!ctx) return;
    if (!isValidHex32(upgradeHash)) {
      push("err", "Enter a valid 64-character verified code hash.");
      return;
    }
    setLocalBusy("upgradeVault");
    try {
      const res = await upgradeVaultOnTestnet(ctx.addr, ctx.vault.id, upgradeHash.trim());
      push("ok", `Upgraded vault on-chain (${shortHash(res.txHash, 6, 4)}).`);
      await refreshAll(ctx.addr);
    } catch (err: any) {
      push("err", plainError(err, "Could not upgrade vault."));
    } finally {
      setLocalBusy(null);
    }
  };

  const handleUpgradeFleet = async (e: React.FormEvent) => {
    e.preventDefault();
    const addr = onRequireWallet("Connect the fleet governance wallet to upgrade the fleet.");
    if (!addr) return;
    if (!isFactoryGov) {
      push("info", "Only the fleet governance wallet can upgrade the shared fleet.");
      return;
    }
    if (!isValidHex32(fleetAcctHash) || !isValidHex32(fleetLienHash)) {
      push("err", "Enter valid 64-character code hashes for both contracts.");
      return;
    }
    setLocalBusy("upgradeFleet");
    try {
      const res = await upgradeFleetOnTestnet(addr, fleetAcctHash.trim(), fleetLienHash.trim());
      push("ok", `Upgraded vault fleet on-chain (${shortHash(res.txHash, 6, 4)}).`);
      await refreshAll(addr);
    } catch (err: any) {
      push("err", plainError(err, "Could not upgrade vault fleet."));
    } finally {
      setLocalBusy(null);
    }
  };

  const totalLocked =
    (snapshot?.vaultA.frozenBalance ?? 0n) +
    (snapshot?.vaultB.frozenBalance ?? 0n) +
    (snapshot?.borrowerAccount?.frozenBalance ?? 0n);

  const trackedHolders = [
    ...(myVaultSnap ? [myVaultSnap] : []),
    snapshot?.vaultA,
    snapshot?.vaultB,
    snapshot?.borrowerAccount,
  ].filter((v): v is LiveVaultSnapshot => Boolean(v));

  const vaultSelectorBar = (
    <section className="app-card vault-selector-card">
      <div className="vault-selector-row">
        <div className="vault-selector-left">
          <label className="field-group" style={{ margin: 0 }}>
            <span>Target vault</span>
            <select
              className="field-input"
              value={selectedVaultId}
              onChange={(e) => {
                setSelectedVaultId(e.target.value);
                setCheckedRole(undefined);
              }}
            >
              {selectableVaults.map((v) => {
                const custom = labelByAddress.get(v.id.toUpperCase());
                return (
                  <option key={v.id} value={v.id}>
                    {custom ? custom.label : v.label} ({shortHash(v.id, 6, 4)})
                  </option>
                );
              })}
            </select>
          </label>
        </div>
        <div className="vault-selector-meta">
          {isOwnerOfSelected ? (
            <span className="pill accent">You own this vault</span>
          ) : (
            <span className="pill">Read-only · you don&apos;t own this vault</span>
          )}
          {selectedVaultLive && (
            <span className="pill">
              v{selectedVaultLive.version ?? 2} · {selectedVaultLive.frozen ? "Paused" : "Active"}
            </span>
          )}
          {!myVaultId && (
            <button
              type="button"
              className="btn pri xs"
              onClick={() => void onCreateVault()}
              disabled={anyBusy}
            >
              <Icon name="plus" size={13} />
              <span>{busyAction === "deploy" ? "Creating…" : "Create my vault"}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );

  return (
    <div className="app-stack">
      <div className="app-page-head">
        <div>
          <h1>Vaults &amp; active loans</h1>
          <p>Inspect live balances and run every on-chain vault, team, and loan action on Stellar Testnet.</p>
        </div>
        <button
          type="button"
          className="btn pri sm"
          onClick={() => void onCreateVault()}
          disabled={anyBusy}
        >
          <Icon name="plus" size={14} />
          <span>{busyAction === "deploy" ? "Creating…" : "Create my vault"}</span>
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="vault-subtabs" role="tablist" aria-label="Vault sections">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "loans"}
          className={`vault-subtab ${subTab === "loans" ? "is-active" : ""}`}
          onClick={() => setSubTab("loans")}
        >
          <Icon name="layers" size={14} />
          <span>Vaults &amp; Loans</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "team"}
          className={`vault-subtab ${subTab === "team" ? "is-active" : ""}`}
          onClick={() => setSubTab("team")}
        >
          <Icon name="users" size={14} />
          <span>Team &amp; Payouts</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "upgrades"}
          className={`vault-subtab ${subTab === "upgrades" ? "is-active" : ""}`}
          onClick={() => setSubTab("upgrades")}
        >
          <Icon name="shieldCheck" size={14} />
          <span>Upgrades &amp; Safety</span>
        </button>
      </div>

      {/* SUB-TAB 1: VAULTS & LOANS */}
      {subTab === "loans" && (
        <div className="app-stack">
          <div className="app-grid-2">
            {trackedHolders.map((v) => {
              const custom = labelByAddress.get(v.id.toUpperCase());
              const isMine = myVaultId && v.id === myVaultId;
              return (
                <section key={v.id} className="app-card">
                  <div className="app-card-head">
                    <div>
                      <h2>{custom ? custom.label : v.label}</h2>
                      <div className="table-secondary mono">{shortHash(v.id, 8, 8)}</div>
                      {custom?.note && <div className="table-secondary">{custom.note}</div>}
                    </div>
                    <span className="app-card-pills">
                      {isMine && <span className="pill">Yours</span>}
                      <span className={`pill ${v.frozen ? "bad" : "accent"}`}>
                        {v.frozen ? "Paused" : "Active"}
                      </span>
                    </span>
                  </div>
                  <div className="kv-grid" style={{ marginTop: 16 }}>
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
                      <strong className="mono">
                        {v.version !== null ? `v${v.version} · ${v.epoch ?? 0} reset${(v.epoch ?? 0) === 1 ? "" : "s"}` : "Verified holder"}
                      </strong>
                    </div>
                  </div>
                  <div className="inline-cta-row" style={{ marginTop: 16 }}>
                    <a
                      href={contractUrl(v.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn ghost xs"
                    >
                      View on Stellar Expert <Icon name="arrowUpRight" size={13} />
                    </a>
                    {accountAddress && (
                      <button
                        type="button"
                        className="btn ghost xs"
                        onClick={() => onEditLabel(v.id, custom)}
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

          {/* Open a Loan */}
          <section className="app-card">
            <div className="app-card-head">
              <div>
                <h2>Open a loan with partial collateral lock</h2>
                <p className="app-card-note" style={{ marginTop: 4 }}>
                  Lock only the RWA shares needed for this loan. The rest of your wallet stays free to spend.
                </p>
              </div>
              <span className="pill accent">Enforced on-chain</span>
            </div>

            {walletLive && (
              <div className="balance-strip" style={{ marginTop: 14 }}>
                <span>
                  Your free RWA: <strong className="mono tabular">{formatTokenUnits(walletLive.rwaUnfrozen)}</strong>
                </span>
                <span>
                  Locked: <strong className="mono tabular">{formatTokenUnits(walletLive.rwaFrozen)}</strong>
                </span>
                <span>
                  Verified: <strong>{walletLive.rwaVerified ? "Yes" : "Not yet"}</strong>
                </span>
              </div>
            )}

            <form className="ctrl-form" onSubmit={(e) => void handleOpenLoan(e)} style={{ marginTop: 14 }}>
              <div className="ctrl-grid-3">
                <label className="field-group">
                  <span>Collateral to lock (RWA)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    className="field-input mono"
                    value={collateralStr}
                    onChange={(e) => setCollateralStr(e.target.value)}
                    placeholder="1000"
                    required
                  />
                </label>
                <label className="field-group">
                  <span>Amount to borrow (RWA)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    className="field-input mono"
                    value={borrowStr}
                    onChange={(e) => setBorrowStr(e.target.value)}
                    placeholder="500"
                    required
                  />
                </label>
                <label className="field-group">
                  <span>Max loan-to-value (%)</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    className="field-input mono"
                    value={maxLtvPct}
                    onChange={(e) => setMaxLtvPct(e.target.value)}
                    placeholder="75"
                  />
                </label>
              </div>
              <div className="ctrl-footer">
                <span className="table-secondary">
                  {computedLtvPreview !== null
                    ? `Estimated LTV: ${computedLtvPreview.toFixed(1)}% · Liquidation threshold: ${((snapshot?.lienThresholdBps ?? 8000) / 100).toFixed(0)}%`
                    : "Enter positive amounts to preview loan-to-value."}
                </span>
                <button type="submit" className="btn pri sm" disabled={anyBusy}>
                  <Icon name="lock" size={14} />
                  <span>{localBusy === "pledge" ? "Locking…" : "Lock collateral & open loan"}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Active Loan Records Table with Repay / Liquidate */}
          <section className="app-card">
            <div className="app-card-head">
              <h2>On-chain loan collateral records</h2>
              <span className="app-card-pills">
                <span className="pill accent">Enforced on-chain</span>
                <span className="pill">
                  {(snapshot?.liens || []).filter((l) => l.active).length} active · {formatTokenUnits(totalLocked)} RWA locked
                </span>
              </span>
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
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(snapshot?.liens || []).map((l) => {
                    const isBorrower = Boolean(
                      accountAddress && l.borrower.toUpperCase() === accountAddress.toUpperCase()
                    );
                    return (
                      <tr key={l.id}>
                        <td className="mono">#{l.id}</td>
                        <td>
                          <a
                            href={contractUrl(l.borrower)}
                            target="_blank"
                            rel="noreferrer"
                            className="mono link-inline"
                          >
                            {shortHash(l.borrower, 6, 6)} <Icon name="arrowUpRight" size={13} />
                          </a>
                        </td>
                        <td className="mono tabular">{formatTokenUnits(l.borrowedAmount)} RWA</td>
                        <td className="mono tabular">{formatTokenUnits(l.frozenAmount)} RWA</td>
                        <td className="mono tabular">
                          {l.maxLtvBps ? `${(l.maxLtvBps / 100).toFixed(0)}%` : "Standard"}
                        </td>
                        <td>
                          <span className={`pill ${l.active ? "accent" : ""}`}>
                            {l.status === 1 ? "Active" : l.status === 2 ? "Repaid" : "Liquidated"}
                          </span>
                        </td>
                        <td>
                          {l.active ? (
                            <div className="inline-cta-row">
                              <button
                                type="button"
                                className="btn ghost xs"
                                disabled={anyBusy || (Boolean(accountAddress) && !isBorrower)}
                                title={
                                  accountAddress && !isBorrower
                                    ? "Only the borrower wallet can repay this loan."
                                    : "Repay and unlock collateral"
                                }
                                onClick={() => void handleRepayLoan(l.id)}
                              >
                                <span>{localBusy === `repay:${l.id}` ? "Repaying…" : "Repay"}</span>
                              </button>
                              <button
                                type="button"
                                className="btn ghost xs"
                                disabled={anyBusy}
                                title="Only succeeds on-chain if the loan is underwater and your wallet is verified."
                                onClick={() => void handleLiquidateLoan(l.id)}
                              >
                                <span>{localBusy === `liq:${l.id}` ? "Checking…" : "Liquidate"}</span>
                              </button>
                            </div>
                          ) : (
                            <span className="table-secondary">Closed</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {(!snapshot || snapshot.liens.length === 0) && (
                    <tr>
                      <td colSpan={7} className="table-secondary">
                        No on-chain loan records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Direct loan ID action */}
            <div className="direct-loan-row" style={{ marginTop: 14 }}>
              <input
                type="number"
                min={1}
                className="field-input mono"
                style={{ maxWidth: 160 }}
                value={manualLoanId}
                onChange={(e) => setManualLoanId(e.target.value)}
                placeholder="Loan ID (e.g. 1)"
              />
              <button
                type="button"
                className="btn ghost xs"
                disabled={anyBusy || !/^[1-9]\d*$/.test(manualLoanId.trim())}
                onClick={() => void handleRepayLoan(Number(manualLoanId))}
              >
                Repay by ID
              </button>
              <button
                type="button"
                className="btn ghost xs"
                disabled={anyBusy || !/^[1-9]\d*$/.test(manualLoanId.trim())}
                onClick={() => void handleLiquidateLoan(Number(manualLoanId))}
              >
                Liquidate by ID
              </button>
              <span className="table-secondary">
                Repay unlocks collateral immediately. Liquidate requires a verified wallet and an underwater loan.
              </span>
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 2: TEAM & PAYOUTS */}
      {subTab === "team" && (
        <div className="app-stack">
          {vaultSelectorBar}

          <div className="app-grid-2">
            {/* Card 1: Team Spending Limits */}
            <section className="app-card">
              <div className="app-card-head">
                <h2>Team spending limits</h2>
                <span className="pill accent">Enforced on-chain</span>
              </div>
              <p className="app-card-note" style={{ marginTop: 4 }}>
                Give a teammate or bot a per-payment cap, a rolling period cap, and an expiry date.
              </p>

              <form className="ctrl-form" onSubmit={(e) => void handleSaveRole(e)} style={{ marginTop: 14 }}>
                <label className="field-group">
                  <span>Helper wallet address</span>
                  <input
                    type="text"
                    className="field-input mono"
                    value={roleDelegate}
                    onChange={(e) => setRoleDelegate(e.target.value)}
                    placeholder="G…"
                    maxLength={56}
                    required
                  />
                </label>
                <div className="ctrl-grid-2">
                  <label className="field-group">
                    <span>Per-payment cap (RWA)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      className="field-input mono"
                      value={roleMaxPerTx}
                      onChange={(e) => setRoleMaxPerTx(e.target.value)}
                      required
                    />
                  </label>
                  <label className="field-group">
                    <span>Period cap (RWA)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      className="field-input mono"
                      value={roleWindowCap}
                      onChange={(e) => setRoleWindowCap(e.target.value)}
                      required
                    />
                  </label>
                </div>
                <div className="ctrl-grid-2">
                  <label className="field-group">
                    <span>Rolling window</span>
                    <select
                      className="field-input"
                      value={roleWindowSecs}
                      onChange={(e) => setRoleWindowSecs(e.target.value)}
                    >
                      {WINDOW_OPTIONS.map((w) => (
                        <option key={w.label} value={w.secs.toString()}>
                          {w.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field-group">
                    <span>Expires in</span>
                    <select
                      className="field-input"
                      value={roleExpirySecs}
                      onChange={(e) => setRoleExpirySecs(e.target.value)}
                    >
                      {EXPIRY_OPTIONS.map((ex) => (
                        <option key={ex.label} value={String(ex.secs)}>
                          {ex.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="inline-cta-row" style={{ marginTop: 6 }}>
                  <button
                    type="submit"
                    className="btn pri sm"
                    disabled={anyBusy || (Boolean(accountAddress) && !isOwnerOfSelected)}
                  >
                    <Icon name="check" size={14} />
                    <span>{localBusy === "setRole" ? "Saving…" : "Save spending limit"}</span>
                  </button>
                  <button
                    type="button"
                    className="btn bad sm"
                    disabled={anyBusy || (Boolean(accountAddress) && !isOwnerOfSelected)}
                    onClick={() => void handleRevokeRole()}
                  >
                    <span>{localBusy === "revokeRole" ? "Removing…" : "Remove limit"}</span>
                  </button>
                  <button
                    type="button"
                    className="btn ghost sm"
                    disabled={anyBusy}
                    onClick={() => void handleCheckRole()}
                  >
                    <span>{localBusy === "checkRole" ? "Checking…" : "Check current limit"}</span>
                  </button>
                </div>
              </form>

              {checkedRole !== undefined && (
                <div className="role-inspect-box" style={{ marginTop: 12 }}>
                  {checkedRole ? (
                    <div className="kv-grid">
                      <div>
                        <span>Per-payment cap</span>
                        <strong className="mono">{formatTokenUnits(checkedRole.maxPerTx)} RWA</strong>
                      </div>
                      <div>
                        <span>Period cap / spent</span>
                        <strong className="mono">
                          {formatTokenUnits(checkedRole.spent)} / {formatTokenUnits(checkedRole.windowCap)} RWA
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <span className="table-secondary">No active limit found on-chain for that wallet.</span>
                  )}
                </div>
              )}
            </section>

            {/* Card 2: Approved Payout Recipients */}
            <section className="app-card">
              <div className="app-card-head">
                <h2>Approved payout recipients</h2>
                <span className="pill accent">Enforced on-chain</span>
              </div>
              <p className="app-card-note" style={{ marginTop: 4 }}>
                Vault payouts can only go to addresses on this approved list. Any unapproved recipient is blocked on-chain.
              </p>

              <div className="ctrl-form" style={{ marginTop: 14 }}>
                <label className="field-group">
                  <span>Recipient address</span>
                  <input
                    type="text"
                    className="field-input mono"
                    value={recipientAddr}
                    onChange={(e) => setRecipientAddr(e.target.value)}
                    placeholder="G… or C…"
                    maxLength={56}
                  />
                </label>
                <div className="inline-cta-row">
                  <button
                    type="button"
                    className="btn pri sm"
                    disabled={anyBusy || (Boolean(accountAddress) && !isOwnerOfSelected)}
                    onClick={() => void handleAllowRecipient(true)}
                  >
                    <Icon name="check" size={14} />
                    <span>{localBusy === "allowRec" ? "Allowing…" : "Allow recipient"}</span>
                  </button>
                  <button
                    type="button"
                    className="btn bad sm"
                    disabled={anyBusy || (Boolean(accountAddress) && !isOwnerOfSelected)}
                    onClick={() => void handleAllowRecipient(false)}
                  >
                    <span>{localBusy === "blockRec" ? "Blocking…" : "Block recipient"}</span>
                  </button>
                </div>
              </div>

              <hr className="ctrl-divider" />

              {/* Send Vault Payout */}
              <div className="app-card-head">
                <h2>Send vault payout</h2>
                <span className="pill">Helper key required</span>
              </div>
              <p className="app-card-note" style={{ marginTop: 4 }}>
                Sends RWA from this vault to an approved recipient within your helper spending cap.
              </p>
              <form className="ctrl-form" onSubmit={(e) => void handlePayout(e)} style={{ marginTop: 12 }}>
                <div className="ctrl-grid-2">
                  <label className="field-group">
                    <span>Approved recipient</span>
                    <input
                      type="text"
                      className="field-input mono"
                      value={payoutTo}
                      onChange={(e) => setPayoutTo(e.target.value)}
                      placeholder="G… or C…"
                      maxLength={56}
                      required
                    />
                  </label>
                  <label className="field-group">
                    <span>Amount (RWA)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      className="field-input mono"
                      value={payoutAmountStr}
                      onChange={(e) => setPayoutAmountStr(e.target.value)}
                      required
                    />
                  </label>
                </div>
                <div>
                  <button type="submit" className="btn ghost sm" disabled={anyBusy}>
                    <Icon name="arrowRight" size={14} />
                    <span>{localBusy === "payout" ? "Sending…" : "Send payout"}</span>
                  </button>
                </div>
              </form>
            </section>
          </div>

          {/* Departments & Routing */}
          <div className="app-grid-2">
            <section className="app-card">
              <div className="app-card-head">
                <h2>Add a department</h2>
                <span className="pill accent">Enforced on-chain</span>
              </div>
              <p className="app-card-note" style={{ marginTop: 4 }}>
                Register a numbered department on this vault (such as #1 payroll or #7 operations) so incoming transfers can be tagged cleanly.
              </p>
              <form className="ctrl-form" onSubmit={(e) => void handleRegisterDept(e)} style={{ marginTop: 14 }}>
                <div className="ctrl-grid-2">
                  <label className="field-group">
                    <span>Department number</span>
                    <input
                      type="number"
                      min={0}
                      className="field-input mono"
                      value={deptIdStr}
                      onChange={(e) => setDeptIdStr(e.target.value)}
                      required
                    />
                  </label>
                  <label className="field-group">
                    <span>Short name</span>
                    <input
                      type="text"
                      className="field-input"
                      value={deptLabel}
                      onChange={(e) => setDeptLabel(e.target.value)}
                      placeholder="payroll"
                      maxLength={32}
                      required
                    />
                  </label>
                </div>
                <div>
                  <button
                    type="submit"
                    className="btn pri sm"
                    disabled={anyBusy || (Boolean(accountAddress) && !isOwnerOfSelected)}
                  >
                    <Icon name="plus" size={14} />
                    <span>{localBusy === "regDept" ? "Adding…" : "Add department"}</span>
                  </button>
                </div>
              </form>
            </section>

            <section className="app-card">
              <div className="app-card-head">
                <h2>Send to a department</h2>
                <span className="pill accent">Enforced on-chain</span>
              </div>
              <p className="app-card-note" style={{ marginTop: 4 }}>
                Route RWA from your wallet into a registered department on the selected vault. Unregistered department numbers are rejected on-chain.
              </p>
              <form className="ctrl-form" onSubmit={(e) => void handleRouteDept(e)} style={{ marginTop: 14 }}>
                <div className="ctrl-grid-2">
                  <label className="field-group">
                    <span>Department number</span>
                    <input
                      type="number"
                      min={0}
                      className="field-input mono"
                      value={routeDeptIdStr}
                      onChange={(e) => setRouteDeptIdStr(e.target.value)}
                      required
                    />
                  </label>
                  <label className="field-group">
                    <span>Amount (RWA)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      className="field-input mono"
                      value={routeAmountStr}
                      onChange={(e) => setRouteAmountStr(e.target.value)}
                      required
                    />
                  </label>
                </div>
                <div className="ctrl-footer">
                  <span className="table-secondary">
                    {walletLive ? `Your free RWA: ${formatTokenUnits(walletLive.rwaUnfrozen)}` : "Connect a funded wallet to send."}
                  </span>
                  <button type="submit" className="btn pri sm" disabled={anyBusy}>
                    <Icon name="arrowUpRight" size={14} />
                    <span>{localBusy === "routeDept" ? "Sending…" : "Send to department"}</span>
                  </button>
                </div>
              </form>
            </section>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: UPGRADES & SAFETY */}
      {subTab === "upgrades" && (
        <div className="app-stack">
          {vaultSelectorBar}

          <div className="app-grid-2">
            {/* Emergency Controls */}
            <section className="app-card">
              <div className="app-card-head">
                <h2>Emergency vault controls</h2>
                <span className="pill accent">Enforced on-chain</span>
              </div>
              <p className="app-card-note" style={{ marginTop: 4 }}>
                Immediately stop every helper key or pause all outgoing vault activity inside the smart contract itself.
              </p>
              <div className="kv-grid" style={{ marginTop: 14 }}>
                <div>
                  <span>Status</span>
                  <strong>{selectedVaultLive?.frozen ? "Paused" : "Active"}</strong>
                </div>
                <div>
                  <span>Helper resets</span>
                  <strong className="mono tabular">{selectedVaultLive?.epoch ?? 0}</strong>
                </div>
              </div>
              <div className="inline-cta-row" style={{ marginTop: 16 }}>
                <button
                  type="button"
                  className="btn ghost sm"
                  disabled={anyBusy || (Boolean(accountAddress) && !isOwnerOfSelected)}
                  onClick={() => void handleBumpEpochSelected()}
                >
                  <Icon name="rotateCcw" size={14} />
                  <span>{localBusy === "bumpEpoch" ? "Resetting…" : "Reset helper access"}</span>
                </button>
                <button
                  type="button"
                  className="btn bad sm"
                  disabled={anyBusy || (Boolean(accountAddress) && !isOwnerOfSelected)}
                  onClick={() => void handleToggleFreezeSelected()}
                >
                  <Icon name={selectedVaultLive?.frozen ? "play" : "pause"} size={14} />
                  <span>
                    {localBusy === "freeze"
                      ? "Updating…"
                      : selectedVaultLive?.frozen
                        ? "Resume vault"
                        : "Pause vault"}
                  </span>
                </button>
              </div>
            </section>

            {/* Upgrade & Pin Version */}
            <section className="app-card">
              <div className="app-card-head">
                <h2>Vault version &amp; pinning</h2>
                <span className="pill accent">Enforced on-chain</span>
              </div>
              <p className="app-card-note" style={{ marginTop: 4 }}>
                Pin this vault so automatic fleet updates skip it, or upgrade its code hash directly as the vault owner.
              </p>
              {selectedVaultLive?.wasmHash && (
                <div className="table-secondary mono" style={{ marginTop: 8 }}>
                  Current code: {shortHash(selectedVaultLive.wasmHash, 10, 8)}
                </div>
              )}

              <form className="ctrl-form" onSubmit={(e) => void handleUpgradeVault(e)} style={{ marginTop: 14 }}>
                <label className="field-group">
                  <span>Target code hash (64 hex characters)</span>
                  <input
                    type="text"
                    className="field-input mono"
                    value={upgradeHash}
                    onChange={(e) => setUpgradeHash(e.target.value)}
                    maxLength={64}
                    required
                  />
                </label>
                <div className="inline-cta-row">
                  <button
                    type="submit"
                    className="btn pri sm"
                    disabled={anyBusy || (Boolean(accountAddress) && !isOwnerOfSelected)}
                  >
                    <Icon name="zap" size={14} />
                    <span>{localBusy === "upgradeVault" ? "Upgrading…" : "Upgrade vault"}</span>
                  </button>
                  <button
                    type="button"
                    className="btn ghost sm"
                    disabled={anyBusy || (Boolean(accountAddress) && !isOwnerOfSelected)}
                    onClick={() => void handlePinVault()}
                  >
                    <Icon name="lock" size={14} />
                    <span>{localBusy === "pinVault" ? "Pinning…" : "Pin current version"}</span>
                  </button>
                </div>
              </form>
            </section>
          </div>

          {/* Fleet & Contract-Restricted Gates */}
          <section className="app-card">
            <div className="app-card-head">
              <div>
                <h2>Fleet &amp; contract-restricted actions</h2>
                <p className="app-card-note" style={{ marginTop: 4 }}>
                  Some safety actions are strictly locked to smart contracts or governance keys so no individual user can bypass them.
                </p>
              </div>
              <span className="pill">Fleet v{snapshot?.fleetVersion ?? 2}</span>
            </div>

            <div className="settings-list" style={{ marginTop: 14 }}>
              <div className="settings-row">
                <div>
                  <div className="app-card-head-inline">
                    <span className="table-primary">Partial collateral lock &amp; unlock</span>
                    <span className="pill">Loan contract only</span>
                  </div>
                  <div className="table-secondary">
                    Applied automatically when you open a loan and released automatically when you repay it. No user or admin can unlock collateral behind a lender&apos;s back.
                  </div>
                </div>
                <button type="button" className="btn ghost xs" onClick={() => setSubTab("loans")}>
                  Go to Loans
                </button>
              </div>

              <div className="settings-row">
                <div>
                  <div className="app-card-head-inline">
                    <span className="table-primary">Shared fleet upgrade</span>
                    <span className={`pill ${isFactoryGov ? "accent" : ""}`}>
                      {isFactoryGov ? "Governance connected" : "Governance only"}
                    </span>
                  </div>
                  <div className="table-secondary">
                    Upgrades all unpinned vaults together in one transaction while keeping active loans intact.
                    {snapshot?.factoryGovernance && ` Governance: ${shortHash(snapshot.factoryGovernance, 6, 4)}.`}
                  </div>
                  {isFactoryGov && (
                    <form className="ctrl-form" onSubmit={(e) => void handleUpgradeFleet(e)} style={{ marginTop: 10 }}>
                      <div className="ctrl-grid-2">
                        <input
                          type="text"
                          className="field-input mono"
                          value={fleetAcctHash}
                          onChange={(e) => setFleetAcctHash(e.target.value)}
                          placeholder="Vault code hash"
                        />
                        <input
                          type="text"
                          className="field-input mono"
                          value={fleetLienHash}
                          onChange={(e) => setFleetLienHash(e.target.value)}
                          placeholder="Loan code hash"
                        />
                      </div>
                      <div>
                        <button type="submit" className="btn pri xs" disabled={anyBusy}>
                          {localBusy === "upgradeFleet" ? "Upgrading fleet…" : "Upgrade fleet"}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
                {!isFactoryGov && (
                  <button type="button" className="btn ghost xs" disabled>
                    Governance only
                  </button>
                )}
              </div>

              <div className="settings-row">
                <div>
                  <div className="app-card-head-inline">
                    <span className="table-primary">Loan contract pinning</span>
                    <span className={`pill ${isLienAdmin ? "accent" : ""}`}>
                      {isLienAdmin ? "Loan admin connected" : "Loan admin only"}
                    </span>
                  </div>
                  <div className="table-secondary">
                    Locks the shared loan contract to its current verified code (v{snapshot?.lienVersion ?? 2} · {snapshot?.lienPinned ? "Pinned" : "Fleet-managed"}).
                  </div>
                </div>
                <a
                  href={txUrl(TESTNET_MANIFEST.lifecycleTxs?.upgradeFleet || "")}
                  target="_blank"
                  rel="noreferrer"
                  className="btn ghost xs"
                >
                  Upgrade proof <Icon name="arrowUpRight" size={13} />
                </a>
              </div>

              <div className="settings-row">
                <div>
                  <div className="app-card-head-inline">
                    <span className="table-primary">RWA token minting, KYC &amp; price feed</span>
                    <span className="pill">Token admin only</span>
                  </div>
                  <div className="table-secondary">
                    Only the RWA issuer admin can mint new shares, verify buyers, or update the collateral price feed.
                  </div>
                </div>
                <a
                  href={contractUrl(TESTNET_MANIFEST.contracts.rwaToken?.id || "")}
                  target="_blank"
                  rel="noreferrer"
                  className="btn ghost xs"
                >
                  Inspect token <Icon name="arrowUpRight" size={13} />
                </a>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
