import { pinDelegatedCall, type WasmPin } from "./pin.js";

export interface DelegatedPayout {
  method: "payout";
  to: string;
  amount: bigint;
  pin: WasmPin;
  auth: {
    cap71: "CAP-71-01/02";
    credentials: "AddressWithDelegates";
    bindsSignerAddress: true;
    signedArgs: readonly ["to", "amount", "expected_wasm_hash", "beacon_epoch"];
  };
}

export interface Cap71DelegateCall {
  vault: string;
  delegate: string;
  payout: DelegatedPayout;
}

function assertPositiveAmount(amount: bigint): void {
  if (amount <= 0n) {
    throw new Error("Delegated payout amount must be greater than zero (account #13).");
  }
}

/** One-call helper: pin the live WASM hash + beacon epoch, then bind payout args. */
export function delegatedPayout(input: {
  to: string;
  amount: bigint;
  expectedWasmHash: string;
  beaconEpoch: number;
}): DelegatedPayout {
  assertPositiveAmount(input.amount);
  if (!input.to) {
    throw new Error("Delegated payout requires a recipient address.");
  }
  const pin = pinDelegatedCall({
    expectedWasmHash: input.expectedWasmHash,
    beaconEpoch: input.beaconEpoch,
  });
  return {
    method: "payout",
    to: input.to,
    amount: input.amount,
    pin,
    auth: {
      cap71: "CAP-71-01/02",
      credentials: "AddressWithDelegates",
      bindsSignerAddress: true,
      signedArgs: ["to", "amount", "expected_wasm_hash", "beacon_epoch"],
    },
  };
}

/** CAP-71-01 single-entry delegate plus CAP-71-02 V2 signer-address binding. */
export function cap71DelegatedCall(input: {
  vault: string;
  delegate: string;
  to: string;
  amount: bigint;
  expectedWasmHash: string;
  beaconEpoch: number;
}): Cap71DelegateCall {
  if (!input.vault || !input.delegate) {
    throw new Error("CAP-71 delegated call requires vault and delegate addresses.");
  }
  if (input.vault === input.delegate) {
    throw new Error("Delegate address must differ from the vault address.");
  }
  return {
    vault: input.vault,
    delegate: input.delegate,
    payout: delegatedPayout(input),
  };
}

export function payoutInvokeArgs(payout: DelegatedPayout): {
  to: string;
  amount: string;
  expectedWasmHash: string;
  beaconEpoch: number;
} {
  return {
    to: payout.to,
    amount: payout.amount.toString(),
    expectedWasmHash: payout.pin.expectedWasmHash,
    beaconEpoch: payout.pin.beaconEpoch,
  };
}
