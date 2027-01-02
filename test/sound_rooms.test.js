// test/sound_rooms.test.js — what a compound sounds like (IN-7, S15): a hum for each of the places, small noises from what stands there,
// and of the city what comes through a wall. The list of places is that of interior.js, the hours are the engine's.

import { test } from "node:test";
import assert from "node:assert/strict";
import { json } from "./feel_scene.js";
import { RULES } from "./helpers.js";
import { fakeAudio, fakePage, fakeStorage } from "./sound_context.js";
import { areaShot, interiorStage, KIT_NAMES, TRAITS } from "../debugging/interior_lib.mjs";
import { KITS, interiorPlan } from "../client/js/interior.js";
import { bedFor, farCues, openOf, roomCues, roomOf } from "../client/js/soundbed.js";
import { buildMixer, createSoundEngine } from "../client/js/soundengine.js";
import { buildSound } from "../client/js/soundsynth.js";
import { createSound } from "../client/js/sound.js";

const tokens = json("client/assets/metadata/style_tokens.json"), cfg = tokens.sound, { places } = cfg.bed.rooms;
const HOURS = Object.keys(RULES.areas.guests.hours), ORIGIN = { x: -60, z: -60 }, { state } = interiorStage(), SIZE = 64;
const districts = { owner: new Array(SIZE * SIZE).fill(2), traits: TRAITS };
const shot = (kit, more = {}) => ({ worldSeed: 4711, size: SIZE, ...areaShot(state, { kit, at: [3, 12], id: 1, ...more }) });
const earAt = (x = -48, z = -52) => ({ x, z, rightX: 1, rightZ: 0, cells: 3.5, height: 0 });
const bed = (view, more = {}) => bedFor({ view, ear: earAt(), dark: 1, weather: { rain: 0, wet: 0 }, rainShown: true, tick: view.tick, size: SIZE, districts, city: null,
  room: roomOf(view.areas[0], view, districts, ORIGIN), ...more }, cfg.bed);
const slots = (view, more) => bed(view, more).map((l) => l.slot);
const small = (kit, { open = false, from = 0, to = 36000, step = 1, seed = 7, ear = earAt() } = {}) => {
  const view = shot(kit), room = roomOf(view.areas[0], view, districts, ORIGIN), out = [];
  for (let t = from; t < to; t += step) out.push(...roomCues({ from: t, to: t + step, seed, room, open, ear }, cfg.bed).map((c) => ({ ...c, tick: t })));
  return out;
};

test("each place has one hum of its own, and no two places sound the same", () => {
  assert.deepEqual(Object.keys(places).sort(), [...KIT_NAMES].sort());
  const hums = KIT_NAMES.map((kit) => slots(shot(kit)).filter((s) => s.startsWith("room.")));
  hums.forEach((h, i) => assert.deepEqual(h, [`room.${KIT_NAMES[i]}`]));
  const used = Object.entries(cfg.sounds).filter(([n]) => n.startsWith("room."));
  assert.equal(new Set(used.map(([, r]) => JSON.stringify(r.parts))).size, used.length, "two hums are one and the same");
  assert.equal(new Set(KIT_NAMES.map((k) => JSON.stringify(places[k].small.map((s) => [s.sound, s.when]).sort()))).size, KIT_NAMES.length, "two places make the same noises");
  for (const [name, r] of used) {
    assert.ok(r.loop && r.indoors && r.bus === "ambience" && r.long >= 8, name);
    assert.ok(KIT_NAMES.some((k) => name === `room.${k}` || (HOURS.includes(k) && name === `room.${k}.open`)), `nobody hears ${name}`);
  }
});

test("open and shut differ in the six places with hours and in no other", () => {
  for (const kit of KIT_NAMES) {
    const heard = [1, 0].map((open) => { const view = shot(kit, { open }); return [bed(view), small(kit, { open: openOf(view.areas[0], view) })]; });
    if (HOURS.includes(kit)) { assert.notDeepEqual(heard[0][0], heard[1][0], kit); assert.notDeepEqual(heard[0][1], heard[1][1], kit); assert.ok(cfg.sounds[`room.${kit}.open`], kit); }
    else assert.deepEqual(heard[0], heard[1], kit);
  }
});

