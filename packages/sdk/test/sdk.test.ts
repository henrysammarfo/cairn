import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ATTACKS,
  assertPinnedWasmHash,
  cap71DelegatedCall,
  decodeContractError,
  delegatedPayout,
  pinDelegatedCall,
  simulateAllAttacks,
  simulateCrossAccountReplay,
  simulateStaleWasmAfterUpgrade,
  ZERO_WASM_HASH,
  parseTokenUnits,
  buildMuxedContractScVal,
  buildSetRoleOp,
  buildRevokeRoleOp,
  buildAllowRecipientOp,
  buildRegisterDeptOp,
  buildPayoutOp,
  buildRouteDeptOp,
  buildUpgradeVaultOp,
  buildPinVaultOp,
  buildPledgeLoanOp,
  buildRepayLoanOp,
  buildLiquidateLoanOp,
  buildUpgradeFleetOp,
  TX_KIND_LABELS,
  formatTxKind,
  plainContractError,
} from "../src/index.js";
import { runReadonlyVerifier } from "../src/verify.js";

const SAMPLE_HASH = "ff37a9646de1b80c5caf92cba3e4bd4dc26a183a7143bf0ad9c14feeae94d99d";

function repoRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  while (dir !== dirname(dir)) {
    if (existsSync(join(dir, "Cargo.toml")) && existsSync(join(dir, "deployments"))) {
      return dir;
    }
    dir = dirname(dir);
  }
  throw new Error("Could not find Cairn repo root");
}

describe("error decoding", () => {
  it("maps account WasmHashMismatch", () => {
    const decoded = decodeContractError("cairn-account", "HostError: Error(Contract, #15)");
    expect(decoded.name).toBe("WasmHashMismatch");
    expect(decoded.code).toBe(15);
  });

  it("maps token InsufficientUnfrozenBalance", () => {
    const decoded = decodeContractError("cairn-rwa-token", "Error(Contract, #4)");
    expect(decoded.name).toBe("InsufficientUnfrozenBalance");
  });

  it("maps lien LiquidatorNotVerified", () => {
    const decoded = decodeContractError("cairn-lien", "Error(Contract, #7)");
    expect(decoded.name).toBe("LiquidatorNotVerified");
  });

  it("does not invent a name for an unmapped code", () => {
    const decoded = decodeContractError("cairn-factory", "Error(Contract, #99)");
    expect(decoded.name).toBe("UnknownContractError");
  });
});

describe("pin and CAP-71 helpers", () => {
  it("rejects an unpinned zero hash", () => {
    expect(() => assertPinnedWasmHash(ZERO_WASM_HASH)).toThrow(/Unpinned|non-zero/);
  });

  it("pins a live hash and beacon epoch", () => {
    const pin = pinDelegatedCall({ expectedWasmHash: SAMPLE_HASH, beaconEpoch: 1 });
    expect(pin.expectedWasmHash).toBe(SAMPLE_HASH);
    expect(pin.beaconEpoch).toBe(1);
  });

  it("builds a one-call delegated payout", () => {
    const payout = delegatedPayout({
      to: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
      amount: 100n,
      expectedWasmHash: SAMPLE_HASH,
      beaconEpoch: 1,
    });
    expect(payout.auth.bindsSignerAddress).toBe(true);
    expect(payout.auth.signedArgs).toContain("expected_wasm_hash");
  });

  it("builds a CAP-71 delegated call", () => {
    const call = cap71DelegatedCall({
      vault: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
      delegate: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
      to: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
      amount: 50n,
      expectedWasmHash: SAMPLE_HASH,
      beaconEpoch: 2,
    });
    expect(call.payout.pin.beaconEpoch).toBe(2);
  });
});

describe("seven attack helpers", () => {
  it("exposes a named helper for every attack", () => {
    expect(ATTACKS).toHaveLength(7);
    const all = simulateAllAttacks();
    expect(all).toHaveLength(7);
    expect(all.every((item) => item.liveTx === null)).toBe(true);
    expect(all.every((item) => item.mode === "local-spec")).toBe(true);
  });

  it("names attack 1 and attack 7", () => {
    expect(simulateCrossAccountReplay().rustTest).toBe("cross_account_replay_blocked");
    expect(simulateStaleWasmAfterUpgrade().expectedName).toBe("WasmHashMismatch");
  });
});

describe("read-only verifier", () => {
  it("passes on the real Cairn tree", () => {
    const report = runReadonlyVerifier(repoRoot());
    const failed = report.findings.filter((item) => !item.ok);
    expect(failed, JSON.stringify(failed, null, 2)).toEqual([]);
    expect(report.ok).toBe(true);
  });

  it("fails closed when TTL extension is missing", () => {
    const root = mkdtempSync(join(tmpdir(), "cairn-verify-"));
    mkdirSync(join(root, "contracts/cairn-rwa-compliance/src"), { recursive: true });
    mkdirSync(join(root, "contracts/cairn-rwa-token/src"), { recursive: true });
    mkdirSync(join(root, "contracts/cairn-oracle-adapter/src"), { recursive: true });
    mkdirSync(join(root, "contracts/cairn-account/src"), { recursive: true });
    mkdirSync(join(root, "contracts/cairn-lien/src"), { recursive: true });
    mkdirSync(join(root, "contracts/cairn-lien-v1/src"), { recursive: true });
    mkdirSync(join(root, "contracts/cairn-factory/src"), { recursive: true });
    mkdirSync(join(root, "deployments"), { recursive: true });
    mkdirSync(join(root, "target/wasm32v1-none/release"), { recursive: true });
    writeFileSync(join(root, "contracts/cairn-rwa-compliance/src/lib.rs"), "fn x() {}\n");
    writeFileSync(join(root, "contracts/cairn-rwa-token/src/lib.rs"), "fn x() {}\n");
    writeFileSync(join(root, "contracts/cairn-oracle-adapter/src/lib.rs"), "fn x() {}\n");
    writeFileSync(
      join(root, "contracts/cairn-account/src/contract.rs"),
      "extend_ttl( UnpinnedDelegate expected_wasm_hash pub fn payout live != expected_wasm_hash beacon_epoch to_muxed.address() to_muxed.id()\n",
    );
    writeFileSync(join(root, "contracts/cairn-lien/src/lib.rs"), "extend_ttl(\n");
    writeFileSync(join(root, "contracts/cairn-lien-v1/src/lib.rs"), "extend_ttl(\n");
    writeFileSync(join(root, "contracts/cairn-factory/src/lib.rs"), "extend_ttl(\n");
    writeFileSync(
      join(root, "deployments/testnet.manifest.json"),
      readFileSync(join(repoRoot(), "deployments/testnet.manifest.json"), "utf8"),
    );
    const report = runReadonlyVerifier(root);
    expect(report.ok).toBe(false);
    expect(report.findings.some((item) => item.check === "ttl" && !item.ok)).toBe(true);
  });
});

