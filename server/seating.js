// server/seating.js — which Firms are an AI's, and what every Firm is called (S11,
// D80/Q106). Drawn from a secret of this server. The seed of the city would do it too,
// but every player is sent that, and the code is public.

import { createHmac, randomBytes } from "node:crypto";

const SHORTEST = 16;

// SEAT_SECRET makes the draw repeatable, for a test server or a gate. Without it every
// start has a new one, and nothing is lost: the draw itself is kept in the ledger.
export function seatSecret(env = {}) {
  const set = env.SEAT_SECRET;
  if (!set) return randomBytes(32).toString("hex");
  if (set.length < SHORTEST) throw new Error(`SEAT_SECRET must have at least ${SHORTEST} characters`);
  return set;
}

// Whole numbers below n, as many as are asked for.
function stream(secret, ...purpose) {
  let count = 0;
  return (n) => {
    for (;;) {
      const v = createHmac("sha256", secret).update(JSON.stringify([...purpose, count++])).digest().readUInt32BE(0);
      if (v < 0x100000000 - (0x100000000 % n)) return v % n;
    }
  };
}

function shuffled(list, below) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = below(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// For a season: a name for every Firm, and the AI Firms in the order of the temperaments
// in the data. `taken`: Firms that are kept for a person already.
export function drawSeating({ secret, worldId, season, firms, names, aiCount, taken = [] }) {
  const below = stream(secret, "seats", worldId, season);
  const numbers = shuffled([...Array(firms).keys()], below);
  return {
    names: shuffled(names, below).slice(0, firms),
    ai: numbers.filter((id) => !taken.includes(id)).slice(0, aiCount),
  };
}

// For one start of the city: when each AI Firm lands first. New at every restart, or whoever
// lands at the same tick twice would be an AI's.
export function drawLandings({ secret, worldId, season, start, count, withinTicks }) {
  const below = stream(secret, "landings", worldId, season, start);
  return [...Array(count)].map(() => below(withinTicks + 1));
}

// The server's part of the city's dice. Without it they would follow from the seed, which
// every player is sent.
export function drawDice({ secret, worldId, season, start }) {
  const below = stream(secret, "dice", worldId, season, start);
  return [...Array(4)].map(() => below(0x100000000));
}
