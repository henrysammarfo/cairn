import {
  Account,
  Address,
  Contract,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import {
  buildAllowRecipientOp,
  buildBumpEpochOp,
  buildFreezeVaultOp,
  buildLiquidateLoanOp,
  buildPayoutOp,
  buildPinVaultOp,
  buildPledgeLoanOp,
  buildRegisterDeptOp,
  buildRepayLoanOp,
  buildRevokeRoleOp,
  buildRouteDeptOp,
  buildSetRoleOp,
  buildUpgradeFleetOp,
  buildUpgradeVaultOp,
  plainContractError,
  type CairnContract,
  type PayoutOpParams,
  type PledgeLoanOpParams,
  type RouteDeptOpParams,
  type SetRoleOpParams,
} from "@cairn/sdk";
import { TESTNET_MANIFEST } from "../data/testnet";
import { api } from "./api";
import { signTransactionWithActiveWallet } from "./wallet";

const server = new rpc.Server(TESTNET_MANIFEST.rpcUrl || "https://soroban-testnet.stellar.org");

export interface SubmittedTxResult {
  txHash: string;
  status: string;
  returnValue?: unknown;
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function shortAddr(a: string): string {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

async function signSubmitAndRecord(
  walletAddress: string,
  operation: ReturnType<Contract["call"]>,
  kind: string,
  summary: string,
  contractType: CairnContract = "cairn-account",
  summaryFromResult?: (returnValue: unknown) => string | null
): Promise<SubmittedTxResult> {
  const account = await server.getAccount(walletAddress);
  const rawTx = new TransactionBuilder(account, {
    fee: "100000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(operation)
    .setTimeout(60)
    .build();

  // Real on-chain simulation preflight before asking the wallet to sign
  const sim = await server.simulateTransaction(rawTx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(
      plainContractError(
        contractType,
        sim.error || "",
        "Stellar Testnet rejected this transaction during preflight check."
      )
    );
  }

  const prepared = rpc.assembleTransaction(rawTx, sim).build();
  const signedXdr = await signTransactionWithActiveWallet(prepared.toXDR(), walletAddress);

  const parsedSigned = TransactionBuilder.fromXDR(signedXdr, Networks.TESTNET);
  const sendRes = await server.sendTransaction(parsedSigned);
  if (sendRes.status === "ERROR") {
    throw new Error("Stellar Testnet rejected the transaction submission.");
  }

  const txHash = sendRes.hash;
  let finalStatus: string = sendRes.status;
  let returnValue: unknown = undefined;

  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const poll = await server.getTransaction(txHash);
    finalStatus = poll.status;
    if (poll.status === "SUCCESS") {
      if (poll.returnValue) {
        try {
          returnValue = scValToNative(poll.returnValue);
        } catch {}
      }
      break;
    }
    if (poll.status === "FAILED") {
      throw new Error(`Transaction failed on-chain (${txHash.slice(0, 10)}…)`);
    }
  }

  try {
    const enriched = summaryFromResult ? summaryFromResult(returnValue) : null;
    await api.saveTx({ txHash, kind, summary: enriched ?? summary });
  } catch {}

  return { txHash, status: finalStatus, returnValue };
}

/**
 * Deploys a brand-new live Cairn Account v2 contract directly on Stellar Testnet,
 * owned by the connected wallet.
 */
export async function deployPersonalVaultOnTestnet(walletAddress: string): Promise<SubmittedTxResult> {
  const wasmHashHex = TESTNET_MANIFEST.contracts.accountV2?.wasmHash!;
  const factoryId = TESTNET_MANIFEST.contracts.factory?.id!;
  const rwaId = TESTNET_MANIFEST.contracts.rwaToken?.id!;
  const salt = new Uint8Array(32);
  crypto.getRandomValues(salt);

  const op = Operation.createCustomContract({
    address: Address.fromString(walletAddress),
    wasmHash: hexToBytes(wasmHashHex) as any,
    salt: salt as any,
    constructorArgs: [
      new Address(walletAddress).toScVal(),
      new Address(factoryId).toScVal(),
      new Address(rwaId).toScVal(),
      nativeToScVal(2, { type: "u32" }),
    ],
  });

  return signSubmitAndRecord(
    walletAddress,
    op,
    "deploy_vault",
    `Created live Cairn Vault for ${shortAddr(walletAddress)}`,
    "cairn-account",
    (created) =>
      typeof created === "string" && /^C[A-Z2-7]{55}$/.test(created)
        ? `Created live Cairn Vault ${created}`
        : null
  );
}

export async function bumpVaultEpochOnTestnet(
  walletAddress: string,
  vaultContractId: string
): Promise<SubmittedTxResult> {
  return signSubmitAndRecord(
    walletAddress,
    buildBumpEpochOp(vaultContractId),
    "bump_epoch",
    `Reset helper access on vault ${shortAddr(vaultContractId)}`,
    "cairn-account"
  );
}

export async function toggleVaultFreezeOnTestnet(
  walletAddress: string,
  vaultContractId: string,
  freeze: boolean
): Promise<SubmittedTxResult> {
  return signSubmitAndRecord(
    walletAddress,
    buildFreezeVaultOp(vaultContractId, freeze),
    freeze ? "freeze_vault" : "unfreeze_vault",
    `${freeze ? "Paused" : "Resumed"} vault ${shortAddr(vaultContractId)}`,
    "cairn-account"
  );
}

export async function setVaultRoleOnTestnet(
  walletAddress: string,
  params: SetRoleOpParams
): Promise<SubmittedTxResult> {
  return signSubmitAndRecord(
    walletAddress,
    buildSetRoleOp(params),
    "set_role",
    `Added spending limit for ${shortAddr(params.delegate)} on vault ${shortAddr(params.vaultId)}`,
    "cairn-account"
  );
}

export async function revokeVaultRoleOnTestnet(
  walletAddress: string,
  vaultId: string,
  delegate: string
): Promise<SubmittedTxResult> {
  return signSubmitAndRecord(
    walletAddress,
    buildRevokeRoleOp(vaultId, delegate),
    "revoke_role",
    `Removed spending limit for ${shortAddr(delegate)} on vault ${shortAddr(vaultId)}`,
    "cairn-account"
  );
}

export async function allowVaultRecipientOnTestnet(
  walletAddress: string,
  vaultId: string,
  recipient: string,
  allowed: boolean
): Promise<SubmittedTxResult> {
  return signSubmitAndRecord(
    walletAddress,
    buildAllowRecipientOp(vaultId, recipient, allowed),
    allowed ? "allow_recipient" : "block_recipient",
    `${allowed ? "Allowed" : "Blocked"} recipient ${shortAddr(recipient)} on vault ${shortAddr(vaultId)}`,
    "cairn-account"
  );
}

export async function registerVaultDeptOnTestnet(
  walletAddress: string,
  vaultId: string,
  deptId: bigint,
  label: string
): Promise<SubmittedTxResult> {
  return signSubmitAndRecord(
    walletAddress,
    buildRegisterDeptOp(vaultId, deptId, label),
    "register_dept",
    `Added department #${deptId.toString()} (${label.trim()}) on vault ${shortAddr(vaultId)}`,
    "cairn-account"
  );
}

export async function sendVaultPayoutOnTestnet(
  walletAddress: string,
  params: PayoutOpParams,
  displayAmount: string
): Promise<SubmittedTxResult> {
  return signSubmitAndRecord(
    walletAddress,
    buildPayoutOp(params),
    "payout",
    `Sent ${displayAmount} RWA payout to ${shortAddr(params.to)} from vault ${shortAddr(params.vaultId)}`,
    "cairn-account"
  );
}

export async function routeVaultDeptOnTestnet(
  walletAddress: string,
  params: RouteDeptOpParams,
  displayAmount: string
): Promise<SubmittedTxResult> {
  return signSubmitAndRecord(
    walletAddress,
    buildRouteDeptOp(params),
    "route_dept",
    `Routed ${displayAmount} RWA to department #${params.deptId.toString()} on vault ${shortAddr(params.vaultId)}`,
    "cairn-rwa-token"
  );
}

export async function upgradeVaultOnTestnet(
  walletAddress: string,
  vaultId: string,
  newWasmHash: string
): Promise<SubmittedTxResult> {
  return signSubmitAndRecord(
    walletAddress,
    buildUpgradeVaultOp(vaultId, newWasmHash),
    "upgrade_vault",
    `Upgraded vault ${shortAddr(vaultId)} to version ${newWasmHash.slice(0, 8)}…`,
    "cairn-account"
  );
}

export async function pinVaultOnTestnet(
  walletAddress: string,
  vaultId: string
): Promise<SubmittedTxResult> {
  return signSubmitAndRecord(
    walletAddress,
    buildPinVaultOp(vaultId),
    "pin_vault",
    `Pinned vault ${shortAddr(vaultId)} to its current version`,
    "cairn-account"
  );
}

export async function pledgeLoanOnTestnet(
  walletAddress: string,
  params: Omit<PledgeLoanOpParams, "lienContractId" | "borrower">,
  displayCollateral: string,
  displayBorrow: string
): Promise<SubmittedTxResult> {
  const lienId = TESTNET_MANIFEST.contracts.lien?.id!;
  return signSubmitAndRecord(
    walletAddress,
    buildPledgeLoanOp({ ...params, lienContractId: lienId, borrower: walletAddress }),
    "pledge_loan",
    `Locked ${displayCollateral} RWA to borrow ${displayBorrow} RWA`,
    "cairn-lien",
    (newLoanId) =>
      typeof newLoanId === "bigint" || typeof newLoanId === "number"
        ? `Opened Loan #${newLoanId.toString()} — locked ${displayCollateral} RWA to borrow ${displayBorrow} RWA`
        : null
  );
}

export async function repayLoanOnTestnet(
  walletAddress: string,
  loanId: bigint
): Promise<SubmittedTxResult> {
  const lienId = TESTNET_MANIFEST.contracts.lien?.id!;
  return signSubmitAndRecord(
    walletAddress,
    buildRepayLoanOp(lienId, walletAddress, loanId),
    "repay_loan",
    `Repaid Loan #${loanId.toString()} and unlocked collateral`,
    "cairn-lien"
  );
}

export async function liquidateLoanOnTestnet(
  walletAddress: string,
  loanId: bigint,
  expectedWasmHash?: string | null
): Promise<SubmittedTxResult> {
  const lienId = TESTNET_MANIFEST.contracts.lien?.id!;
  return signSubmitAndRecord(
    walletAddress,
    buildLiquidateLoanOp(lienId, walletAddress, loanId, expectedWasmHash),
    "liquidate_loan",
    `Liquidated underwater Loan #${loanId.toString()}`,
    "cairn-lien"
  );
}

export async function upgradeFleetOnTestnet(
  walletAddress: string,
  accountWasmHash: string,
  lienWasmHash: string
): Promise<SubmittedTxResult> {
  const factoryId = TESTNET_MANIFEST.contracts.factory?.id!;
  return signSubmitAndRecord(
    walletAddress,
    buildUpgradeFleetOp(factoryId, accountWasmHash, lienWasmHash),
    "upgrade_fleet",
    `Upgraded vault fleet to ${accountWasmHash.slice(0, 8)}…`,
    "cairn-factory"
  );
}

// Read-only simulation source (the same null account the live snapshot reader uses).
const READONLY_SOURCE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const CONTRACT_ID_RE = /\bC[A-Z2-7]{55}\b/;

/**
 * Reads the vault owner and live paused state straight from the vault contract.
 */
export async function readVaultOwnershipOnTestnet(
  vaultContractId: string
): Promise<{ owner: string | null; frozen: boolean | null }> {
  try {
    const contract = new Contract(vaultContractId);
    const tx = new TransactionBuilder(new Account(READONLY_SOURCE, "0"), {
      fee: "100",
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(contract.call("config"))
      .setTimeout(30)
      .build();
    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationSuccess(sim) && sim.result?.retval) {
      const cfg = scValToNative(sim.result.retval) as Record<string, unknown> | null;
      const owner = cfg && typeof cfg.root_admin === "string" ? cfg.root_admin : null;
      const frozen = cfg && typeof cfg.frozen === "boolean" ? cfg.frozen : null;
      return { owner, frozen };
    }
  } catch {}
  return { owner: null, frozen: null };
}

/**
 * Finds the vault this wallet created most recently, using the wallet's own saved
 * transaction history (synced across devices) plus live Stellar Testnet reads.
 * A candidate only counts if the vault contract itself names this wallet as owner.
 */
export async function findMyVaultOnTestnet(
  walletAddress: string,
  savedTxs: { tx_hash: string; kind: string; summary: string }[]
): Promise<{ id: string; frozen: boolean | null } | null> {
  const deploys = savedTxs.filter((t) => t.kind === "deploy_vault");
  for (const rec of deploys) {
    let candidate = rec.summary.match(CONTRACT_ID_RE)?.[0] ?? null;
    if (!candidate) {
      try {
        const tx = await server.getTransaction(rec.tx_hash);
        if (tx.status === rpc.Api.GetTransactionStatus.SUCCESS && tx.returnValue) {
          const v = scValToNative(tx.returnValue);
          if (typeof v === "string" && /^C[A-Z2-7]{55}$/.test(v)) candidate = v;
        }
      } catch {
        candidate = null;
      }
    }
    if (!candidate) continue;
    const state = await readVaultOwnershipOnTestnet(candidate);
    if (state.owner && state.owner.toUpperCase() === walletAddress.toUpperCase()) {
      return { id: candidate, frozen: state.frozen };
    }
  }
  return null;
}
