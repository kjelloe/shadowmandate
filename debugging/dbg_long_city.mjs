#!/usr/bin/env node
// debugging/dbg_long_city.mjs — a city that is awake for more than a day (S14).
//
//   node debugging/dbg_long_city.mjs [first seed] [last seed + 1] [AI Firms] [hours]     1000 1002 3 28
//   SIZE=128 for the large city
//
// A hundred minutes, the length of every other reading, never showed what fills up slowly. Three or
// eight AI Firms, and people who land about once in 40 minutes, walk from site to site without a care, are
// taken, send another or go home. One line a city; it ends with 1 if one of these is not so:
//   everybody who lands has a man · nobody has more than four · no Firm is in the city without a man
//   for five minutes · everybody has five jobs on his board · nobody stands on one spot, or goes in at
//   one door more than 12 times, for 20 minutes · an AI Firm sends nothing that is refused.

import { World } from "../server/world.js";
import { loadRuleset } from "../server/ruleset.js";
import { leadAgent } from "../engine/hq.js";
import { AGENT_ABSENT, AGENT_DOWNED, AGENT_HELD, AGENT_INSIDE, MAX_FIRMS } from "../engine/state.js";
import { mix32 } from "../shared/prng.js";

const [first = 1000, last = 1002, ai = 3, hours = 28] = process.argv.slice(2).map(Number);
const SIZE = Number(process.env.SIZE ?? 64), MINUTE = 600, HOUR = 60 * MINUTE, RULES = loadRuleset(), SHOWN = RULES.contracts.offersShown;
const DROP_IN = 10, EVAC = 11, EXTRACT = 13, REDROP = 14, MOVE = 20, STANCE = 21;

// A person's Firm: what it does next, once a second.
function person(world, id, dice) {
  const { state } = world, firm = state.firms[id], hq = state.hqs.find((h) => h.firmId === id), him = leadAgent(state, id);
  const send = (command) => world.submit({ firmId: id, ...command });
  if (firm.state === 0) {
    if (dice(2400) > 0) return;
    const zone = world.autoDropZone(id);
    if (zone) send({ type: DROP_IN, cellX: zone.cellX, cellY: zone.cellY });
  } else if (!him) send({ type: dice(2) ? REDROP : EVAC });
  else if (hq?.evacActive) { if (hq.evacTicks <= 0) send({ type: EXTRACT }); }
  else if (him.state === AGENT_DOWNED || him.state === AGENT_INSIDE || him.routeIdx < him.route.length) return;
  else if (him.x >> 8 === hq.cellX && him.y >> 8 === hq.cellY && dice(4) === 0) send({ type: EVAC });
  else {
    const to = dice(4) ? state.sites[dice(state.sites.length)] : hq;
    if (him.stance !== 2) send({ type: STANCE, agentId: him.id, stance: 2 });
    else if (to.cellX !== him.x >> 8 || to.cellY !== him.y >> 8) send({ type: MOVE, agentId: him.id, cellX: to.cellX, cellY: to.cellY });
  }
}

function busyWith(state, man) {
  const job = state.contractPool.find((c) => man.contractIds.includes(c.id));
  return `cell ${man.x >> 8},${man.y >> 8} state ${man.state} seen ${man.detection}, ${job ? `job ${job.kind} stage ${job.stage}` : "no job"}`;
}

function play(seed) {
  const world = new World({ id: "long", seed, size: SIZE, rules: RULES, ledger: null, aiCount: ai, seatSecret: `long city ${seed} of a probe`,
    seating: { names: RULES.firms.firms.map((f) => f.id), ai: [...Array(ai).keys()] }, now: () => 0 });
  world.start = () => {};
  const people = [...Array(MAX_FIRMS).keys()].slice(ai), count = {}, wrong = {}, places = [], since = {}, spot = {}, doors = {};
  const isBad = (what, about) => { (wrong[what] ??= []).push(about); };
  let n = 0;
  const dice = (sides) => mix32((mix32(seed) + n++) >>> 0) % sides;
  world.pick = dice;                                       // where people land: the same every time
  while (world.state.tick < hours * HOUR) {
    if (world.state.tick % 10 === 0) for (const id of people) person(world, id, dice);
    const events = world.tick(), { state } = world, { tick } = state;
    for (const e of events) {
      if (e.type === "aiDebug") continue;
      count[e.type] = (count[e.type] ?? 0) + 1;
      if (e.type === "rejected" && state.firms[e.firmId]?.isAi) isBad("refused", `${e.command}:${e.reason}`);
      if (e.type === "firmDeployed" && !(e.agentId >= 0 && state.agents[e.agentId].firmId === e.firmId)) isBad("nobody landed", `Firm ${e.firmId} at ${tick}`);
      if (e.type === "areaEntered" || e.type === "enteredBuilding") {
        const key = `${e.agentId}/${e.siteId ?? `b${e.buildingId}`}`, times = doors[key] ??= [];
        times.push(tick);
        while (times[0] < tick - 20 * MINUTE) times.shift();
        if (times.length > 12) isBad("in and out", key);
      }
    }
    if (tick % 10) continue;
    for (const firm of state.firms) {
      const men = state.agents.filter((a) => a.firmId === firm.id && a.state !== AGENT_ABSENT), out = men.filter((a) => a.state !== AGENT_HELD);
      if (men.length > 4) isBad("more than four", `Firm ${firm.id} at ${tick}`);
      if (firm.state === 0 || out.length) delete since[firm.id];
      else if (tick - (since[firm.id] ??= tick) === 5 * MINUTE) isBad("nobody in the field", `Firm ${firm.id} at ${tick}`);
      if (firm.state === 0) { delete spot[firm.id]; continue; }
      const board = state.offers.find((o) => o.firmId === firm.id)?.contractIds ?? [];
      const jobs = board.filter((id) => (state.contractPool.find((c) => c.id === id)?.recoverAgentId ?? -1) < 0).length;
      if (jobs < SHOWN) isBad("fewer than five jobs", `Firm ${firm.id} ${jobs} at ${tick}`);
      const at = out.map((a) => [a.id, a.x, a.y, a.areaCol, a.areaRow, a.insideAreaId, a.insideBuildingId]).join();
      if (spot[firm.id]?.at !== at) spot[firm.id] = { at, tick };
      else if (firm.isAi && tick - spot[firm.id].tick === 20 * MINUTE) isBad("stands", `Firm ${firm.id} at ${tick}: ${out.map((a) => busyWith(state, a)).join(" and ")}`);
    }
    if (tick % (4 * HOUR) === 0) places.push(state.agents.filter((a) => a.state !== AGENT_ABSENT).length);
  }
  const { firmDeployed: landings, agentCaptured: taken, operativeLetGo: letGo = 0, contractCompleted: done, agentRedropped: another = 0, agentReleased: out = 0 } = count;
  const { contractPool } = world.state;
  console.log(JSON.stringify({ seed, ai, hours, landings, taken, letGo, another, out, done, "places every 4 h": places.join(" "), pool: contractPool.length,
    wrong: Object.fromEntries(Object.entries(wrong).map(([k, v]) => [k, [v.length, ...v.slice(0, 3)]])) }));
  return Object.keys(wrong).length === 0;
}

let good = true;
for (let seed = first; seed < last; seed++) good = play(seed) && good;
process.exit(good ? 0 : 1);
