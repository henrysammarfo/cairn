export type CairnContract =
  | "cairn-account"
  | "cairn-rwa-token"
  | "cairn-lien"
  | "cairn-factory";

export interface DecodedContractError {
  contract: CairnContract;
  code: number;
  name: string;
  message: string;
  raw: string;
}

const ACCOUNT: Record<number, { name: string; message: string }> = {
  1: { name: "NotInitialized", message: "Vault has no config. Deploy or construct it first." },
  2: { name: "AlreadyInitialized", message: "Constructor ran twice. The vault is already live." },
  3: { name: "NoDelegates", message: "CAP-71 auth arrived with an empty delegated-signer list." },
  4: { name: "UnknownDelegate", message: "Signer is not a registered role on this vault." },
  5: { name: "EpochRevoked", message: "Role epoch is stale. Admin bumped the vault epoch." },
  6: { name: "SessionExpired", message: "Delegate session expiry is in the past." },
  7: { name: "VaultFrozen", message: "Emergency freeze is on. Bots cannot move funds." },
  8: { name: "FnNotAllowed", message: "Delegate called a function outside its allowlist." },
  9: { name: "TargetNotAllowed", message: "Delegate targeted a contract outside its allowlist." },
  10: { name: "RecipientNotAllowed", message: "Payout recipient is not on the vault allowlist." },
  11: { name: "CapExceeded", message: "Amount is above the role per-transaction cap." },
  12: { name: "WindowCapExceeded", message: "Amount would breach the rolling window cap." },
  13: { name: "InvalidAmount", message: "Amount must be greater than zero." },
  14: { name: "Overflow", message: "Checked arithmetic overflowed." },
  15: { name: "WasmHashMismatch", message: "Live executable hash does not match the pinned WASM hash." },
  16: { name: "BeaconEpochMismatch", message: "Pinned beacon epoch does not match the live fleet epoch." },
  17: { name: "MuxedAddressMismatch", message: "CAP-84 muxed address does not resolve to this vault." },
  18: { name: "PrivilegeEscalation", message: "Delegate attempted an admin-only function." },
  19: { name: "UnpinnedDelegate", message: "Role grant omitted a non-zero expected WASM hash." },
};

const TOKEN: Record<number, { name: string; message: string }> = {
  1: { name: "NotInitialized", message: "Token constructor has not run." },
  2: { name: "AlreadyInitialized", message: "Token constructor ran twice." },
  3: { name: "InvalidAmount", message: "Amount must be greater than zero." },
  4: {
    name: "InsufficientUnfrozenBalance",
    message: "Transfer would spend shares frozen under an active lien.",
  },
  5: { name: "InsufficientBalance", message: "Holder balance is below the requested amount." },
  6: { name: "InsufficientAllowance", message: "Spender allowance is missing, expired, or too small." },
  7: { name: "UnauthorizedFreeze", message: "Caller is not the freeze operator." },
  8: { name: "Overflow", message: "Checked arithmetic overflowed." },
  9: { name: "OraclePriceStale", message: "Oracle timestamp is missing or older than max age." },
  10: { name: "NegativePrice", message: "Oracle price must be greater than zero." },
  300: { name: "InsufficientBalance", message: "OpenZeppelin RWA: holder balance is below the requested amount." },
  301: { name: "LessThanZero", message: "OpenZeppelin RWA: amount must not be negative." },
  302: { name: "AddressFrozen", message: "OpenZeppelin RWA: address is frozen." },
  303: { name: "InsufficientFreeTokens", message: "OpenZeppelin RWA: transfer exceeds unfrozen balance (partial collateral lock)." },
  304: { name: "IdentityVerificationFailed", message: "OpenZeppelin RWA: account is not KYC-verified." },
};

const LIEN: Record<number, { name: string; message: string }> = {
  1: { name: "NotInitialized", message: "Lien vault constructor has not run." },
  2: { name: "AlreadyInitialized", message: "Lien vault constructor ran twice." },
  3: { name: "InvalidAmount", message: "Collateral or borrow amount must be greater than zero." },
  4: { name: "Overflow", message: "Checked arithmetic overflowed." },
  5: { name: "LienNotFound", message: "No lien exists for that id." },
  6: { name: "LienNotActive", message: "Lien is repaid, liquidated, or owned by another borrower." },
  7: { name: "LiquidatorNotVerified", message: "Liquidator has no identity-registry KYC claim." },
  8: { name: "OraclePriceStale", message: "Lien vault refused a stale oracle quote." },
  9: { name: "LoanHealthy", message: "LTV is below the liquidation threshold." },
  10: { name: "WasmHashMismatch", message: "Lien call pin does not match the live WASM hash." },
  11: { name: "InsufficientCollateral", message: "Borrower cannot freeze the requested collateral." },
};

const FACTORY: Record<number, { name: string; message: string }> = {
  1: { name: "NotInitialized", message: "Factory constructor has not run." },
  2: { name: "AlreadyInitialized", message: "Factory constructor ran twice." },
  3: { name: "Unauthorized", message: "Caller is not factory governance." },
  4: { name: "WasmMissing", message: "Executable ref or vault WASM hash could not be resolved." },
  5: { name: "Overflow", message: "Checked arithmetic overflowed." },
  6: { name: "VaultNotFound", message: "Vault address is not in the factory registry." },
  7: { name: "AlreadyPinned", message: "Vault is already pinned to its current WASM." },
};

const TABLES: Record<CairnContract, Record<number, { name: string; message: string }>> = {
  "cairn-account": ACCOUNT,
  "cairn-rwa-token": TOKEN,
  "cairn-lien": LIEN,
  "cairn-factory": FACTORY,
};

const ERROR_RE = /Error\s*\(\s*Contract\s*,\s*#(\d+)\s*\)/i;

export function parseContractErrorCode(raw: string): number | null {
  const match = ERROR_RE.exec(raw);
  if (!match || match[1] === undefined) {
    return null;
  }
  return Number.parseInt(match[1], 10);
}

export function decodeContractError(
  contract: CairnContract,
  raw: string,
): DecodedContractError {
  const code = parseContractErrorCode(raw);
  if (code === null) {
    return {
      contract,
      code: -1,
      name: "UnrecognizedHostError",
      message: `No Soroban contract error code found in: ${raw}`,
      raw,
    };
  }
  const entry = TABLES[contract][code];
  if (!entry) {
    return {
      contract,
      code,
      name: "UnknownContractError",
      message: `${contract} returned unmapped code #${code}.`,
      raw,
    };
  }
  return { contract, code, name: entry.name, message: entry.message, raw };
}

export function explainError(contract: CairnContract, code: number): string {
  const entry = TABLES[contract][code];
  if (!entry) {
    return `${contract} #${code}: unknown`;
  }
  return `${contract} #${code} ${entry.name}: ${entry.message}`;
}

export function errorTable(contract: CairnContract): Readonly<Record<number, { name: string; message: string }>> {
  return TABLES[contract];
}
