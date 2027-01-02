// engine/agents.js — agent movement and patrol stepping (S02, S03).
//
// Movement is intent-based: the player names a destination, the server paths
// and walks it. No continuous steering (that would need per-tick input and
// would not survive a 10Hz authoritative loop).

import {
  AGENT_ACTIVE, AGENT_DOWNED, STANCE_SNEAK, STANCE_MOVE, STANCE_HURRY,
} from "./state.js";
import { speedMultiplier, isPassable, T_STREET } from "./terrain.js";
import { isDisrupted } from "./access.js";
import { indoorsRefusal, isOffTheStreet } from "./street.js";
import { walk, headingTo } from "./walk.js";
import { tileAt } from "./state.js";
import { findPath } from "./pathfind.js";
import { loadedSpeedMul } from "./upgrades.js";
import { cellToWorld, worldToCellFloor } from "../shared/fixedmath.js";

export const CARRY_NONE = 0;
export const CARRY_PACKAGE = 1;
export const CARRY_INTEL = 2;
export const CARRY_AGENT = 3;

// Octant facing from a delta: 0=E 1=NE 2=N 3=NW 4=W 5=SW 6=S 7=SE.
export function octantFor(dx, dy) {
  if (dx === 0 && dy === 0) return -1;
  if (dx > 0 && dy === 0) return 0;
  if (dx > 0 && dy < 0) return 1;
  if (dx === 0 && dy < 0) return 2;
  if (dx < 0 && dy < 0) return 3;
  if (dx < 0 && dy === 0) return 4;
  if (dx < 0 && dy > 0) return 5;
  if (dx === 0 && dy > 0) return 6;
  return 7;
}

function stanceKey(stance) {
  return stance === STANCE_SNEAK ? "sneak" : stance === STANCE_HURRY ? "hurry" : "move";
}

// Speed in world units per tick, after stance, terrain and carrying.
export function stepSpeed(state, cfg, agent) {
  const stance = cfg.stances[stanceKey(agent.stance)];
  let speed = Math.trunc((cfg.baseSpeed * stance.speedMul) / 256);
  const cx = worldToCellFloor(agent.x), cy = worldToCellFloor(agent.y);
  speed = Math.trunc((speed * speedMultiplier(tileAt(state.map, cx, cy))) / 256);
  if (agent.carryKind !== CARRY_NONE) {
    speed = Math.trunc((speed * loadedSpeedMul(state, cfg, agent)) / 256);
  }
  return Math.max(1, speed);
}

// A downed agent crawls — slowly, and it cannot be redirected.
export function crawlSpeed(cfg) {
  return Math.max(1, cfg.crawlSpeed | 0);
}

// Playtest 6: a tap on a building or any other unroutable cell used to
// answer "no_route" — a rejection toast for what the player plainly meant as
// "go there". The destination snaps to the nearest cell a route can actually
// reach, searched outward by Manhattan ring (deterministic: distance, then
// y, then x). Beyond the radius the tap really is nonsense and the rejection
// stands. Passability plus the reachability grid is the cheap test — both
// endpoints in the main component means a path exists — with the actual
// pathfind still validating the snapped target afterwards.
export const MOVE_SNAP_RADIUS = 3;
export function snapMoveTarget(state, cellX, cellY) {
  return nearestStandableCell(state, cellX, cellY, { from: 1, to: MOVE_SNAP_RADIUS });
}

export function nearestStandableCell(state, cellX, cellY,
  { from = 0, to = 2 * state.size, accept = () => true } = {}) {
  for (let r = from; r <= to; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) + Math.abs(dy) !== r) continue;
        const x = cellX + dx, y = cellY + dy;
        if (x < 0 || y < 0 || x >= state.size || y >= state.size) continue;
        const t = tileAt(state.map, x, y);
        if (t < 0 || !isPassable(t)) continue;
        if (state.reachable && !state.reachable[y * state.size + x]) continue;
        if (!accept(x, y)) continue;
        return { x, y };
      }
    }
  }
  return null;
}

