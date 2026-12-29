// tools/stage.mjs — sets a scene in a running server, for the browser gate and the
// photographs. The server never loads it: a tool starts one with
//
//   node --import ./tools/stage.mjs server/index.js        (with an "ipc" channel)
//
// and asks for a scene by name. Pages, sockets, commands and rules are the shipped ones;
// only where people stand is ours, because a rival going down beside you while the
// police are elsewhere takes a real world all evening.

import { World } from "../server/world.js";
import { cellToWorld } from "../shared/fixedmath.js";
import { scheduleRaid } from "../engine/raids.js";
import { raiseAlarm } from "../engine/security.js";
import { newRun } from "../engine/jobs.js";
import { acceptContract } from "../engine/contracts.js";
import { captureAgent } from "../engine/combat.js";
import { leadAgent, offerRecoveries } from "../engine/hq.js";
import { seasonEndTick } from "../engine/season.js";

const ACTIVE = 1, DOWNED = 2, NOTICED = 1, STREET = 1;
// With this SEAT_SECRET no AI Firm lands in the first seven minutes of a season, so none
// walks into a gate's own scene.
export const QUIET = "a gate or a test, 2105";
// No AI answers for it, so a standoff waits for the player.
function nobodys(state, firmId) {
  const firm = state.firms.find((f) => !f.isAi && f.state === 0 && f.id !== firmId);
  firm.state = 1;
  return firm.id;
}

// He stands in a clear street, alone and unknown, with `gap` free cells beside him.
function clearStreet(state, firmId, near = null) {
  const { size, map } = state, me = leadAgent(state, firmId);
  const far = (x, y, points) => points.every((p) => Math.abs(p.x - x) + Math.abs(p.y - y) > 14);
  const others = state.agents.filter((a) => a !== me && a.state === ACTIVE).map((a) => ({ x: a.x >> 8, y: a.y >> 8 }));
  const hqs = state.hqs.map((h) => ({ x: h.cellX, y: h.cellY }));
  state.patrols = [];
  state.standoffs = [];
  let best = null;
  for (let y = 6; y < size - 6; y++) for (let x = 6; x < size - 8; x++) {
    if (![0, 1, 2].every((d) => map.cells[y * size + x + d] === STREET) || !far(x, y, others) || !far(x, y, hqs)) continue;
    const away = near ? Math.abs(near.cellX - x) + Math.abs(near.cellY - y) : 0;
    if (!best || away < best.away) best = { x, y, away };
  }
  if (!best) throw new Error("no clear street");
  stand(me, best.x, best.y);
  return { me, x: best.x, y: best.y };
}
function stand(agent, x, y, more = {}) {
  Object.assign(agent, { x: cellToWorld(x), y: cellToWorld(y), targetX: cellToWorld(x), targetY: cellToWorld(y), route: [], routeIdx: 0,
    state: ACTIVE, drawn: 0, detection: 0, detectTimer: 0, itemReadyTick: 0, retreatUntil: 0, condition: 100,
    insideAreaId: -1, insideBuildingId: -1, handsOn: -1, handsTicks: 0, caughtId: -1, ...more });
}
function beside(state, firmId, theirFirm, more) {
  // Whoever an earlier scene left lying there is gone.
  for (const a of state.agents) if (a.state === DOWNED) Object.assign(a, { state: 0, firmId: -1 });
  const { x, y } = clearStreet(state, firmId), them = state.agents.find((a) => a.state === 0);
  them.firmId = theirFirm;
  stand(them, x + 1, y, more);
}

