export function resolveNpmInvocation({
  platform = process.platform,
  nodePath = process.execPath,
  npmExecPath = process.env.npm_execpath,
  comSpec = process.env.ComSpec,
} = {}) {
  // Spawning npm.cmd directly fails with EINVAL on Windows.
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
