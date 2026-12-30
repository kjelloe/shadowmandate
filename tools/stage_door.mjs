// tools/stage_door.mjs — tools/stage.mjs and some scenes more, for the page's own gates (CF-13): a
// patrol at the door of his HQ, nobody there, and a disruptor that is running out.
//
//   node --import ./tools/stage_door.mjs server/index.js     (with an "ipc" channel, as there)

import { World } from "../server/world.js";
import "./stage.mjs";

const NEAR = 3;
const patrolAt = (x, y) => ({ id: 0, districtId: 0, x, y, offX: 0, offY: 0, facing: 0, routeIdx: 0, alertTicks: 0, stunnedUntil: 0, targetX: -1, targetY: -1, route: [] });
const SCENES = {
  // It stands there: its round is this one cell.
  patrolAtDoor(state, firmId) {
    const { size, map } = state, hq = state.hqs.find((h) => h.firmId === firmId), cells = [];
    for (let dy = -NEAR; dy <= NEAR; dy++) for (let dx = -NEAR; dx <= NEAR; dx++) cells.push({ x: hq.cellX + dx, y: hq.cellY + dy, far: Math.abs(dx) + Math.abs(dy) });
    const { x, y } = cells.filter((c) => map.cells[c.y * size + c.x] === 1).sort((a, b) => b.far - a.far)[0];
    state.patrols = [patrolAt(x, y)];
  },
  // It lies in the next cell, so that it can be hit and takes nobody; one shot is left.
  lastCharge(state, firmId) {
    const { size, map, tick } = state, me = state.agents.find((a) => a.firmId === firmId && a.state === 1), x = me.x >> 8, y = me.y >> 8;
    const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([i, j]) => map.cells[(y + j) * size + x + i] === 1);
    state.patrols = [{ ...patrolAt(x + dx, y + dy), stunnedUntil: tick + 6000 }];
    const { charges, refillTicks } = state.rules.combat.items.disruptor;
    me.disruptorFullTick = tick + (charges - 1) * Math.trunc(refillTicks / charges);
  },
  // As it is just after the last of three quick shots: the longest its button has to say.
  noCharge(state, firmId) { for (const a of state.agents) if (a.firmId === firmId) a.disruptorFullTick = state.tick + state.rules.combat.items.disruptor.refillTicks; },
  doorClear(state) { state.patrols = []; },
};

if (process.send) {
  // stage.mjs knows its own scenes only.
  const theirs = process.listeners("message").at(-1), wanted = [], { tick } = World.prototype;
  process.off("message", theirs);
  process.on("message", (msg) => (SCENES[msg.scene] ? wanted.push(msg) : theirs(msg)));
  World.prototype.tick = function staged() {
    for (const { scene, firmId } of wanted.splice(0)) {
      SCENES[scene](this.state, firmId);
      process.send({ staged: scene });
    }
    return tick.call(this);
  };
}
