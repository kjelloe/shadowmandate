// server/world.js — a hosted world: the reducer pump plus everything that
// cannot live in a pure engine (clocks, storage, AI scheduling) (S11).
//
// The server is a thin pump. It queues commands, applies them, steps the AI
// between ticks exactly where a client's commands would arrive, and broadcasts
// fog-filtered VIEWS. It never sends state.

import { apply } from "../engine/reducer.js";
import {
  CMD_ADVANCE_TICK, CMD_DISCONNECT, CMD_DORMANCY_TICK, CMD_DROP_IN, CMD_EXTRACT, CMD_FALL_ASLEEP, CMD_RECONNECT,
  CMD_BUY_ITEM, CMD_DIALOGUE_CHOICE, CMD_PAY_BAIL, CMD_RESUME, CMD_SEAT_FIRMS, COMMAND_NAMES, validate,
} from "../engine/commands.js";
import { createInitialState, FIRM_EVACUATING } from "../engine/state.js";
import { randomInt } from "node:crypto";
import { generateCity } from "../engine/citygen.js";
import { buildView, sightOf } from "../engine/view.js";
import { heatBandFor } from "../engine/detection.js";
import { hasHeatIntel } from "../engine/buildings.js";
import { hashState } from "../engine/snapshot.js";
import { bailQuote, itemCatalog } from "../engine/combat.js";
import { refillPool, rebuildOffers } from "../engine/contracts.js";
import { goesOnAnew, stepAiFirms } from "../engine/ai_firms.js";
import { elapsedTicks, worldNews } from "../engine/dormancy.js";
import { isSeasonOver, seasonStanding } from "../engine/season.js";
import { worldToCellFloor } from "../shared/fixedmath.js";
import { streetAttacksSetting } from "./ruleset.js";
import { PopulationBand } from "./population.js";
import { steady as steadyClock } from "./clock.js";
import { Ground } from "./ground.js";
import { homeward } from "./homeward.js";
import { issueIdentity } from "./identity.js";
import { drawDice, drawLandings, drawSeating, seatSecret as newSeatSecret } from "./seating.js";

// The next season's city, derived from this one. Deterministic on purpose: a
// world is meant to be reproducible from its config, and a random seed here
// would mean season 2 could never be replayed or archived meaningfully.
export function nextSeasonSeed(seed, seasonNumber) {
  const mixed = Math.imul((seed >>> 0) ^ Math.imul(seasonNumber | 0, 0x9e3779b1), 0x85ebca6b);
  return (mixed ^ (mixed >>> 15)) >>> 0;
}

// The city a season is played in, when only the first one's seed is known.
export function seedOfSeason(seed, seasonNumber) {
  for (let n = 2; n <= seasonNumber; n++) seed = nextSeasonSeed(seed, n);
  return seed;
}

const RAID_EVENTS = ["raidIncoming", "raidDispatched", "raidSucceeded", "raidEnded"];

// What a person pays for from his bank. It is not in the reducer's reach, so it comes with
// the command.
const FROM_THE_BANK = [CMD_PAY_BAIL, CMD_DIALOGUE_CHOICE, CMD_BUY_ITEM];

// How often the city looks whether somebody has to be taken home (D86/Q143).
const HOMEWARD_TICKS = 100;
const DAY_MS = 86_400_000;

const SAVE_FORMAT = 1;

// How far a Firm has come in its season.
const standingOf = ({ reputation, recognition, tierUnlocked, completedThisTier }) =>
  ({ reputation, recognition, tierUnlocked, completedThisTier });

export class World {
  // `now` is the date, `steady` only counts (server/clock.js); a test that sets one sets both.
  constructor({ id, seed, size, rules, ledger, aiCount = 3, now = null, steady = now ?? steadyClock, calendar = null, tickMs = 100,
    streetAttacks = null, seatSecret = newSeatSecret(), seating = null, saves = null, saveSeconds = 60,
    keptDays = rules.server?.firmKeptDays ?? 0, newEra = null }) {
    this.id = id;
    this.rules = rules;
    this.ledger = ledger;
    this.now = now ?? (() => Date.now());
    this.steady = steady;
    this.calendar = calendar;
    this.unsure = null;                   // a jump of the calendar that was not believed when he came
    this.owedMs = 0;                      // sleep the city has not aged by yet
    this.tickMs = tickMs;
    this.newEra = newEra;                 // when the operator means to bring one (settings.js)
    this.firstSeed = seed;
    this.size = size;
    this.aiCount = aiCount;
    this.seatSecret = seatSecret;
    this.seating = seating;               // who is who, when a test says it
    this.streetAttacks = streetAttacksSetting(rules, streetAttacks);
    // Which season this world is on. Lives in the ledger rather than in engine
    // state: rotation resets the tick to zero, so "which season is this" is a
    // fact about the SERVER's history of this world, not about the simulation.
    this.seasonNumber = ledger?.seasonOf?.(id) ?? 1;
    this.kept = new Map(Object.entries(ledger?.keptIn(id) ?? {}).map(([f, person]) => [Number(f), person]));
    this.keptMs = keptDays * DAY_MS;
    this.away = new Map(Object.entries(ledger?.awayIn?.(id) ?? {}).map(([f, since]) => [Number(f), since]));
    for (const firmId of this.kept.keys()) if (!this.away.has(firmId)) this.markAway(firmId);
    this.saves = saves;                   // where this world is on the disk, or nowhere
    this.saveMs = saveSeconds * 1000;
    this.savedAt = this.steady();
    this.saveDue = false;                 // the ledger was written for a player: not a minute later

    this.queue = [];
    this.seats = new Map();               // firmId -> { send, close, person, lastSeen }
    this.lastPerson = new Map();          // firmId -> who had its seat last
    this.pick = randomInt;                // not to be guessed, and never the simulation's own
    this.population = new PopulationBand(rules.season.population, this.steady);
    this.archives = [];                   // season standings dumps (S10)
    this.sleepingSince = this.now();      // empty at birth
    this.timer = null;

    const save = saves?.load((found) => this.problemWith(found), (found, wrong) => this.takeOverUpgrades(found, wrong)) ?? null;
    ledger?.takeOverUpgrades(id, {});
    if (save) this.goOn(save);
    else this.beginAgain();
  }