test("a hum has no beat: nothing in it swings faster than once in three seconds, but for the music of an open club", () => {
  for (const [name, r] of Object.entries(cfg.sounds)) {
    if (!name.startsWith("room.") || name === "room.club.open") continue;
    for (const p of r.parts) {
      for (const w of p.wobbles ?? []) assert.ok(w.hz <= 0.34, `${name} ${w.hz}`);
      if (p.noise && p !== r.parts.find((q) => q.noise)) assert.notEqual(p.rate ?? 1, 1, `${name}: two noises begin again together`);
    }
  }
});

test("the long loop runs on where it begins again", () => {
  const { Context } = fakeAudio(), ctx = new Context(), made = [];
  const create = ctx.createBuffer.bind(ctx);
  ctx.createBuffer = (...a) => { const b = create(...a); made.push(b); return b; };
  buildSound(ctx, cfg.sounds["room.shop"], ctx.destination, {});
  assert.ok(made.length > 0);
  for (const b of made) {
    assert.equal(b.length, cfg.sounds["room.shop"].long * ctx.sampleRate);
    const data = b.getChannelData(0), jumps = Array.from({ length: b.length }, (_, i) => Math.abs(data[i] - data[(i + 1) % b.length])), usual = Math.sqrt(jumps.reduce((s, v) => s + v * v, 0) / b.length);
    assert.ok(jumps.at(-1) < 4 * usual, `${jumps.at(-1)} against ${usual}`);
  }
});

test("a small noise comes from a thing that stands there, and every place has some of them", () => {
  for (const kit of KIT_NAMES) {
    const text = JSON.stringify(KITS[kit]), view = shot(kit), room = roomOf(view.areas[0], view, districts, ORIGIN);
    for (const s of places[kit].small) {
      assert.ok(cfg.sounds[s.sound] && !cfg.sounds[s.sound].loop && s.sound.startsWith("in."), s.sound);
      for (const kind of s.at) assert.ok(text.includes(`"${kind}"`), `${kit} has no ${kind}`);
    }
    for (const open of [true, false]) assert.ok(small(kit, { open }).length > 30, `${kit} is a hum and nothing else`);
    // Where one is heard, one of its things is: nearest at the thing itself.
    const [first] = places[kit].small.filter((s) => s.at.some((k) => room.things.has(k)));
    const stand = first.at.flatMap((k) => room.things.get(k) ?? []);
    for (const p of stand) assert.ok(p.x > ORIGIN.x && p.x < ORIGIN.x + view.areas[0].width && p.z > ORIGIN.z && p.z < ORIGIN.z + view.areas[0].height, `${kit}: outside the house`);
    // Nothing of its kind there: nothing heard.
    const bare = { ...room, things: new Map() };
    assert.deepEqual(roomCues({ from: 0, to: 5000, seed: 7, room: bare, open: true, ear: earAt() }, cfg.bed), []);
  }
  const named = new Set(Object.values(places).flatMap((p) => p.small.map((s) => s.sound)));
  for (const name of Object.keys(cfg.sounds).filter((n) => n.startsWith("in."))) assert.ok(named.has(name), `nobody plays ${name}`);
});

test("a noise on the left of the picture is heard on the left, and far off more softly", () => {
  const [near, far] = [earAt(-48, -52), earAt(-30, -52)].map((ear) => small("warehouse", { ear }));
  assert.ok(near.some((c) => c.pan < -0.2) && near.some((c) => c.pan > 0.2));
  assert.ok(far.every((c) => c.pan <= 0), "all of it is to the left of somebody who stands on the right of the house");
  assert.ok(Math.max(...far.map((c) => c.gain)) < Math.max(...near.map((c) => c.gain)));
});

