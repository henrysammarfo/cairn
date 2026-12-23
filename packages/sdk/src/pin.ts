export const ZERO_WASM_HASH = "0".repeat(64);

export class CairnPinError extends Error {
  readonly code: "InvalidWasmHash" | "UnpinnedDelegate" | "InvalidBeaconEpoch";

  constructor(code: CairnPinError["code"], message: string) {
    super(message);
    this.name = "CairnPinError";
    this.code = code;
  }
}

export interface WasmPin {
  expectedWasmHash: string;
  beaconEpoch: number;
}

export function normalizeWasmHash(hash: string): string {
  const normalized = hash.trim().toLowerCase().replace(/^0x/, "");
  if (!/^[0-9a-f]{64}$/.test(normalized)) {
    throw new CairnPinError(
      "InvalidWasmHash",
      "WASM hash must be 32 bytes encoded as 64 hex characters.",
    );
  }
  return normalized;
}

export function assertPinnedWasmHash(hash: string): string {
  const normalized = normalizeWasmHash(hash);
  if (normalized === ZERO_WASM_HASH) {
    throw new CairnPinError(
      "UnpinnedDelegate",
      "Delegated calls must pin a non-zero WASM hash. Cairn rejects unpinned roles (account #19).",
    );
  }
  return normalized;
}

export function pinDelegatedCall(input: {
  expectedWasmHash: string;
  beaconEpoch: number;
}): WasmPin {
  if (!Number.isInteger(input.beaconEpoch) || input.beaconEpoch < 1) {
    throw new CairnPinError(
      "InvalidBeaconEpoch",
      "Beacon epoch must be an integer >= 1.",
    );
  }
  return {
    expectedWasmHash: assertPinnedWasmHash(input.expectedWasmHash),
    beaconEpoch: input.beaconEpoch,
  };
}

export function pinsMatch(liveWasmHash: string, pin: WasmPin, liveBeaconEpoch: number): boolean {
  return (
    normalizeWasmHash(liveWasmHash) === pin.expectedWasmHash &&
    liveBeaconEpoch === pin.beaconEpoch
  );
}
