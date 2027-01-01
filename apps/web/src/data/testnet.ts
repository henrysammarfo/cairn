import rawManifest from "../../../../deployments/testnet.manifest.json";

export interface ContractSlot {
  id: string | null;
  wasmHash: string | null;
  wasmBytes: number | null;
  deployTx: string | null;
}

export interface AttackEntry {
  id: number;
  name: string;
  tx: string | null;
  blocked: boolean | null;
  contractErrorCode?: number;
  ledger?: number;
}

export interface LifecycleTxs {
  mintBorrower?: string;
  pledgeV1?: string;
  setRole?: string;
  bumpEpoch?: string;
  upgradeFleet?: string;
  pledgeV2?: string;
  accountB?: string;
  accountBTx?: string;
}

export interface TestnetManifestData {
  schema: string;
  network: string;
  passphrase: string;
  rpcUrl: string;
  deployed: boolean;
  deployedAt: string | null;
  contracts: Record<string, ContractSlot>;
  reflectorOracle?: {
    id: string;
    network: string;
    asset: string;
    standard: string;
  };
  wasm?: {
    builtAt: string | null;
    optimized: boolean;
    files: Record<string, { bytes: number; sha256: string }>;
  };
  lifecycleTxs?: LifecycleTxs;
  attacks: AttackEntry[];
  notes: string;
}

export const TESTNET_MANIFEST = rawManifest as TestnetManifestData;

export function txUrl(hash: string): string {
  return `https://stellar.expert/explorer/testnet/tx/${hash}`;
}

export function contractUrl(id: string): string {
  // Account addresses (G...) live under /account/, contracts (C...) under /contract/.
  const kind = id.startsWith("G") ? "account" : "contract";
  return `https://stellar.expert/explorer/testnet/${kind}/${id}`;
}

export function accountUrl(addr: string): string {
  return `https://stellar.expert/explorer/testnet/account/${addr}`;
}

export function shortHash(value: string | null | undefined, head = 6, tail = 6): string {
  if (!value) return "—";
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}
