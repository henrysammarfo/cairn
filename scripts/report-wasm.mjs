#!/usr/bin/env node
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const dir = join(process.cwd(), "target/wasm32v1-none/release");
if (!existsSync(dir)) {
  console.error("No wasm32v1-none release artifacts. Run `stellar contract build` first.");
  process.exit(1);
}

const files = readdirSync(dir)
  .filter((name) => name.endsWith(".wasm"))
  .sort();

if (files.length === 0) {
  console.error("No .wasm files found.");
  process.exit(1);
}

console.log("Cairn compiled Wasm sizes");
for (const name of files) {
  const path = join(dir, name);
  const bytes = statSync(path).size;
  const sha256 = createHash("sha256").update(readFileSync(path)).digest("hex");
  console.log(`${name}\t${bytes}\t${sha256}`);
}
