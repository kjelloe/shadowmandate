// tools/stage_door.mjs — tools/stage.mjs and some scenes more, for the page's own gates (CF-13): a
// patrol at the door of his HQ, nobody there, a disruptor that is running out, a crowd, and a district that
// is too hot to come home to.
//
//   node --import ./tools/stage_door.mjs server/index.js     (with an "ipc" channel, as there)

import { areaGridFor } from "../engine/areas.js";
import { abandonContract } from "../engine/contracts.js";
import { districtAt, hasLineOfSight } from "../engine/detection.js";
import { openSites } from "../engine/guests.js";
import { activateEvac } from "../engine/hq.js";
import { World } from "../server/world.js";
import "./stage.mjs";

const NEAR = 3;
const patrolAt = (x, y) => ({ id: 0, districtId: 0, x, y, offX: 0, offY: 0, facing: 0, routeIdx: 0, alertTicks: 0, stunnedUntil: 0, targetX: -1, targetY: -1, route: [] });

// `n` passers-by on the streets nearest to a cell, so near that all of them are in one picture (CF-14).
// In the engine's own terms: he is off the middle of his cell along the street only, and looks along it.
// They walk on from there by themselves.
export function crowdRound(state, x, y, n = 40) {
  const { size, map, districtOwner } = state, road = (cx, cy) => cx >= 0 && cy >= 0 && cx < size && cy < size && [1, 6].includes(map.cells[cy * size + cx]), cells = [];
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (road(x + dx, y + dy)) cells.push({ x: x + dx, y: y + dy, far: dx * dx + dy * dy });
  const near = cells.sort((a, b) => a.far - b.far || a.y - b.y || a.x - b.x).slice(0, 4);
  state.civilians = Array.from({ length: n }, (_, id) => {
    const c = near[id % near.length], along = Math.round(((id * 0.618) % 1) * 200 - 100), east = road(c.x - 1, c.y) || road(c.x + 1, c.y), back = id % 3 === 0;
    return { id, districtId: districtOwner[c.y * size + c.x], x: c.x, y: c.y, offX: east ? along : 0, offY: east ? 0 : along,
      targetX: c.x, targetY: c.y, wander: 0, fleeTicks: 0, facing: east ? (back ? 4 : 0) : (back ? 2 : 6) };
  });
}

