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

async function signSubmitAndRecord(
  walletAddress: string,
  operation: ReturnType<Contract["call"]>,
  kind: string,
  summary: string,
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

  const prepared = await server.prepareTransaction(rawTx);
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
 * Permissionless on-chain deployment: creates a new live Cairn Vault on Stellar Testnet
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
      nativeToScVal(1, { type: "u32" }),
    ],
  });

  return signSubmitAndRecord(
    walletAddress,
    op,
    "deploy_vault",
    `Created live Cairn Vault for ${walletAddress.slice(0, 6)}…${walletAddress.slice(-4)}`,
    (created) =>
      typeof created === "string" && /^C[A-Z2-7]{55}$/.test(created)
        ? `Created live Cairn Vault ${created}`
        : null
  );
}

/**
 * Resets access on a user's deployed Cairn Vault so all prior helper approvals stop working immediately.
 */
export async function bumpVaultEpochOnTestnet(
  walletAddress: string,
  vaultContractId: string
): Promise<SubmittedTxResult> {
  const contract = new Contract(vaultContractId);
  return signSubmitAndRecord(
    walletAddress,
    contract.call("bump_epoch"),
    "bump_epoch",
    `Reset helper access on vault ${vaultContractId.slice(0, 6)}…${vaultContractId.slice(-4)}`
  );
}

/**
 * Pauses or resumes a user's deployed Cairn Vault live on-chain.
 */
export async function toggleVaultFreezeOnTestnet(
  walletAddress: string,
  vaultContractId: string,
  freeze: boolean
): Promise<SubmittedTxResult> {
  const contract = new Contract(vaultContractId);
  return signSubmitAndRecord(
    walletAddress,
    contract.call(freeze ? "freeze" : "unfreeze"),
    freeze ? "freeze_vault" : "unfreeze_vault",
    `${freeze ? "Paused" : "Resumed"} vault ${vaultContractId.slice(0, 6)}…${vaultContractId.slice(-4)}`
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
 * Newer records carry the vault address in the saved summary; older records are
 * resolved from the live transaction result while Testnet still keeps it.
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
