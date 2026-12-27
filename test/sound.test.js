// test/sound.test.js — the engine under the sounds, and the rules of the bed (CF-5, S15).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { json } from "./feel_scene.js";
import { RULES } from "./helpers.js";
import { fakeAudio, fakePage, fakeStorage } from "./sound_context.js";
import { createSoundEngine, limitCurve } from "../client/js/soundengine.js";
import { buildSound, partSeconds } from "../client/js/soundsynth.js";
import { readSoundSettings, busGains, SOUND_KEY } from "../client/js/soundsettings.js";
import { hear } from "../client/js/soundspace.js";
import { bedFor, farCues, surfaceUnder, steamBreath, districtAt } from "../client/js/soundbed.js";
import { footfalls } from "../client/js/soundcues.js";
import { TRAIT_STYLES } from "../client/js/terrain3d.js";
import { trainAt } from "../client/js/traffic.js";
import { createSound } from "../client/js/sound.js";

const cfg = json("client/assets/metadata/style_tokens.json").sound, tokens = json("client/assets/metadata/style_tokens.json");
const ear = (more = {}) => ({ x: 10, z: 10, rightX: 1, rightZ: 0, cells: 3.5, height: 0, ...more });
const near = (a, b, by = 1e-9, what = "") => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);

function engine(more = {}) {
  const audio = fakeAudio(), settings = { ...cfg.defaults, ...more };
  const e = createSoundEngine({ cfg, settings, Context: audio.Context });
  return { e, audio, settings, wake() { e.wake(); return audio.made[0]; } };
}

test("before the first click there is no audio context, and nothing waits for one", () => {
  const { e, audio, wake } = engine();
  assert.equal(e.play("click"), false);
  e.hold([{ slot: "rain", sound: "rain", gain: 1 }]);
  e.set({ ...cfg.defaults, master: 0.2 }); e.hide(true); e.hide(false);
  assert.equal(audio.made.length, 0);
  const ctx = wake();
  assert.ok(!ctx.nodes.some((n) => n.startedAt !== undefined), "it had been queued");
  assert.equal(e.play("click"), true);
});

test("switched off, not even a click makes a context; switched on, the same click does", () => {
  const audio = fakeAudio(), page = fakePage(), storage = fakeStorage({ [SOUND_KEY]: JSON.stringify({ on: false }) });
  const make = (more) => createSound({ tokens, t: (k) => k, Context: audio.Context, storage, page, now: () => 0, ...more });
  make();
  page.fire("click"); page.fire("keydown"); page.fire("pointerup");
  assert.equal(audio.made.length, 0);
  const other = fakePage();
  make({ storage: fakeStorage(), page: other });
  other.fire("pointerdown");
  assert.equal(audio.made.length, 0, "a finger going down is no gesture yet, and the browser would warn");
  other.fire("click");
  assert.equal(audio.made.length, 1);
  const script = fakePage({ active: false });
  make({ storage: fakeStorage(), page: script });
  script.fire("click");
  assert.equal(audio.made.length, 1, "a click made by a script");
});

test("a hidden tab is suspended, and comes back; one that is switched off stays so", async () => {
  const { e, wake, settings } = engine(), ctx = wake();
  await e.hide(true);
  assert.equal(ctx.state, "suspended");
  assert.equal(e.play("click"), false, "queued up for later");
  await e.hide(false);
  assert.equal(ctx.state, "running");
  await e.set({ ...settings, on: false });
  assert.equal(ctx.state, "suspended");
  await e.hide(true); await e.hide(false);
  assert.equal(ctx.state, "suspended");
});

