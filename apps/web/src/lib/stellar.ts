import {
  Account,
  Address,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import { TESTNET_MANIFEST } from "../data/testnet";

export const TESTNET_RPC_URL = TESTNET_MANIFEST.rpcUrl || "https://soroban-testnet.stellar.org";
export const TESTNET_HORIZON_URL = "https://horizon-testnet.stellar.org";
export const TESTNET_PASSPHRASE = Networks.TESTNET;

// Deterministic dummy source key strictly for read-only simulateTransaction (never signs or submits)
const READONLY_SOURCE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export interface LiveLienItem {
  id: number;
  borrower: string;
  collateralAmount: bigint;
  frozenAmount: bigint;
  borrowedAmount: bigint;
  maxLtvBps: number | null;
  status: number;
  amount: bigint;
  active: boolean;
  raw: Record<string, unknown>;
}

export interface LiveVaultSnapshot {
  id: string;
  label: string;
  owner: string | null;
  wasmHash: string | null;
  version: number | null;
  epoch: number | null;
  beaconEpoch: number | null;
  frozen: boolean | null;
  totalBalance: bigint;
  frozenBalance: bigint;
  unfrozenBalance: bigint;
  verified: boolean | null;
}

export interface LiveRoleSnapshot {
  delegate: string;
  role: number;
  epoch: number;
  maxPerTx: bigint;
  windowCap: bigint;
  windowSecs: number;
  spent: bigint;
  windowStart: number;
  expiresAt: number;
  allowedTarget: string;
  allowedFn: string;
  expectedWasmHash: string;
  beaconEpoch: number;
}

export interface LiveWalletSnapshot {
  address: string;
  xlmBalance: string | null;
  fundedOnHorizon: boolean;
  rwaTotal: bigint;
  rwaFrozen: bigint;
  rwaUnfrozen: bigint;
  rwaVerified: boolean;
}

export interface LiveTestnetSnapshot {
  latestLedger: number;
  protocolVersion: number;
  fetchedAt: string;
  factoryBeaconEpoch: number | null;
  factoryGovernance: string | null;
  fleetVersion: number | null;
  lienVersion: number | null;
  lienAdmin: string | null;
  lienThresholdBps: number | null;
  lienPinned: boolean | null;
  lienWasmHash: string | null;
  oraclePrice: bigint | null;
  oracleTimestamp: number | null;
  maxOracleAge: number | null;
  vaultA: LiveVaultSnapshot;
  vaultB: LiveVaultSnapshot;
  borrowerAccount: LiveVaultSnapshot | null;
  liens: LiveLienItem[];
}

export interface LiveAttackCheckResult {
  attackId: number;
  txHash: string;
  status: string;
  ledger: number | null;
  expectedErrorCode: number;
  verifiedLiveAt: string;
  latencyMs: number;
}

const server = new rpc.Server(TESTNET_RPC_URL);

function bytesToHex(val: unknown): string | null {
  if (typeof val === "string" && /^[0-9a-fA-F]{64}$/.test(val)) return val.toLowerCase();
  if (val instanceof Uint8Array && val.length === 32) {
    return Array.from(val)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return null;
}

async function simulateReadOnly<T = unknown>(
  contractId: string,
  method: string,
  args: ReturnType<typeof nativeToScVal>[] = []
): Promise<T | null> {
  try {
    const contract = new Contract(contractId);
    const source = new Account(READONLY_SOURCE, "0");
    const tx = new TransactionBuilder(source, {
      fee: "100",
      networkPassphrase: TESTNET_PASSPHRASE,
    })
      .addOperation(contract.call(method, ...args))
      .setTimeout(30)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationSuccess(sim) && sim.result?.retval) {
      return scValToNative(sim.result.retval) as T;
    }
    return null;
  } catch {
    return null;
  }
}

function toBigIntSafe(v: unknown): bigint {
  if (typeof v === "bigint") return v;
  if (typeof v === "number" && Number.isFinite(v)) return BigInt(Math.trunc(v));
  if (typeof v === "string" && /^-?\d+$/.test(v)) return BigInt(v);
  return 0n;
}

function toNumSafe(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "bigint") return Number(v);
  return null;
}