  // ── Over a restart (S10, D80/Q108) ──────────────────────────────────────

  // Everything that must be there again, and nothing about who is connected: nobody is.
  // From here on a replay starts at this state, so the log before it may go.
  save() {
    if (!this.saves) return false;
    const seen = this.now(), at = seen - this.owedMs;
    this.savedAt = this.steady();
    this.saveDue = false;
    this.base = this.state;
    this.commandLog = [];
    const { rules, events, ...state } = this.state;
    const inCity = state.firms.filter((f) => f.state !== 0 && !f.isAi).map((f) => f.id);
    const ai = Object.fromEntries(state.firms.filter((f) => f.isAi).map((f) => [f.id, { ...standingOf(f), upgrades: [...f.upgrades] }]));
    try {
      this.ledger?.carry(this.id, { tick: state.tick, at: this.sleepingSince ?? at, seen, inCity, ai });
    } catch (err) { this.saves.say(`the day of the season is not saved: ${err.message}`); }
    return this.saves.write({ format: SAVE_FORMAT, era: this.rules.version, worldId: this.id, season: this.seasonNumber,
      seed: this.firstSeed, size: this.size, at, sleepingSince: this.sleepingSince, hash: hashState(this.state),
      completedFor: [...this.completedFor ?? []], completedKindFor: [...this.completedKindFor ?? []], state });
  }

  // Why a save cannot be gone on with, or null.
  problemWith(save) {
    const mine = { format: SAVE_FORMAT, era: this.rules.version, worldId: this.id, season: this.seasonNumber,
      seed: this.firstSeed, size: this.size };
    const others = Object.keys(mine).filter((key) => save[key] !== mine[key]), [other] = others;
    if (other) {
      return { other: `of ${other} ${save[other]}, and this is ${mine[other]}`,
        isOnlyOlder: others.length === 1 && other === "era" && this.isOfThisLedger(save) };
    }
    if (hashState({ ...save.state, rules: this.rules }) !== save.hash) return { damaged: "its state is not the one it names" };
    return this.isOfThisLedger(save) ? null : { other: "of another ledger: its Firms are not the ones kept there" };
  }

  isOfThisLedger(save) {
    if (!this.ledger) return true;
    const { names = [], ai = [] } = this.ledger.seatingOf(this.id) ?? {}, { firms } = save.state;
    return firms.every((f) => f.nameId === names[f.id] && !!f.isAi === ai.includes(f.id)
      && (f.isAi || f.state === 0 || this.kept.has(f.id)));
  }

  // From a save this world goes on with, or would but for its era.
  takeOverUpgrades(save, wrong) {
    if (wrong && !wrong.isOnlyOlder) return;
    const owners = save.state.firms.filter((f) => !f.isAi && f.upgrades?.length);
    this.ledger?.takeOverUpgrades(this.id, Object.fromEntries(owners.map((f) => [f.id, f.upgrades])));
  }

  // What the Firms have paid for, kept for somebody or not (D91/Q162). Into the state a replay
  // starts from. A world that was saved a moment before or after the ledger is put right by it.
  handOverUpgrades() {
    if (!this.ledger) return;
    for (const f of this.state.firms) if (!f.isAi) f.upgrades = [...this.ledger.firmRecord(this.id, f.id).upgrades];
  }

  goOn(save) {
    this.state = { ...save.state, rules: this.rules, events: [] };
    this.ground = new Ground(this.state, this.rules);
    this.loadedHash = save.hash;             // of what was saved: the dice below are new
    this.seed = this.state.worldSeed;
    this.completedFor = new Map(save.completedFor);
    this.completedKindFor = new Map(save.completedKindFor);
    this.state.streetAttacks = this.streetAttacks === "on" ? 1 : 0;
    this.handOverUpgrades();
    goesOnAnew(this.state, this.newDice(), this.rules.ai_firms.deployment);
    this.base = this.state;
    this.commandLog = [];
    // Whoever was connected left when the server did.
    this.sleepingSince = save.sleepingSince ?? (this.isEmpty ? save.at : null);
    if (!this.isEmpty) this.run({ type: CMD_RESUME });
    else if (save.sleepingSince === null) this.run({ type: CMD_FALL_ASLEEP });
  }

  // No save, or none for this era: a new city, on the day the season has reached.
  beginAgain() {
    this.seed = seedOfSeason(this.firstSeed, this.seasonNumber);
    const carried = this.ledger?.carriedOf(this.id) ?? null;
    this.buildWorld(carried);
    for (const firmId of carried?.inCity ?? []) this.ledger.tellLater(this.id, firmId, { sortieLost: true });
    this.checkSeason();
  }