const SCENES = {
  // He lies in the street himself, and nobody is near.
  down(state, firmId) {
    const { me } = clearStreet(state, firmId);
    for (const a of state.agents) if (a.firmId === firmId && a !== me) Object.assign(a, { state: 0, firmId: -1, contractIds: [] });
    Object.assign(me, { state: DOWNED, condition: 0 });
  },
  // The other person in the city stands beside him, neither of them protected any more.
  meet(state, firmId) {
    const { me, x, y } = clearStreet(state, firmId), other = state.agents.find((a) => a.firmId >= 0 && a.firmId !== firmId && a.state !== 0 && !state.firms[a.firmId].isAi);
    stand(me, x, y);
    stand(other, x + 1, y);
    for (const id of [firmId, other.firmId]) Object.assign(state.firms[id], { protectedUntil: 0, shieldUntil: 0, graceTicks: 0 });
  },
  // He holds a post, and a rival stands two cells from it who wants no standoff.
  post(state, firmId) {
    const theirs = nobodys(state, firmId), { me } = clearStreet(state, firmId), { size, map } = state;
    const mine = () => state.contractPool.find((c) => me.contractIds.includes(c.id));
    if (!mine()) acceptContract(state, me, state.offers.find((o) => o.firmId === firmId).contractIds[0], state.rules.contracts);
    const job = mine(), site = state.sites.find((s) => s.id === job.siteId);
    Object.assign(job, { kind: 5, stage: 2, stageTicks: 400, contested: 0, runs: [], contestedBy: [], acceptedBy: firmId });
    stand(me, site.cellX, site.cellY);
    const beside = [[2, 0], [0, 2], [-2, 0], [0, -2], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([dx, dy]) => [site.cellX + dx, site.cellY + dy])
      .find(([x, y]) => map.cells[y * size + x] === STREET) ?? [site.cellX + 2, site.cellY];
    const them = state.agents.find((a) => a.state === 0);
    them.firmId = theirs;
    stand(them, ...beside);
  },
  prisoner: (state, firmId) => beside(state, firmId, nobodys(state, firmId), { state: DOWNED, condition: 0 }),
  wounded: (state, firmId) => beside(state, firmId, firmId, { state: DOWNED, condition: 0 }),
  standoff(state, firmId) {
    state.pacts = [];
    beside(state, firmId, nobodys(state, firmId), { detection: NOTICED });
    leadAgent(state, firmId).detection = NOTICED;
  },
  // Somebody he may shoot at: long landed, his weapon out already, so that no standoff opens.
  target(state, firmId) {
    const theirs = nobodys(state, firmId);
    beside(state, firmId, theirs, { drawn: 3 });
    Object.assign(state.firms[theirs], { protectedUntil: 0, shieldUntil: 0, graceTicks: 0 });
  },
  news(state, firmId) {
    const site = state.sites[0];
    clearStreet(state, firmId, site);
    raiseAlarm(state, site, state.rules.security.alarm, 2, "stage");
    state.raids = state.raids.filter((r) => r.targetFirmId !== firmId);
    scheduleRaid(state, firmId, state.firms.find((f) => f.isAi).id, state.rules.security.raids);
    state.pacts.push({ firmA: firmId, firmB: nobodys(state, firmId), expiresTick: state.tick + 2500 });
  },
  contested(state, firmId) {
    const { contractIds } = state.offers.find((o) => o.firmId === firmId);
    const job = state.contractPool.find((c) => c.id === contractIds[0]);
    Object.assign(job, { contested: 1, contestedBy: [firmId, 0], runs: [newRun(job, 0)], reservedBy: -1 });
  },
  // Two of them, of two Firms, on one cell beside him, their weapons out.
  two(state, firmId) {
    SCENES.target(state, firmId);
    const first = state.agents.find((a) => a.drawn === 3 && a.firmId !== firmId), second = state.agents.find((a) => a.state === 0);
    second.firmId = nobodys(state, firmId);
    stand(second, first.x >> 8, first.y >> 8, { drawn: 3 });
  },
  // At the door of a market with something in his hands, and the money for the shop.
  market(state, firmId) {
    const { me } = clearStreet(state, firmId), shop = state.buildings.find((b) => b.kind === 1);
    stand(me, shop.entranceX, shop.entranceY, { carryKind: 1, carryRef: -1 });
  },
  // Six of his are in Holding Sites, and he owes for all of them.
  owed(state, firmId) {
    const slots = state.agents.filter((a) => a.state === 0).slice(-6);
    slots.forEach((a, i) => {
      const pen = state.holdingSites[i % state.holdingSites.length];
      a.firmId = firmId;
      stand(a, pen.cellX, pen.cellY, { state: 3, holdingSiteId: pen.id });
      pen.heldAgentIds.push(a.id);
    });
    offerRecoveries(state, firmId, state.rules.contracts);
  },
  // His whole crew is in a Holding Site.
  custody(state, firmId) {
    for (const a of state.agents.filter((x) => x.firmId === firmId && (x.state === ACTIVE || x.state === DOWNED))) {
      a.state = DOWNED;
      captureAgent(state, a, state.firms.find((f) => f.isAi).id, state.rules.detection, state.rules.agents);
    }
  },
  // Everybody the scenes made up goes. Nobody plays them, so a save with them in it is
  // not one of this ledger's (S10).
  alone(state, firmId) {
    const madeUp = state.firms.filter((f) => f.state !== 0 && !f.isAi && f.id !== firmId).map((f) => f.id);
    for (const id of madeUp) state.firms[id].state = 0;
    for (const a of state.agents) if (madeUp.includes(a.firmId)) Object.assign(a, { state: 0, firmId: -1 });
    state.standoffs = [];
    state.pacts = [];
  },
  // Three ticks before the season is over.
  seasonEnd(state) { state.tick = seasonEndTick(state.rules.season) - 3; },
  hot(state) { state.districts.forEach((d, i) => { d.heat = 5 - (i % 3) * 2; }); },
};

const wanted = [];
if (process.send) {
  process.on("message", (msg) => wanted.push(msg));
  const { tick } = World.prototype;
  World.prototype.tick = function staged() {
    while (wanted.length) {
      const { scene, firmId } = wanted.shift();
      SCENES[scene](this.state, firmId);
      process.send({ staged: scene });
    }
    return tick.call(this);
  };
}

// For the tool that started the server.
export function askFor(proc, scene, firmId) {
  return new Promise((done, fail) => {
    const late = setTimeout(() => fail(new Error(`the scene "${scene}" never came`)), 15000);
    const heard = (msg) => { if (msg.staged === scene) { clearTimeout(late); proc.off("message", heard); done(); } };
    proc.on("message", heard);
    proc.send({ scene, firmId });
  });
}
