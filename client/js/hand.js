// client/js/hand.js — the weapon in the hand, as a player sees it (WH-1,
// specs/10 section 6; S04, S12). Pure: views and events in, decisions out.
//
// THE ENGINE ANSWERS, THIS FILE ONLY SAYS IT. Who can be hit, and why not, comes
// from `aim[]`; whether a command was allowed comes back as `rejected`. Nothing
// here works out a range, a line of fire or a protection for itself, so what the
// player is shown cannot disagree with what happens to his shot.

import { areaView, ownAgent } from "./models.js";

const CMD_USE_ITEM = 30, CMD_DRAW = 38, CMD_HOLSTER = 39, CMD_STANDOFF_CHOICE = 50;
const TICKS_PER_SECOND = 10, DISRUPTOR = 1;

// The operative who may hold something: on his feet and on the street. In a
// building or a compound the engine refuses every item, so there is no button.
export function armedAgent(view) {
  const a = ownAgent(view);
  return a && a.state === 1 && !(a.insideAreaId >= 0) && !(a.insideBuildingId >= 0) ? a : null;
}

// In a compound the stunner works, on guests (D104): while there are any, or as long as he has something to put away.
export function amongGuests(view) {
  const a = ownAgent(view), area = areaView(view)?.area;
  return area && a.state === 1 && (area.guests?.length || a.drawn) ? a : null;
}

// Who has a weapon out, wherever he stands.
export const isDrawn = (view) => !!(armedAgent(view) ?? amongGuests(view))?.drawn;

// One row per item that is held to be used. `busy` is 0..1 of the item's own
// time and is shared by all of them (Q76): both buttons run down together.
export function handSlots(view, items) {
  const street = armedAgent(view), agent = street ?? amongGuests(view);
  if (!agent) return [];
  const longest = Math.max(1, ...(items ?? []).map((i) => i.ticks));
  return (items ?? []).filter((i) => i.needsDrawn && (street || i.slot === DISRUPTOR && areaView(view).area.guests.length || agent.drawn === i.slot + 1)).map(({ slot, key }) => {
    const drawn = agent.drawn === slot + 1, waits = agent.itemReadyIn | 0, held = agent[key];
    return {
      slot, nameKey: `item.${key}`, drawn,
      stateKey: held?.charges === 0 ? "hand.empty" : waits > 0 ? "hand.busy" : held?.nextIn > 0 ? "hand.loading" : drawn ? "hand.ready" : "hand.holstered",
      seconds: (waits / TICKS_PER_SECOND).toFixed(1),
      busy: Math.min(1, waits / longest),
      // What it still holds, for the one item that runs out (D95). A phone's button has one line for it all.
      charge: held ? { left: held.charges, of: held.of, seconds: secondsOf(held.nextIn) } : null,
      command: drawn ? { type: CMD_HOLSTER, agentId: agent.id } : { type: CMD_DRAW, agentId: agent.id, slot },
    };
  });
}

// ── Aim ────────────────────────────────────────────────────────────────────
// Everybody who can be hit is marked. Somebody who cannot is marked while he is
// near enough to be in the picture, with the reason.
const AIM_NEAR_CELLS = 5, AIM_AT_MOST = 6;

export function aimMarks(view) {
  const street = armedAgent(view), agent = street ?? amongGuests(view);
  if (!agent || !agent.drawn) return [];
  const here = street ? [Math.floor(agent.x / 256), Math.floor(agent.y / 256)] : [agent.areaCol, agent.areaRow];
  // The engine's aim says who is in reach; whether anything is left to fire is in the charges.
  const empty = agent.drawn - 1 === DISRUPTOR && agent.disruptor?.charges === 0;
  return (agent.aim ?? [])
    .map((t) => ({ ...t, blocked: t.blocked || (empty ? "no_charge" : t.blocked), slot: agent.drawn - 1, away: Math.abs(t.cellX - here[0]) + Math.abs(t.cellY - here[1]) }))
    .filter((t) => !t.blocked || t.away <= AIM_NEAR_CELLS)
    .sort((a, b) => (a.blocked ? 1 : 0) - (b.blocked ? 1 : 0) || a.away - b.away || a.id - b.id)
    .slice(0, AIM_AT_MOST);
}

const AIM_REASONS = ["out_of_range", "no_line_of_fire", "street_attacks_off", "target_protected"];
export function aimLabelKey({ kind, blocked }) {
  if (!blocked) return kind === "patrol" || kind === "guest" ? "aim.stun" : "aim.fire";
  if (blocked === "no_charge") return "aim.no_charge";
  return `aim.${AIM_REASONS.includes(blocked) ? blocked : "blocked"}`;
}

