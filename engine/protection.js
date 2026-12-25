// engine/protection.js — when one Firm's agent may be attacked by another's in
// the street (S04, D75/Q63, D76/Q86).

// One number for both kinds of shield, landing protection and the D31 grace of
// a player whose connection dropped. Nobody else is told which: only a human
// can disconnect, and D68 rules that the human/AI split is never disclosed.
export function protectionTicksLeft(state, firmId) {
  const firm = state.firms[firmId];
  if (!firm) return 0;
  return Math.max(0, firm.protectedUntil - state.tick, firm.graceTicks);
}

export function streetAttackRefusal(state, actor, victim) {
  if (!victim || victim.firmId === actor.firmId) return null;
  if (state.streetAttacks === 0) return "street_attacks_off";
  return protectionTicksLeft(state, victim.firmId) > 0 ? "target_protected" : null;
}

export function endProtection(state, firmId) {
  if (protectionTicksLeft(state, firmId) === 0) return;
  state.firms[firmId].protectedUntil = 0;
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

export function endGrace(state, firmId) {
  state.firms[firmId].graceTicks = 0;
}