  // A fresh city for a fresh season. Also used by the constructor, so a rotated
  // world is built by exactly the same path a new one is — a season 2 world
  // that differed from a season 1 world would be a bug nobody would find until
  // the first rotation on the live host.
  buildWorld(carried = null) {
    const tick = carried ? carried.tick + elapsedTicks(this.now() - carried.at) : 0;
    // A replay starts here: from this state, with the log.
    this.base = this.state = createInitialState({
      tick, seed: this.seed, size: this.size, rules: this.rules, streetAttacks: this.streetAttacks,
      city: generateCity(this.seed, this.size, this.rules.citygen),
    });
    this.ground = new Ground(this.state, this.rules);
    // How far everybody has come. If only people had it, a tier would name them (D68).
    for (const [firmId, person] of this.kept) Object.assign(this.state.firms[firmId], standingOf(this.ledger.get(this.id, firmId, person)));
    this.handOverUpgrades();
    // After it: nobody is an AI's yet, and the ledger knows of no upgrades of theirs.
    for (const [firmId, stand] of Object.entries(carried?.ai ?? {})) Object.assign(this.state.firms[firmId], stand);
    refillPool(this.state, this.rules.contracts, this.rules.detection);
    rebuildOffers(this.state, this.rules.contracts, this.rules.detection);
    this.commandLog = [];
    this.seatFirms();
  }

  // Of this start and no other.
  drawing() { return { secret: this.seatSecret, worldId: this.id, season: this.seasonNumber }; }
  newDice() {
    const recorded = this.ledger?.seatingOf(this.id), start = (recorded?.starts ?? 0) + 1;
    if (recorded) this.ledger.recordSeating(this.id, { ...recorded, starts: start });
    return drawDice({ ...this.drawing(), start });
  }

  // Which Firms are an AI's and what they are all called (D80/Q106). The same for a
  // whole season, a restart included, because the Firms kept for people are.
  seatFirms() {
    const draw = this.drawing();
    const recorded = this.ledger?.seatingOf(this.id);
    const seating = this.seating ?? recorded ?? drawSeating({ ...draw, firms: this.state.firms.length,
      names: this.rules.firms.firms.map((f) => f.id), aiCount: this.aiCount,
      taken: Object.keys(this.ledger?.keptIn(this.id) ?? {}).map(Number) });
    const starts = (recorded?.starts ?? 0) + 1;
    this.ledger?.recordSeating(this.id, { ...seating, starts });
    const { personalities, deployment } = this.rules.ai_firms;
    const landings = drawLandings({ ...draw, start: starts, count: seating.ai.length,
      withinTicks: deployment.minGapTicks });
    const command = { type: CMD_SEAT_FIRMS, names: seating.names, dice: drawDice({ ...draw, start: starts }),
      ai: seating.ai.map((firmId, i) => ({ firmId, personality: i % personalities.length,
        deployTick: this.state.tick + landings[i] })) };
    this.state = apply(this.state, command);
    if (this.state.events.length) throw new Error(`world ${this.id} cannot be seated: ${this.state.events[0].reason}`);
    this.commandLog.push(command);
  }

  // ── Seasons (D15/D33/D50) ───────────────────────────────────────────────

  // What a player is shown BEFORE joining (D50): how far into the season this
  // world is, and the tier range of the Firms competing in it. A newcomer
  // meeting stronger agents is only unfair if it was unforeseeable.
  // `inside` is for somebody who is in the world, and knows it is not empty.
  standing({ inside = false } = {}) {
    const population = this.populationBand();
    return {
      id: this.id,
      season: this.seasonNumber,
      population: inside && population === "empty" ? "few" : population,
      size: this.state.map.width,
      streetAttacks: this.state.streetAttacks,
      tick: this.today,
      sleeping: this.sleepingSince !== null,
      ...seasonStanding({ tick: this.today, firms: this.state.firms }, this.rules.season),
    };
  }

  // What a probe may know: that it lives, and nothing about who is in it.
  pulse() {
    return {
      id: this.id,
      tick: this.today,
      population: this.populationBand(),
      sleeping: this.sleepingSince !== null,
    };
  }

  populationBand() {
    const room = this.freeFirms().length > 0 || this.toBeHad().length > 0;
    if (this.sleepingSince !== null) return room || this.seasonEndedAsleep() ? "empty" : "full";
    // A kept place becomes one to be had without anything happening.
    this.population.observe(this.seats.size, this.absent());
    return this.population.read(this.state.firms.filter((f) => !f.isAi).length, room);
  }

  // How many Firms are kept for people who are not here, and cannot be had.
  absent() {
    const toBeHad = this.toBeHad();
    return [...this.kept.keys()].filter((id) => !this.seats.has(id) && !toBeHad.includes(id)).length;
  }

  // ── Whose Firm (D79/Q103, Q105) ─────────────────────────────────────────
  // Outside the simulation: which Firm somebody plays is on his commands already.

  freeFirms() {
    return this.state.firms.filter((f) => !f.isAi && f.state === 0 && !this.seats.has(f.id) && !this.kept.has(f.id)
      && !this.queue.some((c) => c.type === CMD_DROP_IN && c.firmId === f.id));
  }

  // A random one, because the lowest would tell a newcomer how many are taken.
  freeFirm() {
    const free = this.freeFirms();
    return free.length ? free[this.pick(free.length)] : undefined;
  }

  // From now on, by the calendar. Nobody knows better after a restart or in an old ledger.
  markAway(firmId) {
    this.away.set(firmId, this.now());
    this.ledger?.away?.(this.id, firmId, this.away.get(firmId));
  }

  markBack(firmId) {
    this.away.delete(firmId);
    this.ledger?.away?.(this.id, firmId, null);
  }

  // Firms kept for somebody who has not been connected for `keptMs` (D86/Q143), the one
  // away longest first.
  longAway() {
    if (!this.keptMs) return [];
    const now = this.now();
    return [...this.away].filter(([, since]) => now - since >= this.keptMs).sort((a, b) => a[1] - b[1]).map(([firmId]) => firmId);
  }

