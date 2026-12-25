// server/ledger.js — the world ledger (D3, D7, D32, D33).
//
// What survives an extraction: reputation, tier unlocks, banked resources and
// lifetime recognition, keyed per (world, Firm). This is I/O, so it lives in
// server/ — the reducer receives a ledger as drop-in input and never reads
// storage itself.
//
// Identity is per-SERVER (D32): one token and one recovery code cover all of a
// player's Firms across that server's worlds.

import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from "node:fs";
import { dirname } from "node:path";

export function emptyLedger(worldId, firmId, startingBank = 0) {
  return {
    worldId, firmId,
    reputation: 0,
    recognition: 0,        // lifetime honor — carries across seasons (D33)
    tierUnlocked: 1,
    // D69. Progress TOWARD the next tier, not just the tier reached. Without
    // it, a Firm that completed 4 of the 5 contracts tier 3 asks for lost all
    // four by extracting — and extracting is the core loop, so the game was
    // quietly punishing the thing it is built around. Invisible to the
    // batteries, too: a world-day never extracts and re-enters, so the
    // measured "deploys to tier 3" was the optimistic number.
    completedThisTier: 0,
    // Playtest 5: a fresh identity with bank 0 could afford NO action at all —
    // the cheapest informant option costs 30. Seeded from rules.hq.startingBank.
    bank: startingBank | 0,
    contractsCompleted: 0,
    heldAgentIds: [],
    lastExtractTick: 0,
    seasonsPlayed: 0,
    // CI-4 career history (owner-ruled 2026-08-30). `bank` is a BALANCE and
    // says nothing about what a Firm has earned across its life — a player who
    // banked 4000 and spent 3900 looks identical to one who never worked.
    sorties: 0,
    bankedTotal: 0,
    completedByKind: [0, 0, 0, 0, 0, 0],
  };
}

// Fill in fields a record predates. `get()` only substitutes a whole missing
// RECORD, so an existing ledger from before CI-4 would come back without the
// career fields and every read site would have to defend itself — which is how
// `?? 0` spreads until nobody knows which fields are real. Defaulted on read,
// so no version bump and no rewrite of anybody's file.
export function normaliseLedger(led, startingBank = 0) {
  const blank = emptyLedger(led.worldId, led.firmId, startingBank);
  for (const [k, v] of Object.entries(blank)) {
    if (led[k] === undefined) led[k] = Array.isArray(v) ? v.slice() : v;
  }
  // A kind was added to the contract vocabulary after this record was written.
  if (led.completedByKind.length < blank.completedByKind.length) {
    while (led.completedByKind.length < blank.completedByKind.length) led.completedByKind.push(0);
  }
  return led;
}

export class LedgerStore {
  constructor(path, opts = {}) {
    this.path = path;
    this.startingBank = opts.startingBank | 0;
    this.data = { firms: {}, tokens: {}, worlds: {} };
    this.load();
  }

  load() {
    if (existsSync(this.path)) {
      try {
        this.data = JSON.parse(readFileSync(this.path, "utf8"));
        // Ledgers written before 7d have no `worlds` section. Defaulted rather
        // than migrated: an existing world is season 1 by definition, and a
        // missing key must never read as season `undefined`.
        if (!this.data.worlds) this.data.worlds = {};
      } catch (err) {
        // A corrupt ledger must be loud, not silently replaced with an empty
        // one: silently starting fresh would erase every player's progression.
        throw new Error(`ledger at ${this.path} is unreadable: ${err.message}`);
      }
    }
    // One-time remedy (playtest 5): before the starting bank existed, a firm
    // entry persisted at bank 0 could never afford any action — and since
    // purchases never debited back then, no legitimate entry can be below the
    // floor for having SPENT. Floor once, stamp the version so spending below
    // the floor sticks forever after.
    if ((this.data.version | 0) < 2) {
      let floored = false;
      for (const led of Object.values(this.data.firms)) {
        if ((led.bank | 0) < this.startingBank) { led.bank = this.startingBank; floored = true; }
      }
      if (floored) { this.data.version = 2; this.save(); }
    }
    // Every save from here on carries the version, so a fresh file can never
    // be mistaken for a pre-floor legacy one and re-floored after spending.
    this.data.version = 2;
  }