// Two cells is as far as a street picture reaches, so a target can stand past its
// edge. Its mark then waits at the edge, where a tap still finds it — and beside
// the buttons, never under one (`buttons`: their rectangles in the picture).
const EDGE = { side: 52, top: 24, foot: 40 }, CLEAR = 24;
export function insidePicture(point, width, height, buttons = []) {
  let sx = Math.max(EDGE.side, Math.min(width - EDGE.side, point.sx));
  let sy = Math.max(EDGE.top, Math.min(height - EDGE.foot, point.sy));
  const under = () => buttons.find((b) =>
    sx > b.left - CLEAR && sx < b.right + CLEAR && sy > b.top - CLEAR && sy < b.bottom + CLEAR);
  // Toward the middle first; between two columns with no room, down past them.
  for (let i = 0; i < 12; i++) {
    const b = under();
    if (!b) break;
    if (i < 4) sx = (b.left + b.right) / 2 > width / 2 ? b.left - CLEAR : b.right + CLEAR;
    else sy = b.bottom + CLEAR;
  }
  return { sx, sy };
}

// What is written at a mark is never cut off at the edge of the picture and lies under no button (`buttons`, as above): it gives way sideways, and
// where that would take it off its mark, down.
const GAP = 4;
export function labelPlace({ sx, sy }, { width, height }, across, buttons = []) {
  const wide = width / 2, high = height / 2, whole = (x) => Math.max(wide + GAP, Math.min(across - wide - GAP, x));
  let x = whole(sx), y = sy;
  for (let i = 0; i < 4; i++) {
    const b = buttons.find((r) => x + wide > r.left - GAP + 1 && x - wide < r.right + GAP - 1 && y + high > r.top - GAP + 1 && y - high < r.bottom + GAP - 1);
    if (!b) break;
    const beside = [b.right + GAP + wide, b.left - GAP - wide].filter((to) => whole(to) === to && Math.abs(to - sx) < wide + CLEAR).sort((p, q) => Math.abs(p - sx) - Math.abs(q - sx));
    if (beside.length) [x] = beside; else y = b.bottom + GAP + high;
  }
  return { sx: x, sy: y };
}

// Two who stand together have a mark each, side by side, so that a finger can say which.
const APART = { x: 56, y: 30 };
export function apart(points) {
  const out = [];
  for (const p of points) {
    let { sx } = p;
    while (out.some((q) => Math.abs(q.sx - sx) < APART.x && Math.abs(q.sy - p.sy) < APART.y)) sx += APART.x;
    out.push({ ...p, sx });
  }
  return out;
}

// The marked target under a tap, or null. `points` carry screen places; a thumb
// is 44 pixels wide, hence the reach.
export function targetUnder(points, x, y, reach = 24) {
  let best = null, nearest = reach;
  for (const p of points) {
    const d = Math.hypot(p.sx - x, p.sy - y);
    if (d <= nearest) { nearest = d; best = p; }
  }
  return best;
}

// Aimed at a blocked target too: the view may be a tick old, a refusal costs
// nothing, and the answer is then the engine's own.
export function fireCommand(view, target) {
  const agent = armedAgent(view) ?? amongGuests(view);
  if (!agent || !agent.drawn) return null;
  // By name (Q86): whoever is marked is whoever is hit, whoever shares his cell.
  const whom = target.kind === "guest" ? { guestId: target.id } : target.kind === "patrol" ? { patrolId: target.id } : { targetAgentId: target.id };
  return { type: CMD_USE_ITEM, agentId: agent.id, slot: agent.drawn - 1, ...whom };
}

// Whether the muzzle may flash before the server has answered: only for a shot the
// view itself says will go. Anything else waits for the engine's word.
export function flashesNow(view, target) {
  const agent = armedAgent(view) ?? amongGuests(view);
  return !!agent?.drawn && !target.blocked && !(agent.itemReadyIn > 0);
}

