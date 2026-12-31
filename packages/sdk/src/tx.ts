import {
  Address,
  Contract,
  nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk";
import { parseContractErrorCode, type CairnContract } from "./errors.js";
import { normalizeWasmHash } from "./pin.js";

export const RWA_DECIMALS = 7;

export const STELLAR_ADDRESS_RE = /^[GC][A-Z2-7]{55}$/;
export const HEX_32_RE = /^[0-9a-fA-F]{64}$/;
export const SYMBOL_RE = /^[A-Za-z0-9_]{1,32}$/;

export function isValidStellarAddress(addr: string): boolean {
  return STELLAR_ADDRESS_RE.test(addr.trim().toUpperCase());
}

export function isValidHex32(hex: string): boolean {
  return HEX_32_RE.test(hex.trim().replace(/^0x/i, ""));
}

export function isValidSymbol(label: string): boolean {
  return SYMBOL_RE.test(label.trim());
}

export function hexToBytes32(hex: string): Uint8Array {
  const clean = normalizeWasmHash(hex);
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Parses a decimal token amount string into exact base units (default 7 decimals)
 * without floating-point arithmetic. Rejects zero, negative, or overly precise inputs.
 */
export function parseTokenUnits(input: string, decimals = RWA_DECIMALS): bigint {
  const clean = input.trim().replace(/,/g, "");
  if (!/^\d+(?:\.\d+)?$/.test(clean)) {
    throw new Error("Enter a valid positive amount.");
  }
  const [wholeStr, fracStr = ""] = clean.split(".");
  if (fracStr.length > decimals) {
    throw new Error(`Use at most ${decimals} decimal places.`);
  }
  const paddedFrac = fracStr.padEnd(decimals, "0");
  const base = 10n ** BigInt(decimals);
  const total = BigInt(wholeStr || "0") * base + BigInt(paddedFrac || "0");
  if (total <= 0n) {
    throw new Error("Amount must be greater than zero.");
  }
  return total;
}

/**
 * Encodes a CAP-84 muxed contract address (C... contract + u64 department id).
 */
export function buildMuxedContractScVal(contractId: string, deptId: bigint): xdr.ScVal {
  const clean = contractId.trim().toUpperCase();
  if (!/^C[A-Z2-7]{55}$/.test(clean)) {
    throw new Error("Department transfers must target a vault contract address.");
  }
  if (deptId < 0n || deptId > 18446744073709551615n) {
    throw new Error("Department ID must be a whole number zero or greater.");
  }
  const cid = new xdr.ContractId(new Address(clean).toBuffer());
  const mc = new xdr.MuxedContract({
    contractId: cid,
    id: xdr.Uint64.fromString(deptId.toString()),
  });
  return xdr.ScVal.scvAddress(xdr.ScAddress.scAddressTypeMuxedContract(mc));
}

function optionScVal(val: xdr.ScVal | null | undefined): xdr.ScVal {
  return val ?? xdr.ScVal.scvVoid();
}

function bytes32ScVal(hex: string): xdr.ScVal {
  return nativeToScVal(hexToBytes32(hex), { type: "bytes" });
}

function assertAddress(addr: string, label: string): string {
  const clean = addr.trim().toUpperCase();
  if (!STELLAR_ADDRESS_RE.test(clean)) {
    throw new Error(`Enter a valid Stellar address for ${label}.`);
  }
  return clean;
}

// ---------------------------------------------------------------------------
// Vault (cairn-account v1 / v2) operation builders
// ---------------------------------------------------------------------------

export interface SetRoleOpParams {
  vaultId: string;
  delegate: string;
  role: number;
  maxPerTx: bigint;
  windowCap: bigint;
  windowSecs: bigint;
  expiresAt: bigint;
  allowedTarget: string;
  allowedFn: string;
  expectedWasmHash: string;
  beaconEpoch: number;
}

export function buildSetRoleOp(p: SetRoleOpParams) {
  const vault = assertAddress(p.vaultId, "vault");
  const delegate = assertAddress(p.delegate, "team member");
  const allowedTarget = assertAddress(p.allowedTarget, "allowed contract");
  if (!isValidSymbol(p.allowedFn)) {
    throw new Error("Allowed action name must be 1 to 32 letters, numbers, or underscores.");
  }
  if (p.maxPerTx <= 0n || p.windowCap <= 0n) {
    throw new Error("Spending limits must be greater than zero.");
  }
  if (p.windowCap < p.maxPerTx) {
    throw new Error("Period limit should be at least as large as the per-payment limit.");
  }
  if (p.windowSecs <= 0n) {
    throw new Error("Spending window must be at least 1 second.");
  }
  if (!Number.isInteger(p.role) || p.role < 0) {
    throw new Error("Role number must be zero or greater.");
  }
  const contract = new Contract(vault);
  return contract.call(
    "set_role",
    new Address(delegate).toScVal(),
    nativeToScVal(p.role, { type: "u32" }),
    nativeToScVal(p.maxPerTx, { type: "i128" }),
    nativeToScVal(p.windowCap, { type: "i128" }),
    nativeToScVal(p.windowSecs, { type: "u64" }),
    nativeToScVal(p.expiresAt, { type: "u64" }),
    new Address(allowedTarget).toScVal(),
    nativeToScVal(p.allowedFn.trim(), { type: "symbol" }),
    bytes32ScVal(p.expectedWasmHash),
    nativeToScVal(p.beaconEpoch, { type: "u32" }),
  );
}

export function buildRevokeRoleOp(vaultId: string, delegate: string) {
  const vault = assertAddress(vaultId, "vault");
  const del = assertAddress(delegate, "team member");
  return new Contract(vault).call("revoke_role", new Address(del).toScVal());
}

export function buildBumpEpochOp(vaultId: string) {
  const vault = assertAddress(vaultId, "vault");
  return new Contract(vault).call("bump_epoch");
}

export function buildFreezeVaultOp(vaultId: string, freeze: boolean) {
  const vault = assertAddress(vaultId, "vault");
  return new Contract(vault).call(freeze ? "freeze" : "unfreeze");
}

export function buildAllowRecipientOp(vaultId: string, recipient: string, allowed: boolean) {
  const vault = assertAddress(vaultId, "vault");
  const rec = assertAddress(recipient, "recipient");
  return new Contract(vault).call(
    "allow_recipient",
    new Address(rec).toScVal(),
    nativeToScVal(allowed, { type: "bool" }),
  );
}

export function buildRegisterDeptOp(vaultId: string, deptId: bigint, label: string) {
  const vault = assertAddress(vaultId, "vault");
  if (deptId < 0n || deptId > 18446744073709551615n) {
    throw new Error("Department number must be zero or greater.");
  }
  const cleanLabel = label.trim();
  if (!isValidSymbol(cleanLabel)) {
    throw new Error("Department name must be 1 to 32 letters, numbers, or underscores.");
  }
  return new Contract(vault).call(
    "register_dept",
    nativeToScVal(deptId, { type: "u64" }),
    nativeToScVal(cleanLabel, { type: "symbol" }),
  );
}

export interface PayoutOpParams {
  vaultId: string;
  to: string;
  amount: bigint;
  expectedWasmHash: string;
  beaconEpoch: number;
}

export function buildPayoutOp(p: PayoutOpParams) {
  const vault = assertAddress(p.vaultId, "vault");
  const to = assertAddress(p.to, "recipient");
  if (p.amount <= 0n) {
    throw new Error("Payout amount must be greater than zero.");
  }
  return new Contract(vault).call(
    "payout",
    new Address(to).toScVal(),
    nativeToScVal(p.amount, { type: "i128" }),
    bytes32ScVal(p.expectedWasmHash),
    nativeToScVal(p.beaconEpoch, { type: "u32" }),
  );
}

export interface RouteDeptOpParams {
  vaultId: string;
  from: string;
  deptId: bigint;
  amount: bigint;
}

export function buildRouteDeptOp(p: RouteDeptOpParams) {
  const vault = assertAddress(p.vaultId, "vault");
  const from = assertAddress(p.from, "sender");
  if (p.amount <= 0n) {
    throw new Error("Transfer amount must be greater than zero.");
  }
  return new Contract(vault).call(
    "route_dept",
    new Address(from).toScVal(),
    buildMuxedContractScVal(vault, p.deptId),
    nativeToScVal(p.amount, { type: "i128" }),
  );
}

export function buildUpgradeVaultOp(vaultId: string, newWasmHash: string) {
  const vault = assertAddress(vaultId, "vault");
  return new Contract(vault).call("upgrade", bytes32ScVal(newWasmHash));
}

export function buildPinVaultOp(vaultId: string) {
  const vault = assertAddress(vaultId, "vault");
  return new Contract(vault).call("pin_to_wasm");
}

// ---------------------------------------------------------------------------
// Loans (cairn-lien v2) operation builders
// ---------------------------------------------------------------------------

export interface PledgeLoanOpParams {
  lienContractId: string;
  borrower: string;
  collateralAmount: bigint;
  borrowedAmount: bigint;
  maxLtvBps?: number | null;
  legalDocHash?: string | null;
  expectedWasmHash?: string | null;
}

export function buildPledgeLoanOp(p: PledgeLoanOpParams) {
  const lienId = assertAddress(p.lienContractId, "loan contract");
  const borrower = assertAddress(p.borrower, "borrower");
  if (p.collateralAmount <= 0n || p.borrowedAmount <= 0n) {
    throw new Error("Collateral and borrow amounts must be greater than zero.");
  }
  const maxLtvVal =
    p.maxLtvBps !== undefined && p.maxLtvBps !== null
      ? nativeToScVal(Math.trunc(p.maxLtvBps), { type: "u32" })
      : null;
  const docVal = p.legalDocHash?.trim() ? bytes32ScVal(p.legalDocHash.trim()) : null;
  const pinVal = p.expectedWasmHash?.trim() ? bytes32ScVal(p.expectedWasmHash.trim()) : null;

  return new Contract(lienId).call(
    "pledge",
    new Address(borrower).toScVal(),
    nativeToScVal(p.collateralAmount, { type: "i128" }),
    nativeToScVal(p.borrowedAmount, { type: "i128" }),
    optionScVal(maxLtvVal),
    optionScVal(docVal),
    optionScVal(pinVal),
  );
}

export function buildRepayLoanOp(lienContractId: string, borrower: string, loanId: bigint) {
  const lienId = assertAddress(lienContractId, "loan contract");
  const b = assertAddress(borrower, "borrower");
  if (loanId <= 0n) {
    throw new Error("Loan ID must be 1 or greater.");
  }
  return new Contract(lienId).call(
    "repay",
    new Address(b).toScVal(),
    nativeToScVal(loanId, { type: "u64" }),
  );
}

export function buildLiquidateLoanOp(
  lienContractId: string,
  liquidator: string,
  loanId: bigint,
  expectedWasmHash?: string | null,
) {
  const lienId = assertAddress(lienContractId, "loan contract");
  const liq = assertAddress(liquidator, "liquidator");
  if (loanId <= 0n) {
    throw new Error("Loan ID must be 1 or greater.");
  }
  const pinVal = expectedWasmHash?.trim() ? bytes32ScVal(expectedWasmHash.trim()) : null;
  return new Contract(lienId).call(
    "liquidate",
    new Address(liq).toScVal(),
    nativeToScVal(loanId, { type: "u64" }),
    optionScVal(pinVal),
  );
}

// ---------------------------------------------------------------------------
// Factory (cairn-factory, governance-gated)
// ---------------------------------------------------------------------------

export function buildUpgradeFleetOp(
  factoryContractId: string,
  accountWasmHash: string,
  lienWasmHash: string,
) {
  const factory = assertAddress(factoryContractId, "factory contract");
  return new Contract(factory).call(
    "upgrade_fleet",
    bytes32ScVal(accountWasmHash),
    bytes32ScVal(lienWasmHash),
  );
}

// ---------------------------------------------------------------------------
// Plain-English Activity labels & contract error messages (zero jargon)
// ---------------------------------------------------------------------------

export const TX_KIND_LABELS: Record<string, string> = {
  deploy_vault: "Created vault",
  bump_epoch: "Reset helper access",
  freeze_vault: "Paused vault",
  unfreeze_vault: "Resumed vault",
  set_role: "Added team limit",
  revoke_role: "Removed team limit",
  allow_recipient: "Allowed recipient",
  block_recipient: "Blocked recipient",
  register_dept: "Added department",
  payout: "Sent payout",
  route_dept: "Department transfer",
  upgrade_vault: "Upgraded vault",
  pin_vault: "Pinned vault version",
  pledge_loan: "Opened loan",
  repay_loan: "Repaid loan",
  liquidate_loan: "Liquidated loan",
  upgrade_fleet: "Upgraded vault fleet",
};

export function formatTxKind(kind: string): string {
  if (TX_KIND_LABELS[kind]) return TX_KIND_LABELS[kind];
  const words = kind.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Transaction";
}

const PLAIN_ACCOUNT_ERRORS: Record<number, string> = {
  1: "This vault has not been set up yet.",
  3: "Payouts require an approved helper key registered on this vault.",
  4: "That wallet does not have a spending limit on this vault.",
  5: "This helper key was revoked by an access reset.",
  6: "This helper key's spending window has expired.",
  7: "This vault is currently paused. Resume it first.",
  8: "This helper key is not allowed to run that action.",
  9: "This helper key is not allowed to use that contract.",
  10: "That recipient is not on the vault's approved list yet.",
  11: "That amount is higher than the per-payment limit.",
  12: "That amount would exceed the period spending limit.",
  13: "Amount must be greater than zero.",
  15: "The vault code version changed. Refresh and try again.",
  16: "The fleet version changed. Refresh and try again.",
  17: "That department number is not registered on this vault yet.",
  18: "Helper keys cannot change owner settings.",
  19: "A valid vault version hash is required to set a team limit.",
};

const PLAIN_LIEN_ERRORS: Record<number, string> = {
  3: "Collateral and borrow amounts must be greater than zero.",
  5: "No loan exists with that ID.",
  6: "That loan is already closed or belongs to another wallet.",
  7: "Only verified accounts can liquidate an underwater loan.",
  8: "The collateral price feed is out of date right now.",
  9: "Loan is healthy, exceeds max loan-to-value, or the collateral price feed needs a refresh.",
  10: "The loan contract version changed. Refresh and try again.",
  11: "Not enough unlocked RWA tokens to lock that collateral.",
};

const PLAIN_TOKEN_ERRORS: Record<number, string> = {
  3: "Amount must be greater than zero.",
  4: "Not enough unlocked RWA tokens — some shares are locked for active loans.",
  5: "Not enough RWA tokens in this wallet.",
  7: "Only the loan contract can lock or unlock collateral.",
  9: "The price feed is out of date right now.",
  300: "Not enough RWA tokens in this wallet.",
  302: "This wallet is frozen on the RWA token.",
  303: "Not enough unlocked RWA tokens — some shares are locked for active loans.",
  304: "This wallet is not KYC-verified for RWA transfers.",
};

const PLAIN_FACTORY_ERRORS: Record<number, string> = {
  3: "Only the fleet governance wallet can run this action.",
  6: "That vault is not registered in the fleet.",
  7: "This vault is already pinned to its current version.",
};

export function plainContractError(
  contract: CairnContract,
  rawError: string,
  fallback: string,
): string {
  const code = parseContractErrorCode(rawError);
  if (code !== null) {
    const table =
      contract === "cairn-account"
        ? PLAIN_ACCOUNT_ERRORS
        : contract === "cairn-lien"
          ? PLAIN_LIEN_ERRORS
          : contract === "cairn-rwa-token"
            ? PLAIN_TOKEN_ERRORS
            : PLAIN_FACTORY_ERRORS;
    if (table[code]) return table[code];
    // Cross-contract token errors often bubble up during pledge/repay/payout/route_dept
    if (contract !== "cairn-rwa-token" && PLAIN_TOKEN_ERRORS[code]) {
      return PLAIN_TOKEN_ERRORS[code];
    }
  }
  const lower = rawError.toLowerCase();
  if (/invalidaction|unauthorized|missing.*auth|not.*authorized|tx_bad_auth/.test(lower)) {
    return "Your connected wallet is not authorized for this action on-chain.";
  }
  return fallback;
}
