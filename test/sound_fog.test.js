// test/sound_fog.test.js — nothing unseen is heard, and nothing heard tells a person's
// Firm from an AI's (CF-5; D68, specs/10 3.11).
//
// The engine's own view and the shipped scene make the sound here; what is compared is
// every single call the audio graph received.

import { test } from "node:test";
import assert from "node:assert/strict";
import { openScene, json } from "./feel_scene.js";
import { makeWorld, placeAgent, RULES } from "./helpers.js";
import { fakeAudio, fakePage, fakeStorage } from "./sound_context.js";
import { buildView } from "../engine/view.js";
import { relevantTo } from "../server/world.js";
import { createSound } from "../client/js/sound.js";
import { apply } from "../engine/reducer.js";
import { CMD_ENTER_AREA } from "../engine/commands.js";
import { placesOf } from "../engine/places.js";
import { cuesFor, walkersIn, TOLD_EVENTS } from "../client/js/soundcues.js";

const tokens = json("client/assets/metadata/style_tokens.json");
const ME = 0, HIM = 1;

// A stretch of street eight cells long with nobody about, and one far out of sight.
const street = (state, away = null) => {
  const { size, map: { cells } } = state;
  for (let y = 6; y < size - 6; y++) for (let x = 6; x < size - 14; x++) {
    if (away && Math.abs(x - away.x) + Math.abs(y - away.y) < 30) continue;
    if (Array.from({ length: 9 }, (_, k) => cells[y * size + x + k]).every((t) => t === 1)) return { x, y };
  }
  throw new Error("no such street");
};

// Plays the same six seconds: I walk; `him` says what the rival does, or null for no rival.
async function listen(him, { events = [], change = () => {} } = {}) {
  const state = makeWorld();
  state.patrols = []; state.civilians = [];
  const here = street(state), there = street(state, here);
  const audio = fakeAudio(), page = fakePage();
  let clock = 0;
  const sound = createSound({ tokens, t: (k) => k, page, storage: fakeStorage(), Context: audio.Context, now: () => clock,
    onError: (err) => { throw err; } });
  page.fire("click"); sound.screen("world");
  const session = { tiles: state.map.cells, districtMap: { owner: state.districtOwner, traits: state.districts.map((d) => d.trait) } };
  const stage = await openScene({ tiles: state.map.cells, size: state.size, districts: session.districtMap });
  placeAgent(state, { agentId: ME, firmId: 0, cellX: here.x, cellY: here.y });
  const seen = [];
  for (let i = 0; i < 60; i++) {
    state.tick = 100 + i;
    state.agents[ME].x += 12;
    if (him) him({ state, i, here, there, rival: (at) => placeAgent(state, { agentId: HIM, firmId: 1, cellX: at.x, cellY: at.y }) });
    change(state, i);
    const view = JSON.parse(JSON.stringify(buildView(state, 0, RULES.detection)));
    const near = (x, y) => Math.abs(x - (state.agents[ME].x >> 8)) + Math.abs(y - here.y) <= 10;
    const sent = events.filter((e) => e.at === i).map(({ at, make }) => make({ here, there }))
      .filter((e) => relevantTo(e, 0, (id) => state.agents[id]?.firmId, near));
    seen.push(...cuesFor(null, view, sent, 0));
    sound.heard(view, sent, 0);
    for (let f = 0; f < 6; f++) {
      clock += 1000 / 60; audio.made[0].currentTime = clock / 1000;
      stage.draw(view);
      sound.frame(view, stage.client, session);
    }
  }
  // The scene's own clock runs on from one run to the next: its last digits differ.
  const log = audio.log.map((line) => line.map((v) => (typeof v === "number" ? Math.round(v * 1e7) / 1e7 : v)));
  return { log, stats: sound.stats(), seen };
}

const busy = (where) => ({ state, i, here, there, rival }) => {
  const at = where === "near" ? { x: here.x + 2, y: here.y } : there;
  if (i === 0) rival(at);
  const r = state.agents[HIM];
  r.x += 30;                                         // he runs
  r.stance = 2;
  r.drawn = i % 10 < 5 ? 3 : 0;                      // draws and holsters
  if (i > 50) r.state = 2;                           // and goes down
};
const shot = (who, target) => ({ at: 20, make: ({ here, there }) => {
  const from = who === "near" ? { x: here.x + 2, y: here.y } : there;
  return { type: "shotFired", agentId: HIM, slot: 2, fromX: from.x * 256 + 128, fromY: from.y * 256 + 128, cellX: from.x + 1, cellY: from.y, hit: 1, targetAgentId: target };
} });

