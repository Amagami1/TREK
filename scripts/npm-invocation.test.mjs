import assert from "node:assert/strict";
import test from "node:test";

import { resolveNpmInvocation } from "./npm-invocation.mjs";

test("uses npm's JavaScript entrypoint when npm provides one", () => {
  assert.deepEqual(resolveNpmInvocation({
    platform: "win32",
    nodePath: "C:\\Program Files\\nodejs\\node.exe",
    npmExecPath: "C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js",
  }), {
    command: "C:\\Program Files\\nodejs\\node.exe",
    args: ["C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js", "run", "dev"],
  });
});

test("uses cmd.exe for the Windows fallback", () => {
  assert.deepEqual(resolveNpmInvocation({
    platform: "win32",
    nodePath: "node.exe",
    npmExecPath: undefined,
    comSpec: "C:\\Windows\\System32\\cmd.exe",
  }), {
    command: "C:\\Windows\\System32\\cmd.exe",
    args: ["/d", "/s", "/c", "npm.cmd run dev"],
  });
});

test("keeps the direct npm invocation on Unix", () => {
  assert.deepEqual(resolveNpmInvocation({
    platform: "linux",
    nodePath: "/usr/bin/node",
    npmExecPath: undefined,
  }), {
    command: "npm",
    args: ["run", "dev"],
  });
});
