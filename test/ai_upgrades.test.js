// test/ai_upgrades.test.js — AI Firms buy upgrades, by the rules people have (S07, S09, S10; D91/Q161),
// and a stunned patrol does not keep a charge from being planted (S06; D94/Q175). Through a World.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { World } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { SaveFile } from "../server/save.js";
import { apply } from "../engine/reducer.js";
import { stepAiFirms } from "../engine/ai_firms.js";
import { bailQuote } from "../engine/combat.js";
import { hqOf } from "../engine/hq.js";
import { findPath } from "../engine/pathfind.js";
import { hashState } from "../engine/snapshot.js";
import { loadedSpeedMul } from "../engine/upgrades.js";
import { KIND_COURIER, KIND_SABOTAGE } from "../engine/contracts.js";
import { AGENT_ACTIVE, AGENT_INSIDE, DET_BURNED, DET_NOTICED, STANCE_MOVE, STANCE_SNEAK } from "../engine/state.js";
import { CMD_ADVANCE_TICK, CMD_BUY_ITEM, CMD_DROP_IN, CMD_USE_ITEM } from "../engine/commands.js";
import { cellToWorld } from "../shared/fixedmath.js";
import { sfc32Next } from "../shared/prng.js";
import { RULES, SEATS } from "./helpers.js";

const MARKET = 1, AI = 4, WATCHER = 12, NEVER = 1_000_000_000;
const VENDOR = RULES.payloads.shops.find((s) => s.id === "vendor");
const SLOTS = VENDOR.catalog.filter((i) => i.effect.type === "upgrade").map((i) => i.effect.slot);
const itemOf = (slot) => VENDOR.catalog.findIndex((i) => i.effect.slot === slot);
const priceOf = (slot) => VENDOR.catalog[itemOf(slot)].cost;
const TEMPERAMENTS = RULES.ai_firms.personalities;
const NO_WORK = { ...RULES, contracts: { ...RULES.contracts, poolPerSlot: 0 } };
const enough = (temperament, slot = TEMPERAMENTS[temperament].wants[0]) => priceOf(slot) + TEMPERAMENTS[temperament].keepsBack;
const of = (events, type) => events.filter((e) => e.type === type);