describe("Stage 6 tx builders, decimal math & plain-English errors", () => {
  const VAULT = "CCDMCIULKIZPFNHTOLA554GTU56ABUO2LQ75SXLJO3B6B52TYUHGFAE6";
  const LIEN = "CBEX3I5AY7S34WL2QZRAJDJYG7CRPPK4TA4QSNTFIK3CVPNR5PGKO5DF";
  const FACTORY = "CDLXONCRLVOWX7LMTO5EYMAUTQ3NPXXB5ODJPB4FCBBFUFKX6Q5TFGLQ";
  const USER = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

  it("parses 7-decimal RWA token units without floating-point drift", () => {
    expect(parseTokenUnits("1")).toBe(10_000_000n);
    expect(parseTokenUnits("1,250.5")).toBe(12_505_000_000n);
    expect(parseTokenUnits("0.0000001")).toBe(1n);
    expect(() => parseTokenUnits("0")).toThrow();
    expect(() => parseTokenUnits("-5")).toThrow();
    expect(() => parseTokenUnits("1.00000001")).toThrow();
    expect(() => parseTokenUnits("abc")).toThrow();
  });

  it("encodes CAP-84 muxed contract addresses and rejects non-contract targets", () => {
    const val = buildMuxedContractScVal(VAULT, 7n);
    expect(val.toXDR("base64").length).toBeGreaterThan(20);
    expect(() => buildMuxedContractScVal(USER, 7n)).toThrow();
    expect(() => buildMuxedContractScVal(VAULT, -1n)).toThrow();
  });

  it("builds valid Soroban operations for every user-callable contract function", () => {
    expect(
      buildSetRoleOp({
        vaultId: VAULT,
        delegate: USER,
        role: 1,
        maxPerTx: 500_0000000n,
        windowCap: 2000_0000000n,
        windowSecs: 86400n,
        expiresAt: 1900000000n,
        allowedTarget: VAULT,
        allowedFn: "payout",
        expectedWasmHash: SAMPLE_HASH,
        beaconEpoch: 2,
      })
    ).toBeTruthy();
    expect(buildRevokeRoleOp(VAULT, USER)).toBeTruthy();
    expect(buildAllowRecipientOp(VAULT, USER, true)).toBeTruthy();
    expect(buildRegisterDeptOp(VAULT, 7n, "ops")).toBeTruthy();
    expect(
      buildPayoutOp({
        vaultId: VAULT,
        to: USER,
        amount: 100_0000000n,
        expectedWasmHash: SAMPLE_HASH,
        beaconEpoch: 2,
      })
    ).toBeTruthy();
    expect(buildRouteDeptOp({ vaultId: VAULT, from: USER, deptId: 7n, amount: 50_0000000n })).toBeTruthy();
    expect(buildUpgradeVaultOp(VAULT, SAMPLE_HASH)).toBeTruthy();
    expect(buildPinVaultOp(VAULT)).toBeTruthy();
    expect(
      buildPledgeLoanOp({
        lienContractId: LIEN,
        borrower: USER,
        collateralAmount: 1000_0000000n,
        borrowedAmount: 500_0000000n,
        maxLtvBps: 7500,
        expectedWasmHash: SAMPLE_HASH,
      })
    ).toBeTruthy();
    expect(buildRepayLoanOp(LIEN, USER, 1n)).toBeTruthy();
    expect(buildLiquidateLoanOp(LIEN, USER, 1n, SAMPLE_HASH)).toBeTruthy();
    expect(buildUpgradeFleetOp(FACTORY, SAMPLE_HASH, SAMPLE_HASH)).toBeTruthy();
  });

  it("maps every tx kind to plain English with zero snake_case", () => {
    for (const [kind, label] of Object.entries(TX_KIND_LABELS)) {
      expect(formatTxKind(kind)).toBe(label);
      expect(label).not.toMatch(/_/);
    }
    expect(formatTxKind("custom_action")).toBe("Custom action");
  });

  it("translates contract error codes into plain everyday sentences", () => {
    expect(plainContractError("cairn-account", "Error(Contract, #10)", "fallback")).toContain("approved list");
    expect(plainContractError("cairn-lien", "Error(Contract, #7)", "fallback")).toContain("verified accounts");
    expect(plainContractError("cairn-rwa-token", "Error(Contract, #4)", "fallback")).toContain("unlocked RWA");
    expect(plainContractError("cairn-factory", "Error(Contract, #3)", "fallback")).toContain("governance");
  });
});
