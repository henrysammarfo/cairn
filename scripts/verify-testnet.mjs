#!/usr/bin/env node
/**
 * Day 2 Testnet verification skeleton.
 * Day 1 fails closed: there is no live deployment, so this script must not report green.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const manifestPath = join(process.cwd(), "deployments/testnet.manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

console.log("Cairn Testnet verifier (Day 2 skeleton)");
console.log(`network=${manifest.network} rpc=${manifest.rpcUrl}`);

if (manifest.network !== "testnet") {
  console.error("FAIL: manifest is not pinned to Testnet.");
  process.exit(1);
}

if (!manifest.deployed) {
  console.error("FAIL: Testnet manifest is undeployed. Day 2 must populate real contract IDs and tx hashes.");
  console.error("This is intentional. A missing deployment is not a pass.");
  process.exit(1);
}

const missing = [];
for (const [name, slot] of Object.entries(manifest.contracts)) {
  if (!slot.id || !slot.wasmHash || !slot.deployTx) {
    missing.push(name);
  }
}
for (const attack of manifest.attacks) {
  if (!attack.tx || attack.blocked !== true) {
    missing.push(`attack-${attack.id}`);
  }
}

if (missing.length > 0) {
  console.error(`FAIL: incomplete live evidence: ${missing.join(", ")}`);
  process.exit(1);
}

console.log("Manifest fields are populated. Day 2 will add RPC TTL, executable-hash, and simulateTransaction checks.");
console.log("This skeleton still exits 1 until those live reads are implemented.");
process.exit(1);
