// engine/combat.js — disable-only combat, downed state and capture (S04, D6).
//
// THE DOCTRINE: nothing is ever deleted. Agents are downed, they crawl, and
// they are rescued or captured. NPCs are subdued and wake later. There is no
// kill, no corpse, no removal — and test/guards.test.js enforces that no such
// event can be introduced.

import {
  AGENT_ACTIVE, AGENT_DOWNED, AGENT_HELD, DET_BURNED, DET_UNSEEN,
  STANCE_HURRY, STANCE_MOVE, resetHands, tileAt,
} from "./state.js";
import { agentCell, burnAgent, districtAt, hasLineOfSight, raiseHeat } from "./detection.js";
import { isPassable } from "./terrain.js";
import { clearCredentials } from "./access.js";
import { streetAttackRefusal } from "./protection.js";
import { worldToCellFloor, cellToWorld } from "../shared/fixedmath.js";

export const ITEM_SUPPRESSOR = 0;
export const ITEM_DISRUPTOR = 1;
export const ITEM_SIDEARM = 2;

const ITEM_KEYS = ["suppressor", "disruptor", "sidearm"];

function manhattanCells(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

// Damage lands as condition loss. When condition reaches zero the agent goes
// down — it does not die, and the distinction is the whole game's tone.
export function damageAgent(state, target, amount, cfg, detCfg) {
  if (target.state !== AGENT_ACTIVE) return;
  target.condition = Math.max(0, target.condition - amount);
  state.events.push({ type: "agentHurt", agentId: target.id, condition: target.condition });
  if (target.condition === 0) downAgent(state, target, detCfg);
}

export function downAgent(state, target, detCfg) {
  if (target.state !== AGENT_ACTIVE) return;
  target.state = AGENT_DOWNED;
  target.downTicks = 0;
  target.route = [];
  target.routeIdx = 0;
  resetHands(target);
  // A downed agent drops whatever it was carrying, where it falls.
  if (target.carryKind !== 0) {
    state.events.push({
      type: "carryDropped", agentId: target.id, kind: target.carryKind,
      cellX: worldToCellFloor(target.x), cellY: worldToCellFloor(target.y),
    });
    target.carryKind = 0;
    target.carryRef = -1;
  }
  state.events.push({ type: "agentDowned", agentId: target.id, firmId: target.firmId });
}

// At most one cell apart. Inside a compound everybody has the same cell of the street, so
// there the cells of the compound count, and nobody reaches through its wall.
function beside(a, b) {
  if (a.insideAreaId !== b.insideAreaId) return false;
  const [from, to] = a.insideAreaId < 0 ? [agentCell(a), agentCell(b)]
    : [{ x: a.areaCol, y: a.areaRow }, { x: b.areaCol, y: b.areaRow }];
  return manhattanCells(from, to) <= 1;
}

// Rescue: a friendly agent brings a downed one back to its feet.
export function rescueAgent(state, rescuer, target, cfg) {
  if (target.state !== AGENT_DOWNED) return "not_downed";
  if (rescuer.firmId !== target.firmId) return "not_friendly";
  if (!beside(rescuer, target)) return "not_adjacent";
  target.state = AGENT_ACTIVE;
  target.condition = Math.max(1, Math.trunc(cfg.conditionMax / 3));
  target.downTicks = 0;
  state.events.push({ type: "agentRescued", agentId: target.id, byAgentId: rescuer.id });
  return null;
}

// A rival takes him. The Authority's patrols have a rule of their own (stepArrests).
export function takePrisoner(state, actor, target, detCfg, cfg) {
  if (target.state !== AGENT_DOWNED) return "not_downed";
  if (!beside(actor, target)) return "not_adjacent";
  return captureAgent(state, target, actor.firmId, detCfg, cfg);
}

// Capture: any rival agent (or an Authority patrol, D27) can take a downed
// agent to a Holding Site. Being held is a state, not an ending.
export function captureAgent(state, target, byFirmId, detCfg, cfg) {
  if (target.state !== AGENT_DOWNED) return "not_downed";
  const cell = agentCell(target);
  const districtId = districtAt(state, cell.x, cell.y);
  let site = state.holdingSites.find((h) => h.districtId === districtId);
  if (!site) site = state.holdingSites[0];
  if (!site) return "no_holding_site";
  target.state = AGENT_HELD;
  target.holdingSiteId = site.id;
  target.x = cellToWorld(site.cellX);
  target.y = cellToWorld(site.cellY);
  target.detection = DET_UNSEEN;
  target.condition = Math.trunc(cfg.conditionMax / 4);
  if (!site.heldAgentIds.includes(target.id)) site.heldAgentIds.push(target.id);
  // S16 8e: the badge does not survive being arrested. Losing a credential you
  // walked across the map for is what gives capture a cost beyond the timer.
  clearCredentials(state, target.id);
  state.events.push({
    type: "agentCaptured", agentId: target.id, firmId: target.firmId,
    byFirmId, holdingSiteId: site.id,
  });
  return null;
}

// Free a held agent — the Extraction contract's payoff, and what bail buys.
export function releaseAgent(state, agent, cfg, atCellX, atCellY) {
  if (agent.state !== AGENT_HELD) return "not_held";
  const site = state.holdingSites.find((h) => h.id === agent.holdingSiteId);
  if (site) site.heldAgentIds = site.heldAgentIds.filter((id) => id !== agent.id);
  agent.holdingSiteId = -1;
  agent.state = AGENT_ACTIVE;
  agent.condition = Math.trunc(cfg.conditionMax / 2);
  if (atCellX >= 0) { agent.x = cellToWorld(atCellX); agent.y = cellToWorld(atCellY); }
  state.events.push({ type: "agentReleased", agentId: agent.id, firmId: agent.firmId });
  return null;
}

// Why this agent may not use this item on this cell right now, or null. One
// function because the AI must ask the same question the reducer answers.
//
// Shots follow the rule for SIGHT (hasLineOfSight, shooter first), so whoever
// can be shot at could also have been seen. The target cell itself must be open
// as well: sight never looks AT a wall, but an area effect aimed into one would
// come out on the other side.
export function itemRefusal(state, actor, slot, targetCellX, targetCellY, combatCfg) {
  const spec = combatCfg.items[ITEM_KEYS[slot]];
  if (!spec) return "unknown_item";
  if (actor.insideAreaId >= 0) return "agent_inside_area";
  const hand = handRefusal(actor, slot, spec);
  if (hand) return hand;
  if (state.tick < (actor.itemReadyTick | 0)) return "item_not_ready";
  return reachRefusal(state, actor, slot, targetCellX, targetCellY, combatCfg);
}

// Whether the hand is right for this item. The suppressor is worked from a
// holstered hand, so nothing may be in it; everything else must be IN it.
function handRefusal(actor, slot, spec) {
  if (!spec.needsDrawn) return actor.drawn === 0 ? null : "other_item_drawn";
  if (actor.drawn === 0) return "weapon_holstered";
  return actor.drawn === slot + 1 ? null : "other_item_drawn";
}

// Everything but the hand: distance, line, and whether whoever stands there may
// be attacked at all (Q63). What the aim line shows, and what the AI asks before
// it decides to draw.
export function reachRefusal(state, actor, slot, targetCellX, targetCellY, combatCfg) {
  const spec = combatCfg.items[ITEM_KEYS[slot]];
  const here = agentCell(actor);
  if (manhattanCells(here, { x: targetCellX, y: targetCellY }) > spec.range) return "out_of_range";
  if (!isPassable(tileAt(state.map, targetCellX, targetCellY))
    || !hasLineOfSight(state.map, here.x, here.y, targetCellX, targetCellY)) {
    return "no_line_of_fire";
  }
  // The disruptor works on patrols; a rival standing beside one is not its target.
  if (slot === ITEM_DISRUPTOR) return null;
  return streetAttackRefusal(state, actor, agentAtCell(state, targetCellX, targetCellY, actor.id));
}

// WH-1. Drawing is visible at once and usable after `drawTicks`; swapping costs
// the holster time as well. Neither may ever SHORTEN the busy time, or a
// holster-and-draw would be the fastest way to reload.
export function drawRefusal(state, actor, slot, combatCfg) {
  const spec = combatCfg.items[ITEM_KEYS[slot]];
  if (!spec) return "unknown_item";
  if (!spec.needsDrawn) return "not_drawable";
  if (actor.insideAreaId >= 0) return "agent_inside_area";
  if (actor.drawn === slot + 1) return null;
  if (state.tick < (actor.itemReadyTick | 0)) return "item_not_ready";
  return null;
}

export function drawItem(state, actor, slot, combatCfg) {
  const refusal = drawRefusal(state, actor, slot, combatCfg);
  if (refusal) return refusal;
  if (actor.drawn === slot + 1) return null;
  const hand = combatCfg.hand;
  const ticks = hand.drawTicks + (actor.drawn === 0 ? 0 : hand.holsterTicks);
  actor.drawn = slot + 1;
  actor.itemReadyTick = Math.max(actor.itemReadyTick, state.tick + ticks) | 0;
  state.events.push({ type: "weaponDrawn", agentId: actor.id, slot });
  if (actor.stance === STANCE_HURRY) {
    actor.stance = STANCE_MOVE;
    state.events.push({ type: "stanceChanged", agentId: actor.id, stance: actor.stance });
  }
  return null;
}

// Never refused for being busy: putting it away is how you calm things down.
export function holsterItem(state, actor, combatCfg) {
  if (actor.drawn === 0) return;
  const slot = actor.drawn - 1;
  actor.drawn = 0;
  actor.itemReadyTick = Math.max(actor.itemReadyTick, state.tick + combatCfg.hand.holsterTicks) | 0;
  state.events.push({ type: "weaponHolstered", agentId: actor.id, slot });
}

// What a client needs to label the slots and draw a reach, once per session.
export function itemCatalog(combatCfg) {
  return ITEM_KEYS.map((key, slot) => {
    const spec = combatCfg.items[key];
    return { slot, key, range: spec.range, ticks: spec.ticks, needsDrawn: spec.needsDrawn ? 1 : 0 };
  });
}

// Using a primary. The suppressor is the stealth tool — silent, but it fails
// loudly if the target can see it coming (D6/S04).
export function useItem(state, actor, slot, targetCellX, targetCellY, combatCfg, detCfg, agentsCfg) {
  const refusal = itemRefusal(state, actor, slot, targetCellX, targetCellY, combatCfg);
  if (refusal) return refusal;
  const spec = combatCfg.items[ITEM_KEYS[slot]];
  const here = agentCell(actor);
  const districtId = districtAt(state, here.x, here.y);
  // Shared by every item: hands are busy, whichever tool they held (Q76).
  const startCadence = () => {
    actor.itemReadyTick = (state.tick + (spec.ticks | 0)) | 0;
    if (spec.standTicks) actor.standUntil = (state.tick + spec.standTicks) | 0;
  };
  // The shot as anybody who sees it sees it. No condition: that is the victim's.
  const shotFired = (hit, targetAgentId) => state.events.push({
    type: "shotFired", agentId: actor.id, slot, fromX: actor.x, fromY: actor.y,
    cellX: targetCellX, cellY: targetCellY, hit, targetAgentId,
  });

  if (slot === ITEM_SUPPRESSOR) {
    const victim = agentAtCell(state, targetCellX, targetCellY, actor.id);
    if (!victim) return "no_target";
    startCadence();
    // A rival in a standoff with you is looking straight at you (Q82).
    const watched = state.standoffs.some((s) =>
      (s.agentA === actor.id && s.agentB === victim.id)
      || (s.agentB === actor.id && s.agentA === victim.id));
    if (spec.requiresUnobserved && (watched || actor.detection === DET_BURNED)) {
      // Seen coming: the attempt fails and gives you away completely.
      // Being burned already does not make it free.
      if (actor.detection === DET_BURNED && districtId >= 0) {
        raiseHeat(state, districtId, detCfg.heat.sources.burn, detCfg);
      }
      giveAway(state, actor, detCfg, districtId);
      state.events.push({ type: "subdueFailed", agentId: actor.id, targetAgentId: victim.id });
      return null;
    }
    downAgent(state, victim, detCfg);
    state.events.push({ type: "agentSubdued", agentId: victim.id, byAgentId: actor.id });
    return null;
  }

  if (slot === ITEM_DISRUPTOR) {
    startCadence();
    let hit = 0;
    // Disables patrol perception locally: the patrol loses its alert and
    // stands down for a while. Cheap, quiet, and buys a window.
    for (const p of state.patrols) {
      if (Math.abs(p.x - targetCellX) + Math.abs(p.y - targetCellY) <= 1) {
        p.alertTicks = 0; p.targetX = -1; p.targetY = -1;
        // A disrupted patrol is now DISTINGUISHABLE from a calm one. It was
        // not: this set alertTicks to 0, which is exactly what an untroubled
        // patrol looks like, so nothing downstream could tell "I put this guard
        // out" from "this guard was never bothered". S16 8e needs that
        // difference, because lifting a credential off a disabled guard is one
        // of the three ways to get one.
        p.stunnedUntil = (state.tick + (spec.stunTicks | 0)) | 0;
        // No `until`: the owner is told it worked, never the schedule (D45).
        state.events.push({ type: "sensorDisrupted", patrolId: p.id, agentId: actor.id });
        hit = 1;
      }
    }
    shotFired(hit, -1);
    return null;
  }

  startCadence();
  const victim = agentAtCell(state, targetCellX, targetCellY, actor.id);
  // Loud, always: firing is the loudest thing an agent can do.
  giveAway(state, actor, detCfg, districtId);
  if (districtId >= 0) raiseHeat(state, districtId, detCfg.heat.sources.standoffCombat, detCfg);
  shotFired(victim ? 1 : 0, victim ? victim.id : -1);
  if (!victim) return null;
  damageAgent(state, victim, spec.damage, agentsCfg, detCfg);
  return null;
}

// Loud: he is burned by THIS act, so the cooldown of an earlier burn starts over.
function giveAway(state, actor, detCfg, districtId) {
  burnAgent(state, actor, detCfg, districtId);
  actor.detectTimer = 0;
}

// Who is ON THE STREET at this cell. An agent in a compound keeps the site's
// street cell as its x/y, and is not standing there (S17).
export function agentAtCell(state, cellX, cellY, exceptId = -1) {
  for (const a of state.agents) {
    if (a.id === exceptId) continue;
    if (a.insideAreaId >= 0) continue;
    if (a.state !== AGENT_ACTIVE && a.state !== AGENT_DOWNED) continue;
    if (worldToCellFloor(a.x) === cellX && worldToCellFloor(a.y) === cellY) return a;
  }
  return null;
}

// D17 + D40: bail. Paid from the BANK (D30), scaled by the Firm's tier, and
// it restores the agent to its HQ — which, inside D40's grace window, also
// saves whatever contracts it was running.
//
// The bank balance lives in the server ledger, so it arrives on the command:
// the reducer must not read storage.
export function bailCost(firm, cfg) {
  const pct = (cfg.bail.pctOfBankTier1 ?? 15)
    + (cfg.bail.pctPerTier ?? 10) * Math.max(0, (firm.tierUnlocked | 0) - 1);
  return pct;
}

// What bail WOULD cost, as one function both readers import (playtest 13,
// finding 2). The capture overlay has to show a price before the player commits
// to it, and the reducer has to charge one — a client that recomputes the
// formula is the "gating rule in two places" defect wearing a price tag, and
// the failure mode is the ugliest kind: the button says 120, the command comes
// back `cannot_afford`, and nothing on screen explains why.
export function bailQuote(firm, cfg, bank) {
  const pct = bailCost(firm, cfg);
  const cost = Math.trunc(((bank | 0) * pct) / 100);
  return { pct, cost, affordable: (bank | 0) > 0 && cost > 0 };
}

export function payBail(state, firm, agent, combatCfg, agentsCfg, bank, hq) {
  if (agent.state !== AGENT_HELD) return { error: "agent_not_held" };
  if (agent.firmId !== firm.id) return { error: "not_your_agent" };
  const { pct, cost, affordable } = bailQuote(firm, combatCfg, bank);
  if (!affordable) return { error: "cannot_afford" };

  const err = releaseAgent(state, agent, agentsCfg,
    hq ? hq.cellX : -1, hq ? hq.cellY : -1);
  if (err) return { error: err };
  state.events.push({
    type: "bailPaid", firmId: firm.id, agentId: agent.id, cost, pct,
  });
  return { cost };
}

// Authority arrests (D27): patrols take downed agents always, and burned
// agents they reach once the district is at heat 3 or above.
export function stepArrests(state, detCfg, combatCfg, agentsCfg) {
  if (!detCfg.arrest) return;
  for (const agent of state.agents) {
    if (agent.state !== AGENT_ACTIVE && agent.state !== AGENT_DOWNED) continue;
    if (agent.insideBuildingId >= 0) continue;
    const cell = agentCell(agent);
    const districtId = districtAt(state, cell.x, cell.y);
    const heat = state.districts[districtId]?.heat ?? 0;
    const arrestable = agent.state === AGENT_DOWNED
      ? detCfg.arrest.downedAlways
      : (agent.detection === DET_BURNED && heat >= detCfg.arrest.burnedAtHeat);
    if (!arrestable) continue;
    for (const p of state.patrols) {
      if (Math.abs(p.x - cell.x) + Math.abs(p.y - cell.y) > 1) continue;
      if (agent.state === AGENT_ACTIVE) downAgent(state, agent, detCfg);
      captureAgent(state, agent, -1, detCfg, agentsCfg);   // -1 = Authority
      state.events.push({ type: "agentArrested", agentId: agent.id, patrolId: p.id });
      break;
    }
  }
}