test("there are never more voices than the cap; the least important one gives way", () => {
  const { e, wake } = engine(), ctx = wake();
  const weak = Object.entries(cfg.sounds).filter(([, r]) => !r.loop && r.priority <= 6).map(([n]) => n);
  assert.ok(weak.length > cfg.voices);
  for (const name of weak) e.play(name);
  assert.equal(e.stats().most, cfg.voices);
  const before = e.stats();
  assert.equal(e.play("shot.sidearm"), true, "a shot must be heard in any crowd");
  assert.equal(e.stats().stolen, before.stolen + 1);
  assert.equal(e.stats().most, cfg.voices);
  // Full of what matters: a step is refused and steals nothing.
  const loud = engine(); loud.wake();
  for (const [name] of Object.entries(cfg.sounds).filter(([, r]) => !r.loop && r.priority >= 6).slice(0, cfg.voices)) loud.e.play(name);
  const full = loud.e.stats();
  assert.equal(full.voices, cfg.voices);
  assert.equal(loud.e.play("step.other.road"), false);
  assert.equal(loud.e.stats().stolen, full.stolen);
  // Time passes, and all of it is taken down.
  ctx.currentTime = 60;
  e.hold([]);
  assert.equal(e.stats().voices, 0);
  assert.ok(ctx.nodes.filter((n) => n.kind === "Oscillator").every((n) => !n.live));
});

test("the same sound asked for twice in one step is heard once", () => {
  const { e, wake } = engine(), ctx = wake();
  assert.equal(e.play("hit"), true);
  assert.equal(e.play("hit"), false);
  ctx.currentTime = 0.1;
  assert.equal(e.play("hit"), true);
});

test("loops: started once, capped, turned while they run, faded and taken down", () => {
  const { e, wake } = engine(), ctx = wake();
  const crowd = Array.from({ length: 20 }, (_, i) => ({ slot: `car:${i}`, sound: "car", gain: (i + 1) / 20 }));
  e.hold([...crowd, { slot: "siren:1:3", sound: "siren.3", gain: 0.2 }]);
  assert.equal(e.stats().loops.length, cfg.loops);
  assert.ok(e.stats().loops.includes("siren:1:3"), "an alarm gives way to a car");
  assert.ok(e.stats().loops.includes("car:19") && !e.stats().loops.includes("car:0"), "the quietest are the ones left out");
  const nodes = ctx.nodes.length;
  e.hold([...crowd, { slot: "siren:1:3", sound: "siren.3", gain: 0.2 }]);
  assert.equal(ctx.nodes.length, nodes, "built again although it was running");
  e.hold([]);
  ctx.currentTime = 0.3;
  // Wanted again while it fades: the same one goes on.
  e.hold([{ slot: "car:19", sound: "car", gain: 1 }]);
  assert.equal(ctx.nodes.length, nodes);
  ctx.currentTime = 20;
  e.hold([{ slot: "car:19", sound: "car", gain: 1 }]);
  assert.deepEqual(e.stats().loops, ["car:19"]);
  assert.ok(ctx.nodes.filter((n) => n.live && n.stopsAt !== undefined).every((n) => n.stopsAt > 1e5), "the one that goes on would stop");
});

test("an envelope begins at nothing, peaks when its attack is over and ends at nothing", () => {
  const { Context } = fakeAudio(), ctx = new Context();
  ctx.currentTime = 2;
  const recipe = { parts: [{ wave: "sine", hz: [400, 200], at: 0.1, attack: 0.05, hold: 0.2, decay: 0.3, gain: 0.6 }] };
  const s = buildSound(ctx, recipe, ctx.destination, {});
  const [level] = ctx.nodes.filter((n) => n.kind === "Gain"), [wave] = ctx.nodes.filter((n) => n.kind === "Oscillator");
  const [start, peak, held, end] = level.gain.calls;
  assert.deepEqual(start, ["set", 0, 2.1]);
  assert.equal(peak[0], "line"); assert.equal(peak[1], 0.6); near(peak[2], 2.15);
  assert.equal(held[1], 0.6); near(held[2], 2.35);
  assert.equal(end[0], "curve"); assert.ok(end[1] < 0.001); near(end[2], 2.65);
  near(wave.startedAt, 2.1); assert.ok(wave.stopsAt >= 2.65 && wave.stopsAt < 2.75);
  assert.deepEqual(wave.frequency.calls.map((c) => c[1]), [400, 200]);
  assert.ok(s.ends >= wave.stopsAt - 0.001, "taken down while it sounds");
});