const homeOf = (state, firmId) => { const hq = state.hqs.find((h) => h.firmId === firmId); return state.districts[districtAt(state, hq.cellX, hq.cellY)]; };
const leadOf = (state, firmId) => state.agents.find((a) => a.firmId === firmId && a.state === 1);
function goInto(state, firmId, kind) {
  const me = leadOf(state, firmId), house = state.buildings.find((b) => b.kind === kind), x = house.entranceX * 256 + 128, y = house.entranceY * 256 + 128;
  Object.assign(me, { x, y, targetX: x, targetY: y, route: [], routeIdx: 0, drawn: 0, insideAreaId: -1, insideBuildingId: house.id });
  // His HQ is in the next street, or nobody would see for him what goes on out there.
  Object.assign(state.hqs.find((h) => h.firmId === firmId), { cellX: house.entranceX + 1, cellY: house.entranceY });
  state.patrols = []; state.standoffs = [];
}
function patrolBy(state, firmId, alertTicks) {
  const { size, map } = state, me = leadOf(state, firmId), x = me.x >> 8, y = me.y >> 8, cells = [];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (dx * dy === 0 && dx + dy && map.cells[(y + dy) * size + x + dx] === 1) cells.push({ x: x + dx, y: y + dy, far: Math.abs(dx) + Math.abs(dy) });
  const at = cells.sort((a, b) => a.far - b.far)[0];
  state.patrols = [{ ...patrolAt(at.x, at.y), alertTicks }];
}
// The middle of the next day or night.
function toPhase(state, night) {
  const { dayTicks, nightTicks } = state.rules.season.dayNight, cycle = dayTicks + nightTicks;
  const wanted = night ? dayTicks + (nightTicks >> 1) : dayTicks >> 1;
  state.tick += (((wanted - (state.tick % cycle)) % cycle) + cycle) % cycle;
}
const leave = (state, me) => Object.assign(me, { insideAreaId: -1, areaCol: -1, areaRow: -1, drawn: 0, route: [], routeIdx: 0, detection: 0 });
const SCENES = {
  crowd(state, firmId) {
    const me = state.agents.find((a) => a.firmId === firmId && a.state === 1);
    crowdRound(state, me.x >> 8, me.y >> 8);
  },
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
  // He is in a house of each kind (IN-5): informant, market, cover shop, cubby. Nobody is outside, or a patrol, or one that has been called out.
  ...Object.fromEntries([0, 1, 2, 3].map((kind) => [`house${kind}`, (state, firmId) => goInto(state, firmId, kind)])),
  // Called from the street, before he went in: nobody can from in here.
  shipCalled(state, firmId) {
    const me = leadOf(state, firmId), { insideBuildingId } = me;
    me.insideBuildingId = -1;
    activateEvac(state, firmId, state.rules.hq);
    me.insideBuildingId = insideBuildingId;
  },
  patrolOutside: (state, firmId) => patrolBy(state, firmId, 0),
  alertOutside: (state, firmId) => patrolBy(state, firmId, 1e6),
  // He is inside, and another man of his is stopped by a rival in a street far off.
  manStopped(state, firmId) {
    const { size, map } = state, me = leadOf(state, firmId), taken = state.agents.filter((a) => a.state === 1 && a !== me), free = [];
    for (let y = 6; y < size - 6; y++) for (let x = 6; x < size - 6; x++) if ([0, 1].every((d) => map.cells[y * size + x + d] === 1) && [me, ...taken].every((a) => Math.abs((a.x >> 8) - x) + Math.abs((a.y >> 8) - y) > 14)) free.push([x, y]);
    const rival = state.firms.find((f) => !f.isAi && f.state === 0 && f.id !== firmId), [x, y] = free[0];
    rival.state = 1;
    for (const [i, id] of [firmId, rival.id].entries()) {
      const man = state.agents.find((a) => a.state === 0), at = { x: (x + i) * 256 + 128, y: y * 256 + 128 };
      Object.assign(man, { ...at, targetX: at.x, targetY: at.y, firmId: id, route: [], routeIdx: 0, state: 1, drawn: 0, detection: 1, detectTimer: 0, itemReadyTick: 0, retreatUntil: 0, condition: 100, insideAreaId: -1, insideBuildingId: -1, handsOn: -1, handsTicks: 0, caughtId: -1 });
    }
    state.patrols = []; state.pacts = [];
  },
  menAway(state, firmId) { const me = leadOf(state, firmId); for (const a of state.agents) if (a.firmId === firmId && a !== me) Object.assign(a, { state: 0, firmId: -1 }); },
  day(state) { toPhase(state, 0); },
  night(state) { toPhase(state, 1); },
  // At the site of a place that is open by day (D104), and the first two offers on his board are to watch this one and one that is shut.
  guestHouse(state, firmId) {
    toPhase(state, 0);
    for (const id of leadOf(state, firmId).contractIds.slice(1)) abandonContract(state, leadOf(state, firmId), id);
    const me = leadOf(state, firmId), by = (night) => { const then = { ...state }; toPhase(then, night); return openSites(then); }, [day, dark] = [by(0), by(1)];
    // One that closes for the night (the metro never does), and one that is closed now.
    const at = [state.sites.find((s) => day.get(s.id) === 1 && dark.get(s.id) === 0), state.sites.find((s) => day.get(s.id) === 0)], x = at[0].cellX * 256 + 128, y = at[0].cellY * 256 + 128;
    const offered = state.offers.find((o) => o.firmId === firmId).contractIds.map((id) => state.contractPool.find((c) => c.id === id)).filter((c) => c.acceptedBy < 0 && !me.contractIds.includes(c.id));
    at.forEach((site, i) => Object.assign(offered[i], { kind: 1, siteId: site.id, siteIdB: -1 }));
    Object.assign(leave(state, me), { x, y, targetX: x, targetY: y, insideBuildingId: -1 });
    state.patrols = []; state.standoffs = [];
  },
  // He is in there: nobody on guard, and two cells from him a guest who stays where he is, frightened or not: who gets out is one more message, at any moment.
  guestNear(state, firmId) {
    const me = leadOf(state, firmId), area = state.areas.find((a) => a.id === me.insideAreaId), cfg = state.rules.areas, grid = areaGridFor(state, area.siteId, cfg), plan = { width: cfg.width, height: cfg.height, cells: grid.tiles };
    const near = Array.from(grid.tiles, (tile, i) => ({ tile, x: i % cfg.width, y: Math.trunc(i / cfg.width) })).filter((p) => p.tile < 2 && Math.abs(p.x - me.areaCol) + Math.abs(p.y - me.areaRow) === 2)
      .find((p) => hasLineOfSight(plan, me.areaCol, me.areaRow, p.x, p.y));
    area.guards = [];
    area.guests = [{ id: 1, x: near.x, y: near.y, facing: 4, cool: -1e6, toX: near.x, toY: near.y, restUntil: state.tick + 1e6, runs: 0, stunnedUntil: 0 }];
  },
  // He stands as far from the ring as he can and nobody is on guard; one guest runs, over there, and gets nowhere. The alarm is as loud as it gets.
  guestRuns(state, firmId) {
    const me = leadOf(state, firmId), area = state.areas.find((a) => a.id === me.insideAreaId), cfg = state.rules.areas, { tiles, objective: { x, y } } = areaGridFor(state, area.siteId, cfg);
    const away = (i) => Math.abs((i % cfg.width) - x) + Math.abs(Math.trunc(i / cfg.width) - y), [far] = [...tiles.keys()].filter((i) => tiles[i] === 0).sort((a, b) => away(b) - away(a) || a - b);
    Object.assign(me, { areaCol: far % cfg.width, areaRow: Math.trunc(far / cfg.width), route: [], routeIdx: 0, detection: 0, drawn: 0 });
    Object.assign(area, { guards: [], alarmStage: 2, alarmTicks: -1e6, guests: [{ id: 1, x, y, facing: 4, cool: -1e6, toX: x, toY: y, restUntil: state.tick + 1e6, runs: 1, stunnedUntil: 0 }] });
  },
  // Closing time: the last of them has gone.
  closesNow(state, firmId) {
    const me = leadOf(state, firmId), area = state.areas.find((a) => a.id === me.insideAreaId);
    toPhase(state, 1);
    Object.assign(area, { guests: [], guards: [], alarmStage: 0, alarmTicks: 0 });
  },
  guestsLeft(state, firmId) { leave(state, leadOf(state, firmId)); },
  hotAtHome(state, firmId) { homeOf(state, firmId).heat = state.rules.detection.heat.max; },
  coolAtHome(state, firmId) { homeOf(state, firmId).heat = 0; },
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
