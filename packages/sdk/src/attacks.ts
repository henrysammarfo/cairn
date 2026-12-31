import type { CairnContract } from "./errors.js";

export type AttackId = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface AttackSpec {
  id: AttackId;
  helper: string;
  title: string;
  summary: string;
  contract: CairnContract;
  expectedCode: number;
  expectedName: string;
  rustTest: string;
}

export interface AttackSimulation {
  id: AttackId;
  helper: string;
  title: string;
  mode: "local-spec";
  liveTx: null;
  contract: CairnContract;
  expectedCode: number;
  expectedName: string;
  rustTest: string;
  verdict: "blocked-in-rust-suite";
  note: string;
}

export const ATTACKS: readonly AttackSpec[] = [
  {
    id: 1,
    helper: "simulateCrossAccountReplay",
    title: "Cross-account CAP-71-02 signature replay",
    summary: "Replay a valid vault-A delegate authorization against vault B.",
    contract: "cairn-account",
    expectedCode: 4,
    expectedName: "UnknownDelegate",
    rustTest: "cross_account_replay_blocked",
  },
  {
    id: 2,
    helper: "simulateEpochRevoke",
    title: "Revoked epoch stale signature",
    summary: "Submit a previously valid bot payout after an O(1) epoch bump.",
    contract: "cairn-account",
    expectedCode: 5,
    expectedName: "EpochRevoked",
    rustTest: "epoch_bump_revokes_delegate",
  },
  {
    id: 3,
    helper: "simulateCapOrAllowlistBreach",
    title: "Rolling cap and function allowlist breach",
    summary: "Bot exceeds the per-tx cap or calls a function outside its allowlist.",
    contract: "cairn-account",
    expectedCode: 11,
    expectedName: "CapExceeded",
    rustTest: "per_tx_cap_exceeded_blocked",
  },
  {
    id: 4,
    helper: "simulateFrozenTrancheTransfer",
    title: "Transfer of partially frozen T-Bill collateral",
    summary: "Borrower tries to move shares frozen under an active lien.",
    contract: "cairn-rwa-token",
    expectedCode: 303,
    expectedName: "InsufficientFreeTokens",
    rustTest: "transfer_frozen_tranche_blocked",
  },
  {
    id: 5,
    helper: "simulateNonKycLiquidation",
    title: "Non-KYC unauthorized liquidation",
    summary: "Unverified address attempts to liquidate an underwater lien.",
    contract: "cairn-lien",
    expectedCode: 7,
    expectedName: "LiquidatorNotVerified",
    rustTest: "non_kyc_liquidator_blocked",
  },
  {
    id: 6,
    helper: "simulateStaleOracle",
    title: "Stale oracle price exploitation",
    summary: "Pledge or liquidate after the live Reflector SEP-40 quote exceeds max age.",
    contract: "cairn-rwa-token",
    expectedCode: 9,
    expectedName: "OraclePriceStale",
    rustTest: "stale_oracle_blocked",
  },
  {
    id: 7,
    helper: "simulateStaleWasmAfterUpgrade",
    title: "Post-upgrade stale-WASM execution",
    summary: "Submit a v1-pinned delegated call after the CAP-85 beacon swaps to v2.",
    contract: "cairn-account",
    expectedCode: 15,
    expectedName: "WasmHashMismatch",
    rustTest: "attack7_stale_wasm_after_beacon_swap_blocked",
  },
];

const DAY1_NOTE =
  "Day 1 returns the local attack specification. The named Rust test already proves the guard. Live Testnet submission is Day 2.";

function specById(id: AttackId): AttackSpec {
  const spec = ATTACKS.find((attack) => attack.id === id);
  if (!spec) {
    throw new Error(`Unknown attack id ${id}`);
  }
  return spec;
}

export function simulateAttack(id: AttackId): AttackSimulation {
  const spec = specById(id);
  return {
    id: spec.id,
    helper: spec.helper,
    title: spec.title,
    mode: "local-spec",
    liveTx: null,
    contract: spec.contract,
    expectedCode: spec.expectedCode,
    expectedName: spec.expectedName,
    rustTest: spec.rustTest,
    verdict: "blocked-in-rust-suite",
    note: DAY1_NOTE,
  };
}

export function simulateCrossAccountReplay(): AttackSimulation {
  return simulateAttack(1);
}
export function simulateEpochRevoke(): AttackSimulation {
  return simulateAttack(2);
}
export function simulateCapOrAllowlistBreach(): AttackSimulation {
  return simulateAttack(3);
}
export function simulateFrozenTrancheTransfer(): AttackSimulation {
  return simulateAttack(4);
}
export function simulateNonKycLiquidation(): AttackSimulation {
  return simulateAttack(5);
}
export function simulateStaleOracle(): AttackSimulation {
  return simulateAttack(6);
}
export function simulateStaleWasmAfterUpgrade(): AttackSimulation {
  return simulateAttack(7);
}

export function simulateAllAttacks(): AttackSimulation[] {
  return ATTACKS.map((attack) => simulateAttack(attack.id));
}