test("every recipe can be built, ends, and is on a bus that exists; every name asked for has one", () => {
  const { Context } = fakeAudio(), ctx = new Context();
  for (const [name, r] of Object.entries(cfg.sounds)) {
    assert.ok(["ambience", "effects", "interface"].includes(r.bus), name);
    assert.ok(r.parts.length <= 6 && r.priority >= 1 && r.priority <= 9 && r.gain > 0 && r.gain <= 1, name);
    const s = buildSound(ctx, r, ctx.destination, {});
    if (r.loop) assert.equal(s.ends, Infinity, name); else assert.ok(Math.max(...r.parts.map(partSeconds)) < 12, name);
  }
  const code = ["sound.js", "soundcues.js", "soundbed.js"].map((f) => readFileSync(new URL(`../client/js/${f}`, import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "")).join("\n");
  const families = { "step.": 0, "step.other.": 0, "bed.": 0, "siren.": 0, "sign.": 0, "far.": 0 };
  for (const name of Object.keys(cfg.sounds)) {
    const family = Object.keys(families).filter((f) => name.startsWith(f)).at(-1);
    if (family) families[family]++; else assert.ok(code.includes(`"${name}"`), `nobody plays "${name}"`);
  }
  for (const under of ["road", "stone", "soft", "plate"]) for (const who of ["step", "step.other"]) assert.ok(cfg.sounds[`${who}.${under}`]);
  for (const style of TRAIT_STYLES) {
    assert.ok(cfg.sounds[`bed.${style}`]?.loop, style);
    for (const f of cfg.bed.districts[style].far) assert.ok(cfg.sounds[f.sound], f.sound);
  }
});

test("a place on the left of the picture is heard on the left, however the camera is turned", () => {
  for (const [rightX, rightZ] of [[1, 0], [0, 1], [-1, 0], [0.7071, -0.7071]]) {
    const e = ear({ rightX, rightZ });
    assert.ok(hear(e, 10 + rightX, 10 + rightZ, 5).pan > 0.3 && hear(e, 10 - rightX, 10 - rightZ, 5).pan < -0.3);
    near(hear(e, 10 + rightZ, 10 - rightX, 5).pan, 0, 1e-9, "straight ahead");
  }
  assert.ok(Math.abs(hear(ear(), 40, 10, 50).pan) <= 0.75, "nothing sits in one ear alone");
});

test("it gets quieter with distance, is gone at its reach, and from high above", () => {
  const at = (d, more) => hear(ear(more), 10 + d, 10, 4).gain;
  assert.equal(at(0), 1);
  for (let d = 0.5; d <= 4; d += 0.5) assert.ok(at(d) < at(d - 0.5));
  assert.equal(at(4), 0); assert.equal(at(9), 0);
  assert.ok(at(1, { height: 2 }) < at(1));
  assert.equal(at(0, { height: 4 }), 0);
});

test("the limiter lets quiet sound through as it is and never gives more than full", () => {
  const c = limitCurve(), at = (x) => c[Math.round((x + 1) / 2 * (c.length - 1))];
  near(at(0.5), 0.5, 0.002); near(at(-0.5), -0.5, 0.002);
  assert.ok(Math.max(...c) < 0.97 && Math.min(...c) > -0.97);
  for (let i = 1; i < c.length; i++) assert.ok(c[i] >= c[i - 1]);
});

test("settings are remembered, and a broken or foreign value costs nothing", () => {
  const storage = fakeStorage(), page = fakePage(), audio = fakeAudio();
  assert.deepEqual(readSoundSettings(storage, cfg.defaults), cfg.defaults);
  assert.equal(cfg.defaults.music, false, "the music is off until asked for");
  for (const bad of ["{", "null", "7", '{"master":"loud","ambience":9,"on":1,"effects":-3,"quiet":null}']) {
    const s = readSoundSettings(fakeStorage({ [SOUND_KEY]: bad }), cfg.defaults);
    for (const k of ["master", "ambience", "effects", "interface"]) assert.ok(s[k] >= 0 && s[k] <= 1, `${bad} ${k}`);
    for (const k of ["on", "quiet", "music"]) assert.equal(typeof s[k], "boolean");
  }
  const none = { getItem() { throw new Error("private"); }, setItem() { throw new Error("private"); } };
  assert.deepEqual(readSoundSettings(none, cfg.defaults), cfg.defaults);
  // Through the panel, as a player does it.
  const element = (tag) => ({ tag, dataset: {}, kids: [], on: {}, setAttribute() {}, addEventListener(k, f) { this.on[k] = f; }, appendChild(c) { this.kids.push(c); c.ownerDocument = this.ownerDocument; return c; } });
  const host = element("div"); host.ownerDocument = { createElement: element };
  const sound = createSound({ tokens, t: (k) => k, panel: host, page, storage, Context: audio.Context, now: () => 0 });
  const all = [], walk = (n) => { all.push(n); n.kids.forEach(walk); }; walk(host);
  const find = (tag, name) => all.find((n) => n.tag === tag && n.dataset.sound === name);
  Object.assign(find("input", "ambience"), { value: "0.25" }).on.input();
  find("button", "quiet").on.click();
  find("button", "on").on.click();
  assert.deepEqual(readSoundSettings(storage, cfg.defaults), { ...cfg.defaults, ambience: 0.25, quiet: true, on: false });
  assert.deepEqual(sound.stats().settings, readSoundSettings(storage, cfg.defaults));
  assert.equal(audio.made.length, 0);
  find("button", "on").on.click();
  assert.equal(audio.made.length, 1, "switching it on is a click of his");
  assert.equal(sound.toggle(), false);
  assert.equal(find("button", "on").textContent, "settings.soundOff", "the button still says on");
  assert.equal(sound.toggle(), true);
});

test("a first visit has sound from the first click; a stored \"off\" stays off (D85/Q136)", () => {
  assert.equal(cfg.defaults.on, true);
  const visit = (kept) => {
    const audio = fakeAudio(), page = fakePage(), storage = fakeStorage(kept), sound = createSound({ tokens, t: (k) => k, Context: audio.Context, storage, page, now: () => 0 });
    return { audio, page, storage, sound };
  };
  const first = visit();
  assert.equal(first.sound.stats().settings.on, true);
  assert.deepEqual(first.storage.kept, {}, "his choice was written down before he made one");
  first.page.fire("click");
  assert.equal(first.audio.made.length, 1);
  // M turns it off, for good.
  first.sound.toggle();
  const again = visit(first.storage.kept);
  assert.equal(again.sound.stats().settings.on, false);
  again.page.fire("click"); again.page.fire("keydown");
  assert.equal(again.audio.made.length, 0, "it came back by itself");
});

test("the city fades in: when it begins, and when sound comes back; what he does himself is heard at once", async () => {
  const { e, wake, settings } = engine(), ctx = wake();
  const isCity = (n) => n.kind === "Gain" && n.gain.calls.some(([call]) => call === "line") && n.gain.calls.some(([call, v]) => call === "set" && v === 0);
  const fades = () => ctx.nodes.filter(isCity).flatMap((n) => n.gain.calls.filter(([call]) => call === "line"));
  const click = () => { e.play("click"); return ctx.nodes.filter((n) => n.kind === "StereoPanner").at(-1).into[0]; };
  assert.equal(fades().length, 0, "nothing sounds yet that could fade");
  const menu = click();
  ctx.currentTime = 5;
  e.hold([{ slot: "bed", sound: "rain", gain: 1 }]);
  const [city] = ctx.nodes.filter((n) => n.gain?.calls.some(([call, v, t]) => call === "line" && v === 1 && t >= 5.8 && t <= 7));
  assert.ok(city, "the city is there at once");
  assert.deepEqual(city.gain.calls.filter(([call]) => call === "set").at(-1), ["set", 0, 5]);
  const reaches = (from, to) => from === to || from.into?.some((n) => reaches(n, to));
  const beds = ctx.nodes.filter((n) => n.kind === "StereoPanner").at(-1);
  assert.ok(reaches(beds, city), "the fade is not on the way of the city");
  assert.ok(!reaches(menu, city), "the click of a button fades in too");
  // Going on is no beginning.
  const count = () => city.gain.calls.length, before = count();
  e.hold([{ slot: "bed", sound: "rain", gain: 1 }, { slot: "wind", sound: "wind", gain: 1 }]);
  assert.equal(count(), before);
  ctx.currentTime = 20;
  await e.set({ ...settings, on: false });
  await e.set({ ...settings, on: true });
  assert.deepEqual(city.gain.calls.slice(-2), [["set", 0, 20], ["line", 1, 20 + cfg.fadeIn]]);
});

test("quiet lowers the city and nothing that tells him something; off is silence", () => {
  const loud = busGains(cfg.defaults, cfg), quiet = busGains({ ...cfg.defaults, quiet: true }, cfg);
  assert.ok(quiet.ambience < loud.ambience * 0.5 && quiet.ambience > 0);
  assert.deepEqual([quiet.master, quiet.effects, quiet.interface], [loud.master, loud.effects, loud.interface]);
  assert.equal(busGains({ ...cfg.defaults, on: false }, cfg).master, 0);
  for (const [name, r] of Object.entries(cfg.sounds)) {
    if (/^(siren|evac|step|shot|draw|hit|fall|ship)/.test(name)) assert.notEqual(r.bus, "ambience", `${name} would go quiet with the city`);
  }
});

test("his steps are as loud, in order, as the guards hear them", () => {
  const radii = ["sneak", "move", "hurry"].map((k) => RULES.agents.stances[k]).map((s) => s.noiseRadius), { stance } = cfg.steps;
  assert.equal(stance.length, radii.length);
  radii.forEach((r, i) => { if (i) assert.equal(Math.sign(stance[i] - stance[i - 1]), Math.sign(r - radii[i - 1])); });
  assert.ok(stance[0] <= stance[2] / 8, "sneaking is almost silent");
});

test("a foot falls half way between two steps, where the legs are furthest apart", () => {
  assert.deepEqual([0, 0.49, 0.51, 1.49, 1.51].map(footfalls), [0, 0, 1, 1, 2]);
});

test("what he walks on: the road, its pavement, open ground", () => {
  // A road from west to east through row 1; open ground above, a building below.
  const tiles = [0, 0, 0, 1, 1, 1, 4, 4, 4], at = (x, z) => surfaceUnder(tiles, 3, x, z);
  assert.equal(at(1.5, 1.5), "road"); assert.equal(at(1.5, 1.9), "stone"); assert.equal(at(1.5, 1.1), "stone");
  assert.equal(at(1.95, 1.5), "road", "the road goes on to the east"); assert.equal(at(1.5, 0.5), "soft"); assert.equal(at(-3, 90), "soft");
});

// ── The bed ────────────────────────────────────────────────────────────────
const size = 24, districts = { owner: Array(size * size).fill(0), traits: [2] };
const street = (more = {}) => ({ view: { agents: [{ id: 0, state: 1, insideAreaId: -1 }], civilians: [], sites: [], ...more.view }, ear: ear(), dark: 1,
  weather: { rain: 0, wet: 0 }, rainShown: true, tick: 0, size, districts, city: null, ...more, ...(more.view ? { view: { agents: [{ id: 0, state: 1, insideAreaId: -1 }], civilians: [], sites: [], ...more.view } } : {}) });
const bed = (more, held) => new Map(bedFor(street(more), cfg.bed, held).map((l) => [l.slot, l]));

test("each district has a bed of its own, and day and night differ", () => {
  TRAIT_STYLES.forEach((style, trait) => {
    const there = { districts: { ...districts, traits: [trait] } };
    assert.equal(districtAt(there.districts, size, 10, 10), style);
    const night = bed(there), day = bed({ ...there, dark: 0 });
    assert.deepEqual([...night.keys()].filter((k) => k.startsWith("bed.")), [`bed.${style}`]);
    assert.notEqual(night.get(`bed.${style}`).gain, day.get(`bed.${style}`).gain);
  });
  assert.ok(cfg.bed.districts.government.night < 0.5, "the government quarter is almost silent");
});

test("rain is heard when it is raining and shown", () => {
  const rain = { weather: { rain: 0.6, wet: 1 } };
  assert.equal(bed(rain).get("rain").gain, 0.6);
  assert.ok(!bed({ ...rain, rainShown: false }).has("rain"));
  assert.ok(!bed({ weather: { rain: 0, wet: 1 } }).has("rain"));
});

test("a car is heard where the picture has it: louder near, higher coming than going, and it keeps its voice", () => {
  const car = (id, x, heading = Math.PI / 2) => ({ id, sway: 0.5, now: { x, z: 10, heading, speed: 1 } }), held = new Map();
  const run = (...cars) => bed({ city: { traffic: { cars } } }, held);
  const coming = run(car(7, 9)).get("car:0"), going = run(car(7, 11)).get("car:0");
  assert.ok(coming.pan < 0 && going.pan > 0); assert.ok(coming.rate > going.rate); near(coming.gain, going.gain);
  // Others arrive, nearer than he is; he is still the first voice.
  const many = run(car(1, 10), car(2, 10.2), car(7, 11));
  near(many.get("car:0").pan, going.pan);
  assert.ok([...run(...Array.from({ length: 9 }, (_, i) => car(i, 10 + i / 10))).keys()].filter((k) => k.startsWith("car")).length <= cfg.bed.cars);
  assert.equal([...run(car(7, 20)).keys()].filter((k) => k.startsWith("car")).length, 0);
});

test("the train is heard seconds before it is there", () => {
  const lane = { x: 0, y: 10, dx: 1, dy: 0, len: 24 }, city = { traffic: { cars: [], lanes: [lane] } };
  const e = ear({ x: 12, z: 10.5 }), heard = [], there = [];
  for (let tick = 0; tick < 600; tick++) {
    if (bed({ city, tick, ear: e }).has("train")) heard.push(tick);
    if (trainAt(tick, lane, 0).some((t) => Math.abs(t.x - 12) < 1.75)) there.push(tick);
  }
  assert.ok(there[0] - heard[0] >= 35, `${heard[0]} ${there[0]}`);
  assert.ok(heard.length < 300, "it never leaves");
});

test("two signs at most, the nearest; steam while the vent breathes; a crowd by its number", () => {
  const signs = [0.1, 0.2, 0.3, 3].map((d) => ({ x: 10 + d, y: 0.4, z: 10 })), plan = { signs: [{ x: 10, y: 1.6, z: 10 }, ...signs], vents: [{ x: 10.4, z: 10, phase: 0 }] };
  const now = (tick) => bed({ tick, city: { plan } });
  assert.deepEqual([...now(0).keys()].filter((k) => k.startsWith("sign")), ["sign.0", "sign.1"]);
  assert.ok(now(0).get("sign.0").gain < 0.9, "the one on the roof was taken");
  assert.ok(now(15).has("steam") && !now(50).has("steam"));
  assert.ok(steamBreath(1.5, 0) > 0.9 && steamBreath(5, 0) === 0);
  const crowd = (n) => bed({ view: { civilians: Array.from({ length: n }, (_, id) => ({ id, x: 10, y: 10 })) } }).get("murmur")?.gain ?? 0;
  assert.equal(crowd(0), 0); assert.ok(crowd(2) > crowd(1)); assert.equal(crowd(12), 1);
});

test("a siren belongs to a site the view says is alarmed; indoors only the compound sounds", () => {
  const site = (alarmStage) => ({ view: { sites: [{ id: 4, cellX: 11, cellY: 10, alarmStage }] } });
  assert.ok(!bed(site(0)).has("siren:4:0"));
  assert.equal(bed(site(2)).get("siren:4:2").sound, "siren.2");
  const inside = { view: { agents: [{ id: 0, state: 1, insideAreaId: 3 }], areas: [{ id: 3, alarmStage: 1 }], sites: site(3).view.sites, civilians: [{ id: 1, x: 10, y: 10 }] }, weather: { rain: 1, wet: 1 } };
  assert.deepEqual([...bed(inside).keys()], ["indoors", "siren:in:1"]);
});

test("the far noises come from the world's clock: the same for everybody, and none is an alarm", () => {
  const all = (from, to, step, more) => { const out = []; for (let t = from; t < to; t += step) out.push(...farCues({ from: t, to: t + step, seed: 7, dark: 1, style: "industrial", ...more }, cfg.bed)); return out; };
  const once = all(0, 6000, 1);
  assert.ok(once.length > 15 && once.length < 90, `${once.length} in ten minutes`);
  assert.deepEqual(all(0, 6000, 4), once, "a slower page heard another city");
  assert.deepEqual(all(0, 6000, 1, { style: "government" }), []);
  assert.deepEqual(all(0, 6000, 1, { style: null }), []);
  assert.ok(all(0, 600, 1, { style: null, music: true }).every((c) => c.sound.startsWith("pad")));
  for (const { far } of Object.values(cfg.bed.districts)) for (const f of far) assert.match(f.sound, /^far\./, "a warning sound as decoration teaches him to ignore it");
});

test("when it breaks it says so once and the game goes on", () => {
  const page = fakePage(), said = [];
  class Broken { constructor() { throw new Error("no device"); } }
  const sound = createSound({ tokens, t: (k) => k, page, storage: fakeStorage(), Context: Broken, now: () => 0, onError: (e) => said.push(e.message) });
  page.fire("click"); page.fire("click");
  sound.screen("world"); sound.heard({}, [], 0); sound.fired(2);
  assert.deepEqual(said, ["no device"]);
  const without = createSound({ tokens, t: (k) => k, page: fakePage(), storage: fakeStorage(), Context: undefined, now: () => 0, onError: (e) => said.push(e.message) });
  without.screen("world"); without.fired(2);
  assert.equal(said.length, 1);
});

// ── Put together ───────────────────────────────────────────────────────────
function onStage(view) {
  const audio = fakeAudio(), page = fakePage(), gaits = new Map(), clock = { ms: 0 };
  const sound = createSound({ tokens, t: (k) => k, page, storage: fakeStorage(), Context: audio.Context, now: () => clock.ms, onError: (e) => { throw e; } });
  const renderer = { walker: (k) => gaits.get(k) ?? null, rainShown: () => true,
    inspect: () => ({ looksAt: { x: 10.5, z: 10.5 }, camera: { matrixWorld: { elements: [1, 0, 0] } }, shownCells: 3.5, city: null, weather: { rain: 0, wet: 0 } }) };
  const session = { tiles: Array(size * size).fill(1), districtMap: districts };
  page.fire("click"); sound.screen("world");
  return { audio, sound, gaits, clock, step(ms = 50) { clock.ms += ms; audio.made[0].currentTime = clock.ms / 1000; sound.frame(view, renderer, session); } };
}
const walker = (stance = 1) => ({ tick: 5, size, worldSeed: 1, night: true, agents: [{ id: 0, state: 1, stance, drawn: 3, detection: 0, insideAreaId: -1 }], rivals: [], patrols: [], civilians: [], sites: [], areas: [] });

test("one step is heard for each step drawn, and none from somebody who stands", () => {
  const s = onStage(walker()), gait = { x: 10.5, z: 10.5, phase: 0, going: 1 };
  s.gaits.set("agent:0", gait);
  s.step();
  const before = s.sound.stats().played;
  // Eight steps at 3.6 a second, at twenty pictures a second.
  while (gait.phase < 8) { gait.phase += 0.18; s.step(); }
  assert.equal(s.sound.stats().played - before, 8);
  for (let i = 0; i < 100; i++) s.step();
  assert.equal(s.sound.stats().played - before, 8, "he marches on the spot");
  gait.going = 0.1; gait.phase += 1; s.step();
  assert.equal(s.sound.stats().played - before, 8, "a last twitch of the legs is no step");
});

test("his own shot is heard at the tap and not again with the answer; the next one is", () => {
  const view = walker(), s = onStage(view), shot = { type: "shotFired", agentId: 0, slot: 2, hit: 0, targetAgentId: -1, cellX: 11, cellY: 10, fromX: 0, fromY: 0 };
  s.gaits.set("agent:0", { x: 10.5, z: 10.5, phase: 0, going: 0 });
  s.step();
  const played = () => s.sound.stats().played, before = played();
  s.sound.fired(2); s.step();
  s.sound.heard(view, [shot], 0);
  assert.equal(played() - before, 2, "the report once, and where it landed");
  s.step(); s.sound.heard(view, [shot], 0);
  assert.equal(played() - before, 4);
});

test("leaving the street takes the city away", () => {
  const s = onStage(walker());
  s.step(200);
  assert.ok(s.sound.stats().loops.length >= 2);
  s.sound.screen("debrief");
  s.clock.ms += 60000; s.audio.made[0].currentTime = s.clock.ms / 1000;
  s.sound.fired(2);
  assert.deepEqual(s.sound.stats().loops, []);
});

test("the page tells the sound everything it needs to know", () => {
  const main = readFileSync(new URL("../client/js/main.js", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "");
  for (const call of ["createSound(", "sound.screen(", "sound.heard(", "sound.frame(", "sound.fired("]) assert.ok(main.includes(call), call);
});
