// server/paths.js — where a server's files are (S10). For whatever has to find them
// without being the server: the way back to a copy, the check before a start, a deploy.

import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;

// Beside the ledger and named after it, so whoever has a ledger of his own has a world of his own.
export function serverPaths(env, root = ROOT) {
  const ledger = env.LEDGER_PATH || join(root, "reports", "ledger.json"), stem = ledger.replace(/\.json$/, "");
  const worldId = env.WORLD ?? "sample", world = env.SAVE_PATH || `${stem}.world-${encodeURIComponent(worldId)}.json`;
  return { ledger, worldId, world, previous: `${world}.prev`, seasons: `${world.replace(/\.json$/, "")}.seasons.jsonl`,
    key: env.CODE_KEY_PATH || `${ledger}.key`, copies: env.COPIES_PATH || `${stem}.copies`, replaced: `${stem}.replaced` };
}