test("small noises come at uneven times, never one on the other, and not too many; whoever draws slowly hears the same", () => {
  for (const kit of KIT_NAMES) for (const open of HOURS.includes(kit) ? [true, false] : [false]) {
    const all = small(kit, { open });
    assert.ok(all.length / 60 <= 15, `${kit}: ${all.length} in an hour`);
    for (const s of places[kit].small) {
      const at = all.filter((c) => c.sound === s.sound).map((c) => c.tick), gaps = at.slice(1).map((t, i) => t - at[i]);
      if (gaps.length < 30) continue;
      const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length, spread = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length) / mean;
      assert.ok(spread > 0.25 && spread < 0.6, `${kit} ${s.sound}: ${spread}`);
      assert.ok(Math.min(...gaps) >= s.every * (1 - cfg.bed.rooms.uneven) - 1 && Math.max(...gaps) < 2 * s.every, `${kit} ${s.sound}`);
    }
    const names = (list) => places[kit].small.map(({ sound }) => list.filter((c) => c.sound === sound).map((c) => [c.gain, c.pan, c.rate]));
    assert.deepEqual(names(small(kit, { open, step: 4, to: 6000 })), names(small(kit, { open, to: 6000 })), kit);
    assert.notDeepEqual(small(kit, { open, seed: 8 }), all, "every city has the same dice");
  }
});

test("indoors the city is there through the wall: district, rain, a train; a car, a sign, a passer-by are not", () => {
  const view = shot("club", { open: 1 }), lanes = [{ x: 0, y: 5, dx: 1, dy: 0, len: SIZE }];
  const city = { traffic: { cars: [{ id: 1, sway: 0.5, now: { x: 5.5, z: 5.5, heading: 0, speed: 1 } }], lanes }, plan: { signs: [{ x: 5, y: 0.4, z: 5 }], vents: [{ x: 5, z: 5, phase: 0 }] } };
  view.civilians = [{ id: 1, x: 5, y: 5 }];
  const met = new Set();
  for (let tick = 0; tick < 1200; tick += 10) for (const slot of slots(view, { city, tick, weather: { rain: 0.7, wet: 1 } })) met.add(slot);
  assert.deepEqual([...met].sort(), ["bed.commercial", "rain", "room.club.open", "train"]);
  assert.ok(!slots(view, { weather: { rain: 0.7, wet: 1 }, rainShown: false }).includes("rain"));
  for (const name of ["bed.commercial", "rain", "train", "far.horn", "wind"]) assert.ok(!cfg.sounds[name].indoors, `${name} passes a wall as if there were none`);
});

test("the compound's own alarm is as loud as ever, a siren and a beacon outside stay to be heard and are no more than half", () => {
  const view = shot("office"), site = view.sites[0];
  view.areas[0].alarmStage = 1;
  view.sites = [{ ...site, alarmStage: 3 }, { ...site, id: 900, cellX: site.cellX + 1, alarmStage: 2 }];
  view.hq = { cellX: site.cellX, cellY: site.cellY + 1, evacActive: 1, evacPaused: 0 };
  const heard = new Map(bed(view).map((l) => [l.slot, l]));
  assert.equal(heard.get("siren:in:1").gain, cfg.bed.sirenIndoors);
  assert.ok(!heard.has(`siren:${site.id}:3`), "one house, two sirens");
  for (const slot of ["siren:900:2", "evac.beacon"]) assert.ok(heard.get(slot).gain > 0.05 && heard.get(slot).gain <= 0.5, slot);
  view.areas[0].alarmStage = 0;
  assert.ok(slots(view).includes(`siren:${site.id}:3`));
});

test("a warning goes round the walls, the city through them, the house past them", () => {
  const { Context } = fakeAudio(), ctx = new Context(), mixer = buildMixer(ctx, cfg, cfg.defaults);
  for (const [name, r] of Object.entries(cfg.sounds)) {
    const into = mixer.inlet(r);
    if (r.bus !== "ambience") assert.equal(into, mixer.buses[r.bus], name);
    else if (/^(room|in)\.|^pad/.test(name)) assert.equal(into, mixer.buses.ambience, name);
    else assert.equal(into.kind, "BiquadFilter", name);
  }
});

test("every floor there is has a step, and a carpet does not ring", () => {
  const { floors } = cfg.steps;
  for (const kit of KIT_NAMES) for (const floor of Object.values(KITS[kit].floor)) assert.ok(floors[floor], `${kit}: ${floor}`);
  for (const under of new Set(Object.values(floors))) for (const who of ["step", "step.other"]) assert.ok(cfg.sounds[`${who}.${under}`], `${who}.${under}`);
  assert.equal(floors.carpet, "soft"); assert.equal(floors.plates, "plate"); assert.notEqual(floors.concrete, "plate");
  const view = shot("restaurant"), [area] = view.areas, room = roomOf(area, view, districts, ORIGIN), plan = interiorPlan(area, KITS.restaurant), seen = new Set();
  for (let y = 1; y < area.height - 1; y++) for (let x = 1; x < area.width - 1; x++) {
    if (!plan.zones[y * area.width + x]) continue;
    const { lies, floor } = room.floorAt(ORIGIN.x + x + 0.5, ORIGIN.z + y + 0.5);
    assert.equal(floor, KITS.restaurant.floor[plan.zones[y * area.width + x]]);
    seen.add(floors[lies] ?? floors[floor]);
  }
  assert.deepEqual([...seen].sort(), ["soft", "stone", "wood"]);
});

