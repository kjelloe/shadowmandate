// tools/port.mjs — a gate must talk to the server it started. On a port that is taken
// its own server stops, and the page used to come from the other one, unnoticed.

import { createServer } from "node:net";

const free = (port) => new Promise((done) => {
  const probe = createServer();
  probe.once("error", () => done(false));
  probe.listen(port, () => probe.close(() => done(true)));
});

export async function portTaken(port, variable, waitMs = 2000) {
  if (await free(port)) return null;
  let who = "something that is not this game";
  try {
    const { ruleset, commit } = await (await fetch(`http://127.0.0.1:${port}/version`, { signal: AbortSignal.timeout(waitMs) })).json();
    if (ruleset) who = `another Shadow Mandate server (${ruleset}, commit ${commit ?? "unknown"})`;
  } catch { /* it does not answer */ }
  return `port ${port} is taken by ${who}. Stop it, or choose another port: ${variable}=${port + 100}`;
}

// `many`: that many in a row, one for each server of the gate.
export async function claimPort(port, variable, many = 1) {
  for (let i = 0; i < many; i++) {
    const taken = await portTaken(port + i, variable);
    if (!taken) continue;
    console.error(taken);
    process.exit(1);
  }
}