  // Those of them whose operative is not in the city, nor on his way there.
  toBeHad() {
    return this.longAway().filter((id) => this.state.firms[id].state === 0
      && !this.queue.some((c) => c.type === CMD_DROP_IN && c.firmId === id));
  }

  // One of them for a newcomer, as it is: bank and tier are the Firm's (D80). Asked for only
  // when no other is free.
  letGo() {
    const [firmId] = this.toBeHad();
    if (firmId === undefined) return undefined;
    this.kept.delete(firmId);
    this.away.delete(firmId);
    this.lastPerson.delete(firmId);
    this.ledger?.letGo(this.id, firmId);
    return firmId;
  }

  // His operative stands in the city, so his Firm is no place for anybody and the city never
  // sleeps. He goes home by the orders his player would give.
  takeHome() {
    if (this.state.tick % HOMEWARD_TICKS || this.freeFirms().length || this.toBeHad().length) return;
    const away = this.longAway();
    // One at a time. Whoever is on his way may still have to come out of a building (Q166).
    const leaving = away.filter((id) => this.state.firms[id].state === FIRM_EVACUATING);
    const order = (leaving.length ? leaving : away).map((id) => homeward(this.state, id)).find(Boolean);
    if (order) this.submit(order);
  }

  isAnothers(firmId, person) {
    const firm = this.state.firms[firmId];
    if (!firm || firm.isAi) return true;
    const holder = this.kept.get(firmId) ?? this.seats.get(firmId)?.person;
    return holder !== undefined && holder !== person;
  }

  // Whoever plays it, or played it last this season.
  personOf(firmId) {
    return this.seats.get(firmId)?.person ?? this.kept.get(firmId) ?? this.lastPerson.get(firmId) ?? null;
  }

  // The Firm's season and the person's career, as one.
  ledgerOf(firmId) {
    return this.ledger?.get(this.id, firmId, this.personOf(firmId)) ?? null;
  }

  // From the moment he lands. A Firm that never landed goes back when he leaves.
  keep(firmId) {
    if (this.kept.has(firmId)) return;
    const person = this.lastPerson.get(firmId) ?? null;
    this.kept.set(firmId, person);
    this.ledger?.keep(this.id, firmId, person);
    if (!this.seats.has(firmId)) this.markAway(firmId);
    this.population.observe(this.seats.size, this.absent());
  }

  // Somebody says hello: he gets the seat of his own Firm, or of a free one when he
  // is new or his went to someone else. `newcomer` may refuse new people.
  join(token, send, close = () => {}, newcomer = { room: () => true, count: () => {} }) {
    const known = this.ledger.whoIs(token, this.id);
    if (!known && !newcomer.room()) return { error: "too_many_identities" };
    // Or a full world whose season ended in its sleep would stay full: only somebody
    // who gets in wakes it.
    this.endSeasonAsleep();
    const own = known && known.firmId !== null && !this.isAnothers(known.firmId, known.person);
    const firmId = own ? known.firmId : this.freeFirm()?.id ?? this.letGo();
    if (firmId === undefined) return { error: "world_full" };
    let issued = null;
    if (!known) {
      issued = issueIdentity(this.ledger, firmId);
      newcomer.count();
    }
    const { person, firmId: written } = this.ledger.whoIs(known ? token : issued.token, this.id);
    if (written !== firmId) this.ledger.bind(this.id, person, firmId);
    this.seat(firmId, send, close, person);
    return { firmId, issued };
  }

  // What the client needs to explain a refused attack, once with the welcome.
  streetRules() {
    return {
      streetAttacks: this.state.streetAttacks,
      landingProtectionTicks: this.rules.hq.landingProtectionTicks | 0,
    };
  }

  // Called from BOTH the pump and the wake path. The wake path is the one that
  // matters: dormancy adds the slept ticks in a single jump, so a world left
  // alone across its season end would otherwise come back still running a
  // season that expired days ago. A season a nobody attended must still end.
  checkSeason() {
    if (!isSeasonOver(this.state.tick, this.rules.season)) return null;
    return this.rotateSeason();
  }

  // The tick by the calendar. The state of a sleeping city gets there when it wakes.
  get today() {
    return this.state.tick + (this.sleepingSince === null ? 0 : elapsedTicks(this.now() - this.sleepingSince));
  }

  seasonEndedAsleep() {
    return this.sleepingSince !== null && isSeasonOver(this.today, this.rules.season);
  }

  // For whoever looks at it first (Q120). The next season begins then, and sleeps on.
  endSeasonAsleep() {
    if (this.seasonEndedAsleep()) { this.wake(); this.sleepIfEmpty(); }
  }

  rotateSeason() {
    const closing = this.standing({ inside: true });
    const standings = this.state.firms.map((f) => ({
      firmId: f.id, isAi: !!f.isAi,
      tierUnlocked: f.tierUnlocked | 0,
      recognition: f.recognition | 0,
      reputation: f.reputation | 0,
      ledger: this.ledgerOf(f.id),
    }));

    // Archive BEFORE the reset, or the standings dump records the empty world
    // it just created rather than the season that was played.
    const archive = {
      worldId: this.id, season: this.seasonNumber,
      seed: this.seed, endedAtTick: this.state.tick,
      days: closing.days, standings,
    };
    this.archives.push(archive);
    this.saves?.archive?.(archive);

    // D33: bank and tier unlocks reset with the world; recognition carries as
    // lifetime honour. D50 adds upgrades to the reset side of that line.
    if (this.ledger) this.ledger.rotateSeason(this.id);
    this.seasonNumber += 1;
    if (this.ledger?.setSeason) this.ledger.setSeason(this.id, this.seasonNumber);

    // A new seed, derived rather than random: season 2 of world "alpha" must be
    // the same city on every host that replays it, and `Math.random()` here
    // would make the world unreproducible from its config alone.
    this.seed = nextSeasonSeed(this.seed, this.seasonNumber);
    this.queue = [];
    this.kept.clear();
    this.away.clear();
    this.buildWorld();
    this.completedFor = this.completedKindFor = undefined;
    this.seatEverybodyAgain();
    this.population.observe(this.seats.size, this.absent());

    // Everyone seated is now standing in a world that no longer exists. Tell
    // them explicitly: a client whose agent and HQ silently vanished would look
    // exactly like a server crash.
    const opening = this.standing({ inside: true });
    for (const [firmId, seat] of this.seats) {
      try {
        // The archive stays on the server. It carries `isAi` and every Firm's
        // ledger, and D68 rules that the human/AI split is never disclosed and
        // standing is "yours, not theirs" — the client only reads closed/opened.
        seat.send({ type: "seasonRotated", closed: closing, opened: opening });
        // Which Firm he has now, and the city it is in.
        seat.send(this.welcomeFor(firmId));
      } catch { this.unseat(firmId, seat.send); }
    }
    this.save();
    return archive;
  }

