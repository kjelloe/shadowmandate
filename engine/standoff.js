// engine/standoff.js — the standoff and non-aggression pacts (S08, D22).
//
// This game's front line. Two agents who can each see the other freeze for ten
// seconds, learn who they are dealing with, and choose. In V1 the player gets
// the full choice UI and the AI answers by its temperament's policy; V2 swaps
// in a human without changing the protocol.
//
// THE COUNTERPLAY: an agent who is UNSEEN does not trigger a standoff. Staying
// invisible is how you decline the conversation entirely — which is the whole
// stealth pillar restated at the level of rival contact.

import { AGENT_ACTIVE, DET_UNSEEN, tileAt } from "./state.js";
import { agentCell } from "./detection.js";
import { aimedAt, drawItem, drawRefusal, reachRefusal, ITEM_SIDEARM } from "./combat.js";
import { nearestStandableCell, followRoute } from "./agents.js";
import { isPassable } from "./terrain.js";
import { isOffTheStreet } from "./street.js";

export const CHOICE_NONE = -1;
export const CHOICE_ENGAGE = 0;
export const CHOICE_WITHDRAW = 1;
export const CHOICE_NEGOTIATE = 2;

const CONTACT_CELLS = 1;

export const CHOICE_NAMES = ["engage", "withdraw", "negotiate"];

export function pactBetween(state, firmA, firmB) {
  return state.pacts.find((p) =>
    (p.firmA === firmA && p.firmB === firmB) || (p.firmA === firmB && p.firmB === firmA)) ?? null;
}

// Q107: whoever attacks a partner ends the pact by it, at once, and it costs him standing.
export function breakPact(state, byFirmId, againstFirmId, cfg) {
  const broken = pactBetween(state, byFirmId, againstFirmId);
  if (!broken) return;
  const cost = cfg.pactBreakReputation;
  state.pacts = state.pacts.filter((p) => p !== broken);
  state.firms[byFirmId].reputation = (state.firms[byFirmId].reputation - cost) | 0;
  state.events.push({ type: "pactBroken", firmA: byFirmId, firmB: againstFirmId, byFirmId, reputationCost: cost });
}

export function inStandoff(state, agentId) {
  return state.standoffs.find((s) => s.agentA === agentId || s.agentB === agentId) ?? null;
}

// Mutual awareness: each must be within the other's sensor reach AND not
// unseen. An agent sneaking in cover is simply not part of the encounter.
function mutuallyAware(state, a, b, cfg) {
  const ca = agentCell(a), cb = agentCell(b);
  const distance = Math.abs(ca.x - cb.x) + Math.abs(ca.y - cb.y);
  if (distance > CONTACT_CELLS) return false;
  if (!cfg.triggerRequiresMutualAwareness) return true;
  return a.detection !== DET_UNSEEN && b.detection !== DET_UNSEEN;
}

// Off the street there is no standoff: a building hides you (S09), and in a
// compound the verb is takedown (S17, Q84).
function onStreet(agent) {
  return agent.state === AGENT_ACTIVE && !isOffTheStreet(agent);
}

// D75/Q72: the conversation is only offered to somebody with empty hands who is
// not already walking away from one (Q79).
function canBeStopped(state, agent) {
  return onStreet(agent) && agent.drawn === 0 && state.tick >= agent.retreatUntil;
}