export function formatTokenUnits(raw: bigint, decimals = 7): string {
  const neg = raw < 0n;
  const abs = neg ? -raw : raw;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const frac = abs % base;
  const wholeStr = whole.toLocaleString("en-US");
  if (frac === 0n) return `${neg ? "-" : ""}${wholeStr}`;
  const fracStr = frac.toString().padStart(decimals, "0").replace(/0+$/, "").slice(0, 2);
  return `${neg ? "-" : ""}${wholeStr}.${fracStr}`;
}

export async function readVaultSnapshotById(
  vaultId: string,
  label = "Your Vault"
): Promise<LiveVaultSnapshot> {
  const rwaId = TESTNET_MANIFEST.contracts.rwaToken?.id!;
  const complianceId = TESTNET_MANIFEST.contracts.rwaCompliance?.id || rwaId;
  const addrVal = new Address(vaultId).toScVal();
  const [version, config, wasmHashRaw, total, frozen, unfrozen, verified] = await Promise.all([
    simulateReadOnly<number>(vaultId, "version"),
    simulateReadOnly<Record<string, unknown>>(vaultId, "config"),
    simulateReadOnly<unknown>(vaultId, "wasm_hash"),
    simulateReadOnly<bigint>(rwaId, "balance", [addrVal]),
    simulateReadOnly<bigint>(rwaId, "frozen_balance", [addrVal]),
    simulateReadOnly<bigint>(rwaId, "unfrozen_balance", [addrVal]),
    simulateReadOnly<boolean>(complianceId, "is_verified", [addrVal]),
  ]);

  return {
    id: vaultId,
    label,
    owner: typeof config?.root_admin === "string" ? config.root_admin : null,
    wasmHash: bytesToHex(wasmHashRaw),
    version: toNumSafe(version),
    epoch: toNumSafe(config?.epoch),
    beaconEpoch: toNumSafe(config?.beacon_epoch),
    frozen: typeof config?.frozen === "boolean" ? config.frozen : null,
    totalBalance: toBigIntSafe(total),
    frozenBalance: toBigIntSafe(frozen),
    unfrozenBalance: toBigIntSafe(unfrozen),
    verified: typeof verified === "boolean" ? verified : null,
  };
}

export async function readVaultRoleById(
  vaultId: string,
  delegateAddress: string
): Promise<LiveRoleSnapshot | null> {
  try {
    const rec = await simulateReadOnly<Record<string, unknown>>(vaultId, "role", [
      new Address(delegateAddress.trim().toUpperCase()).toScVal(),
    ]);
    if (!rec || typeof rec !== "object") return null;
    return {
      delegate: delegateAddress.trim().toUpperCase(),
      role: toNumSafe(rec.role) ?? 0,
      epoch: toNumSafe(rec.epoch) ?? 0,
      maxPerTx: toBigIntSafe(rec.max_per_tx),
      windowCap: toBigIntSafe(rec.window_cap),
      windowSecs: toNumSafe(rec.window_secs) ?? 0,
      spent: toBigIntSafe(rec.spent),
      windowStart: toNumSafe(rec.window_start) ?? 0,
      expiresAt: toNumSafe(rec.expires_at) ?? 0,
      allowedTarget: typeof rec.allowed_target === "string" ? rec.allowed_target : "",
      allowedFn: typeof rec.allowed_fn === "string" ? rec.allowed_fn : "",
      expectedWasmHash: bytesToHex(rec.expected_wasm_hash) ?? "",
      beaconEpoch: toNumSafe(rec.beacon_epoch) ?? 0,
    };
  } catch {
    return null;
  }
}

function mapLienRecord(id: number, rec: Record<string, unknown>): LiveLienItem {
  const collateralAmount = toBigIntSafe(rec.collateral_amount ?? rec.amount ?? rec.principal);
  const frozenAmount = toBigIntSafe(rec.frozen_amount ?? collateralAmount);
  const borrowedAmount = toBigIntSafe(rec.borrowed_amount ?? 0n);
  const status = toNumSafe(rec.status) ?? 1;
  return {
    id,
    borrower: String(rec.borrower ?? ""),
    collateralAmount,
    frozenAmount,
    borrowedAmount,
    maxLtvBps: toNumSafe(rec.max_ltv_bps),
    status,
    amount: collateralAmount,
    active: status === 1,
    raw: rec,
  };
}

