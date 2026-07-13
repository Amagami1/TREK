/**
 * Resolve an npm child-process invocation without directly spawning npm.cmd.
 * Windows command scripts require a command interpreter and can otherwise fail
 * with EINVAL. npm exposes its JavaScript CLI path to lifecycle scripts, which
 * lets us invoke it with the current Node executable on every platform.
 */
export function resolveNpmInvocation({
  platform = process.platform,
  nodePath = process.execPath,
  npmExecPath = process.env.npm_execpath,
  comSpec = process.env.ComSpec,
} = {}) {
  if (npmExecPath && /\.[cm]?js$/i.test(npmExecPath)) {
    return { command: nodePath, args: [npmExecPath, "run", "dev"] };
  }

  if (platform === "win32") {
    return {
      command: comSpec || "cmd.exe",
      args: ["/d", "/s", "/c", "npm.cmd run dev"],
    };
  }

  return { command: "npm", args: ["run", "dev"] };
}