// Give an agent a destination. The path is stored as the agent's route; the
// per-tick stepper consumes it.
export function orderMove(state, agent, cellX, cellY) {
  const from = { x: worldToCellFloor(agent.x), y: worldToCellFloor(agent.y) };
  const path = findPath(state.map, from.x, from.y, cellX, cellY);
  followRoute(agent, path);
  return path.length;
}

export function followRoute(agent, path) {
  agent.route = path;
  agent.routeIdx = 0;
  if (path.length) {
    agent.targetX = cellToWorld(path[path.length - 1].x);
    agent.targetY = cellToWorld(path[path.length - 1].y);
  } else {
    agent.targetX = agent.x;
    agent.targetY = agent.y;
  }
}

// One movement tick for one agent: walk toward the next route cell.
export function stepAgent(state, cfg, agent) {
  if (agent.state !== AGENT_ACTIVE && agent.state !== AGENT_DOWNED) return;
  if (isOffTheStreet(agent)) return;   // in a compound stepAreas moves him (S17)
  // Stop to fire: the route is kept and goes on afterwards.
  if (agent.state === AGENT_ACTIVE && state.tick <= agent.standUntil) {
    agent.moveProgress = 0;
    return;
  }
  const route = agent.route ?? [];
  if (!route.length || (agent.routeIdx ?? 0) >= route.length) {
    agent.moveProgress = 0;
    return;
  }
  let speed = agent.state === AGENT_DOWNED ? crawlSpeed(cfg) : stepSpeed(state, cfg, agent);
  if (agent.state !== AGENT_DOWNED && agent.vehicleId >= 0 && state.rules) {
    const spec = vehicleSpeedFor(agent, state, state.rules.vehicles);
    if (spec) {
      // Driving replaces the stance/terrain walk speed outright: a vehicle on
      // a street is not "sneaking faster", it is a different way to travel.
      speed = Math.max(1, Math.trunc((spec.speed * speedMultiplier(
        tileAt(state.map, worldToCellFloor(agent.x), worldToCellFloor(agent.y)))) / 256));
    }
  }
  const next = route[agent.routeIdx];
  const nx = cellToWorld(next.x), ny = cellToWorld(next.y);
  const dx = nx - agent.x, dy = ny - agent.y;
  const dist = Math.abs(dx) + Math.abs(dy);

  if (dist <= speed) {
    agent.x = nx; agent.y = ny;
    agent.routeIdx = (agent.routeIdx + 1) | 0;
    agent.moveProgress = agent.routeIdx >= route.length ? 0 : 1;
    if (agent.routeIdx >= route.length) {
      state.events.push({ type: "agentArrived", agentId: agent.id, cellX: next.x, cellY: next.y });
    }
  } else {
    // Move along the dominant axis first; truncating division keeps westward
    // and northward steps exactly as long as their mirrors.
    if (Math.abs(dx) >= Math.abs(dy)) {
      const step = dx > 0 ? Math.min(speed, dx) : Math.max(-speed, dx);
      agent.x = (agent.x + step) | 0;
    } else {
      const step = dy > 0 ? Math.min(speed, dy) : Math.max(-speed, dy);
      agent.y = (agent.y + step) | 0;
    }
    agent.moveProgress = 1;
  }
  const f = octantFor(Math.sign(dx), Math.sign(dy));
  if (f >= 0) agent.facing = f;
}

// A patrol walks its round. Called to a place it goes there by the streets, waits until the call
// is over (`alertTicks`), and walks back to where it left its round.
export function stepPatrol(state, pace, patrol) {
  if (isDisrupted(patrol, state.tick)) return;
  const called = patrol.alertTicks > 0;
  if (called) patrol.alertTicks -= 1;
  walk(patrol, called ? chaseSpeed(state, pace, patrol) : pace.patrol.round,
    () => (called ? headingToCall(state, patrol) : headingOnRound(state, patrol)));
}

// The number in the data is for a street. Slower ground slows him as it slows the man he is after
// (`stepSpeed`), or he would outrun HURRY in a yard.
function chaseSpeed(state, pace, patrol) {
  return Math.trunc((pace.patrol.alerted * speedMultiplier(tileAt(state.map, patrol.x, patrol.y)))
    / speedMultiplier(T_STREET));
}