export async function fetchLiveTestnetSnapshot(): Promise<LiveTestnetSnapshot> {
  const rwaId = TESTNET_MANIFEST.contracts.rwaToken?.id!;
  const complianceId = TESTNET_MANIFEST.contracts.rwaCompliance?.id || rwaId;
  const oracleId = TESTNET_MANIFEST.contracts.oracleAdapter?.id || rwaId;
  const vaultAId = TESTNET_MANIFEST.contracts.account?.id!;
  const vaultBId = TESTNET_MANIFEST.lifecycleTxs?.accountB!;
  const lienId = TESTNET_MANIFEST.contracts.lien?.id!;
  const factoryId = TESTNET_MANIFEST.contracts.factory?.id!;

  const [
    latest,
    factoryConfig,
    lienVersion,
    lienConfig,
    lienWasmRaw,
    oracleQuote,
    maxOracleAge,
    vaultA,
    vaultB,
    lien1,
    lien2,
    lien3,
    lien4,
  ] = await Promise.all([
    server.getLatestLedger(),
    simulateReadOnly<Record<string, unknown>>(factoryId, "config"),
    simulateReadOnly<number>(lienId, "version"),
    simulateReadOnly<Record<string, unknown>>(lienId, "config"),
    simulateReadOnly<unknown>(lienId, "wasm_hash"),
    simulateReadOnly<{ price?: bigint; timestamp?: bigint }>(oracleId, "get_price"),
    simulateReadOnly<bigint>(oracleId, "max_oracle_age"),
    readVaultSnapshotById(vaultAId, "Vault A (Upgraded v2)"),
    readVaultSnapshotById(vaultBId, "Vault B (Fleet peer)"),
    simulateReadOnly<Record<string, unknown>>(lienId, "get_lien", [nativeToScVal(1n, { type: "u64" })]),
    simulateReadOnly<Record<string, unknown>>(lienId, "get_lien", [nativeToScVal(2n, { type: "u64" })]),
    simulateReadOnly<Record<string, unknown>>(lienId, "get_lien", [nativeToScVal(3n, { type: "u64" })]),
    simulateReadOnly<Record<string, unknown>>(lienId, "get_lien", [nativeToScVal(4n, { type: "u64" })]),
  ]);

  const liens: LiveLienItem[] = [];
  for (const [id, rec] of [
    [1, lien1],
    [2, lien2],
    [3, lien3],
    [4, lien4],
  ] as const) {
    if (rec && typeof rec === "object") {
      liens.push(mapLienRecord(id, rec));
    }
  }
  // If more than 4 loans exist, read subsequent sequential IDs up to 12
  if (lien4 && typeof lien4 === "object") {
    for (let id = 5; id <= 12; id++) {
      const rec = await simulateReadOnly<Record<string, unknown>>(lienId, "get_lien", [
        nativeToScVal(BigInt(id), { type: "u64" }),
      ]);
      if (!rec || typeof rec !== "object") break;
      liens.push(mapLienRecord(id, rec));
    }
  }

  // Read live RWA balance & frozen collateral for the active lien borrower account
  const primaryBorrower = liens.find((l) => l.borrower && l.borrower !== vaultAId && l.borrower !== vaultBId)?.borrower;
  let borrowerAccount: LiveVaultSnapshot | null = null;
  if (primaryBorrower) {
    const bAddrVal = new Address(primaryBorrower).toScVal();
    const [bTotal, bFrozen, bUnfrozen, bVerified] = await Promise.all([
      simulateReadOnly<bigint>(rwaId, "balance", [bAddrVal]),
      simulateReadOnly<bigint>(rwaId, "frozen_balance", [bAddrVal]),
      simulateReadOnly<bigint>(rwaId, "unfrozen_balance", [bAddrVal]),
      simulateReadOnly<boolean>(complianceId, "is_verified", [bAddrVal]),
    ]);
    borrowerAccount = {
      id: primaryBorrower,
      label: "Borrower Treasury (Active Loans)",
      owner: primaryBorrower,
      wasmHash: null,
      version: null,
      epoch: null,
      beaconEpoch: null,
      frozen: false,
      totalBalance: toBigIntSafe(bTotal),
      frozenBalance: toBigIntSafe(bFrozen),
      unfrozenBalance: toBigIntSafe(bUnfrozen),
      verified: typeof bVerified === "boolean" ? bVerified : null,
    };
  }

  return {
    latestLedger: latest.sequence,
    protocolVersion: Number(latest.protocolVersion),
    fetchedAt: new Date().toISOString(),
    factoryBeaconEpoch: toNumSafe(factoryConfig?.beacon_epoch),
    factoryGovernance: typeof factoryConfig?.governance === "string" ? factoryConfig.governance : null,
    fleetVersion: toNumSafe(factoryConfig?.fleet_version),
    lienVersion: toNumSafe(lienVersion),
    lienAdmin: typeof lienConfig?.admin === "string" ? lienConfig.admin : null,
    lienThresholdBps: toNumSafe(lienConfig?.liq_threshold_bps),
    lienPinned: typeof lienConfig?.pinned === "boolean" ? lienConfig.pinned : null,
    lienWasmHash: bytesToHex(lienWasmRaw),
    oraclePrice: oracleQuote?.price !== undefined ? toBigIntSafe(oracleQuote.price) : null,
    oracleTimestamp: toNumSafe(oracleQuote?.timestamp),
    maxOracleAge: toNumSafe(maxOracleAge),
    vaultA,
    vaultB,
    borrowerAccount,
    liens,
  };
}

