// server/version.js — which commit this server runs (S11). The repository is public, so
// its name gives nothing away.

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

// A deploy copies the runtime files and no .git, so it says it: COMMIT. A checkout asks
// git, and "-dirty" marks code that is in no commit.
export function commitName(env, root) {
  if (env.COMMIT) {
    if (!/^[0-9a-f]{7,40}(-dirty)?$/.test(env.COMMIT)) throw new Error(`COMMIT must be the hash of a commit, not "${env.COMMIT}"`);
    return env.COMMIT;
  }
  if (!existsSync(join(root, ".git"))) return null;
  try {
    return execFileSync("git", ["describe", "--always", "--dirty", "--abbrev=12", "--exclude=*"],
      { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).trim();
  } catch { return null; }
}