test("a rival out of sight changes nothing at all in what is heard", async () => {
  const alone = await listen(null);
  assert.ok(alone.log.length > 500 && alone.stats.played > 5, "the city was silent: nothing is proved");
  const alarmed = (args) => {
    busy("far")(args);
    const { state, i, there } = args;
    if (i > 0) return;
    // Trouble round him: a crowd in flight, an alarmed site, a tent of his with a beacon lit.
    state.civilians = Array.from({ length: 6 }, (_, k) => ({ id: k, x: there.x + k, y: there.y, facing: 0, fleeTicks: 50 }));
    const far = state.sites.filter((s) => Math.abs(s.cellX - args.here.x) + Math.abs(s.cellY - args.here.y) > 22);
    state.alarms = far.map((s) => ({ siteId: s.id, stage: 3, ticks: 0 }));
  };
  const hidden = await listen(alarmed, { events: [shot("far", 2), shot("far", -1)] });
  assert.deepEqual(hidden.log, alone.log, "somebody hidden could be heard");
});

test("the same rival in sight is heard: his steps, his weapon, his shot, his fall", async () => {
  const alone = await listen(null), seen = await listen(busy("near"), { events: [shot("near", -1)] });
  assert.ok(seen.stats.played > alone.stats.played + 5, `${seen.stats.played} against ${alone.stats.played}`);
  assert.deepEqual(seen.seen.map((c) => c.sound), ["shot.sidearm", "hit"]);
});

test("whose Firm he is, a person's or an AI's, cannot be heard (D68)", async () => {
  const people = await listen(busy("near"), { events: [shot("near", -1)] });
  const machine = await listen(busy("near"), { events: [shot("near", -1)], change: (state) => {
    const firm = state.firms[1];
    firm.isAi = 1; firm.aiProfile = 2; firm.reputation = 55; firm.nameId = 9; firm.tierUnlocked = 4;
  } });
  assert.deepEqual(machine.log, people.log);
});

test("every cue belongs to somebody in the view", () => {
  const view = { tick: 10, worldSeed: 1, agents: [{ id: 0, state: 1, drawn: 0, detection: 0, insideAreaId: -1, stance: 1 }], rivals: [{ id: 5, state: 1, drawn: 0 }], patrols: [], civilians: [], areas: [] };
  const at = { fromX: 0, fromY: 0, cellX: 3, cellY: 3 }, cue = (e) => cuesFor(null, view, [{ type: "shotFired", slot: 2, hit: 1, ...at, ...e }], 0);
  assert.deepEqual(cue({ agentId: 9, targetAgentId: 8 }), [], "two strangers");
  assert.deepEqual(cue({ agentId: 9, targetAgentId: -1 }), [], "a stranger at a patrol");
  assert.deepEqual(cue({ agentId: 9, targetAgentId: 0 }), [{ sound: "hit", who: "agent:0" }], "from out of sight: only that I am hit");
  assert.deepEqual(cue({ agentId: 5, targetAgentId: 9 }).map((c) => c.who), ["rival:5"], "a victim nobody shows makes no sound");
  assert.deepEqual(cue({ agentId: 0, targetAgentId: 5 }).map((c) => c.who), ["agent:0", "rival:5"]);
});

test("an event about others is silent, whatever its type and whoever sent it", () => {
  const view = { tick: 10, worldSeed: 1, agents: [{ id: 0, state: 1, insideAreaId: -1 }] };
  for (const type of [...TOLD_EVENTS, "agentCaptured"]) {
    for (const about of [{ firmId: 4 }, { agentId: 7 }, { firmId: 4, agentId: 7, byAgentId: 6 }, { firmA: 3, firmB: 4 }]) {
      assert.deepEqual(cuesFor(null, view, [{ type, ...about }], 0), [], `${type} ${JSON.stringify(about)}`);
    }
    assert.equal(cuesFor(null, view, [{ type, firmId: 0 }], 0).length, 1, `${type} of my own is silent`);
  }
  // What the server says to the whole city, and an alarm at a site: no cue. A siren needs the site in the view.
  for (const type of ["heatChanged", "dormancyApplied", "alarmRaised", "alarmEscalated"]) assert.deepEqual(cuesFor(null, view, [{ type, siteId: 3, stage: 2 }], 0), []);
});

