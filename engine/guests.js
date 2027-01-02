// engine/guests.js — the guests of a place that is open (S17, IN-8, D104).
//
// Six kinds of place have hours, by the world's clock, and while one is open there are people in it. A guest
// notices a drawn weapon, a man put down and hands at work on the objective, near him and in sight, and nothing
// else. Then he runs for the door, and if he gets out the alarm goes up one stage. He never fights, nobody can
// hurt him (D6), and a stunner stops him for a while. Who stands among guests is noticed half as fast.
//
// Guests move only while the compound is awake. For `stayTicks` after the last man has left they stay who and where they
// are, and after that whoever goes in finds others. Every number is in data/areas.json, every throw from the state's own
// stream: seed and tick are sent to everybody (S11).

import { findPath } from "./pathfind.js";
import { hasLineOfSight } from "./detection.js";
import { lightPhase } from "./season.js";
import { placesOf } from "./places.js";
import { mix32, sfc32Next } from "../shared/prng.js";
import { AGENT_ACTIVE, STANCE_HURRY } from "./state.js";

const DOOR = 5, WALL = 4;               // areas.js, which imports this file
const apart = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

function roll(state, [lo, hi]) {
  const { value, nextState } = sfc32Next(state.rng);
  state.rng = nextState;
  return lo + (value % (hi - lo + 1));
}

// ── Hours ──────────────────────────────────────────────────────────────────
// Day is 0 to 1000, night 1000 to 2000. How many guests there may be now, or null: shut, or no place for guests.
function guestsAt(place, tick, rules) {
  const { hours, count } = rules.areas.guests, own = hours[place];
  if (!own) return null;
  const { night, phaseMille } = lightPhase(tick, rules.season.dayNight), at = night * 1000 + phaseMille;
  if (at < own.from || at >= own.to) return null;
  return night && own.atNight ? own.atNight : count;
}

const placeOf = (state, siteId) => placesOf(state.sites, state.districts.map((d) => d.trait)).get(siteId);

// Map of site id -> 1 open, 0 shut, -1 a place without hours. What the board says.
export function openSites(state) {
  const places = placesOf(state.sites, state.districts.map((d) => d.trait)), { hours } = state.rules.areas.guests;
  return new Map(state.sites.map(({ id }) => [id, !hours[places.get(id)] ? -1 : guestsAt(places.get(id), state.tick, state.rules) ? 1 : 0]));
}

// ── Where a guest may be ───────────────────────────────────────────────────
// The floor one comes to from the street without going through a door, as a map in which everything else is wall, and
// the spots on it where he may stop: never at the way in, and never where he would have the work at the objective
// before his eyes, or it could not be done while the place is open. In a bank it ends at the counter (`fromRow`).
export function guestFloor(grid, place, cfg) {
  const { width: w, height: h, guests } = cfg, { tiles, objective } = grid, open = new Uint8Array(w * h), queue = [], first = (guests.fromRow[place] ?? 1) * w;
  const enter = (i) => { if (i >= first && !open[i] && tiles[i] !== WALL && tiles[i] !== DOOR) { open[i] = 1; queue.push(i); } };
  for (let x = 1; x < w - 1; x++) enter((h - 2) * w + x);
  for (const i of queue) for (const j of [i - 1, i + 1, i - w, i + w]) enter(j);
  const doors = Array.from({ length: w }, (_, x) => x).filter((x) => tiles[(h - 1) * w + x] === DOOR).map((x) => ({ x, y: h - 1 }));
  const map = { width: w, height: h, cells: Array.from(tiles, (t, i) => (open[i] || i >= (h - 1) * w ? t : WALL)) };
  const plan = { width: w, height: h, cells: tiles }, work = [];
  for (let y = objective.y - 1; y <= objective.y + 1; y++) for (let x = objective.x - 1; x <= objective.x + 1; x++) if (tiles[y * w + x] !== WALL) work.push({ x, y });
  const spots = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (!open[y * w + x] || doors.some((d) => apart(x, y, d.x, d.y) <= 1)) continue;
    if (!work.some((c) => apart(x, y, c.x, c.y) <= guests.noticeCells && hasLineOfSight(plan, x, y, c.x, c.y))) spots.push({ x, y });
  }
  return { map, doors, spots };
}

// ── Coming and going ───────────────────────────────────────────────────────
// A number that says nothing. One that counted told whoever came in how many had been there, and a gap in it that somebody
// had run (D68: rival intel is earned). Out of two throws, because what is sent must not show the dice themselves.
function numberFor(state, area) {
  for (;;) {
    const id = mix32((mix32(roll(state, [0, 0xfffffffe])) ^ roll(state, [0, 0xfffffffe])) >>> 0) >>> 8;
    if (!area.guests.some((g) => g.id === id)) return id;
  }
}

// In the order of their numbers, not in that of their coming.
function comeIn(state, area, { x, y }, restTicks) {
  const id = numberFor(state, area);
  area.guests.push({ id, x, y, facing: 1, cool: 0, toX: x, toY: y, restUntil: state.tick + restTicks, runs: 0, stunnedUntil: 0 });
  area.guests.sort((a, b) => a.id - b.id);
}

export function forgetGuests(area) {
  Object.assign(area, { guests: [], guestsDue: 0, guestsUntil: 0, nextGuestAt: 0 });
}

// Whoever goes in first finds them in their places.
export function seatGuests(state, area, grid, cfg) {
  const place = placeOf(state, area.siteId), band = guestsAt(place, state.tick, state.rules);
  forgetGuests(area);
  if (!band) return;
  area.guestsUntil = state.tick + cfg.guests.stayTicks;
  const { spots } = guestFloor(grid, place, cfg);
  for (let n = roll(state, band); n > 0 && spots.length; n--) comeIn(state, area, spots.splice(roll(state, [0, spots.length - 1]), 1)[0], roll(state, cfg.guests.restTicks));
}

