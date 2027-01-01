// server/admit.js — what a SEAT is allowed to put on the world's queue (S11).
//
// `validate()` answers "is this a well-formed command". It was also the only
// question the socket asked, and those are different questions: the pump's own
// commands (advance a tick, dormancy catch-up) are perfectly well-formed, so a
// client could send them — 100 forged ticks moved the world 101 ticks in one
// pump, and one dormancy frame jumped an empty world three days. A drop-in that
// carried its own `ledger` was believed, tier and reputation included.
//
// So admission is its own step, and it REBUILDS the command from an allowlist
// of fields rather than deleting the dangerous ones: a field added to the
// reducer later is refused by default instead of trusted by default.

import {
  validate, CMD_ADVANCE_TICK, CMD_DORMANCY_TICK, CMD_DISCONNECT, CMD_RECONNECT, CMD_SEAT_FIRMS, CMD_RESUME, CMD_FALL_ASLEEP,
} from "../engine/commands.js";

// Issued by the pump (server/world.js) and by nobody else.
export const SERVER_ONLY = Object.freeze([
  CMD_ADVANCE_TICK, CMD_DORMANCY_TICK, CMD_DISCONNECT, CMD_RECONNECT, CMD_SEAT_FIRMS, CMD_RESUME, CMD_FALL_ASLEEP,
]);

// Every field `validate()` checks on a player command. `bank` and `ledger` are
// absent on purpose — the server attaches those from its own store when the
// command is played (World.play), because what is true now may not be then.
export const CLIENT_FIELDS = Object.freeze([
  "type", "firmId", "agentId", "cellX", "cellY", "stance", "slot",
  "junctionId", "patrolId", "guardId", "guestId", "targetAgentId", "optionIdx", "itemIdx",
  "contractId", "siteId", "standoffId", "choice",
]);

/**
 * @returns {{command: object} | {error: string}}
 */
export function admitCommand(raw, firmId, world) {
  if (!validate(raw)) return { error: "invalid_command" };
  if (SERVER_ONLY.includes(raw.type)) return { error: "server_only" };

  const command = {};
  for (const key of CLIENT_FIELDS) {
    if (raw[key] !== undefined) command[key] = raw[key];
  }

  // A seat may only act as ITSELF. Without this, any client could drive a
  // rival's Firm by editing one number.
  if (command.firmId !== undefined && command.firmId !== firmId) {
    return { error: "not_your_firm" };
  }
  if (command.agentId !== undefined) {
    const agent = world.state.agents[command.agentId];
    if (!agent || agent.firmId !== firmId) return { error: "not_your_agent" };
  }
  return { command };
}
