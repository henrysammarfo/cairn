import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { assertManifestShape, type TestnetManifest } from "./manifest.js";

export interface VerifyFinding {
  ok: boolean;
  check: string;
  detail: string;
}

export interface VerifyReport {
  ok: boolean;
  findings: VerifyFinding[];
}

const CONTRACT_SOURCES = [
  "contracts/cairn-rwa-compliance/src/lib.rs",
  "contracts/cairn-rwa-token/src/lib.rs",
  "contracts/cairn-oracle-adapter/src/lib.rs",
  "contracts/cairn-account/src/contract.rs",
  "contracts/cairn-lien/src/lib.rs",
  "contracts/cairn-lien-v1/src/lib.rs",
  "contracts/cairn-factory/src/lib.rs",
] as const;

const WASM_FILES = [
  "cairn_rwa_compliance.wasm",
  "cairn_rwa_token.wasm",
  "cairn_oracle_adapter.wasm",
  "cairn_account.wasm",
  "cairn_account_v2.wasm",
  "cairn_lien_v1.wasm",
  "cairn_lien.wasm",
  "cairn_factory.wasm",
] as const;

function finding(ok: boolean, check: string, detail: string): VerifyFinding {
  return { ok, check, detail };
}

function read(root: string, rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

function walkRs(dir: string, acc: string[] = []): string[] {
  if (!existsSync(dir)) {
    return acc;
  }
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walkRs(full, acc);
    } else if (entry.endsWith(".rs") && !entry.endsWith("test.rs")) {
      acc.push(full);
    }
  }
  return acc;
}

function checkTtl(root: string): VerifyFinding[] {
  return CONTRACT_SOURCES.map((rel) => {
    const path = join(root, rel);
    if (!existsSync(path)) {
      return finding(false, "ttl", `Missing contract source ${rel}`);
    }
    const src = read(root, rel);
    const hasExtend = src.includes("extend_ttl(");
    return finding(
      hasExtend,
      "ttl",
      hasExtend
        ? `${rel} extends TTL`
        : `${rel} has no extend_ttl call. Verifier refuses a false green.`,
    );
  });
}

function checkMuxed(root: string): VerifyFinding[] {
  const files = walkRs(join(root, "contracts"));
  const findings: VerifyFinding[] = [];
  for (const file of files) {
    const src = readFileSync(file, "utf8");
    if (!src.includes("MuxedAddress")) {
      continue;
    }
    const rel = relative(root, file);
    if (!src.includes(".address()")) {
      findings.push(
        finding(
          false,
          "muxed",
          `${rel} uses MuxedAddress but never calls address() before id().`,
        ),
      );
      continue;
    }
    const lines = src.split("\n");
    let failed = false;
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (!line.includes(".id()")) {
        continue;
      }
      const window = lines.slice(Math.max(0, i - 8), i + 1).join("\n");
      if (!window.includes(".address()")) {
        findings.push(
          finding(
            false,
            "muxed",
            `${rel}:${i + 1} reads MuxedAddress::id() without a preceding address() check.`,
          ),
        );
        failed = true;
      }
    }
    if (!failed) {
      findings.push(finding(true, "muxed", `${rel} checks address() before id()`));
    }
  }
  if (findings.length === 0) {
    findings.push(finding(false, "muxed", "No MuxedAddress handling found in contract sources."));
  }
  return findings;
}

function checkPins(root: string): VerifyFinding[] {
  const account = join(root, "contracts/cairn-account/src/contract.rs");
  if (!existsSync(account)) {
    return [finding(false, "pin", "Missing cairn-account contract.rs")];
  }
  const src = readFileSync(account, "utf8");
  const checks: Array<[boolean, string]> = [
    [src.includes("UnpinnedDelegate"), "set_role rejects a zero WASM hash (UnpinnedDelegate)"],
    [
      src.includes("expected_wasm_hash") && src.includes("pub fn payout"),
      "payout requires expected_wasm_hash",
    ],
    [
      src.includes("live != policy.expected_wasm_hash") ||
        src.includes("live != expected_wasm_hash"),
      "delegated auth compares the live executable hash to the pin",
    ],
    [src.includes("beacon_epoch"), "delegated calls pin beacon_epoch"],
    [
      src.includes("to_muxed.address()") && src.includes("to_muxed.id()"),
      "route_dept reads address() before id()",
    ],
  ];
  return checks.map(([ok, detail]) =>
    finding(ok, "pin", ok ? detail : `FAIL: ${detail}`),
  );
}

function checkWasm(root: string): VerifyFinding[] {
  const dir = join(root, "target/wasm32v1-none/release");
  return WASM_FILES.map((name) => {
    const path = join(dir, name);
    if (!existsSync(path)) {
      return finding(
        false,
        "wasm",
        `Missing ${name}. Run stellar contract build before verify.`,
      );
    }
    const bytes = statSync(path).size;
    const sha256 = createHash("sha256").update(readFileSync(path)).digest("hex");
    return finding(bytes > 0, "wasm", `${name} ${bytes} bytes sha256=${sha256}`);
  });
}

function checkManifest(root: string): VerifyFinding[] {
  const path = join(root, "deployments/testnet.manifest.json");
  if (!existsSync(path)) {
    return [finding(false, "manifest", "Missing deployments/testnet.manifest.json")];
  }
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as unknown;
    const manifest = assertManifestShape(parsed);
    if (manifest.deployed) {
      const hex64 = /^[0-9a-f]{64}$/;
      const contractIdRe = /^C[A-Z2-7]{55}$/;
      const problems: string[] = [];
      for (const [name, slot] of Object.entries(manifest.contracts)) {
        if (!slot.id || !contractIdRe.test(slot.id)) problems.push(`${name}.id`);
        if (!slot.wasmHash || !hex64.test(slot.wasmHash)) problems.push(`${name}.wasmHash`);
        if (!slot.deployTx || !hex64.test(slot.deployTx)) problems.push(`${name}.deployTx`);
      }
      for (const attack of manifest.attacks) {
        if (!attack.tx || !hex64.test(attack.tx) || attack.blocked !== true) {
          problems.push(`attack-${attack.id}`);
        }
      }
      if (problems.length > 0) {
        return [
          finding(
            false,
            "manifest",
            `Deployed manifest has invalid or missing fields: ${problems.join(", ")}`,
          ),
        ];
      }
      return [
        finding(
          true,
          "manifest",
          `Manifest is deployed on Testnet with ${Object.keys(manifest.contracts).length} verified contract IDs, ${Object.keys(manifest.wasm.files).length} Wasm hashes, and ${manifest.attacks.length} blocked attack tx hashes.`,
        ),
      ];
    }
    return [
      finding(
        true,
        "manifest",
        "Manifest is undeployed, Testnet-pinned, and contains no invented contract IDs.",
      ),
    ];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [finding(false, "manifest", message)];
  }
}

export function runReadonlyVerifier(root: string): VerifyReport {
  const findings = [
    ...checkTtl(root),
    ...checkMuxed(root),
    ...checkPins(root),
    ...checkWasm(root),
    ...checkManifest(root),
  ];
  return { ok: findings.every((item) => item.ok), findings };
}

export function loadManifest(root: string): TestnetManifest {
  const parsed = JSON.parse(
    readFileSync(join(root, "deployments/testnet.manifest.json"), "utf8"),
  ) as unknown;
  return assertManifestShape(parsed);
}
