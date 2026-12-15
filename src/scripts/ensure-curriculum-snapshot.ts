import { existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

/** Extracts the compressed repository-owned curriculum snapshot when the
 * extracted working tree is absent (for example after a clean checkout). The
 * archive is the distributable source of truth; `curriculum/pinned/phases` is
 * only a local extraction cache and is not committed. */
export function ensureCurriculumSnapshot(rootDir = process.cwd()): string {
  const pinnedDir = path.join(rootDir, "curriculum", "pinned");
  const phasesDir = path.join(pinnedDir, "phases");
  if (existsSync(phasesDir)) {
    const entries = readdirSync(phasesDir, { withFileTypes: true });
    if (entries.some((entry) => entry.isDirectory())) return pinnedDir;
  }

  const archive = path.join(rootDir, "curriculum", "pinned-snapshot.tar.xz");
  if (!existsSync(archive)) {
    throw new Error(`Pinned curriculum archive not found at ${archive}`);
  }
  mkdirSync(pinnedDir, { recursive: true });
  // Use a relative archive path with the extraction directory as cwd. Passing
  // a Windows absolute path such as D:\... directly to bsdtar can be parsed as
  // a remote file because of the drive-letter colon.
  const result = spawnSync("tar", ["-xf", "../pinned-snapshot.tar.xz"], {
    cwd: pinnedDir,
    stdio: "pipe",
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`Unable to extract pinned curriculum snapshot: ${result.stderr || result.stdout}`);
  }
  if (!existsSync(phasesDir)) {
    throw new Error("Pinned curriculum extraction completed without a phases directory");
  }
  return pinnedDir;
}