export function stepStandoffs(state, cfg) {
  // Expire pacts.
  state.pacts = state.pacts.filter((p) => {
    if (state.tick < p.expiresTick) return true;
    state.events.push({ type: "pactExpired", firmA: p.firmA, firmB: p.firmB });
    return false;
  });

  // Trigger new standoffs.
  for (let i = 0; i < state.agents.length; i++) {
    const a = state.agents[i];
    if (!canBeStopped(state, a)) continue;
    if (inStandoff(state, a.id)) continue;
    for (let j = i + 1; j < state.agents.length; j++) {
      const b = state.agents[j];
      if (!canBeStopped(state, b)) continue;
      if (a.firmId === b.firmId || a.firmId < 0 || b.firmId < 0) continue;
      if (inStandoff(state, b.id)) continue;
      if (pactBetween(state, a.firmId, b.firmId)) continue;   // a pact means no trigger
      if (!mutuallyAware(state, a, b, cfg)) continue;

      state.standoffs.push({
        id: state.nextStandoffId++,
        agentA: a.id, agentB: b.id,
        ticksLeft: cfg.timerTicks,
        choiceA: CHOICE_NONE, choiceB: CHOICE_NONE,
      });
      state.events.push({
        type: "standoffStarted", standoffId: state.nextStandoffId - 1,
        agentA: a.id, agentB: b.id, firmA: a.firmId, firmB: b.firmId,
      });
      break;
    }
  }

  // Run the clocks.
  const finished = [];
  for (const standoff of state.standoffs) {
    const a = state.agents[standoff.agentA];
    const b = state.agents[standoff.agentB];
    // If either party leaves the street mid-standoff, the moment is over — and
    // over means nothing more happens. Resolving it anyway moved people who
    // were lying down or already in a Holding Site.
    if (!a || !b || !onStreet(a) || !onStreet(b)) {
      endStandoff(state, standoff, "left"); continue;
    }
    standoff.ticksLeft -= 1;
    if (standoff.choiceA !== CHOICE_NONE && standoff.choiceB !== CHOICE_NONE) {
      finished.push(standoff); continue;
    }
    if (standoff.ticksLeft <= 0) finished.push(standoff);
  }

  for (const standoff of finished) {
    resolveStandoff(state, standoff, cfg);
    state.standoffs = state.standoffs.filter((s) => s.id !== standoff.id);
  }
}

function endStandoff(state, standoff, reason) {
  state.standoffs = state.standoffs.filter((s) => s.id !== standoff.id);
  state.events.push({
    type: "standoffEnded", standoffId: standoff.id, reason, ...partiesOf(state, standoff),
  });
}

function partiesOf(state, standoff) {
  return {
    firmA: state.agents[standoff.agentA]?.firmId ?? -1,
    firmB: state.agents[standoff.agentB]?.firmId ?? -1,
  };
}

// D75/Q72: drawing IS the choice, whatever was chosen before it.
export function engageByHand(state, agentId) {
  const standoff = inStandoff(state, agentId);
  if (!standoff) return;
  const side = standoff.agentA === agentId ? "choiceA" : "choiceB";
  if (standoff[side] === CHOICE_ENGAGE) return;
  standoff[side] = CHOICE_ENGAGE;
  state.events.push({
    type: "standoffChoice", standoffId: standoff.id, agentId, choice: CHOICE_ENGAGE, byHand: 1,
  });
}

// Somebody goes home in the middle of it (S05).
export function leaveStandoff(state, agentId) {
  const standoff = inStandoff(state, agentId);
  if (standoff) endStandoff(state, standoff, "left");
}

// D75/Q72: a shot by either side, or into either side, ends the talking.
export function endStandoffByShot(state, agentIds) {
  for (const id of agentIds) {
    const standoff = inStandoff(state, id);
    if (standoff) endStandoff(state, standoff, "shot");
  }
}

// Which way is "back": along whichever axis separates them more. In the same
// cell their places within it decide, and two people on the same spot part
// north and south, because an east-west rule would not survive mirroring.
function retreatDirection(agent, from) {
  const here = agentCell(agent), there = agentCell(from);
  const along = (dx, dy) => (Math.abs(dx) > Math.abs(dy)
    ? { dx: Math.sign(dx), dy: 0 } : { dx: 0, dy: Math.sign(dy) });
  const cx = here.x - there.x, cy = here.y - there.y;
  if (Math.abs(cx) !== Math.abs(cy)) return along(cx, cy);
  const wx = agent.x - from.x, wy = agent.y - from.y;
  if (wx !== 0 || wy !== 0) return along(wx, wy);
  return { dx: 0, dy: agent.id < from.id ? -1 : 1 };
}