  // A person who kept his number while the AI Firms changed theirs would be known by it.
  seatEverybodyAgain() {
    const seated = [...this.seats.values()];
    this.seats.clear();
    this.lastPerson.clear();
    for (const seat of seated) {
      const { id } = this.freeFirm();
      this.seats.set(id, seat);
      this.lastPerson.set(id, seat.person);
      if (seat.person) this.ledger?.bind(this.id, seat.person, id);
    }
  }

  // ── Sleep and waking (D3/D16) ───────────────────────────────────────────
  get isEmpty() {
    return !this.state.firms.some((f) => f.state !== 0 && !f.isAi)
      && this.seats.size === 0;
  }

  wake() {
    if (this.sleepingSince === null) return 0;
    const elapsedMs = Math.max(0, this.now() - this.sleepingSince);
    this.sleepingSince = null;
    this.unsure = this.calendar?.doubt ?? null;
    if (elapsedMs < 1000) return 0;
    // The ONE sanctioned clock entry (D16), stamped here and logged like any
    // other command so the sleep replays exactly.
    this.submit({ type: CMD_DORMANCY_TICK, elapsedMs });
    this.drain();
    // The sleep may have carried the world straight past its season end.
    this.checkSeason();
    return elapsedMs;
  }

  // Somebody came while the clock was not believed yet, and it was right: the days between
  // were part of the city's sleep. It ages by them when nobody is in the street.
  ageLate() {
    if (this.unsure?.settled !== undefined) {
      this.owedMs += this.unsure.settled;
      this.unsure = null;
    }
    if (!this.owedMs || this.state.firms.some((f) => f.state !== 0)) return;
    const elapsedMs = this.owedMs;
    this.owedMs = 0;
    this.run({ type: CMD_DORMANCY_TICK, elapsedMs });
    this.checkSeason();
  }

  sleepIfEmpty() {
    // An order that came in before the last one went is played first, by the next tick:
    // he may have landed (Q89 says the same of a shot).
    if (!this.isEmpty || this.sleepingSince !== null || this.queue.some((c) => c.type !== CMD_DISCONNECT)) return false;
    this.stop();
    this.drain();
    this.run({ type: CMD_FALL_ASLEEP });
    this.ageLate();
    this.unsure = null;
    this.sleepingSince = this.now();
    this.save();
    return true;
  }

  // ── The pump ────────────────────────────────────────────────────────────
  submit(command) {
    if (!validate(command)) return { error: "invalid_command" };
    this.queue.push(command);
    return { queued: true };
  }

  drain() {
    const events = [];
    while (this.queue.length) events.push(...this.play(this.queue.shift()));
    return events;
  }

  // One order, with what the ledger says at this moment, and its price at once: the next
  // one in the same tick finds the bank as this one left it. What the ledger does not pay
  // has not happened.
  play(command) {
    const order = this.asItStands(command), before = this.state;
    const events = this.run(order);
    const cost = this.costOf(order, events);
    if (cost > 0 && !this.ledger.spendBank(this.id, this.firmBehind(order).id, cost, this.firmBehind(order).upgrades)) {
      this.state = before;
      this.commandLog.pop();
      return [{ type: "rejected", command: COMMAND_NAMES[order.type], reason: "cannot_afford", firmId: this.firmBehind(order).id }];
    }
    if (cost > 0) this.saveDue = true;
    this.settle(events);
    return events;
  }

  firmBehind(command) {
    return this.state.firms[command.firmId ?? this.state.agents[command.agentId]?.firmId];
  }

  asItStands(command) {
    if (command.type === CMD_DROP_IN) {
      const { cellX, cellY } = this.ground.landable(this.state, command, this.pick);
      return { ...command, cellX, cellY, ...(this.ledger && { ledger: this.ledgerOf(command.firmId) }) };
    }
    const firm = FROM_THE_BANK.includes(command.type) && this.ledger ? this.firmBehind(command) : null;
    return firm && !firm.isAi ? { ...command, bank: this.ledger.firmRecord(this.id, firm.id).bank } : command;
  }

  // What the bank owes for an order. An AI's comes without a bank: it pays from its cache, in
  // the engine.
  costOf(order, events) {
    if (!(order.bank > 0) || !this.ledger) return 0;
    return events.reduce((sum, e) => sum + Math.max(0, e.cost | 0), 0);
  }

  // The state is replaced only by a command that played to its end, so one that
  // fails leaves the world as it was, and is not in the log a replay reads.
  run(command) {
    try {
      this.state = apply(this.state, command);
    } catch (err) {
      console.error(`world ${this.id}: a command of type ${command.type} failed and was left out:`, err);
      return [];
    }
    this.commandLog.push(command);
    return this.state.events;
  }

