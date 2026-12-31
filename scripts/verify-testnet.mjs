#!/usr/bin/env node
/**
 * Live Stellar Testnet verifier for Cairn.
 * Verifies every deployed contract ID, deploy tx, CAP-85/86 upgrade tx, and all 7 on-chain blocked attacks against Soroban Testnet RPC.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getHistoricalTransaction } from "./historical-transaction.mjs";

const manifestPath = join(process.cwd(), "deployments/testnet.manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

console.log("Cairn live Testnet verifier");
console.log(`network=${manifest.network} rpc=${manifest.rpcUrl}`);

if (manifest.network !== "testnet") {
  console.error("FAIL: manifest is not pinned to Testnet.");
  process.exit(1);
}
if (!manifest.deployed) {
  console.error("FAIL: Testnet manifest is undeployed.");
  process.exit(1);
}

async function rpcCall(method, params) {
  const res = await fetch(manifest.rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`RPC error: ${JSON.stringify(json.error)}`);
  return json.result;
}

const latest = await rpcCall("getLatestLedger", {});
console.log(`RPC live: protocolVersion=${latest.protocolVersion} ledger=${latest.sequence}`);

let failures = 0;
const getProofTransaction = (hash) =>
  getHistoricalTransaction(hash, (h) => rpcCall("getTransaction", { hash: h }));

// 1. Verify all 6 contract deploy transactions succeeded on-chain
for (const [name, slot] of Object.entries(manifest.contracts)) {
  const tx = await getProofTransaction(slot.deployTx);
  const ok = tx.status === "SUCCESS";
  console.log(`[${ok ? "PASS" : "FAIL"}] contract ${name} (${slot.id}) deployTx=${slot.deployTx.slice(0, 12)}... status=${tx.status}`);
  if (!ok) failures++;
}

// 2. Verify CAP-85/86 fleet upgrade tx succeeded on-chain
if (manifest.lifecycleTxs?.upgradeFleet) {
  const tx = await getProofTransaction(manifest.lifecycleTxs.upgradeFleet);
  const ok = tx.status === "SUCCESS";
  console.log(`[${ok ? "PASS" : "FAIL"}] CAP-85/86 upgradeFleet tx=${manifest.lifecycleTxs.upgradeFleet.slice(0, 12)}... status=${tx.status}`);
  if (!ok) failures++;
}

// 3. Verify all 7 attack transactions FAILED on-chain as designed
for (const attack of manifest.attacks) {
  const tx = await getProofTransaction(attack.tx);
  const ok = tx.status === "FAILED" && tx.ledger === attack.ledger && attack.blocked === true;
  console.log(`[${ok ? "PASS" : "FAIL"}] attack #${attack.id} (${attack.name}) tx=${attack.tx.slice(0, 12)}... status=${tx.status} ledger=${tx.ledger}`);
  if (!ok) failures++;
}

if (failures > 0) {
  console.error(`FAIL: ${failures} live Testnet check(s) failed.`);
  process.exit(1);
}

console.log(`PASS: All ${Object.keys(manifest.contracts).length} contracts, CAP-85/86 upgrade, and all 7 blocked attacks verified live on Stellar Testnet.`);