// Every cell he can walk to in `maxSteps` without entering `blocked`, with the
// way there: index -> index before it. Breadth first, so the ways are shortest.
function waysOut(state, start, blocked, maxSteps) {
  const at = (x, y) => y * state.size + x;
  const cameFrom = new Map([[at(start.x, start.y), -1]]);
  let edge = [start];
  for (let step = 0; step < maxSteps; step++) {
    const next = [];
    for (const c of edge) {
      for (const [x, y] of [[c.x + 1, c.y], [c.x - 1, c.y], [c.x, c.y + 1], [c.x, c.y - 1]]) {
        const t = tileAt(state.map, x, y);
        if (t < 0 || !isPassable(t) || cameFrom.has(at(x, y))) continue;
        if (blocked && x === blocked.x && y === blocked.y) continue;
        cameFrom.set(at(x, y), at(c.x, c.y));
        next.push({ x, y });
      }
    }
    edge = next;
  }
  return cameFrom;
}

// Where a withdrawal goes, and how: to the street cell nearest to
// `disengageCells` straight back, among those he can walk to without going
// through the rival or on a long way round. "Three cells back" itself is often
// inside a building or in water. Never beside the rival, nor beside where the
// rival is himself going (`taken`). Cornered, he has to squeeze past.
function retreatRoute(state, agent, from, cfg, taken) {
  const here = agentCell(agent), rival = agentCell(from);
  const { dx, dy } = retreatDirection(agent, from);
  const clamp = (v) => Math.max(1, Math.min(state.size - 2, v));
  const goalX = clamp(here.x + dx * cfg.disengageCells);
  const goalY = clamp(here.y + dy * cfg.disengageCells);
  const clear = (x, y) => [rival, ...taken]
    .every((c) => Math.abs(x - c.x) + Math.abs(y - c.y) > CONTACT_CELLS);

  for (const blocked of [rival, null]) {
    const ways = waysOut(state, here, blocked, 2 * cfg.disengageCells);
    const near = nearestStandableCell(state, goalX, goalY, {
      to: 3 * cfg.disengageCells,
      accept: (x, y) => clear(x, y) && ways.has(y * state.size + x),
    });
    if (!near) continue;
    const route = [];
    for (let i = near.y * state.size + near.x; ways.get(i) !== -1; i = ways.get(i)) {
      route.unshift({ x: i % state.size, y: Math.trunc(i / state.size) });
    }
    return route;
  }
  return [];
}

// D75/Q79: the retreat is an ordinary route, walked at his own pace. He may be
// given another order; what he keeps is `noPursueTicks` without a new
// standoff, or the rival still beside him would stop him again at once.
// Somebody who has already walked that far away keeps the order he has.
function orderRetreat(state, agent, from, cfg, taken = []) {
  if (!onStreet(agent)) return [];
  agent.retreatUntil = (state.tick + cfg.noPursueTicks) | 0;
  const here = agentCell(agent), there = agentCell(from);
  if (Math.abs(here.x - there.x) + Math.abs(here.y - there.y) >= cfg.disengageCells) return [here];
  const route = retreatRoute(state, agent, from, cfg, taken);
  followRoute(agent, route);
  return [route[route.length - 1] ?? here];
}

// No choice submitted in time means Withdraw. A player who freezes backs off;
// they do not accidentally start a fight.
function settled(choice) {
  return choice === CHOICE_NONE ? CHOICE_WITHDRAW : choice;
}