test("what lies on a floor is felt before the floor: a rug is soft on boards, a cold aisle is a grate", () => {
  let laid = 0;
  for (const kit of KIT_NAMES) {
    const view = shot(kit), [area] = view.areas, room = roomOf(area, view, districts, ORIGIN), { opens } = interiorPlan(area, KITS[kit]), { x, y } = area.objective;
    for (const o of opens) { assert.equal(room.floorAt(ORIGIN.x + (o.x0 + o.x1) / 2, ORIGIN.z + (o.y0 + o.y1) / 2).lies, o.kind, kit); laid++; }
    assert.ok([KITS[kit].goalRug, ...opens.map((o) => o.kind)].includes(room.floorAt(ORIGIN.x + x + 0.5, ORIGIN.z + y + 0.5).lies), `${kit}: before the goal`);
  }
  assert.ok(laid > 10, `${laid} laid out`);
});

// ── Put together ───────────────────────────────────────────────────────────
function onStage() {
  const audio = fakeAudio(), page = fakePage(), clock = { ms: 0 }, gaits = new Map();
  const sound = createSound({ tokens, t: (k) => k, page, storage: fakeStorage(), Context: audio.Context, now: () => clock.ms, onError: (e) => { throw e; } });
  const session = { tiles: new Array(SIZE * SIZE).fill(1), districtMap: districts };
  page.fire("click"); sound.screen("world");
  const ctx = audio.made[0], dull = ctx.nodes.find((n) => n.kind === "BiquadFilter");
  return { audio, sound, ctx, dull, clock, gaits, run(view, seconds = 1, looksAt = { x: -48, z: -52 }) {
    const renderer = { walker: (k) => gaits.get(k) ?? null, rainShown: () => true, inspect: () => ({ looksAt, areaAt: ORIGIN, camera: { matrixWorld: { elements: [1, 0, 0] } }, shownCells: 3.5, city: null, weather: { rain: 0, wet: 0 } }) };
    for (let i = 0; i < seconds * 20; i++) { clock.ms += 50; ctx.currentTime = clock.ms / 1000; view.tick += i % 2; sound.frame(view, renderer, session); }
  } };
}
const outside = () => { const v = shot("club"); v.agents[0].insideAreaId = -1; v.areas = []; return v; };

test("going in closes the walls behind him and coming out opens them; the city plays on, and nothing starts or stops with a jump", () => {
  const s = onStage(), street = { x: 5.5, z: 5.5 }, wanted = () => [s.dull.frequency.value, s.dull.into[0].gain.value];
  const open = wanted();
  s.run(outside(), 2, street);
  const there = s.sound.stats().loops;
  assert.ok(there.includes("bed.commercial") && there.includes("wind"));
  s.run(shot("club"), 8);
  assert.deepEqual(wanted(), [cfg.walls.hz, cfg.walls.gain]);
  assert.deepEqual(s.sound.stats().loops.sort(), ["bed.commercial", "room.club"]);
  s.run(outside(), 8, street);
  assert.deepEqual(wanted(), open);
  assert.deepEqual(s.sound.stats().loops.sort(), there.sort());
  assert.ok(s.ctx.nodes.length > 10 && s.sound.stats().most <= cfg.voices);
  // The levels of what lasts are only ever led somewhere.
  const into = (n, to) => n.into.includes(to), panners = s.ctx.nodes.filter((n) => n.kind === "StereoPanner" );
  const loops = s.audio.log.filter(([, name, call]) => name === "gain" && call === "target");
  assert.ok(loops.length > 20 && panners.length > 0);
  for (const [owner, name, call, , , ease] of s.audio.log) if (call === "target" && (name === "gain" || name === "frequency")) assert.ok(ease >= 0.003, `${owner} jumps`);
  assert.ok(!into(s.dull, s.ctx.destination));
  // Another city begins without walls.
  s.run(shot("club"), 1); s.sound.screen("debrief");
  assert.deepEqual(wanted(), open);
});

