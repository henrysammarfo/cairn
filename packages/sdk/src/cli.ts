#!/usr/bin/env node
import { resolve } from "node:path";
import { runReadonlyVerifier } from "./verify.js";

const root = resolve(process.argv[2] ?? process.cwd());
const report = runReadonlyVerifier(root);

for (const item of report.findings) {
  const mark = item.ok ? "PASS" : "FAIL";
  console.log(`${mark}  [${item.check}] ${item.detail}`);
}

if (!report.ok) {
  console.error("Cairn read-only verifier failed. Missing TTL, muxed address(), or WASM pin is a hard fail.");
  process.exit(1);
}

console.log("Cairn read-only verifier passed with zero false greens.");
