import {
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
  summary: string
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
    await api.saveTx({ txHash, kind, summary });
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
    `Created live Cairn Vault for ${walletAddress.slice(0, 6)}…${walletAddress.slice(-4)}`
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