test("coming into sight and leaving it make no sound of their own", () => {
  const seen = { tick: 11, worldSeed: 1, agents: [], rivals: [{ id: 5, state: 2, drawn: 3 }], patrols: [{ id: 1, disabled: 1 }], areas: [{ id: 2, guards: [{ id: 0, down: 1 }] }] };
  const empty = { tick: 10, worldSeed: 1, agents: [], rivals: [], patrols: [], areas: [] };
  assert.deepEqual(cuesFor(empty, seen, [], 0), []);
  assert.deepEqual(cuesFor(seen, { ...empty, tick: 12 }, [], 0), []);
  // Nor does another city, or a long pause, count as a change.
  const up = { ...seen, tick: 10, rivals: [{ id: 5, state: 1, drawn: 0 }] };
  assert.deepEqual(cuesFor(up, seen, [], 0).map((c) => c.sound), ["fall"]);
  assert.deepEqual(cuesFor({ ...up, worldSeed: 2 }, seen, [], 0), []);
  assert.deepEqual(cuesFor({ ...up, tick: -90 }, seen, [], 0), []);
});

test("in a compound only the compound is heard, and everybody's steps but his own are one loudness", () => {
  const view = { agents: [{ id: 0, state: 1, insideAreaId: 4, stance: 0 }], rivals: [{ id: 5, state: 1 }], patrols: [{ id: 1 }], civilians: [{ id: 2 }],
    areas: [{ id: 4, guards: [{ id: 0 }, { id: 1, down: 1 }], occupants: [{ id: 7, state: 1 }] }] };
  assert.deepEqual(walkersIn(view, tokens.sound.steps).map((w) => w.key), ["aself:4", "aguard:4:0", "aocc:4:7"]);
  const out = walkersIn({ ...view, agents: [{ id: 0, state: 1, insideAreaId: -1, stance: 2 }] }, tokens.sound.steps);
  assert.deepEqual(out.map((w) => w.key), ["agent:0", "rival:5", "patrol:1", "civ:2"]);
  assert.equal(out[1].gain, out[3].gain, "a rival sounds like anybody");
});

// ── In a compound (IN-7) ───────────────────────────────────────────────────
// Four seconds in a place, as the engine lets a seat see it and the scene draws it. `who` puts guards, guests and a rival where it likes.
const HOURS = RULES.areas.guests.hours, { dayTicks } = RULES.season.dayNight;
const cityOf = new Map();
function cityWith(place) {
  for (let seed = 1000; !cityOf.has(place); seed++) {
    const s = makeWorld({ seed }), at = placesOf(s.sites, s.districts.map((d) => d.trait)), site = s.sites.find((x) => at.get(x.id) === place);
    if (site) cityOf.set(place, { seed, siteId: site.id });
  }
  return cityOf.get(place);
}
async function listenInside(place, who = () => {}, { at = null, rival = false } = {}) {
  const { seed, siteId } = cityWith(place);
  let state = makeWorld({ seed });
  const site = state.sites.find((s) => s.id === siteId), audio = fakeAudio(), page = fakePage();
  state.tick = at ?? (HOURS[place]?.from >= 1000 ? dayTicks + 500 : Math.trunc(dayTicks * 0.75)); state.patrols = []; state.civilians = [];
  placeAgent(state, { agentId: ME, firmId: 0, cellX: site.cellX, cellY: site.cellY });
  if (rival) placeAgent(state, { agentId: HIM, firmId: 1, cellX: site.cellX, cellY: site.cellY });
  for (const agentId of rival ? [ME, HIM] : [ME]) state = apply(state, { type: CMD_ENTER_AREA, agentId });
  const area = state.areas.find((a) => a.id === state.agents[ME].insideAreaId), from = state.tick;
  let clock = 0;
  const sound = createSound({ tokens, t: (k) => k, page, storage: fakeStorage(), Context: audio.Context, now: () => clock, onError: (err) => { throw err; } });
  page.fire("click"); sound.screen("world");
  const session = { tiles: state.map.cells, districtMap: { owner: state.districtOwner, traits: state.districts.map((d) => d.trait) } };
  const stage = await openScene({ tiles: state.map.cells, size: state.size, districts: session.districtMap });
  for (let i = 0; i < 40; i++) {
    state.tick = from + i;
    who({ state, area, i, me: state.agents[ME], him: state.agents[HIM] });
    const view = JSON.parse(JSON.stringify(buildView(state, 0, RULES.detection)));
    sound.heard(view, [], 0);
    for (let f = 0; f < 3; f++) {
      clock += 1000 / 30; audio.made[0].currentTime = clock / 1000;
      stage.draw(view, 1 / 30);
      sound.frame(view, stage.client, session);
    }
  }
  return { log: audio.log.map((line) => line.map((v) => (typeof v === "number" ? Math.round(v * 1e7) / 1e7 : v))), stats: sound.stats() };
}
const guest = (id, x, y, more = {}) => ({ id, x, y, facing: 1, cool: 0, toX: x, toY: y, restUntil: 1e9, runs: 0, stunnedUntil: 0, ...more });

