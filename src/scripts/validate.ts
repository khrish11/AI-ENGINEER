import { spawnSync } from "node:child_process";

const commands = [
  ["typecheck", []],
  ["lint", []],
  ["resources:validate", []],
  ["roadmap:validate", []],
  ["projects:validate", []],
  ["assessments:validate", []],
  ["mcp:validate", []],
  ["test", ["--", "--run"]],
] as const;

for (const [script, args] of commands) {
  const npmExecPath = process.env.npm_execpath;
  const useNpmCli = typeof npmExecPath === "string" && /npm-cli\.js$/.test(npmExecPath);
  const result = !useNpmCli && process.platform === "win32"
    ? spawnSync(["npm.cmd", "run", script, ...args].join(" "), { stdio: "inherit", shell: true })
    : spawnSync(
        useNpmCli ? process.execPath : "npm",
        useNpmCli ? [npmExecPath, "run", script, ...args] : ["run", script, ...args],
        { stdio: "inherit" }
      );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
