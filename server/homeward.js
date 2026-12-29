// server/homeward.js — the next order that takes a Firm home whose player has not been seen
// for days (S10, D86/Q143). Only orders a player can give, one at a time, so the rules of
// the city hold for him as for anybody. null: there is nothing to do but wait.

import { CMD_ACTIVATE_EVAC, CMD_EXIT_AREA, CMD_EXIT_BUILDING, CMD_MOVE } from "../engine/commands.js";
import { AGENT_ACTIVE, AGENT_INSIDE } from "../engine/state.js";
import { hqOf, leadAgent, withinPerimeter } from "../engine/hq.js";
import { areaEntryDoors, areaGridFor } from "../engine/areas.js";
import { worldToCellFloor } from "../shared/fixedmath.js";

export function homeward(state, firmId) {
  const hq = hqOf(state, firmId), agent = leadAgent(state, firmId);
  if (!hq) return null;
  const holds = hq.evacActive !== 0;
  if (!agent) return holds ? null : { type: CMD_ACTIVATE_EVAC, firmId };
  if (agent.state === AGENT_INSIDE) return { type: CMD_EXIT_BUILDING, agentId: agent.id };
  if (agent.state !== AGENT_ACTIVE) return null;          // he lies in the street: in two minutes he is in custody
  if (agent.insideAreaId >= 0) return outOfTheCompound(state, agent);
  if (withinPerimeter(hq, worldToCellFloor(agent.x), worldToCellFloor(agent.y), state.rules.hq)) return holds ? null : { type: CMD_ACTIVATE_EVAC, firmId };
  return { type: CMD_MOVE, agentId: agent.id, cellX: hq.cellX, cellY: hq.cellY };
}

function outOfTheCompound(state, agent) {
  const cfg = state.rules.areas, { siteId } = state.areas.find((a) => a.id === agent.insideAreaId);
  const doors = areaEntryDoors(areaGridFor(state, siteId, cfg).tiles, cfg.width, cfg.height);
  const steps = (d) => Math.max(Math.abs(d.x - agent.areaCol), Math.abs(d.y - agent.areaRow));
  const door = doors.reduce((a, b) => (steps(b) < steps(a) ? b : a));
  if (steps(door) <= 1) return { type: CMD_EXIT_AREA, agentId: agent.id };
  return { type: CMD_MOVE, agentId: agent.id, cellX: door.x, cellY: door.y };
}