function disk(t) {
  const dir = mkdtempSync(join(tmpdir(), "sm-aiup-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let clock = 1_800_000_000_000;
  const d = {
    later: (ms) => { clock += ms; },
    start(extra = {}) {
      const ledger = new LedgerStore(join(dir, "ledger.json"), { startingBank: 200, say: () => {} });
      const world = new World({ id: "w", seed: 4711, size: 64, rules: NO_WORK, ledger, now: () => clock,
        saves: new SaveFile(join(dir, "world.json"), () => {}), ...SEATS(3, { ai: [AI, 1, 2] }), ...extra });
      world.start = () => {};
      return world;
    },
  };
  return d;
}
// One AI Firm in the city, between two jobs, with `cache` in its tent and nobody who watches the street.
function shopper(t, { cache = 0, temperament = 0, extra = {} } = {}) {
  const world = disk(t).start(extra);
  land(world, { cache, temperament });
  return world;
}
function land(world, { cache, temperament }) {
  for (const f of world.state.firms) if (f.isAi) f.aiNextDeployTick = f.id === AI ? 0 : NEVER;
  world.state.firms[AI].aiPersonality = temperament;
  Object.assign(world.state, { patrols: [], cameras: [], beams: [], civilians: [] });
  world.seat(WATCHER, () => {});
  for (let i = 0; i < 20 && !hqOf(world.state, AI); i++) world.tick();
  Object.assign(hqOf(world.state, AI), { cacheResources: cache, looks: 0 });
  // Ten steps from a market.
  const [m] = markets(world), hq = hqOf(world.state, AI), { x, y } = findPath(world.state.map, m.entranceX, m.entranceY, hq.cellX, hq.cellY)[9];
  put(man(world), x, y);
  world.base = world.state;
  world.commandLog = [];
}
const man = (world) => world.state.agents.find((a) => a.firmId === AI && a.state !== 0);
const cacheOf = (world) => hqOf(world.state, AI).cacheResources;
const markets = (world) => world.state.buildings.filter((b) => b.kind === MARKET);
const put = (agent, x, y) => Object.assign(agent, { x: cellToWorld(x), y: cellToWorld(y), targetX: cellToWorld(x), targetY: cellToWorld(y), route: [], routeIdx: 0, moveProgress: 0 });
function play(world, ticks, until = () => false) {
  const events = [];
  for (let i = 0; i < ticks; i++) {
    for (const e of world.tick()) events.push({ ...e, at: world.state.tick });
    if (until(events)) break;
  }
  assert.deepEqual(of(events, "rejected"), [], "an AI Firm sends nothing that is refused");
  return events;
}
const bought = (n = 1) => (events) => of(events, "upgradeBought").length >= n;
const setsOut = (events) => of(events, "aiDebug").filter((e) => e.reason === "to_market").length;
const toMarket = (world) => { const m = markets(world)[0]; put(man(world), m.entranceX, m.entranceY); };

// ── He buys, by the player's order ─────────────────────────────────────────

for (const [temperament, { name, wants, keepsBack }] of TEMPERAMENTS.entries()) {
  test(`Q161: the ${name} one goes to a market between two jobs, buys what it wants first and goes on`, (t) => {
    const slot = wants[0], world = shopper(t, { temperament, cache: priceOf(slot) + keepsBack });
    const events = play(world, 3000, (all) => of(all, "exitedBuilding").length > 0);
    assert.deepEqual(world.state.firms[AI].upgrades, [slot]);
    assert.deepEqual(of(events, "itemBought").map((e) => [e.firmId, e.cost]), [[AI, priceOf(slot)]]);
    assert.equal(of(events, "enteredBuilding")[0].kind, MARKET);
    assert.equal(cacheOf(world), keepsBack, "the price the shop asks, no less, and what it keeps back is there");
    assert.equal(man(world).state, AGENT_ACTIVE, "he is out in the street again");
  });
}

test("Q161: one coin short of the price and what it keeps back, he does not set out", (t) => {
  for (const temperament of TEMPERAMENTS.keys()) {
    const world = shopper(t, { temperament, cache: enough(temperament) - 1 });
    toMarket(world);
    assert.deepEqual(of(play(world, 200), "enteredBuilding"), [], TEMPERAMENTS[temperament].name);
  }
});

test("Q161: what it keeps back pays a bail at every tier, and the cheapest pass", () => {
  const pass = Math.min(...[...RULES.payloads.dialogues.flatMap((d) => d.options), ...VENDOR.catalog]
    .filter((o) => o.effect.type === "credential").map((o) => o.cost));
  for (const { name, keepsBack } of TEMPERAMENTS) {
    for (const tierUnlocked of [1, 2, 3, 4]) assert.ok(bailQuote({ tierUnlocked }, RULES.combat, keepsBack).affordable, name);
    assert.ok(keepsBack >= pass, `${name}: ${keepsBack} against ${pass}`);
  }
});

test("Q161, D68: every temperament comes to all three, each in an order of its own, so owning one names nobody", (t) => {
  assert.equal(new Set(TEMPERAMENTS.map((p) => p.wants.join())).size, TEMPERAMENTS.length);
  for (const [temperament, { wants }] of TEMPERAMENTS.entries()) {
    assert.deepEqual([...wants].sort(), [...SLOTS].sort());
    const world = shopper(t, { temperament, cache: 699 });
    play(world, 6000, (all) => {
      if (of(all, "upgradeBought").length) hqOf(world.state, AI).cacheResources = 699;
      return bought(3)(all);
    });
    assert.deepEqual(world.state.firms[AI].upgrades, wants);
  }
});

test("Q161: with all three he passes every market; with some, what he has is not bought again", (t) => {
  const world = shopper(t, { cache: 699 });
  world.state.firms[AI].upgrades = [...SLOTS];
  toMarket(world);
  assert.deepEqual(of(play(world, 600), "enteredBuilding"), []);
  const [, second] = TEMPERAMENTS[0].wants;
  world.state.firms[AI].upgrades = [TEMPERAMENTS[0].wants[0]];
  assert.deepEqual(of(play(world, 600, bought()), "upgradeBought").map((e) => e.slot), [second]);
});

test("Q161: it buys before it takes the money home, and saves on for the next", (t) => {
  const world = shopper(t, { cache: RULES.ai_firms.cacheEvacTarget + 10 });
  const events = play(world, 3000, bought());
  assert.equal(of(events, "upgradeBought").length, 1);
  assert.deepEqual(of(events, "evacActivated"), []);
});

// ── When he does not ───────────────────────────────────────────────────────

test("Q161: he does not go when he is burned, when the market is far, or when its district is locked down", (t) => {
  const { detourCells } = RULES.ai_firms.market;
  const far = (w) => {
    const { size } = w.state;
    for (let y = 2; y < size - 2; y++) for (let x = 2; x < size - 2; x++) {
      const away = Math.min(...markets(w).map((m) => Math.abs(m.entranceX - x) + Math.abs(m.entranceY - y)));
      if (away > detourCells && findPath(w.state.map, x, y, markets(w)[0].entranceX, markets(w)[0].entranceY).length) return { x, y };
    }
    throw new Error("no place that far");
  };
  const reasons = {
    burned: (w) => { const m = markets(w)[0]; put(man(w), m.entranceX, m.entranceY); Object.assign(man(w), { detection: DET_BURNED, detectTimer: 0 }); },
    far: (w) => { const { x, y } = far(w); put(man(w), x, y); },
    "locked down": (w) => { toMarket(w); for (const d of w.state.districts) d.heat = 5; },
  };
  for (const [why, arrange] of Object.entries(reasons)) {
    const world = shopper(t, { cache: 600 });
    arrange(world);
    const events = play(world, 100);
    assert.deepEqual([of(events, "enteredBuilding"), setsOut(events)], [[], 0], why);
  }
});

test("Q161: he goes to the nearest, by one order, whatever way he was going, and past one he cannot get to", (t) => {
  const near = (w) => { const at = { x: man(w).x >> 8, y: man(w).y >> 8 }, far = (m) => Math.abs(m.entranceX - at.x) + Math.abs(m.entranceY - at.y);
    return markets(w).sort((a, b) => far(a) - far(b)); };
  // From here two of them are within his way.
  const between = (w) => {
    const { size } = w.state, { detourCells } = RULES.ai_firms.market;
    for (let y = 2; y < size - 2; y++) for (let x = 2; x < size - 2; x++) {
      put(man(w), x, y);
      const [a, b] = near(w), way = (m) => findPath(w.state.map, x, y, m.entranceX, m.entranceY).length;
      const off = (m) => Math.abs(m.entranceX - x) + Math.abs(m.entranceY - y);
      if (off(a) > 4 && off(b) > off(a) + 2 && off(b) <= detourCells && way(a) && way(b)) return [a, b];
    }
    throw new Error("no two markets that near");
  };
  const world = shopper(t, { cache: enough(0) }), [nearest] = between(world), he = man(world);
  const elsewhere = findPath(world.state.map, he.x >> 8, he.y >> 8, hqOf(world.state, AI).cellX, hqOf(world.state, AI).cellY);
  Object.assign(he, { route: elsewhere, routeIdx: 0 });
  const events = play(world, 3000, bought());
  assert.deepEqual([of(events, "enteredBuilding").map((e) => e.buildingId), setsOut(events)], [[nearest.id], 1]);

  const other = shopper(t, { cache: enough(0) }), [shut, open] = between(other), cells = other.state.map.cells.slice();
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) cells[(shut.entranceY + dy) * other.state.size + shut.entranceX + dx] = 4;
  other.state.map = { ...other.state.map, cells };
  if (!findPath(other.state.map, man(other).x >> 8, man(other).y >> 8, open.entranceX, open.entranceY).length) throw new Error("the wall shuts both");
  assert.deepEqual(of(play(other, 3000, bought()), "enteredBuilding").map((e) => e.buildingId), [open.id]);
});

test("Q161: he buys at a market and nowhere else: in a safehouse he only leaves", (t) => {
  const world = shopper(t, { cache: 600 }), house = world.state.buildings.find((b) => b.kind === 0);
  Object.assign(man(world), { state: AGENT_INSIDE, insideBuildingId: house.id });
  const events = play(world, 60, (all) => of(all, "exitedBuilding").length > 0);
  assert.equal(of(events, "exitedBuilding").length, 1);
});

test("Q161: he does not leave a job for it", (t) => {
  const world = shopper(t, { cache: 600 }), site = world.state.sites[0], he = man(world);
  world.state.contractPool.push({ id: 900, kind: KIND_COURIER, tier: 1, districtId: site.districtId, siteId: site.id, siteIdB: -1,
    reward: 100, expiresTick: 0, reservedBy: -1, acceptedBy: AI, stage: 1, stageTicks: 0, recoverAgentId: -1 });
  he.contractIds.push(900);
  toMarket(world);
  assert.deepEqual(of(play(world, 100), "enteredBuilding"), []);
});

test("Q161: the money is gone when he stands at the counter: he leaves, and does not come back for it", (t) => {
  const world = shopper(t, { cache: enough(0) });
  toMarket(world);
  play(world, 40, (all) => of(all, "enteredBuilding").length > 0);
  assert.equal(man(world).state, AGENT_INSIDE);
  hqOf(world.state, AI).cacheResources = 30;
  const events = play(world, 600);
  assert.equal(of(events, "exitedBuilding").length, 1);
  assert.deepEqual([of(events, "enteredBuilding"), of(events, "itemBought"), cacheOf(world)], [[], [], 30]);
});

test("Q161: he walks there, and does not creep after a job done in secret", (t) => {
  const world = shopper(t, { cache: enough(0) });
  man(world).stance = 0;
  const turns = (stance) => { for (let i = 0; i < 100 && man(world).stance !== stance; i++) play(world, 1); };
  turns(STANCE_MOVE);
  assert.equal(man(world).stance, STANCE_MOVE);
  Object.assign(man(world), { detection: DET_NOTICED, detectTimer: -1000 });
  turns(STANCE_SNEAK);
  assert.equal(man(world).stance, STANCE_SNEAK, "and creeps while somebody looks his way");
});

// ── What others see ────────────────────────────────────────────────────────

// The seed and the tick are the same every time, because a rival is sent both.
test("D68: how long he is in the shop differs, follows from nothing a rival is sent, and always ends", (t) => {
  const stays = [];
  for (let i = 0; i < 40; i++) {
    const world = shopper(t, { cache: enough(0) });
    for (let k = 0; k < i; k++) world.state.rng = sfc32Next(world.state.rng).nextState;
    toMarket(world);
    const events = play(world, 1200, (all) => of(all, "exitedBuilding").length > 0);
    assert.equal(of(events, "upgradeBought").length, 1);
    stays.push(of(events, "exitedBuilding")[0].at - of(events, "enteredBuilding")[0].at);
  }
  assert.ok(new Set(stays).size >= 6, stays.join());
  assert.ok(Math.max(...stays) <= 600, stays.join());
});

test("D68: a rival is told nothing when an AI Firm buys, and sees nothing that a person who bought would not show", (t) => {
  const got = [], world = shopper(t, { cache: enough(0) });
  world.seat(WATCHER, (m) => got.push(m));
  const { cellX, cellY } = world.autoDropZone(WATCHER);
  world.submit({ type: CMD_DROP_IN, firmId: WATCHER, cellX, cellY });
  world.tick();
  toMarket(world);
  const m = markets(world)[0], me = world.state.agents.find((a) => a.firmId === WATCHER && a.state !== 0);
  put(me, m.entranceX, m.entranceY);
  got.length = 0;
  assert.ok(bought()(play(world, 600, bought())), "the test needs a purchase");
  assert.deepEqual(got.flatMap((x) => x.events).filter((e) => e.firmId === AI || e.type === "upgradeBought" || e.type === "itemBought"), []);
  const seen = () => JSON.stringify([world.viewFor(WATCHER), world.briefingFor(WATCHER), world.standing()]);
  const before = seen();
  world.state.firms[AI].upgrades = [];
  assert.equal(seen(), before, "what a rival owns is in no field");
});

// ── Kept as a person's are ─────────────────────────────────────────────────

test("Q161: a new era takes an AI Firm's upgrades no more than a person's, and a new season takes both", (t) => {
  const d = disk(t), world = d.start();
  land(world, { cache: enough(1, "carry"), temperament: 1 });
  play(world, 3000, bought());
  assert.deepEqual(world.state.firms[AI].upgrades, ["carry"]);
  world.save();
  d.later(60_000);
  const next = d.start({ rules: { ...NO_WORK, version: "sm-era-next" } });
  assert.deepEqual(next.state.firms.map((f) => f.upgrades), next.state.firms.map((f) => (f.id === AI ? ["carry"] : [])));
  const speed = loadedSpeedMul(next.state, RULES.agents, { firmId: AI });
  assert.equal(speed, RULES.upgrades.carry.speedMul, "or a loaded man at full speed would be a person");
  next.save();
  d.later(60_000);
  const again = d.start({ rules: { ...NO_WORK, version: "sm-era-after" } });
  assert.deepEqual(again.state.firms[AI].upgrades, ["carry"], "and the era after that");
  again.rotateSeason();
  assert.ok(again.state.firms.every((f) => !f.upgrades.length));
  again.save();
  const later = d.start({ rules: { ...NO_WORK, version: "sm-era-later" } });
  assert.ok(later.state.firms.every((f) => !f.upgrades.length));
});

test("Q161: a ledger from before has no word about them: the AI Firms have none, and their tier", (t) => {
  const d = disk(t), world = d.start();
  world.state.firms[AI].tierUnlocked = 3;
  world.save();
  delete world.ledger.data.worlds.w.carried.ai[AI].upgrades;
  world.ledger.save();
  const next = d.start({ rules: { ...NO_WORK, version: "sm-era-next" } });
  assert.deepEqual([next.state.firms[AI].upgrades, next.state.firms[AI].tierUnlocked], [[], 3]);
});

test("Q161: a restart in the same era has them, and the ledger's bank is never asked for an AI Firm", (t) => {
  const d = disk(t), world = d.start();
  land(world, { cache: enough(2), temperament: 2 });
  const { spendBank } = world.ledger;
  world.ledger.spendBank = () => { throw new Error("the ledger was asked to pay"); };
  play(world, 3000, bought());
  world.ledger.spendBank = spendBank;
  const { upgrades } = world.state.firms[AI];
  assert.equal(upgrades.length, 1);
  world.save();
  assert.deepEqual(d.start().state.firms[AI].upgrades, upgrades);
});

test("Q161: a replay of the log buys the same at the same tick", (t) => {
  const world = shopper(t, { cache: enough(0) });
  play(world, 3000, bought());
  let replay = world.base;
  for (const command of world.commandLog) {
    if (command.type === CMD_ADVANCE_TICK) replay = stepAiFirms(replay, NO_WORK, apply).state;
    replay = apply(replay, command);
  }
  assert.equal(hashState(replay), world.stateHash());
  assert.equal(replay.firms[AI].upgrades.length, 1);
});

test("Q161: the shop refuses an AI Firm in the words a person gets", (t) => {
  const world = shopper(t, { cache: 0 }), shop = markets(world)[0], he = man(world);
  Object.assign(he, { state: AGENT_INSIDE, insideBuildingId: shop.id });
  const buy = (slot) => { const e = world.run({ type: CMD_BUY_ITEM, agentId: he.id, itemIdx: itemOf(slot) }); return e.find((x) => x.type === "rejected")?.reason ?? "bought"; };
  assert.equal(buy("sneak"), "cannot_afford");
  hqOf(world.state, AI).cacheResources = 1000;
  assert.deepEqual([buy("sneak"), buy("sneak"), cacheOf(world)], ["bought", "already_owned", 1000 - priceOf("sneak")]);
});

// ── Q175: a patrol that is out is not near ─────────────────────────────────

const { plantTicks } = RULES.contracts.types.sabotage, { radius } = RULES.contracts.patrolWindow;
const DISRUPTOR = 1, { stunTicks } = RULES.combat.items.disruptor;

// A person at a site with a charge to plant and `patrols` standing at these distances from it.
function planter(t, distances) {
  const world = disk(t).start();
  world.seat(WATCHER, () => {});
  const { cellX, cellY } = world.autoDropZone(WATCHER);
  world.submit({ type: CMD_DROP_IN, firmId: WATCHER, cellX, cellY });
  world.tick();
  Object.assign(world.state, { cameras: [], beams: [], civilians: [] });
  const he = world.state.agents.find((a) => a.firmId === WATCHER && a.state !== 0), site = world.state.sites[0];
  put(he, site.cellX, site.cellY);
  world.state.contractPool.push({ id: 900, kind: KIND_SABOTAGE, tier: 2, districtId: site.districtId, siteId: site.id, siteIdB: world.state.sites[1].id,
    reward: 300, expiresTick: 0, reservedBy: -1, acceptedBy: WATCHER, stage: 1, stageTicks: 0, recoverAgentId: -1 });
  he.contractIds.push(900);
  world.state.patrols = distances.map((d, id) => ({ id, districtId: site.districtId, x: site.cellX + d, y: site.cellY, offX: 0, offY: 0, facing: 0,
    route: [], routeIdx: 0, targetX: -1, targetY: -1, alertTicks: 0, stunnedUntil: 0 }));
  return { world, he };
}
// Nobody is meant to be caught here: only the window is asked about.
const wait = (world, ticks) => {
  const events = [];
  for (let i = 0; i < ticks; i++) {
    for (const a of world.state.agents) if (a.firmId === WATCHER) Object.assign(a, { detection: 0, detectTimer: 0 });
    events.push(...world.tick());
  }
  return of(events, "chargePlanted").length;
};
const stun = (world, id, ticks) => { world.state.patrols[id].stunnedUntil = world.state.tick + ticks; };

test("Q175: a stunned patrol beside the site does not keep a charge from being planted; one on its feet does", (t) => {
  for (const [what, distances, stunned, planted] of [
    ["nobody near", [radius + 1], [], 1], ["one on its feet", [2], [], 0], ["the same, stunned", [2], [0], 1],
    ["at the edge, stunned", [radius], [0], 1], ["one stunned and one not", [2, 3], [0], 0], ["both", [2, 3], [0, 1], 1],
  ]) {
    const { world } = planter(t, distances);
    for (const id of stunned) stun(world, id, NEVER);
    assert.equal(wait(world, plantTicks + 5), planted, what);
  }
});

test("Q175: it counts again when it wakes", (t) => {
  const { world } = planter(t, [2]);
  stun(world, 0, plantTicks - 50);
  assert.equal(wait(world, plantTicks + 100), 0);
  assert.equal(world.state.patrols[0].stunnedUntil > world.state.tick, false);
});

test("Q175: a person puts it out with the disruptor and plants", (t) => {
  const { world, he } = planter(t, [2]);
  world.state.map = { ...world.state.map, cells: world.state.map.cells.map(() => 1) };
  assert.equal(wait(world, plantTicks + 100), 0);
  Object.assign(world.state.agents[he.id], { drawn: DISRUPTOR + 1, itemReadyTick: 0 });
  world.submit({ type: CMD_USE_ITEM, agentId: he.id, slot: DISRUPTOR, patrolId: 0 });
  assert.equal(wait(world, stunTicks - 10), 1);
});