  // What an order of a person's changes outside the simulation, besides money.
  settle(events) {
    for (const e of events) {
      if (e.type === "firmDeployed") {
        this.keep(e.firmId);
        if (this.ledger?.waitingFor(this.id, e.firmId).sortieLost) this.ledger.tellLater(this.id, e.firmId, { sortieLost: undefined });
        this.saveDue = true;
      }
      if (e.type === "agentRedropped" && !this.state.firms[e.firmId].isAi && e.reputationCost) {
        this.ledger?.spendStanding(this.id, e.firmId, e.reputationCost);
        this.saveDue = true;
      }
      // Q107: what it cost him to shoot at a partner.
      if (e.type === "pactBroken" && !this.state.firms[e.byFirmId].isAi) {
        this.ledger?.spendStanding(this.id, e.byFirmId, e.reputationCost);
        this.saveDue = true;
      }
      if (e.type === "firmExtracted") {
        this.sendDebrief(e.firmId, {
          firmId: e.firmId, banked: e.banked | 0, emergency: e.emergency | 0,
          recognition: this.state.firms[e.firmId]?.recognition | 0,
          reputationDelta: e.emergency
            ? this.rules.hq.reputation.emergencyEvac : this.rules.hq.reputation.cleanExtract,
          tierUnlocked: this.state.firms[e.firmId]?.tierUnlocked | 0,
          // D69. THIS is the debrief that reaches the ledger in production —
          // hq.js builds its own, but the server rebuilds from state here, so a
          // field added only there would never be persisted. `extractHq`
          // deliberately leaves this counter alone, which is what makes it
          // readable after the extraction has already applied.
          completedThisTier: this.state.firms[e.firmId]?.completedThisTier | 0,
          contractsCompleted: this.completedFor?.get(e.firmId) ?? 0,
          // CI-4: the same count, split by contract type, for the career panel.
          // Derived from the events rather than restated: a tool that
          // enumerates what the engine also enumerates measures the wrong game,
          // and the pacing instruments already taught that lesson the hard way.
          completedByKind: (this.completedKindFor?.get(e.firmId) ?? []).slice(),
        });
        this.completedFor?.set(e.firmId, 0);
        this.completedKindFor?.delete(e.firmId);
      }
    }
  }

  tick() {
    this.ageLate();
    this.takeHome();
    const events = this.drain();
    const ai = stepAiFirms(this.state, this.rules, apply);
    this.state = ai.state;
    for (const e of ai.events) events.push(e);
    this.commandLog.push({ type: CMD_ADVANCE_TICK });
    this.state = apply(this.state, { type: CMD_ADVANCE_TICK });
    for (const e of this.state.events) events.push(e);
    this.count(events);
    // The dropship lands by itself. `evacReady` means the hold succeeded; the
    // AI issues its own extract, but a human seat has no client code that ever
    // sent CMD_EXTRACT — the beacon hung at "ETA: 0 SECONDS" forever (playtest
    // 3). Enqueued as a real command so the log replays it; deduped because
    // evacReady re-fires every tick while the beacon stands at zero.
    for (const e of events) {
      if (e.type !== "evacReady") continue;
      const firm = this.state.firms[e.firmId];
      if (!firm || firm.isAi) continue;
      if (this.queue.some((c) => c.type === CMD_EXTRACT && c.firmId === e.firmId)) continue;
      this.queue.push({ type: CMD_EXTRACT, firmId: e.firmId });
    }
    this.broadcast(events);
    // After the broadcast: the last view of a season should be the season's
    // last view, not the empty world that replaces it.
    this.checkSeason();
    this.sleepIfEmpty();
    if (this.saveDue || this.steady() - this.savedAt >= this.saveMs) this.save();
    return events;
  }

