import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { resolveNpmInvocation } from "./npm-invocation.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "..");
const reset = process.argv.slice(2).includes("--reset");
const configuredDbFile = process.env.TREK_DEMO_DB_FILE;
const dbFile = configuredDbFile
  ? path.resolve(repoRoot, configuredDbFile)
  : path.join(repoRoot, "server", "data", "dev-demo.db");

mkdirSync(path.dirname(dbFile), { recursive: true });

if (reset) {
  for (const suffix of ["", "-shm", "-wal"]) {
    rmSync(`${dbFile}${suffix}`, { force: true });
  }
  console.log(`[demo] Reset isolated database: ${dbFile}`);
}

const childEnv = {
  ...process.env,
  DEMO_MODE: "true",
  TREK_DB_FILE: dbFile,
  TREK_REGION: process.env.TREK_DEMO_REGION || "cn",
  DEFAULT_LANGUAGE: process.env.TREK_DEMO_LANGUAGE || "zh",
  TZ: process.env.TREK_DEMO_TZ || "Asia/Shanghai",
  COOKIE_SECURE: process.env.COOKIE_SECURE || "false",
};

console.log("[demo] Starting TREK with an isolated demo database.");
console.log(`[demo] Database: ${dbFile}`);
console.log(
  `[demo] Region: ${childEnv.TREK_REGION}; language: ${childEnv.DEFAULT_LANGUAGE}; timezone: ${childEnv.TZ}`,
);

const npmInvocation = resolveNpmInvocation();
const child = spawn(npmInvocation.command, npmInvocation.args, {
  cwd: repoRoot,
  env: childEnv,
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (!child.killed) child.kill(signal);
  });
}

child.on("error", (error) => {
  console.error(`[demo] Failed to start TREK: ${error.message}`);
  process.exitCode = 1;
});

child.on("exit", (code, signal) => {
  if (signal) {
    console.log(`[demo] TREK stopped by ${signal}.`);
    return;
  }
  process.exitCode = code ?? 1;
});