export async function fetchLiveWalletSnapshot(walletAddress: string): Promise<LiveWalletSnapshot> {
  const rwaId = TESTNET_MANIFEST.contracts.rwaToken?.id!;
  const complianceId = TESTNET_MANIFEST.contracts.rwaCompliance?.id || rwaId;
  const addrVal = new Address(walletAddress).toScVal();

  const [horizonRes, total, frozen, unfrozen, verified] = await Promise.all([
    fetch(`${TESTNET_HORIZON_URL}/accounts/${encodeURIComponent(walletAddress)}`).catch(() => null),
    simulateReadOnly<bigint>(rwaId, "balance", [addrVal]),
    simulateReadOnly<bigint>(rwaId, "frozen_balance", [addrVal]),
    simulateReadOnly<bigint>(rwaId, "unfrozen_balance", [addrVal]),
    simulateReadOnly<boolean>(complianceId, "is_verified", [addrVal]),
  ]);

  let xlmBalance: string | null = null;
  let fundedOnHorizon = false;
  if (horizonRes && horizonRes.ok) {
    const hJson = (await horizonRes.json()) as { balances?: { asset_type: string; balance: string }[] };
    const native = hJson.balances?.find((b) => b.asset_type === "native");
    if (native) {
      xlmBalance = Number(native.balance).toLocaleString("en-US", { maximumFractionDigits: 2 });
      fundedOnHorizon = true;
    }
  }

  return {
    address: walletAddress,
    xlmBalance,
    fundedOnHorizon,
    rwaTotal: toBigIntSafe(total),
    rwaFrozen: toBigIntSafe(frozen),
    rwaUnfrozen: toBigIntSafe(unfrozen),
    rwaVerified: Boolean(verified),
  };
}

export async function verifyAttackLiveOnRpc(attackId: number): Promise<LiveAttackCheckResult> {
  const attack = TESTNET_MANIFEST.attacks.find((a) => a.id === attackId);
  if (!attack || !attack.tx) {
    throw new Error(`Attack #${attackId} not found in Testnet manifest`);
  }
  const t0 = performance.now();
  const recent = await server.getTransaction(attack.tx);
  let status: string = recent.status;
  let ledger: number | null = "ledger" in recent && typeof recent.ledger === "number" ? recent.ledger : null;
  if (status === "NOT_FOUND") {
    const res = await fetch(`${TESTNET_HORIZON_URL}/transactions/${encodeURIComponent(attack.tx)}`);
    if (res.ok) {
      const history = (await res.json()) as { hash?: string; successful?: boolean; ledger?: number };
      if (history.hash === attack.tx && typeof history.successful === "boolean" && typeof history.ledger === "number") {
        status = history.successful ? "SUCCESS" : "FAILED";
        ledger = history.ledger;
      }
    } else if (res.status !== 404) {
      throw new Error(`Could not read the transaction history (HTTP ${res.status}).`);
    }
  }
  if (status !== "FAILED" || ledger !== attack.ledger || attack.blocked !== true) {
    throw new Error(`Could not confirm that attack #${attack.id} was blocked on the recorded ledger.`);
  }
  const latencyMs = Math.round(performance.now() - t0);
  return {
    attackId: attack.id,
    txHash: attack.tx,
    status,
    ledger,
    expectedErrorCode: attack.contractErrorCode ?? 0,
    verifiedLiveAt: new Date().toISOString(),
    latencyMs,
  };
}
