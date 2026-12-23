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
  version: number | null;
  epoch: number | null;
  beaconEpoch: number | null;
  frozen: boolean | null;
  totalBalance: bigint;
  frozenBalance: bigint;
  unfrozenBalance: bigint;
  verified: boolean | null;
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
  lienVersion: number | null;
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

async function readVault(rwaId: string, vaultId: string, label: string): Promise<LiveVaultSnapshot> {
  const addrVal = new Address(vaultId).toScVal();
  const [version, config, total, frozen, unfrozen, verified] = await Promise.all([
    simulateReadOnly<number>(vaultId, "version"),
    simulateReadOnly<Record<string, unknown>>(vaultId, "config"),
    simulateReadOnly<bigint>(rwaId, "balance", [addrVal]),
    simulateReadOnly<bigint>(rwaId, "frozen_balance", [addrVal]),
    simulateReadOnly<bigint>(rwaId, "unfrozen_balance", [addrVal]),
    simulateReadOnly<boolean>(rwaId, "is_verified", [addrVal]),
  ]);

  return {
    id: vaultId,
    label,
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

export async function fetchLiveTestnetSnapshot(): Promise<LiveTestnetSnapshot> {
  const rwaId = TESTNET_MANIFEST.contracts.rwaToken?.id!;
  const vaultAId = TESTNET_MANIFEST.contracts.account?.id!;
  const vaultBId = TESTNET_MANIFEST.lifecycleTxs?.accountB!;
  const lienId = TESTNET_MANIFEST.contracts.lien?.id!;
  const factoryId = TESTNET_MANIFEST.contracts.factory?.id!;

  const [latest, factoryBeacon, lienVersion, oracleQuote, maxOracleAge, vaultA, vaultB, lien1, lien2] =
    await Promise.all([
      server.getLatestLedger(),
      simulateReadOnly<number>(factoryId, "beacon_epoch"),
      simulateReadOnly<number>(lienId, "version"),
      simulateReadOnly<{ price?: bigint; timestamp?: bigint }>(rwaId, "get_price"),
      simulateReadOnly<bigint>(rwaId, "max_oracle_age"),
      readVault(rwaId, vaultAId, "Vault A (Upgraded v2)"),
      readVault(rwaId, vaultBId, "Vault B (Fleet peer)"),
      simulateReadOnly<Record<string, unknown>>(lienId, "get_lien", [nativeToScVal(1n, { type: "u64" })]),
      simulateReadOnly<Record<string, unknown>>(lienId, "get_lien", [nativeToScVal(2n, { type: "u64" })]),
    ]);

  const liens: LiveLienItem[] = [];
  for (const [id, rec] of [
    [1, lien1],
    [2, lien2],
  ] as const) {
    if (rec && typeof rec === "object") {
      const collateralAmount = toBigIntSafe(rec.collateral_amount ?? rec.amount ?? rec.principal);
      const frozenAmount = toBigIntSafe(rec.frozen_amount ?? collateralAmount);
      const borrowedAmount = toBigIntSafe(rec.borrowed_amount ?? 0n);
      const status = toNumSafe(rec.status) ?? 1;
      liens.push({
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
      });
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
      simulateReadOnly<boolean>(rwaId, "is_verified", [bAddrVal]),
    ]);
    borrowerAccount = {
      id: primaryBorrower,
      label: "Borrower Treasury (Active Loans)",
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
    factoryBeaconEpoch: toNumSafe(factoryBeacon),
    lienVersion: toNumSafe(lienVersion),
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
  const addrVal = new Address(walletAddress).toScVal();

  const [horizonRes, total, frozen, unfrozen, verified] = await Promise.all([
    fetch(`${TESTNET_HORIZON_URL}/accounts/${encodeURIComponent(walletAddress)}`).catch(() => null),
    simulateReadOnly<bigint>(rwaId, "balance", [addrVal]),
    simulateReadOnly<bigint>(rwaId, "frozen_balance", [addrVal]),
    simulateReadOnly<bigint>(rwaId, "unfrozen_balance", [addrVal]),
    simulateReadOnly<boolean>(rwaId, "is_verified", [addrVal]),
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
  const tx = await server.getTransaction(attack.tx);
  const latencyMs = Math.round(performance.now() - t0);
  return {
    attackId: attack.id,
    txHash: attack.tx,
    status: tx.status,
    ledger: "ledger" in tx && typeof tx.ledger === "number" ? tx.ledger : attack.ledger ?? null,
    expectedErrorCode: attack.contractErrorCode ?? 0,
    verifiedLiveAt: new Date().toISOString(),
    latencyMs,
  };
}