const isStunned = (state, guest) => guest.stunnedUntil > state.tick;
export const isUneasy = (state, area) => area.guests.some((g) => g.runs || isStunned(state, g));

// ── What he notices ────────────────────────────────────────────────────────
const notices = (plan, { noticeCells }, guest, x, y) => apart(guest.x, guest.y, x, y) <= noticeCells && hasLineOfSight(plan, guest.x, guest.y, x, y);

function whatAlarms(state, area, guest, occupants, plan, numbers, isAtWork) {
  const up = occupants.filter((a) => a.state === AGENT_ACTIVE && notices(plan, numbers, guest, a.areaCol, a.areaRow));
  if (up.some((a) => a.drawn !== 0)) return "weapon";
  if (area.guards.some((g) => g.downedUntil > state.tick && notices(plan, numbers, guest, g.x, g.y))) return "down";
  return up.some(isAtWork) ? "work" : null;
}

function startRunning(state, area, guest, reason, firmIds) {
  guest.runs = 1;
  state.events.push({ type: "guestAlarmed", areaId: area.id, guestId: guest.id, reason, firmIds });
}

// An operative who is put down lies in the street in the same moment (areas.js), so who saw it is asked then and there.
export function alarmedByFall(state, area, plan, { x, y }, occupants, { guests: numbers }) {
  for (const g of area.guests) if (!g.runs && !isStunned(state, g) && notices(plan, numbers, g, x, y)) startRunning(state, area, g, "down", firmsIn(occupants));
}

// Whoever ran out is missed: while it is open and quiet somebody new comes in now and then, up to the fewest there may be.
function isNewOneDue(state, area, band, { refillTicks }) {
  if (area.guests.length + area.guestsDue >= band[0] || area.alarmStage > 0 || isUneasy(state, area)) area.nextGuestAt = 0;
  else if (!area.nextGuestAt) area.nextGuestAt = state.tick + roll(state, refillTicks);
  else if (state.tick >= area.nextGuestAt) { area.nextGuestAt = 0; return true; }
  return false;
}

// One tick of everybody. Says how many got out who were running.
export function stepGuests(state, area, grid, occupants, cfg, isAtWork) {
  const place = placeOf(state, area.siteId), { guests: numbers } = cfg;
  if (!numbers.hours[place]) return 0;
  const band = guestsAt(place, state.tick, state.rules);
  if (occupants.length) area.guestsUntil = band ? state.tick + numbers.stayTicks : 0;
  if (!band) Object.assign(area, { guestsDue: 0, nextGuestAt: 0 });
  else if (!guestsAt(place, state.tick - 1, state.rules)) area.guestsDue = roll(state, band);     // it opens with somebody inside
  const comes = !!band && isNewOneDue(state, area, band, numbers);
  if (!area.guests.length && !area.guestsDue && !comes) return 0;
  const { map, doors, spots } = guestFloor(grid, place, cfg), plan = { width: cfg.width, height: cfg.height, cells: grid.tiles };
  if (comes) comeIn(state, area, doors[0], 0);
  if (area.guestsDue > 0 && state.tick % numbers.arriveTicks === 0) { area.guestsDue -= 1; comeIn(state, area, doors[0], 0); }
  let gotOut = 0, staying = 0;
  const gone = new Set();
  for (const g of area.guests) {
    if (isStunned(state, g)) continue;
    const why = g.runs ? null : whatAlarms(state, area, g, occupants, plan, numbers, isAtWork);
    if (why) startRunning(state, area, g, why, firmsIn(occupants));
    const leaves = g.runs || !band || ++staying > band[1];
    g.cool += 1;
    if (g.cool < (g.runs ? numbers.runTicks : numbers.strollTicks)) continue;
    g.cool = 0;
    if (leaves) {
      if (g.y === cfg.height - 1) { gone.add(g); gotOut += g.runs; continue; }
      Object.assign(g, { toX: doors[0].x, toY: doors[0].y });
    } else if (g.x === g.toX && g.y === g.toY) {
      if (state.tick < g.restUntil) continue;
      const to = spots[roll(state, [0, spots.length - 1])];
      Object.assign(g, { toX: to.x, toY: to.y, restUntil: state.tick + roll(state, numbers.restTicks) });
    }
    const [step] = findPath(map, g.x, g.y, g.toX, g.toY);
    if (!step) continue;
    g.facing = step.x > g.x ? 0 : step.x < g.x ? 2 : step.y < g.y ? 1 : 3;
    g.x = step.x; g.y = step.y;
  }
  area.guests = area.guests.filter((g) => !gone.has(g));
  return gotOut;
}

// Nobody is fogged in a compound: everybody in it sees a guest run.
export const firmsIn = (occupants) => [...new Set(occupants.map((a) => a.firmId))];

// ── Among guests ───────────────────────────────────────────────────────────
// The one rule for everybody: the guards ask it, the AI Firms do, and the page is told. Guests who run or stand
// stunned are no company, and neither has any who has a weapon out or is in a hurry. `companyNeedsLine`: nor is a guest
// behind a wall (`plan` is the compound's floor).
export function isAmongGuests(state, area, agent, { guests: { companyCells, companyOf, companyNeedsLine } }, plan) {
  const isNear = (g) => apart(g.x, g.y, agent.areaCol, agent.areaRow) <= companyCells
    && (!companyNeedsLine || hasLineOfSight(plan, g.x, g.y, agent.areaCol, agent.areaRow));
  return agent.drawn === 0 && agent.stance !== STANCE_HURRY && area.guests.filter((g) => !g.runs && !isStunned(state, g) && isNear(g)).length >= companyOf;
}