test("the bed of a shop follows its hours while he is in it", () => {
  const s = onStage();
  s.run(shot("shop", { open: 0 }), 8);
  assert.ok(s.sound.stats().loops.includes("room.shop"));
  s.run(shot("shop", { open: 1 }), 8);
  assert.ok(s.sound.stats().loops.includes("room.shop.open") && !s.sound.stats().loops.includes("room.shop"));
});

test("from one house straight into another, the page hears the other", () => {
  const s = onStage();
  s.run(shot("club"), 8);
  s.run(shot("archive", { id: 2 }), 8);
  assert.ok(s.sound.stats().loops.includes("room.archive") && !s.sound.stats().loops.includes("room.club"), s.sound.stats().loops.join());
});

test("the page plays his step by the floor under him, rug first", () => {
  const s = onStage(), view = shot("restaurant"), [area] = view.areas, room = roomOf(area, view, districts, ORIGIN), met = new Set(), { floors } = cfg.steps;
  const filters = (r) => r.parts.flatMap((p) => (p.filter ? [p.filter[1]].flat() : []));
  const ways = Object.fromEntries(["soft", "stone", "wood", "plate"].map((u) => [u, filters(cfg.sounds[`step.${u}`]).join()]));
  assert.equal(new Set(Object.values(ways)).size, 4, "two steps begin alike: this test cannot tell them apart");
  s.gaits.set(`aself:${area.id}`, { phase: 0, going: 1, x: ORIGIN.x + 1.5, z: ORIGIN.z + 1.5 });
  s.run(view, 0.1);
  for (let y = 1; y < area.height - 1; y++) for (let x = 1; x < area.width - 1; x++) {
    const { lies, floor } = room.floorAt(ORIGIN.x + x + 0.5, ORIGIN.z + y + 0.5), under = floors[lies] ?? floors[floor], before = s.ctx.nodes.length;
    if (!under) continue;
    const gait = s.gaits.get(`aself:${area.id}`);
    Object.assign(gait, { x: ORIGIN.x + x + 0.5, z: ORIGIN.z + y + 0.5, phase: gait.phase + 1 });
    s.run(view, 0.5, { x: gait.x, z: gait.z });
    const heard = s.ctx.nodes.slice(before).filter((n) => n.kind === "BiquadFilter").map((n) => n.frequency.value).join();
    for (const [u, hz] of Object.entries(ways)) assert.equal(`,${heard},`.includes(`,${hz},`), u === under, `${x},${y}: ${under}, heard ${heard}`);
    met.add(under);
  }
  assert.deepEqual([...met].sort(), ["soft", "stone", "wood"]);
});

test("a house has fewer loops than a street, and never more than the page may hold", () => {
  for (const kit of KIT_NAMES) for (const open of [0, 1]) {
    const view = shot(kit, { open });
    view.areas[0].alarmStage = 2;
    view.sites = [...view.sites, ...[1, 2, 3, 4].map((i) => ({ ...view.sites[0], id: 900 + i, cellX: 5 + i, alarmStage: 3 }))];
    const n = bed(view, { weather: { rain: 1, wet: 1 }, city: { traffic: { lanes: [{ x: 0, y: 5, dx: 1, dy: 0, len: SIZE }] } } }).length;
    assert.ok(n <= 8 && n < cfg.loops, `${kit}: ${n}`);
  }
});

test("switched off, nobody asks for a hum", () => {
  const s = onStage();
  s.sound.toggle();
  s.run(shot("power"), 3);
  assert.deepEqual(s.sound.stats().loops, []);
  const engine = createSoundEngine({ cfg, settings: cfg.defaults, Context: fakeAudio().Context });
  engine.within(true);
  assert.equal(engine.play("in.drip"), false);
});

test("what is far off in the city is heard on the same clock indoors and out", () => {
  const all = farCues({ from: 0, to: 400, seed: 7, style: "port", dark: 1, music: false }, cfg.bed);
  assert.ok(all.every((c) => !cfg.sounds[c.sound].indoors));
});
