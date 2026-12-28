// engine/upgrades.js — what a Firm's upgrades change (S09; D75 Q64, D80 Q109).
//
// THE ONE PLACE. Whoever wants to know how loud a step is, how fast somebody walks with a
// load or how far a camera makes him out asks here, for every Firm alike. A leaf.

const has = (state, agent, slot) => !!state.firms?.[agent.firmId]?.upgrades?.includes(slot);

// Soft-soled boots: walking only. Running is as loud as ever, and sneaking makes no noise.
export function stepNoise(state, agentsCfg, agent, stance) {
  if (stance === "move" && has(state, agent, "sneak")) return state.rules.upgrades.sneak.moveNoiseRadius;
  return agentsCfg.stances[stance].noiseRadius | 0;
}

// Cargo harness: the speed with a load, in 256ths.
export function loadedSpeedMul(state, agentsCfg, agent) {
  return has(state, agent, "carry") ? state.rules.upgrades.carry.speedMul : agentsCfg.carry.speedMul;
}

// Sensor jammer II: how much of its reach a camera has against him, in percent.
export function cameraReachPct(state, agent) {
  return has(state, agent, "jammer") ? state.rules.upgrades.jammer.cameraReachPct : 100;
}
