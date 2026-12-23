#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const cli = join(process.cwd(), "packages/sdk/dist/cli.js");
if (!existsSync(cli)) {
  const build = spawnSync("pnpm", ["--filter", "@cairn/sdk", "build"], {
    stdio: "inherit",
  });
  if (build.status !== 0) {
    process.exit(build.status ?? 1);
  }
}

const run = spawnSync(process.execPath, [cli, process.cwd()], { stdio: "inherit" });
process.exit(run.status ?? 1);
