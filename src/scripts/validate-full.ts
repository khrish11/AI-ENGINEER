import { spawnSync } from "node:child_process";

const commands = ["validate", "build", "test:e2e"];
for (const script of commands) {
  const npmExecPath = process.env.npm_execpath;
  const useNpmCli = typeof npmExecPath === "string" && /npm-cli\.js$/.test(npmExecPath);
  const env = { ...process.env, CI: "1" };
  const result = !useNpmCli && process.platform === "win32"
    ? spawnSync(["npm.cmd", "run", script].join(" "), { stdio: "inherit", env, shell: true })
    : spawnSync(
        useNpmCli ? process.execPath : "npm",
        useNpmCli ? [npmExecPath, "run", script] : ["run", script],
        { stdio: "inherit", env }
      );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