function headingToCall(state, patrol) {
  if (patrol.targetX >= 0 && patrol.x === patrol.targetX && patrol.y === patrol.targetY) {
    patrol.targetX = -1; patrol.targetY = -1;
  }
  return patrol.targetX < 0 ? -1 : headingByStreet(state, patrol, patrol.targetX, patrol.targetY);
}

function headingOnRound(state, patrol) {
  const { route } = patrol;
  if (!route.length) return -1;
  let next = (patrol.routeIdx + 1) % route.length;
  if (patrol.x === route[next].x && patrol.y === route[next].y) {
    patrol.routeIdx = next;
    next = (next + 1) % route.length;
  }
  const left = route[patrol.routeIdx];
  if (patrol.x !== left.x || patrol.y !== left.y) return headingByStreet(state, patrol, left.x, left.y);
  return headingTo(patrol.x, patrol.y, route[next].x, route[next].y);
}

// Asked once for every cell he walks, so the way is looked for anew instead of kept.
function headingByStreet(state, patrol, x, y) {
  const [step] = findPath(state.map, patrol.x, patrol.y, x, y);
  return step ? headingTo(patrol.x, patrol.y, step.x, step.y) : -1;
}

// ── Vehicles (S02, D34) ───────────────────────────────────────────────────
//
// A vehicle is speed bought with noise. It covers ground the stealth loadout
// cannot, and it announces you the whole way — which is the trade the design
// wants, not an upgrade that strictly dominates walking.

export const VEHICLE_KINDS = ["lightTransport", "motorbike", "cargoVan"];

export function vehicleAt(state, cellX, cellY) {
  for (const v of state.vehicles) {
    if (worldToCellFloor(v.x) === cellX && worldToCellFloor(v.y) === cellY
      && v.riderAgentId < 0) return v;
  }
  return null;
}

export function boardVehicle(state, agent, vehiclesCfg) {
  const indoors = indoorsRefusal(agent);
  if (indoors) return indoors;
  if (agent.vehicleId >= 0) return "already_driving";
  const cell = { x: worldToCellFloor(agent.x), y: worldToCellFloor(agent.y) };
  const vehicle = vehicleAt(state, cell.x, cell.y);
  if (!vehicle) return "no_vehicle_here";
  const spec = vehiclesCfg[VEHICLE_KINDS[vehicle.kind]];
  if (!spec || spec.v1 !== true) return "not_available";
  // A motorbike carries nothing — you cannot ride off with the package.
  if (agent.carryKind !== CARRY_NONE && (spec.cargo | 0) === 0) return "no_cargo_space";

  vehicle.riderAgentId = agent.id;
  agent.vehicleId = vehicle.id;
  state.events.push({ type: "boardedVehicle", agentId: agent.id, vehicleId: vehicle.id });
  return null;
}

export function exitVehicle(state, agent) {
  if (agent.vehicleId < 0) return "not_driving";
  const vehicle = state.vehicles.find((v) => v.id === agent.vehicleId);
  if (vehicle) {
    vehicle.riderAgentId = -1;
    agent.x = vehicle.x;
    agent.y = vehicle.y;
  }
  agent.vehicleId = -1;
  state.events.push({ type: "exitedVehicle", agentId: agent.id });
  return null;
}

// A ridden vehicle moves with its agent; the agent's position IS the vehicle's.
export function syncVehicles(state) {
  for (const v of state.vehicles) {
    if (v.riderAgentId < 0) continue;
    const agent = state.agents[v.riderAgentId];
    if (!agent || agent.vehicleId !== v.id) { v.riderAgentId = -1; continue; }
    v.x = agent.x; v.y = agent.y; v.facing = agent.facing;
  }
}

export function vehicleSpeedFor(agent, state, vehiclesCfg) {
  if (agent.vehicleId < 0) return null;
  const vehicle = state.vehicles.find((v) => v.id === agent.vehicleId);
  if (!vehicle) return null;
  return vehiclesCfg[VEHICLE_KINDS[vehicle.kind]] ?? null;
}