  save() {
    mkdirSync(dirname(this.path), { recursive: true });
    // Write-then-rename: a crash mid-write must never truncate the ledger.
    const tmp = `${this.path}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    renameSync(tmp, this.path);
  }

  key(worldId, firmId) { return `${worldId}:${firmId}`; }

  get(worldId, firmId) {
    const led = this.data.firms[this.key(worldId, firmId)];
    return led
      ? normaliseLedger(led, this.startingBank)
      : emptyLedger(worldId, firmId, this.startingBank);
  }

  // Written only on extraction and bail (S10). The debrief is the engine's
  // account of what happened; the ledger is what we keep of it.
  applyDebrief(worldId, debrief, tick) {
    const led = this.get(worldId, debrief.firmId);
    led.bank += debrief.banked | 0;
    led.reputation += debrief.reputationDelta | 0;
    led.recognition = Math.max(led.recognition, debrief.recognition | 0);
    led.tierUnlocked = Math.max(led.tierUnlocked, debrief.tierUnlocked | 0);
    // NOT Math.max, unlike every other field here. `completedThisTier` is the
    // one counter that legitimately goes DOWN: crossing a tier resets it to 0.
    // Maxing it would pin a Firm at its pre-unlock count forever and hand it
    // the next tier for free.
    led.completedThisTier = debrief.completedThisTier | 0;
    led.contractsCompleted += debrief.contractsCompleted | 0;
    // CI-4: the career record. `sorties` counts deployments that ENDED here —
    // an extraction or a fold — which is the only place a sortie is known to be
    // over. `bankedTotal` is lifetime earned, never spent down.
    led.sorties = (led.sorties | 0) + 1;
    led.bankedTotal = (led.bankedTotal | 0) + (debrief.banked | 0);
    const byKind = debrief.completedByKind ?? [];
    for (let i = 0; i < led.completedByKind.length; i++) {
      led.completedByKind[i] += byKind[i] | 0;
    }
    led.lastExtractTick = tick | 0;
    this.data.firms[this.key(worldId, debrief.firmId)] = led;
    this.save();
    return led;
  }

  spendBank(worldId, firmId, amount) {
    const led = this.get(worldId, firmId);
    if (led.bank < amount) return false;
    led.bank -= amount;
    this.data.firms[this.key(worldId, firmId)] = led;
    this.save();
    return true;
  }

  // Which season a world is on. Survives a restart, so a host that reboots
  // mid-season does not silently reopen as season 1 and re-archive over the
  // dump it already wrote.
  seasonOf(worldId) {
    return this.data.worlds?.[worldId]?.season ?? 1;
  }

  setSeason(worldId, season) {
    if (!this.data.worlds) this.data.worlds = {};
    // Every Firm may be given out again (D79/Q103).
    this.data.worlds[worldId] = { ...this.data.worlds[worldId], season: season | 0, kept: {} };
    this.save();
  }

  // ── Whose Firm (D79/Q103) ───────────────────────────────────────────────
  // A person is known by the hash of his recovery code, the same in every browser.

  // Firms kept for somebody this season: firmId -> person. A file from before this
  // was recorded does not say who dropped in. There a Firm with a record is kept for
  // the FIRST person it was given to: whoever got it later got it by mistake.
  keptIn(worldId) {
    const { kept } = this.data.worlds[worldId] ?? {};
    if (kept) return kept;
    const people = Object.values(this.data.tokens), out = {};
    for (const key of Object.keys(this.data.firms)) {
      if (!key.startsWith(`${worldId}:`)) continue;
      const firmId = Number(key.slice(worldId.length + 1));
      const first = people.find((p) => p.firmId === firmId);
      if (first) out[firmId] = first.recoveryHash;
    }
    return out;
  }

  keep(worldId, firmId, person) {
    this.data.worlds[worldId] = { ...this.data.worlds[worldId], kept: { ...this.keptIn(worldId), [firmId]: person } };
    this.save();
  }

  // Another Firm for somebody whose own went to someone else.
  bind(worldId, person, firmId) {
    const world = this.data.worlds[worldId] ?? {};
    this.data.worlds[worldId] = { ...world, kept: this.keptIn(worldId), firmOf: { ...world.firmOf, [person]: firmId } };
    this.save();
  }

  whoIs(token, worldId) {
    const known = typeof token === "string" && Object.hasOwn(this.data.tokens, token) ? this.data.tokens[token] : null;
    if (!known) return null;
    const person = known.recoveryHash;
    return { person, firmId: this.data.worlds[worldId]?.firmOf?.[person] ?? known.firmId };
  }

  // Season rotation (D33): the world's numbers reset; lifetime honor carries.
  rotateSeason(worldId) {
    for (const [key, led] of Object.entries(this.data.firms)) {
      if (!key.startsWith(`${worldId}:`)) continue;
      // Reset to the STARTING bank, not zero — a rotated season is a fresh
      // start, and a fresh start that cannot afford any action is the exact
      // playtest-5 defect this seeds against.
      led.bank = this.startingBank;
      led.tierUnlocked = 1;
      led.completedThisTier = 0;
      led.reputation = 0;
      led.seasonsPlayed = (led.seasonsPlayed | 0) + 1;
      // recognition and contractsCompleted deliberately survive.
    }
    this.save();
  }

  // Identity (D10/D32): a browser token plus a human-typeable recovery code.
  registerToken(token, recoveryHash, firmId) {
    this.data.tokens[token] = { recoveryHash, firmId };
    this.save();
  }

  firmForRecovery(recoveryHash) {
    for (const entry of Object.values(this.data.tokens)) {
      if (entry.recoveryHash === recoveryHash) return entry.firmId;
    }
    return null;
  }
}
