export interface ManifestContractSlot {
  id: string | null;
  wasmHash: string | null;
  wasmBytes: number | null;
  deployTx: string | null;
}

export interface TestnetManifest {
  schema: "cairn.testnet.manifest.v1";
  network: "testnet";
  passphrase: string;
  rpcUrl: string;
  deployed: boolean;
  deployedAt: string | null;
  contracts: {
    rwaCompliance?: ManifestContractSlot;
    rwaToken: ManifestContractSlot;
    oracleAdapter?: ManifestContractSlot;
    account: ManifestContractSlot;
    accountV2: ManifestContractSlot;
    lienV1: ManifestContractSlot;
    lien: ManifestContractSlot;
    factory: ManifestContractSlot;
  };
  reflectorOracle?: {
    id: string;
    network: string;
    asset: string;
    standard: string;
  };
  wasm: {
    builtAt: string | null;
    optimized: boolean;
    files: Record<string, { bytes: number; sha256: string }>;
  };
  attacks: Array<{
    id: number;
    name: string;
    tx: string | null;
    blocked: boolean | null;
  }>;
  notes: string;
}

const CONTRACT_ID_RE = /^C[A-Z0-9]{55}$/;
const TX_RE = /^[0-9a-f]{64}$/;

export function emptyContractSlot(): ManifestContractSlot {
  return { id: null, wasmHash: null, wasmBytes: null, deployTx: null };
}

export function assertManifestShape(value: unknown): TestnetManifest {
  if (!value || typeof value !== "object") {
    throw new Error("Manifest must be a JSON object.");
  }
  const manifest = value as TestnetManifest;
  if (manifest.schema !== "cairn.testnet.manifest.v1") {
    throw new Error("Manifest schema must be cairn.testnet.manifest.v1.");
  }
  if (manifest.network !== "testnet") {
    throw new Error("Manifest network must be testnet.");
  }
  if (manifest.deployed) {
    for (const [name, slot] of Object.entries(manifest.contracts)) {
      if (!slot.id || !CONTRACT_ID_RE.test(slot.id)) {
        throw new Error(`Deployed manifest is missing a real contract id for ${name}.`);
      }
      if (!slot.wasmHash || !/^[0-9a-f]{64}$/.test(slot.wasmHash)) {
        throw new Error(`Deployed manifest is missing a WASM hash for ${name}.`);
      }
      if (!slot.deployTx || !TX_RE.test(slot.deployTx)) {
        throw new Error(`Deployed manifest is missing a deploy tx for ${name}.`);
      }
    }
  } else {
    for (const [name, slot] of Object.entries(manifest.contracts ?? {})) {
      if (slot.id !== null || slot.deployTx !== null) {
        throw new Error(
          `Undeployed manifest must keep ${name} id and deployTx null. Do not invent Testnet IDs.`,
        );
      }
    }
  }
  return manifest;
}