// ── The suppressor (Q92) ───────────────────────────────────────────────────
// Worked with empty hands, so the engine sends no aim for it. The button shows
// when a rival on his feet is within the item's reach; everything else (is he
// protected, are your hands busy) is the engine's to refuse. Not in a standoff:
// there it can only fail and give you away (Q82).
export function suppressorUse(view, items) {
  const agent = armedAgent(view), item = (items ?? []).find((i) => !i.needsDrawn);
  if (!agent || !item || agent.drawn || view.standoff) return null;
  const cell = (v) => Math.floor(v / 256);
  const away = (r) => Math.abs(cell(r.x) - cell(agent.x)) + Math.abs(cell(r.y) - cell(agent.y));
  const [rival] = (view.rivals ?? []).filter((r) => r.state === 1 && away(r) <= item.range)
    .sort((a, b) => away(a) - away(b) || a.id - b.id);
  return rival ? { rivalId: rival.id,
    command: { type: CMD_USE_ITEM, agentId: agent.id, slot: item.slot, targetAgentId: rival.id } } : null;
}

// ── Protection (Q63, Q88) ──────────────────────────────────────────────────
// Landing protection ends with the player's own first hostile act, and drawing
// is one. So the first press only says so; the second one, soon after, does it.
export const WARN_MS = 5000;
export function hostileStep(armed, act, protectedTicks, now) {
  if (!(protectedTicks > 0)) return { go: true, armed: null };
  if (armed?.act === act && now < armed.until) return { go: true, armed: null };
  return { go: false, armed: { act, until: now + WARN_MS } };
}
export const secondsOf = (ticks) => Math.ceil((ticks | 0) / TICKS_PER_SECOND);

// What one press does: `command` to send, or `warn` to say first; `armed` is kept for
// the next press. `command` null: there is nothing to do, and nothing to warn about.
export function hostilePress(view, act, warnKey, command, armed, now) {
  if (!command) return { command: null, warn: null, armed };
  const ticks = ownAgent(view)?.protectedTicks ?? 0, step = hostileStep(armed, act, ticks, now);
  return { command: step.go ? command : null, armed: step.armed,
    warn: step.go ? null : { key: warnKey, seconds: secondsOf(ticks) } };
}
const harmless = (command, armed) => ({ command, warn: null, armed });

export function handPress(view, items, slot, armed, now) {
  const row = handSlots(view, items).find((r) => r.slot === slot);
  if (!row || row.drawn) return harmless(row?.command ?? null, armed);
  return hostilePress(view, `draw${slot}`, "hand.warn", row.command, armed, now);
}
// A patrol is nobody's operative, and neither is a guest.
export function firePress(view, target, armed, now) {
  const command = fireCommand(view, target);
  if (target.kind !== "agent") return harmless(command, armed);
  return hostilePress(view, "fire", "hand.warnFire", command, armed, now);
}
export function suppressPress(view, items, armed, now) {
  return hostilePress(view, "suppress", "hand.warnFire", suppressorUse(view, items)?.command ?? null, armed, now);
}
const CHOICE_ENGAGE = 0;
export function standoffPress(view, choice, armed, now) {
  const agent = ownAgent(view);
  if (!agent || !view.standoff) return harmless(null, armed);
  const command = { type: CMD_STANDOFF_CHOICE, agentId: agent.id, standoffId: view.standoff.id, choice };
  if (choice !== CHOICE_ENGAGE) return harmless(command, armed);
  return hostilePress(view, "engage", "hand.warnEngage", command, armed, now);
}

// ── What a shot did ────────────────────────────────────────────────────────
// The word shown at the place it happened, or null for other people's business.
export function shotWord(event, view) {
  const mine = (id) => (view?.agents ?? []).some((a) => a.id === id);
  if (event.type === "agentHurt" && mine(event.agentId)) {
    return { key: "shot.hurt", args: [event.condition], bad: true, agentId: event.agentId };
  }
  if (event.type === "agentSubdued" && mine(event.byAgentId)) {
    return { key: "shot.subdued", good: true, rivalId: event.agentId };
  }
  if (event.type === "subdueFailed" && mine(event.agentId)) {
    return { key: "shot.seenComing", bad: true, rivalId: event.targetAgentId };
  }
  if (event.type !== "shotFired") return null;
  if (mine(event.agentId)) {
    // Only the disruptor hits without a body to name: it works on patrols.
    if (!event.hit) return { key: "shot.miss" };
    return { key: event.targetAgentId >= 0 ? "shot.hit" : "shot.stunned", good: true };
  }
  return mine(event.targetAgentId) && !event.hit ? { key: "shot.missedYou" } : null;
}

// ── Refusals ───────────────────────────────────────────────────────────────
// `known(key)` says whether the catalogue has it. A reason nobody has written a
// line for still gets a sentence, never the engine's own word for it.
export function rejectionKey(reason, known) {
  const key = `reject.${reason}`;
  return known(key) ? key : "reject.other";
}