  // What each person's Firm has completed since it landed, for its debrief. A contract is
  // completed by the world tick, so the events of the queue alone do not have it.
  count(events) {
    for (const e of events) {
      if (e.type !== "contractCompleted" || this.state.firms[e.firmId].isAi) continue;
      this.completedFor ??= new Map();
      this.completedFor.set(e.firmId, (this.completedFor.get(e.firmId) ?? 0) + 1);
      this.completedKindFor ??= new Map();
      const byKind = this.completedKindFor.get(e.firmId) ?? [];
      while (byKind.length <= e.kind) byKind.push(0);
      byKind[e.kind] += 1;
      this.completedKindFor.set(e.firmId, byKind);
    }
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), this.tickMs);
    if (this.timer.unref) this.timer.unref();
  }

  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  // ── Seats ───────────────────────────────────────────────────────────────
  // One connection per Firm, known by its `send`. The newest has the seat. The
  // one before it is told why, then closed (Q100); its client waits to be asked.
  seat(firmId, send, close = () => {}, person = null) {
    const slept = this.sleepingSince !== null;
    this.wake();
    const before = this.seats.get(firmId);
    this.seats.set(firmId, { send, close, person });
    this.markBack(firmId);
    this.lastPerson.set(firmId, person);
    // A connection has one seat: saying hello for another Firm leaves the first.
    for (const other of [...this.seats.keys()]) if (other !== firmId) this.unseat(other, send);
    if (slept) this.population.restart(this.seats.size, this.absent());
    else this.population.observe(this.seats.size, this.absent());
    if (before && before.send !== send) {
      before.send({ type: "error", reason: "seat_taken" });
      before.close();
    }
    this.start();
    // At once, because the welcome view is built next; a departure the pump has
    // not seen yet must then not follow it.
    this.queue = this.queue.filter((c) => c.type !== CMD_DISCONNECT || c.firmId !== firmId);
    this.run({ type: CMD_RECONNECT, firmId });
  }

  holdsSeat(firmId, send) {
    return this.seats.get(firmId)?.send === send;
  }

  // Which Firm a connection plays. It may be another one after a season.
  firmOf(send) {
    for (const [firmId, seat] of this.seats) if (seat.send === send) return firmId;
    return null;
  }

  // A connection has gone. Only the one in the seat takes the player with it.
  unseat(firmId, send) {
    if (!this.holdsSeat(firmId, send)) return;
    this.seats.delete(firmId);
    if (this.kept.has(firmId)) this.markAway(firmId);
    this.population.observe(this.seats.size, this.absent());
    // D31: 120s of grace before the world treats them as gone. The world does
    // NOT pause. Queued like any command, so a shot that arrived before he left
    // is played before he left (Q89).
    this.submit({ type: CMD_DISCONNECT, firmId });
    this.sleepIfEmpty();
  }

  // The same for everybody and at all times, but for his own tier, the heat bands and how
  // much work there is (server/ground.js).
  dropZoneReply(firmId) {
    const districts = this.districtSummary(firmId), auto = this.autoDropZone(firmId);
    const pick = this.ground.picks.find((p) => p.districtId === auto?.districtId);
    return {
      type: "dropZones", zones: this.ground.offered, auto, tiles: this.clientTiles(), districtMap: this.clientDistricts(),
      picks: this.ground.picks, autoLanding: pick ? { cellX: pick.landingX, cellY: pick.landingY } : null, districts,
    };
  }

  dropZones() { return this.ground.zones; }

  autoDropZone(firmId) { return this.ground.auto(this.districtSummary(firmId)); }

  // The terrain, sent once at drop-in time. It is static world data — the
  // client cannot derive it and re-sending it every tick would be absurd.
  clientTiles() {
    return Array.from(this.state.map.cells);
  }

  // District identity for the terrain look (playtest 5). Terrain-static like
  // the tiles: which cell belongs to which district, and each district's
  // trait — nothing here is fog-gated or private.
  clientDistricts() {
    return {
      owner: this.state.districtOwner ? Array.from(this.state.districtOwner) : null,
      traits: this.state.districts.map((d) => d.trait),
    };
  }

  districtSummary(firmId) {
    const firm = this.state.firms[firmId];
    const tier = firm?.tierUnlocked ?? 1;
    const counts = new Map();
    // Work, taken or not: one job fewer would tell where a rival is going. What a Firm owes
    // for its own prisoners is nobody else's business.
    for (const c of this.state.contractPool) {
      if (c.tier > tier || (c.recoverAgentId >= 0 && c.reservedBy !== firmId)) continue;
      counts.set(c.districtId, (counts.get(c.districtId) ?? 0) + 1);
    }
    const bands = this.rules.detection.heat.fuzzBands;
    return this.state.districts.map((d) => ({
      id: d.id, trait: d.trait, coreX: d.coreX, coreY: d.coreY,
      contracts: counts.get(d.id) ?? 0,
      heatBand: d.heat >= bands[1] ? 2 : d.heat >= bands[0] ? 1 : 0,
    }));
  }

  viewFor(firmId) {
    const view = buildView(this.state, firmId, this.rules.detection);
    // The bank rides on the view (playtest 5): a player who cannot SEE their
    // money reads every refused purchase as "cannot do any actions".
    if (this.ledger) view.bank = this.ledger.firmRecord(this.id, firmId).bank;
    // What bail would cost, priced HERE for the same reason the bank is: the
    // formula needs the ledger balance, which the reducer is never allowed to
    // read. Straight from the engine's own bailQuote, so the capture overlay
    // quotes exactly what CMD_PAY_BAIL will charge (playtest 13, finding 2).
    const firm = this.state.firms[firmId];
    if (firm) {
      view.bailCost = bailQuote(firm, this.rules.combat, view.bank ?? 0).cost;
    }
    return view;
  }

  // A debrief is the payoff beat the whole session builds toward (S05). It is
  // delivered directly to the extracting seat, because by the time it exists
  // that Firm has no agent and no HQ, so nothing else would carry it.
  // It is written whether anybody is there or not; who is not gets it when he comes.
  sendDebrief(firmId, debrief) {
    const seat = this.seats.get(firmId);
    const led = this.ledger ? this.ledger.applyDebrief(this.id, debrief, this.state.tick, this.personOf(firmId)) : null;
    this.saveDue = true;
    let told = false;
    try {
      told = !!seat && seat.send({ type: "debrief", debrief, ledger: led }) !== false;
    } catch { this.unseat(firmId, seat.send); }
    if (!told) this.ledger?.tellLater(this.id, firmId, { debrief });
  }

  // It went out on a line that was dead already. He may be back by now, on another.
  tellAgain(debrief) {
    const { firmId } = debrief, seat = this.seats.get(firmId);
    if (!this.kept.has(firmId) || seat?.send({ type: "debrief", debrief, ledger: this.ledgerOf(firmId) })) return;
    this.ledger?.tellLater(this.id, firmId, { debrief });
  }

  // The debrief he was not there for, once.
  takeDebrief(firmId) {
    const { debrief } = this.ledger?.waitingFor(this.id, firmId) ?? {};
    if (!debrief) return null;
    this.ledger.tellLater(this.id, firmId, { debrief: undefined });
    return { type: "debrief", debrief, ledger: this.ledgerOf(firmId) };
  }

  broadcast(events) {
    const ownerOf = (agentId) => this.state.agents[agentId]?.firmId ?? -1;
    for (const [firmId, seat] of this.seats) {
      const sees = sightOf(this.state, firmId);
      const mine = events
        .filter((e) => relevantTo(e, firmId, ownerOf, sees))
        .map((e) => this.eventFor(e, firmId)).filter(Boolean);
      try {
        seat.send({ type: "view", view: this.viewFor(firmId), events: mine });
      } catch {
        this.unseat(firmId, seat.send);      // a dead socket is not an error here
      }
    }
  }

  // D20: the exact heat of a district is bought knowledge, in an event no less
  // than in the view. Everybody else is told the band, when it is another. null: nothing.
  eventFor(event, firmId) {
    // That there is a rival, never which one (8g).
    if (event.firmIds) { const { firmIds, ...rest } = event; return rest; }
    if (event.type === "contractLost") { const { toFirmId, ...rest } = event; return rest; }
    // By whom, only an AI Firm can be (engine/raids.js), so it is not said (D68).
    if (RAID_EVENTS.includes(event.type)) { const { byFirmId, ...rest } = event; return rest; }
    // By whom he is not told (D96, D98); the looter is, or his page would not know that it was he.
    if (["cacheLooted", "perimeterAlarm"].includes(event.type) && event.firmId === firmId) { const { byFirmId, ...rest } = event; return rest; }
    if (event.type !== "heatChanged") return event;
    if (hasHeatIntel(this.state, this.state.firms[firmId], event.districtId)) return event;
    // Within its band it says nothing, or he would know that something has just happened there.
    const heatBand = heatBandFor(event.heat, this.rules.detection);
    if (heatBand === heatBandFor(event.heat - event.delta, this.rules.detection)) return null;
    return { type: event.type, districtId: event.districtId, heatBand };
  }

  // How long there is still to say so goes by the server's clock: a browser's may be wrong.
  newEraSoon() {
    const { at, isDay, over } = this.newEra ?? {}, leftMs = over - this.now();
    return leftMs > 0 ? { at, isDay, leftMs } : null;
  }

  briefingFor(firmId) {
    const led = this.ledgerOf(firmId);
    return {
      worldId: this.id,
      tick: this.state.tick,
      ledger: led,
      // The city was begun again while he was in it. Until he lands once more.
      sortieLost: !!this.ledger?.waitingFor(this.id, firmId).sortieLost,
      newEra: this.newEraSoon(),
      news: worldNews(this.state, led?.lastExtractTick ?? 0, this.rules.detection, firmId),
      activeFirms: this.state.firms.filter((f) => f.state !== 0).length,
      contracts: this.state.contractPool.filter((c) => c.acceptedBy < 0).length,
      // D50: the briefing is read on the splash screen BEFORE dropping in,
      // which makes it the right carrier for the disclosure. A player deciding
      // whether to join should not have to go and find a server list.
      standing: this.standing({ inside: true }),
    };
  }

  // Everything a seat is given to begin with. The socket adds the token.
  welcomeFor(firmId) {
    return {
      type: "welcome",
      firmId,
      briefing: this.briefingFor(firmId),
      view: this.viewFor(firmId),
      // Terrain rides along with the welcome as well as the drop-zone
      // reply: a RECONNECTING player never asks for drop zones, so without
      // this their map would render blank forever.
      tiles: this.clientTiles(),
      districtMap: this.clientDistricts(),
      // Dialogue and shop content, plus the disguise portraits. Static
      // content, so it ships once with the welcome rather than per tick.
      // City Info: the curated Firm names. The ROSTER is lawful under the
      // 2026-08-28 ruling (a Firm operating in a city is not a secret);
      // everything locating or specific stays gated in the view.
      content: { payloads: this.rules.payloads, disguises: this.rules.disguises,
        firms: this.rules.firms, items: itemCatalog(this.rules.combat), street: this.streetRules() },
      ruleset: this.rules.version,
    };
  }

  stateHash() { return hashState(this.state); }
}

