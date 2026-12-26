// engine/protection.js — when one Firm's agent may be attacked by another's in
// the street (S04, D75/Q63, D76/Q86).

// One number for every kind of shield: the landing's, the D31 grace of a player whose
// connection dropped, and the one after a restart. A refusal has one reason for all.
export function protectionTicksLeft(state, firmId) {
  const firm = state.firms[firmId];
  if (!firm) return 0;
  return Math.max(landingTicksLeft(state, firmId), firm.shieldUntil - state.tick, firm.graceTicks);
}

// What a rival may SEE (Q113). Only a person loses his connection, so a mark for that
// would show who is one (D68); whoever shoots at him is refused and no more.
export function landingTicksLeft(state, firmId) {
  return Math.max(0, (state.firms[firmId]?.protectedUntil ?? 0) - state.tick);
}

export function streetAttackRefusal(state, actor, victim) {
  if (!victim || victim.firmId === actor.firmId) return null;
  if (state.streetAttacks === 0) return "street_attacks_off";
  return protectionTicksLeft(state, victim.firmId) > 0 ? "target_protected" : null;
}

export function endProtection(state, firmId) {
  if (protectionTicksLeft(state, firmId) === 0) return;
  state.firms[firmId].protectedUntil = 0;
  state.firms[firmId].shieldUntil = 0;
  state.firms[firmId].graceTicks = 0;
  state.events.push({ type: "protectionEnded", firmId });
}

// Q89: pulling the plug does not end a fight. What counts is listed where it is
// called: `fightersIn` in reducer.js, and the perimeter in hq.js.
export function noteFight(state, firmIds) {
  for (const id of firmIds) {
    if (id >= 0) state.firms[id].fightUntil = (state.tick + state.rules.season.fightWindowTicks) | 0;
  }
}

// D31. No event either way: whoever read it would learn that this Firm has a
// person behind it (D68).
export function startGrace(state, firmId) {
  const firm = state.firms[firmId];
  if (state.tick >= firm.fightUntil) firm.graceTicks = state.rules.season.reconnectGraceTicks;
}

// The server went away, not the players: the whole city is shielded for as long as D31
// gives somebody whose connection dropped, a fight or not (Q89 is about leaving one). AI
// Firms too, and coming back does not end it, or it would show who is a person (D68).
export function shieldEverybody(state) {
  const until = (state.tick + state.rules.season.reconnectGraceTicks) | 0;
  for (const firm of state.firms) if (firm.state !== 0) firm.shieldUntil = until;
}

export function endGrace(state, firmId) {
  state.firms[firmId].graceTicks = 0;
}
