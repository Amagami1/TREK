import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveNpmInvocation } from "./npm-invocation.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const demoRoot = path.join(repoRoot, "server", ".dev-demo");
const apiPort = Number(process.env.TREK_DEMO_API_PORT || 3001);
if (!Number.isInteger(apiPort) || apiPort < 1 || apiPort > 65535) {
  throw new Error(
    "TREK_DEMO_API_PORT must be a port number between 1 and 65535",
  );
}
mkdirSync(demoRoot, { recursive: true });
const demoDir = process.argv.slice(2).includes("--reset")
  ? mkdtempSync(path.join(demoRoot, "fresh-"))
  : path.join(demoRoot, "saved");
const { command, args } = resolveNpmInvocation();

console.log("[demo] Starting TREK with isolated data in", demoDir);
const child = spawn(command, args, {
  cwd: repoRoot,
  env: {
    ...process.env,
    NODE_ENV: "development",
    DEMO_MODE: "true",
    TREK_DEV_DEMO_DIR: demoDir,
    TREK_DB_FILE: path.join(demoDir, "data", "dev-demo.db"),
    TREK_DB_URL: "",
    RESTORE_FROM_BACKUP: "",
    TREK_REGION: process.env.TREK_DEMO_REGION || "cn",
    DEFAULT_LANGUAGE: process.env.TREK_DEMO_LANGUAGE || "zh",
    TZ: process.env.TREK_DEMO_TZ || "Asia/Shanghai",
    COOKIE_SECURE: "false",
    FORCE_HTTPS: "false",
    HOST: "127.0.0.1",
    PORT: String(apiPort),
    TREK_DEV_API: "http://127.0.0.1:" + apiPort,
    ENCRYPTION_KEY: "",
  },
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    child.kill(signal);
  });
}
child.on("error", (error) => {
  console.error("[demo] Could not launch TREK:", error.message);
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal === "SIGINT" ? 130 : 1);
});