// An event reaches a seat only if it concerns them. A rival's burn is their
// business; your own perimeter alarm is very much yours.
//
// `ownerOf(agentId)` names an agent's Firm; `sees(cellX, cellY)` is what this
// Firm can make out right now.
export function relevantTo(event, firmId, ownerOf = null, sees = null) {
  const mine = (agentId) => agentId !== undefined && !!ownerOf && ownerOf(agentId) === firmId;

  // Between two Firms: both parties, and nobody else. A pact running out was
  // broadcast, which told everybody who had been allied with whom.
  if (event.firmA !== undefined) return event.firmA === firmId || event.firmB === firmId;
  // Whoever takes a prisoner or empties a tent is told, like the Firm that lost him.
  if (["agentCaptured", "cacheLooted"].includes(event.type) && event.byFirmId === firmId) return true;
  // Everybody racing for the job (8g).
  if (event.firmIds !== undefined) return event.firmIds.includes(firmId);
  // Everything addressed to one Firm. A rejection is one of these: whoever
  // pressed the button must hear why nothing happened (playtest 1), and it is
  // nobody else's business what he tried.
  if (event.firmId !== undefined) return event.firmId === firmId;
  if (event.byFirmId !== undefined) {
    return event.byFirmId === firmId || event.againstFirmId === firmId;
  }
  // An event that names only AGENTS belongs to their firms: whoever acted and
  // whoever it was done to. Before this resolver, waitedForDark /
  // assetExtracted / surveillancePass / areaAlarm carried no firmId and were
  // silently DROPPED.
  if (mine(event.agentId) || mine(event.byAgentId) || mine(event.targetAgentId)) return true;
  // A shot is seen by everybody who can see the shooter.
  if (event.type === "shotFired" && sees) {
    return sees(worldToCellFloor(event.fromX), worldToCellFloor(event.fromY));
  }
  // World-scale events everyone may see.
  return ["heatChanged", "dormancyApplied"].includes(event.type);
}
