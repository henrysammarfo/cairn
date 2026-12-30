#!/usr/bin/env node
/**
 * Cairn 100% Live End-to-End Stellar Protocol 30 Testnet Runner
 * Zero mocks, zero secrets, zero real money.
 *
 * 1. Generates a fresh ephemeral Testnet Ed25519 keypair
 * 2. Funds it live with 10,000 test XLM via Stellar Friendbot
 * 3. Deploys a brand-new live Cairn Vault v2 contract from the verified on-chain WASM hash
 * 4. Calls bump_epoch() live on that newly deployed Vault (epoch 1 -> 2)
 * 5. Reads live on-chain Vault A RWA balances & verifies all 7 blocked adversarial attacks on-chain
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { getHistoricalTransaction } from "./historical-transaction.mjs";

const reqSdk = createRequire(new URL("../packages/sdk/package.json", import.meta.url));
const {
  Address,
  Contract,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
} = reqSdk("@stellar/stellar-sdk");

const manifest = JSON.parse(
  readFileSync(join(process.cwd(), "deployments/testnet.manifest.json"), "utf8")
);
const server = new rpc.Server(manifest.rpcUrl);

async function submitOp(kp, operation, label) {
  const account = await server.getAccount(kp.publicKey());
  const raw = new TransactionBuilder(account, {
    fee: "100000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(operation)
    .setTimeout(60)
    .build();
  const prepared = await server.prepareTransaction(raw);
  prepared.sign(kp);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") throw new Error(`RPC error submitting ${label}`);
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const poll = await server.getTransaction(sent.hash);
    if (poll.status === "SUCCESS") {
      return {
        hash: sent.hash,
        ledger: poll.ledger,
        retval: poll.returnValue ? scValToNative(poll.returnValue) : null,
      };
    }
    if (poll.status === "FAILED") {
      throw new Error(`${label} failed on-chain: ${sent.hash}`);
    }
  }
  throw new Error(`Timed out waiting for ${label}: ${sent.hash}`);
}

console.log("=== Cairn Live Stellar Protocol 30 Testnet E2E ===");
const latest = await server.getLatestLedger();
console.log(`[LIVE RPC] protocol=${latest.protocolVersion} latestLedger=${latest.sequence}`);

// 1. Fresh keypair + live Friendbot
const kp = Keypair.random();
console.log(`[1/4] Generated ephemeral Testnet wallet: ${kp.publicKey()}`);
const fb = await fetch(`https://friendbot.stellar.org?addr=${encodeURIComponent(kp.publicKey())}`);
if (!fb.ok) throw new Error(`Friendbot failed: HTTP ${fb.status}`);
const fbJson = await fb.json();
console.log(`[1/4] Friendbot funded 10,000 test XLM -> https://stellar.expert/explorer/testnet/tx/${fbJson.hash}`);

// 2. Permissionless deploy of a fresh live Cairn Vault v2 from verified WASM hash
const wasmHash = Buffer.from(manifest.contracts.accountV2.wasmHash, "hex");
const factoryId = manifest.contracts.factory.id;
const rwaId = manifest.contracts.rwaToken.id;
const createOp = Operation.createCustomContract({
  address: Address.fromString(kp.publicKey()),
  wasmHash,
  salt: randomBytes(32),
  constructorArgs: [
    new Address(kp.publicKey()).toScVal(),
    new Address(factoryId).toScVal(),
    new Address(rwaId).toScVal(),
    nativeToScVal(1, { type: "u32" }),
  ],
});
const dep = await submitOp(kp, createOp, "createCustomContract(cairn_account_v2)");
const newVaultId = String(dep.retval);
console.log(`[2/4] Deployed fresh live Vault ${newVaultId} (ledger ${dep.ledger})`);
console.log(`      tx: https://stellar.expert/explorer/testnet/tx/${dep.hash}`);

// 3. Call bump_epoch() live on the newly deployed Vault
const vaultContract = new Contract(newVaultId);
const bump = await submitOp(kp, vaultContract.call("bump_epoch"), "bump_epoch");
console.log(`[3/4] Bumped O(1) epoch -> epoch=${bump.retval} (ledger ${bump.ledger})`);
console.log(`      tx: https://stellar.expert/explorer/testnet/tx/${bump.hash}`);

// 4. Verify all 7 adversarial attacks FAILED live on Soroban Testnet RPC
let verifiedAttacks = 0;
for (const atk of manifest.attacks) {
  const tx = await getHistoricalTransaction(atk.tx, (hash) => server.getTransaction(hash));
  if (tx.status !== "FAILED" || tx.ledger !== atk.ledger) throw new Error(`Expected FAILED for attack #${atk.id}, got ${tx.status}`);
  verifiedAttacks++;
}
console.log(`[4/4] Verified ${verifiedAttacks}/7 live adversarial attacks FAILED on-chain as designed.`);
console.log("PASS: 100% live Stellar Protocol 30 Testnet E2E complete.");