test("in an open house nothing tells how many guests there are, where, or what they do", async () => {
  for (const place of Object.keys(HOURS)) {
    const without = await listenInside(place, ({ area }) => { area.guards = []; area.guests = []; });
    assert.ok(without.log.length > 60 && without.stats.loops.includes(`room.${place}.open`), `${place} was silent: nothing is proved`);
    const full = await listenInside(place, ({ area, i }) => { area.guards = []; area.guests = Array.from({ length: 8 }, (_, id) => guest(id, 2 + ((id * 3 + i) % 18), 3 + id, { runs: i > 20 ? 1 : 0, stunnedUntil: id === 2 ? 1e9 : 0 })); });
    assert.deepEqual(full.log, without.log, place);
  }
});

test("a guard out of earshot makes no difference to the bed, walking, hunting or down", async () => {
  for (const place of ["warehouse", "power", "bank"]) {
    const none = await listenInside(place, ({ area }) => { area.guards = []; area.guests = []; });
    const far = await listenInside(place, ({ area, i, me }) => {
      const y = me.areaRow > 7 ? 2 : 13;
      area.guests = [];
      area.guards = [0, 1, 2].map((id) => ({ ...area.guards[id], id, x: 2 + ((id * 5 + (i >> 2)) % 18), y, facing: i % 4, alertTicks: i % 20 < 10 ? 5 : 0, downedUntil: 0 }));
    });
    assert.deepEqual(far.log, none.log, place);
  }
});

test("another Firm's man in the same house: a person and an AI are one sound (D68)", async () => {
  const walks = (ai) => ({ state, area, i, me, him }) => {
    area.guards = []; area.guests = [];
    him.areaCol = me.areaCol + 1 - (i >> 3) % 2; him.areaRow = me.areaRow - 1;
    if (ai) Object.assign(state.firms[1], { isAi: 1, aiProfile: 2, reputation: 55, nameId: 9, tierUnlocked: 4 });
  };
  const person = await listenInside("office", walks(false), { rival: true }), machine = await listenInside("office", walks(true), { rival: true });
  assert.ok(person.log.length > 60);
  assert.deepEqual(machine.log, person.log);
});

test("what goes on in the street unseen is not heard through the wall", async () => {
  const still = await listenInside("archive", ({ area }) => { area.guards = []; });
  const busyStreet = await listenInside("archive", ({ state, area, i, me }) => {
    area.guards = [];
    const site = state.sites.find((s) => s.id === area.siteId);
    placeAgent(state, { agentId: HIM, firmId: 1, cellX: site.cellX, cellY: site.cellY });
    state.agents[HIM].x += i * 20;
    state.alarms = state.sites.filter((s) => s.id !== site.id).map((s) => ({ siteId: s.id, stage: 3, ticks: 0 }));
    assert.ok(me.insideAreaId >= 0);
  });
  assert.deepEqual(busyStreet.log, still.log);
});
