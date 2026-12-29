// server/ledger.js — the world ledger (D3, D7, D32, D33).
//
// What survives an extraction, in two records. The FIRM's, per (world, Firm), is for one
// season: reputation, tier, bank (D33). The PERSON's is for life, and per server:
// recognition and career (D80/Q112), so they stay with whoever earned them when the
// Firm goes to somebody else. This is I/O, so it lives in server/ — the reducer
// receives both as one drop-in input and never reads storage itself.
//
// Identity is per-SERVER (D32): one token and one recovery code cover all of a
// player's Firms across that server's worlds.

import { copyFileSync, readFileSync, readdirSync, mkdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { CodeKey } from "./code_key.js";
import { readIfThere, writeWhole } from "./files.js";

const VERSION = 6;
const isTable = (value) => !!value && typeof value === "object" && !Array.isArray(value);
const isHash = (text) => /^[0-9a-f]{64}$/.test(text);      // a token itself has 32

const WITHOUT_KEY = "Put the right file back. If it is lost, no browser and no code opens a Firm any more. "
  + 'Take "codeKey" out of the ledger and the server starts, for newcomers only';

const emptyFirm = (startingBank) => ({
  reputation: 0,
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
  heldAgentIds: [],
  // Paid for, so they stay with the bank for the season (D91/Q162). The world has them too, and
  // where the two differ this is right.
  upgrades: [],
  lastExtractTick: 0,
});

const emptyCareer = () => ({
  recognition: 0,        // lifetime honor — carries across seasons (D33)
  contractsCompleted: 0,
  seasonsPlayed: 0,
  // CI-4 career history (owner-ruled 2026-08-30). `bank` is a BALANCE and
  // says nothing about what somebody has earned across his life — a player who
  // banked 4000 and spent 3900 looks identical to one who never worked.
  sorties: 0,
  bankedTotal: 0,
  completedByKind: [0, 0, 0, 0, 0, 0],
});

// Fill in fields a record predates, so that no read site has to defend itself —
// which is how `?? 0` spreads until nobody knows which fields are real. Defaulted
// on read: no version bump and no rewrite of anybody's file.
function filled(blank, record = {}) {
  const out = {};
  for (const [key, value] of Object.entries(blank)) out[key] = record[key] ?? value;
  // A kind may have been added to the contract vocabulary after this was written.
  if (blank.completedByKind) out.completedByKind = blank.completedByKind.map((n, i) => out.completedByKind[i] ?? n);
  return out;
}

// Older ledgers beside this one, by name, from which somebody could still play as others
// or try recovery codes: tokens as they are, or hashes without the key.
export function exposedCopies(path) {
  const own = basename(path), stem = own.replace(/\.json$/, "");
  return readdirSync(dirname(path)).filter((name) => name !== own && name.includes(stem)).filter((name) => {
    let old;
    try { old = JSON.parse(readFileSync(join(dirname(path), name), "utf8")); } catch { return false; }
    const tokens = Object.keys(old?.tokens ?? {}), people = Object.keys(old?.people ?? {});
    return !tokens.every(isHash) || (!old?.codeKey && tokens.length + people.length > 0);
  }).sort();
}

export class LedgerStore {
  constructor(path, opts = {}) {
    this.path = path;
    this.startingBank = opts.startingBank | 0;
    this.say = opts.say ?? ((line) => console.error(line));
    this.isOpen = false;
    this.isFailing = false;
    this.data = { firms: {}, people: {}, tokens: {}, worlds: {} };
    mkdirSync(dirname(path), { recursive: true });
    this.load();
    this.keyCodes(opts.codeKeyPath ?? `${path}.key`);
    this.hideTokens();
    this.isOpen = true;
  }

  load() {
    const text = readIfThere(this.path);
    if (text !== null) {
      try {
        this.data = JSON.parse(text);
        const missing = ["firms", "tokens"].filter((table) => !isTable(this.data?.[table]));
        if (missing.length) throw new Error(`it has no "${missing.join('" and no "')}"`);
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
    if (!this.data.people) this.splitCareers();
    // Before version 6 upgrades were in the world alone, and a server from then that opens this
    // file drops them from it: its world has to be asked again (`takeOverUpgrades`).
    if ((this.data.version | 0) < 6) for (const world of Object.values(this.data.worlds)) delete world.hasUpgrades;
    // Every save from here on carries the version, so a fresh file can never
    // be mistaken for a pre-floor legacy one and re-floored after spending.
    this.data.version = VERSION;
  }

  // Before version 3 the career lay with the Firm (D80/Q112). It goes to the person the
  // Firm is kept for, else to the first it was given to, and whole: where two people
  // shared a Firm the file does not say who earned what, and nothing may count twice.
  // A record nobody can be found for stays as it is.
  splitCareers() {
    this.data.people = {};
    const records = Object.entries(this.data.firms);
    if (!records.length) return;
    copyFileSync(this.path, `${this.path}.v2`);
    const people = Object.values(this.data.tokens);
    for (const [key, led] of records) {
      const at = key.lastIndexOf(":"), worldId = key.slice(0, at), firmId = Number(key.slice(at + 1));
      const { firmOf = {} } = this.data.worlds[worldId] ?? {};
      const person = this.keptIn(worldId)[firmId] ?? people.find((p) => p.firmId === firmId)?.recoveryHash
        ?? Object.keys(firmOf).find((p) => firmOf[p] === firmId);
      if (!person) continue;
      const had = this.careerOf(person), more = filled(emptyCareer(), led);
      this.data.people[person] = {
        recognition: Math.max(had.recognition, more.recognition),
        contractsCompleted: had.contractsCompleted + more.contractsCompleted,
        seasonsPlayed: Math.max(had.seasonsPlayed, more.seasonsPlayed),
        sorties: had.sorties + more.sorties,
        bankedTotal: had.bankedTotal + more.bankedTotal,
        completedByKind: had.completedByKind.map((n, i) => n + more.completedByKind[i]),
      };
      this.data.firms[key] = filled(emptyFirm(this.startingBank), led);
    }
    this.data.version = VERSION;
    this.save();
  }

  // Before version 4 a person was the plain hash of his code. Now it is that hash keyed
  // with a secret kept beside the ledger, everywhere he is named.
  keyCodes(keyPath) {
    if (this.data.codeKey && readIfThere(keyPath) === null) {
      throw new Error(`${keyPath} is missing, and the tokens and recovery codes in ${this.path} belong to that key. ${WITHOUT_KEY}`);
    }
    const codeKey = this.codeKey = new CodeKey(keyPath);
    if (this.data.codeKey === codeKey.name) return;
    if (this.data.codeKey) {
      throw new Error(`the tokens and recovery codes in ${this.path} belong to another key than ${keyPath}. ${WITHOUT_KEY}`);
    }
    const isNew = !Object.keys(this.data.tokens).length;
    const anew = (person) => (person ? codeKey.personOf(person) : person);
    const byPerson = (table) => Object.fromEntries(Object.entries(table).map(([person, v]) => [anew(person), v]));
    for (const known of Object.values(this.data.tokens)) known.recoveryHash = anew(known.recoveryHash);
    this.data.people = byPerson(this.data.people);
    for (const world of Object.values(this.data.worlds)) {
      for (const [firmId, person] of Object.entries(world.kept ?? {})) world.kept[firmId] = anew(person);
      if (world.firmOf) world.firmOf = byPerson(world.firmOf);
    }
    this.data.codeKey = codeKey.name;
    if (!isNew) this.save();
  }

  // Before version 5 the browsers' tokens stood here as they are, and one is all it takes
  // to play as somebody (D81/Q121). In the same order: `keptIn` asks who came first.
  hideTokens() {
    const entries = Object.entries(this.data.tokens);
    if (entries.every(([token]) => isHash(token))) return;
    this.data.tokens = Object.fromEntries(entries.map(([token, known]) => [isHash(token) ? token : this.codeKey.tokenOf(token), known]));
    this.save();
  }

  exposedCopies() { return exposedCopies(this.path); }

  // While a world is running a disk that fails stops nothing: what is in memory counts, and
  // the next save that works writes all of it. Said once, until then.
  save() {
    try {
      this.write();
    } catch (err) {
      if (!this.isOpen) throw err;
      if (!this.isFailing) this.say(`the ledger is not saved: ${err.message}`);
      this.isFailing = true;
    }
  }

  write() {
    writeWhole(this.path, JSON.stringify(this.data, null, 2));
    this.isFailing = false;
  }

  key(worldId, firmId) { return `${worldId}:${firmId}`; }

  firmRecord(worldId, firmId) {
    return filled(emptyFirm(this.startingBank), this.data.firms[this.key(worldId, firmId)]);
  }

  careerOf(person) {
    return filled(emptyCareer(), person ? this.data.people[person] : undefined);
  }

  // Both records as one, which is what the engine and the client are given.
  get(worldId, firmId, person = null) {
    return { worldId, firmId, ...this.firmRecord(worldId, firmId), ...this.careerOf(person) };
  }

  // Written only on extraction and bail (S10). The debrief is the engine's
  // account of what happened; the ledger is what we keep of it. `person` is whoever
  // played the sortie; without one it adds to nobody's career.
  applyDebrief(worldId, debrief, tick, person = null) {
    const led = this.firmRecord(worldId, debrief.firmId), career = this.careerOf(person);
    led.bank += debrief.banked | 0;
    led.reputation += debrief.reputationDelta | 0;
    led.tierUnlocked = Math.max(led.tierUnlocked, debrief.tierUnlocked | 0);
    // NOT Math.max, unlike the tier. `completedThisTier` is the
    // one counter that legitimately goes DOWN: crossing a tier resets it to 0.
    // Maxing it would pin a Firm at its pre-unlock count forever and hand it
    // the next tier for free.
    led.completedThisTier = debrief.completedThisTier | 0;
    led.lastExtractTick = tick | 0;
    this.data.firms[this.key(worldId, debrief.firmId)] = led;

    career.recognition = Math.max(career.recognition, debrief.recognition | 0);
    career.contractsCompleted += debrief.contractsCompleted | 0;
    // CI-4: the career record. `sorties` counts deployments that ENDED here —
    // an extraction or a fold — which is the only place a sortie is known to be
    // over. `bankedTotal` is lifetime earned, never spent down.
    career.sorties += 1;
    career.bankedTotal += debrief.banked | 0;
    const byKind = debrief.completedByKind ?? [];
    career.completedByKind = career.completedByKind.map((n, i) => n + (byKind[i] | 0));
    if (person) this.data.people[person] = career;
    this.save();
    return this.get(worldId, debrief.firmId, person);
  }

  // `upgrades`: all the Firm has once this is paid. In the one write, so neither the price nor
  // the goods can be there alone.
  spendBank(worldId, firmId, amount, upgrades) {
    const led = this.firmRecord(worldId, firmId);
    if (led.bank < amount) return false;
    led.bank -= amount;
    led.upgrades = [...upgrades ?? led.upgrades];
    this.data.firms[this.key(worldId, firmId)] = led;
    this.save();
    return true;
  }

  // Once for each world of a ledger from before version 6: `bought`, firmId -> upgrades, is what
  // its save says. Without this write what the world has would count as not paid for later on, so
  // a disk that fails stops the start, as it does while the ledger is opened.
  takeOverUpgrades(worldId, bought) {
    if (this.data.worlds[worldId]?.hasUpgrades) return;
    for (const [firmId, upgrades] of Object.entries(bought)) {
      const led = this.firmRecord(worldId, firmId);
      this.data.firms[this.key(worldId, firmId)] = { ...led, upgrades: [...new Set([...led.upgrades, ...upgrades])] };
    }
    this.data.worlds[worldId] = { ...this.data.worlds[worldId], hasUpgrades: true };
    this.write();
  }

  // A price paid in standing. The debrief brings what the sortie earned, not what it cost.
  spendStanding(worldId, firmId, amount) {
    const led = this.firmRecord(worldId, firmId);
    led.reputation -= amount;
    this.data.firms[this.key(worldId, firmId)] = led;
    this.save();
  }

  // Which season a world is on. Survives a restart, so a host that reboots
  // mid-season does not silently reopen as season 1 and re-archive over the
  // dump it already wrote.
  seasonOf(worldId) {
    return this.data.worlds?.[worldId]?.season ?? 1;
  }

  setSeason(worldId, season) {
    if (!this.data.worlds) this.data.worlds = {};
    // Every Firm may be given out again (D79/Q103), and nobody has one until he is given
    // one: who had which last season would tell who is a person in this (D80/Q106).
    this.data.worlds[worldId] = { season: season | 0, kept: {}, firmOf: {}, givenAnew: true, hasUpgrades: true };
    this.save();
  }

  // ── Who is who this season (D80/Q106) ───────────────────────────────────
  // `starts` counts how often this city was begun with it.

  seatingOf(worldId) {
    return this.data.worlds[worldId]?.seating ?? null;
  }

  recordSeating(worldId, seating) {
    this.data.worlds[worldId] = { ...this.data.worlds[worldId], kept: this.keptIn(worldId), seating };
    this.save();
  }

  // ── What goes on when a city does not (D80/Q108) ────────────────────────
  // The day of the season, who was in the city, and how far the AI Firms had come. In
  // here and not in the world's own save, which another era cannot read.

  carriedOf(worldId) {
    return this.data.worlds[worldId]?.carried ?? null;
  }

  carry(worldId, carried) {
    this.data.worlds[worldId] = { ...this.data.worlds[worldId], kept: this.keptIn(worldId), carried };
    this.save();
  }

  // What a Firm's player has to be told, for as long as he has not been: `sortieLost`,
  // `debrief`. Until the season ends.
  waitingFor(worldId, firmId) {
    return this.data.worlds[worldId]?.waiting?.[firmId] ?? {};
  }

  tellLater(worldId, firmId, news) {
    const world = this.data.worlds[worldId] ?? {};
    const waiting = { ...world.waiting, [firmId]: { ...world.waiting?.[firmId], ...news } };
    if (Object.values(waiting[firmId]).every((v) => v === undefined)) delete waiting[firmId];
    this.data.worlds[worldId] = { ...world, kept: this.keptIn(worldId), waiting };
    this.save();
  }

  // ── Whose Firm (D79/Q103) ───────────────────────────────────────────────
  // A person is known by the keyed hash of his recovery code, the same in every browser.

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

  // Since when each kept Firm's player is away (D86/Q143): firmId -> wall clock. Written
  // with whatever is saved next.
  awayIn(worldId) {
    return this.data.worlds[worldId]?.away ?? {};
  }

  away(worldId, firmId, since) {
    const { [firmId]: before, ...others } = this.awayIn(worldId);
    this.data.worlds[worldId] = { ...this.data.worlds[worldId], kept: this.keptIn(worldId),
      away: since === null ? others : { ...others, [firmId]: since } };
  }

  // Kept for nobody any more. The record stays: bank and tier are the Firm's (D80).
  letGo(worldId, firmId) {
    const world = this.data.worlds[worldId] ?? {};
    const without = (table = {}) => Object.fromEntries(Object.entries(table).filter(([id]) => Number(id) !== firmId));
    this.data.worlds[worldId] = { ...world, kept: without(this.keptIn(worldId)), away: without(world.away), waiting: without(world.waiting) };
    this.save();
  }

  // When a server last went by the calendar here.
  lastSeen() {
    const seen = Object.values(this.data.worlds).map((w) => w.carried?.seen ?? w.carried?.at ?? 0);
    return Math.max(0, ...seen) || null;
  }

  // Whose Firm is another than the one on his token.
  bind(worldId, person, firmId) {
    const world = this.data.worlds[worldId] ?? {};
    this.data.worlds[worldId] = { ...world, kept: this.keptIn(worldId), firmOf: { ...world.firmOf, [person]: firmId } };
    this.save();
  }

  whoIs(token, worldId) {
    const known = typeof token === "string" ? this.data.tokens[this.codeKey.tokenOf(token)] : undefined;
    if (!known) return null;
    const person = known.recoveryHash;
    const world = this.data.worlds[worldId];
    // The number on the token is from the season it was issued in.
    return { person, firmId: world?.firmOf?.[person] ?? (world?.givenAnew ? null : known.firmId) };
  }

  // Season rotation (D33): the world's numbers go, and with them the Firms' records; the
  // people's stay. A Firm without a record has the STARTING bank, not zero: a fresh
  // start that cannot afford any action is the playtest-5 defect.
  rotateSeason(worldId) {
    for (const person of Object.values(this.keptIn(worldId))) {
      if (!person) continue;
      const career = this.careerOf(person);
      career.seasonsPlayed += 1;
      this.data.people[person] = career;
    }
    for (const key of Object.keys(this.data.firms)) if (key.startsWith(`${worldId}:`)) delete this.data.firms[key];
    this.save();
  }

  // Identity (D10/D32): a browser token plus a human-typeable recovery code.
  registerToken(token, codeHash, firmId) {
    this.data.tokens[this.codeKey.tokenOf(token)] = { recoveryHash: this.codeKey.personOf(codeHash), firmId };
    this.save();
  }

  firmForRecovery(codeHash) {
    const recoveryHash = this.codeKey.personOf(codeHash);
    for (const entry of Object.values(this.data.tokens)) {
      if (entry.recoveryHash === recoveryHash) return entry.firmId;
    }
    return null;
  }
}
