// engine/hands.js — hands that are busy with a man on the ground (S04; D75 Q77, D81 Q116).
//
// Helping one of his own up and taking a rival prisoner are the same act with two ends: he
// stands beside him, still, until it is done. Which of the two it is, the Firms say. What
// begins it, breaks it off and ends it is in combat.js; here are the hands. A leaf.

export const actOf = (actor, target) => (actor.firmId === target.firmId ? "rescue" : "capture");

export function layHandsOn(state, actor, target, ticks) {
  letGo(state, actor, "let_go");
  Object.assign(actor, { handsOn: target.id, handsTicks: 0, route: [], routeIdx: 0, targetX: actor.x, targetY: actor.y });
  state.events.push({ type: "handsStarted", agentId: actor.id, targetAgentId: target.id, act: actOf(actor, target), ticks });
}

// Told to both sides, with why: `hit`, `step`, `let_go` (his own order), `down`, `gone` (the other).
export function letGo(state, actor, reason) {
  if (actor.handsOn < 0) return;
  const target = state.agents[actor.handsOn];
  state.events.push({ type: "handsStopped", agentId: actor.id, targetAgentId: target.id, act: actOf(actor, target), reason });
  freeHands(actor);
}

export function freeHands(actor) {
  actor.handsOn = -1;
  actor.handsTicks = 0;
}

// What he is at, for his own Firm; and who is at him.
export const handsOf = (state, agent, need) => (agent.handsOn < 0 ? null
  : { act: actOf(agent, state.agents[agent.handsOn]), targetAgentId: agent.handsOn, ticks: agent.handsTicks, of: need(agent) });
export const handsUpon = (state, agent, need) => state.agents.filter((a) => a.handsOn === agent.id)
  .map((a) => ({ act: actOf(a, agent), ticks: a.handsTicks, of: need(a) }));