// Q85: an answer hurts nobody. Whoever ENGAGEs has his weapon in his hand since he said so,
// and from here on it is shots, by the rules of any shot (S04), with whatever protects
// somebody from one (Q90).
//   both ENGAGE        it has come to a fight
//   the other WITHDRAWs, or says nothing: he walks, and no standoff stops him for a while
//   the other NEGOTIATEs: he walks as well, but he stood there with an open hand
//                      (`caughtId`): an AI Firm has one shot at him and none at who withdrew
export function resolveStandoff(state, standoff, cfg) {
  const a = state.agents[standoff.agentA];
  const b = state.agents[standoff.agentB];
  if (!a || !b) return;
  const choiceA = settled(standoff.choiceA);
  const choiceB = settled(standoff.choiceB);

  const parties = partiesOf(state, standoff);

  const bothEngage = choiceA === CHOICE_ENGAGE && choiceB === CHOICE_ENGAGE;
  const someoneEngaged = choiceA === CHOICE_ENGAGE || choiceB === CHOICE_ENGAGE;

  if (bothEngage) {
    state.events.push({ type: "standoffCombat", standoffId: standoff.id, ...parties });
  } else if (someoneEngaged) {
    const aggressor = choiceA === CHOICE_ENGAGE ? a : b;
    const other = aggressor === a ? b : a;
    const otherChoice = aggressor === a ? choiceB : choiceA;
    if (otherChoice === CHOICE_NEGOTIATE) {
      aggressor.caughtId = other.id;
      orderRetreat(state, other, aggressor, cfg);
      state.events.push({
        type: "standoffBetrayed", standoffId: standoff.id,
        byFirmId: aggressor.firmId, againstFirmId: other.firmId,
      });
    } else {
      orderRetreat(state, other, aggressor, cfg);
      state.events.push({
        type: "standoffWithdrawn", standoffId: standoff.id, agentId: other.id, ...parties,
      });
    }
  } else if (choiceA === CHOICE_NEGOTIATE && choiceB === CHOICE_NEGOTIATE) {
    state.pacts.push({
      firmA: a.firmId, firmB: b.firmId, expiresTick: (state.tick + cfg.pactTicks) | 0,
    });
    state.events.push({
      type: "pactAgreed", standoffId: standoff.id,
      firmA: a.firmId, firmB: b.firmId, expiresTick: (state.tick + cfg.pactTicks) | 0,
    });
  } else {
    orderRetreat(state, b, a, cfg, orderRetreat(state, a, b, cfg));
    state.events.push({ type: "standoffEnded", standoffId: standoff.id, reason: "withdrawn", ...parties });
  }
}

export function submitChoice(state, standoffId, agentId, choice, combatCfg) {
  const standoff = state.standoffs.find((s) => s.id === standoffId);
  const side = standoff?.agentA === agentId ? "choiceA" : standoff?.agentB === agentId ? "choiceB" : null;
  // That there is one between two others is not his to know (D68).
  if (!side) return "no_such_standoff";
  if (standoff[side] !== CHOICE_NONE) return "already_chosen";
  // Q85: the button is the weapon, and one that cannot be drawn is no answer yet.
  if (choice === CHOICE_ENGAGE) {
    const refusal = drawItem(state, state.agents[agentId], ITEM_SIDEARM, combatCfg);
    if (refusal) return refusal;
  }
  standoff[side] = choice;
  state.events.push({ type: "standoffChoice", standoffId, agentId, choice });
  return null;
}

// D22: the AI answers by its temperament's declared policy. A temperament is a disposition,
// not a death wish: whoever is hurt (Q83) or could not hit anyway backs off, and nobody holds
// out his hand to a weapon. CHOICE_NONE: he would draw, and his hands are busy for a moment.
export function aiStandoffChoice(state, standoff, agentId, personality, rules) {
  const me = state.agents[agentId];
  const them = state.agents[standoff.agentA === agentId ? standoff.agentB : standoff.agentA];
  if (!me || !them) return CHOICE_WITHDRAW;
  if (personality.standoffPolicy === "engage" && me.condition > rules.agents.conditionBands.hurt
    && reachRefusal(state, me, ITEM_SIDEARM, aimedAt(them), rules.combat) === null) {
    return drawRefusal(state, me, ITEM_SIDEARM, rules.combat) === null ? CHOICE_ENGAGE : CHOICE_NONE;
  }
  return personality.standoffPolicy === "negotiate" && them.drawn === 0 ? CHOICE_NEGOTIATE : CHOICE_WITHDRAW;
}
