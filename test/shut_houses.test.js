// test/shut_houses.test.js — a club, a clinic and a bank that are shut look shut (IN-9, IN-9b, D108; specs/13 §11, S15): what is out, what is left, and that it is the same house.

import { test } from "node:test";
import assert from "node:assert/strict";
import { buildArea, setAreaTokens } from "../client/js/area3d.js";
import { KITS, SIDES } from "../client/js/interior.js";
import { PLAN_OF } from "../debugging/interior_lib.mjs";
import { areaEntryDoors, buildAreaGrid } from "../engine/areas.js";
import { PLACES, TRAITS, placesOf } from "../engine/places.js";
import { RULES } from "./helpers.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { areaPalette: P, look } = tokens, { width: W, height: H } = RULES.areas, SHUT = ["club", "clinic", "bank"], HOURS = Object.keys(RULES.areas.guests.hours);
// The clinic has no plan of its own: on all four.
const plansOf = (kit) => (PLAN_OF[kit] > 3 ? [PLAN_OF[kit]] : [0, 1, 2, 3]);
const areaOf = (kit, template = PLAN_OF[kit], siteId = 3) => { const g = buildAreaGrid(4711, siteId, RULES.areas, template); return { id: 0, siteId, width: W, height: H, tiles: Array.from(g.tiles), objective: g.objective, doors: areaEntryDoors(g.tiles, W, H), guards: [], terminals: [], occupants: [], cameras: [], beams: [], guests: [], alarmStage: 0, suppressed: 0 }; };
// What it draws: every mesh, every lamp on the floor, and every lit plate with its light.
const drawn = (kit, open, { palette = P, template } = {}) => {
  setAreaTokens(palette, tokens.tone.compounds);
  const group = buildArea(areaOf(kit, template), 0, 0, { look, kit, open, measure: true }), meshes = []; group.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const shader = { uniforms: {}, vertexShader: "#include <common>\n#include <begin_vertex>", fragmentShader: "#include <common>\n#include <color_fragment>\n#include <opaque_fragment>" }; meshes[0].material.onBeforeCompile(shader);
  const { data, width } = shader.uniforms.cityLamps.value.image, sign = meshes.find((m) => m.geometry.attributes.pulse).geometry.attributes, plates = [];
  for (let i = 0; i < sign.position.count; i += 4) { const at = (k) => [0, 1, 2, 3].reduce((sum, c) => sum + sign.position.array[(i + c) * 3 + k] / 4, 0); plates.push({ high: Math.max(...[0, 1, 2, 3].map((c) => sign.position.array[(i + c) * 3 + 1])) - Math.min(...[0, 1, 2, 3].map((c) => sign.position.array[(i + c) * 3 + 1])), x: at(0), y: at(1), z: at(2), rgb: Array.from(sign.color.array.slice(i * sign.color.itemSize, i * sign.color.itemSize + 3)), get light() { return Math.max(...this.rgb); }, mode: sign.pulse.array[i * 4] }); }
  return { group, meshes, plates, lamps: data, across: width, solids: group.userData.solids, plan: group.userData.plan };
};
// The map holds roots, as the shader reads it.
const lightOf = ({ lamps }) => { let s = 0; for (let i = 0; i < lamps.length; i += 4) s += lamps[i] ** 2 + lamps[i + 1] ** 2 + lamps[i + 2] ** 2; return s; };
const attributes = ({ meshes }) => meshes.map((m) => Object.fromEntries(Object.entries(m.geometry.attributes).map(([k, a]) => [k, a.array])));
const tilesOf = ({ plates }) => plates.filter((p) => Math.abs(p.y - 0.006) < 1e-4);

test("the dance floor of a shut club has no colour and stands still, and is not so dark that a coat is lost on it; open it runs", () => {
  const [open, shut] = [tilesOf(drawn("club", true)), tilesOf(drawn("club", false))];
  assert.ok(open.length > 100 && open.length === shut.length);
  assert.ok(open.every((t) => t.mode > 0) && shut.every((t) => t.mode === 0));
  const hue = ({ rgb }) => Math.max(...rgb) - Math.min(...rgb), bright = ({ rgb: [r, g, b] }) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  open.forEach((t, i) => assert.ok(hue(shut[i]) < hue(t) * 0.35 && shut[i].light < t.light, `${shut[i].rgb} of ${t.rgb}`));
  // At a third of its colours he stood 11 of 255 from it (dbg_interior_marks.mjs); in linear light that was 0.017, a coat is 0.007.
  const mean = shut.reduce((sum, t) => sum + bright(t), 0) / shut.length; assert.ok(mean > 0.045, `${mean}`);
});

test("the neon of a shut club is off, and a little light is left in every part of it", () => {
  const [open, shut] = [drawn("club", true), drawn("club", false)], walls = (h) => h.plates.filter((p) => p.y > 0.01);
  const pairs = walls(open).map((p) => [p, walls(shut).find((q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 1e-4)]).filter(([, q]) => q), out = pairs.filter(([p, q]) => q.light < p.light * 0.1).length, same = pairs.filter(([p, q]) => q.light === p.light).length;
  assert.ok(out > 60 && same > 20 && out + same === pairs.length, `${out} out, ${same} as before, of ${pairs.length}`);
  const share = lightOf(shut) / lightOf(open); assert.ok(share > 0.1 && share < 0.6, `${share}`);
  // Where one goes: no square of six cells by six in which one can stand without a lamp.
  const step = shut.across / W, lit = (x0, y0) => { for (let y = y0 * step; y < Math.min(H, y0 + 6) * step; y++) for (let x = x0 * step; x < Math.min(W, x0 + 6) * step; x++) { const i = (Math.floor(y) * shut.across + Math.floor(x)) * 4; if (shut.lamps[i] + shut.lamps[i + 1] + shut.lamps[i + 2] > 60) return true; } return false; };
  for (let y = 0; y <= H - 6; y += 3) for (let x = 0; x <= W - 6; x += 3) if (shut.plan.zones[(y + 3) * W + x + 3]) assert.ok(lit(x, y), `dark about ${x + 3}, ${y + 3}`);
});

test("in a shut clinic the light boxes are off and every second lamp is out", () => {
  const { film, soft } = P.interiors.clinic, counts = { bands: [0, 0], "over the beds": [0, 0] }; assert.ok(film && soft);
  for (const template of plansOf("clinic")) {
    const [open, shut] = [drawn("clinic", true, { template }), drawn("clinic", false, { template })];
    const near = (p) => shut.plates.find((q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 1e-4), boxes = open.plan.niches.filter((n) => n.kind === "xray"), isBox = (p) => Math.abs(p.high - 0.32) < 1e-4 && boxes.some((n) => p.x > n.x - 0.1 && p.z > n.y - 0.1 && p.x < n.x + (n.side % 2 ? 1 : n.long) + 0.1 && p.z < n.y + (n.side % 2 ? n.long : 1) + 0.1);
    const films = open.plates.filter(isBox); assert.ok(films.length >= 2, `plan ${template}: ${films.length} light boxes`);
    for (const p of films) assert.ok(near(p).light < p.light * 0.1);
    // The lamps in the ceiling, by what they throw on the floor under them.
    const { every } = KITS.clinic.ceiling, step = open.across / W, under = (h, x, y) => { const i = (Math.floor((y + 0.5) * step) * h.across + Math.floor((x + 0.5) * step)) * 4; return h.lamps[i + 1]; };
    let on = 0, off = 0; for (let y = 1; y < H; y += every) for (let x = 1; x < W; x += every) if (open.plan.zones[y * W + x] === "hall" && under(open, x, y) > 60) (under(shut, x, y) > under(open, x, y) * 0.6 ? on++ : off++);
    assert.ok(on + off > 12 && Math.abs(on - off) <= (on + off) * 0.25, `plan ${template}: ${on} on, ${off} out`);
    // Before a box it is darker on the floor too, more than by a lamp of two.
    for (const n of boxes) { const [dx, dy] = SIDES[n.side], x = n.x + dx * 0.75, y = n.y + dy * 0.75; assert.ok(under(shut, x, y) ** 2 < under(open, x, y) ** 2 * 0.6, `before the boxes at ${n.x}, ${n.y}: ${under(shut, x, y)} of ${under(open, x, y)}`); }
    for (const [what, high] of [["bands", 0.016], ["over the beds", 0.024]]) {
      const all = open.plates.filter((p) => Math.abs(p.high - high) < 1e-4 && !isBox(p)), gone = all.filter((p) => near(p).light < p.light * 0.1).length, kept = all.filter((p) => near(p).light === p.light).length;
      counts[what][0] += gone; counts[what][1] += kept; assert.equal(gone + kept, all.length, what);
    }
  }
  for (const [what, [gone, kept]] of Object.entries(counts)) assert.ok(gone + kept >= 6 && gone > (gone + kept) * 0.3 && kept > (gone + kept) * 0.3, `${what}: ${gone} out, ${kept} on`);
});

test("a shut bank has its windows boarded and their lamps out, a night light at the vault, and the lamp at the way in as before", () => {
  const [open, shut] = [drawn("bank", true), drawn("bank", false)], near = (p) => shut.plates.find((q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 1e-4), step = open.across / W;
  const light = (h, x, y) => { const i = (Math.floor(y * step) * h.across + Math.floor(x * step)) * 4; return [0, 1, 2].map((c) => h.lamps[i + c] ** 2); }, sum = (rgb) => rgb[0] + rgb[1] + rgb[2];
  const of = (kind) => open.plan.niches.filter((n) => n.kind === kind), before = (n, out = 0.1) => { const [dx, dy] = SIDES[n.side], long = n.side % 2; return [n.x + (long ? (dx > 0 ? 1 + out : -out) : n.long / 2), n.y + (long ? n.long / 2 : (dy > 0 ? 1 + out : -out))]; };
  // The windows: two to a cell, each with a lamp of its own while it is manned, and none of them left.
  const windows = of("grille"), inside = (p, n) => p.x > n.x && p.z > n.y && p.x < n.x + (n.side % 2 ? 1 : n.long) && p.z < n.y + (n.side % 2 ? n.long : 1), lampsAt = (h) => h.plates.filter((p) => Math.abs(p.high - 0.01) < 1e-4 && windows.some((n) => inside(p, n))).length;
  assert.ok(windows.length >= 1); assert.deepEqual([lampsAt(open), lampsAt(shut)], [windows.reduce((k, n) => k + 2 * n.long, 0), 0]);
  // The counters in the hall, and the ceiling over it: what is left is weaker, and not warm.
  const tellers = open.plan.blocks.filter((b) => b.kind === "teller"); assert.ok(tellers.length >= 8);
  for (const { x, z } of tellers) assert.ok(light(shut, x, z)[0] < light(open, x, z)[0] * 0.5 && light(shut, x, z)[0] < light(shut, x, z)[2], `at the counter at ${x}, ${z}: ${light(shut, x, z)} of ${light(open, x, z)}`);
  // And on no island it is dark: a coat would be lost there first. Nor anywhere else in the hall.
  for (const { x, z } of open.plan.blocks) assert.ok(sum(light(shut, x, z)) > 1500, `dark on the island at ${x}, ${z}: ${light(shut, x, z)}`);
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (open.plan.zones[y * W + x] === "hall") { let most = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) most = Math.max(most, sum(light(shut, x + 0.5 + a, y + 0.5 + b))); assert.ok(most > 1500, `dark about ${x}, ${y}: ${most}`); }
  const warmth = (h) => { let red = 0, blue = 0; for (let y = 0; y < H; y += 0.5) for (let x = 0; x < W; x += 0.5) if (h.plan.zones[Math.floor(y) * W + Math.floor(x)] === "hall") { const c = light(h, x, y); red += c[0]; blue += c[2]; } return red / blue; };
  assert.ok(warmth(open) > 2 && warmth(shut) < 1.2, `${warmth(open)} open, ${warmth(shut)} shut`);
  const { every } = KITS.bank.ceiling; let lamps = 0;
  for (let y = 1; y < H; y += every) for (let x = 1; x < W; x += every) if (open.plan.zones[y * W + x] === "hall" && !tellers.some((b) => Math.hypot(b.x - x - 0.5, b.z - y - 0.5) < 1.5)) { lamps++; const c = light(shut, x + 0.5, y + 0.5); assert.ok(c[0] < c[2] && sum(c) > 4000 && sum(c) < sum(light(open, x + 0.5, y + 0.5)), `under the lamp at ${x}, ${y}: ${c} of ${light(open, x + 0.5, y + 0.5)}`); }
  assert.ok(lamps >= 6, `${lamps} lamps`);
  const [vault] = of("vault"), at = before(vault); assert.ok(sum(light(shut, ...at)) > 2000 && sum(light(shut, ...at)) < sum(light(open, ...at)), `${light(shut, ...at)} of ${light(open, ...at)}`);
  // The lamps in the posts of every door are out.
  const posts = open.plates.filter((p) => Math.abs(p.high - 0.1) < 1e-4 && Math.abs(p.y - 0.37) < 1e-4); assert.ok(posts.length >= 8 && posts.every((p) => near(p).light < p.light * 0.1));
  // Four sides of the lamp at the way in.
  const { high } = tokens.tone.compounds.warm, way = open.plates.filter((p) => Math.abs(p.y - (high - 0.055)) < 1e-4); assert.ok(way.length >= 4);
  for (const p of way) assert.equal(near(p).light, p.light);
});

test("in a shut bank nothing is heard but the lock of a box of steel, which needs no lamp", () => {
  const { places } = tokens.sound.bed.rooms;
  assert.deepEqual(places.bank.small.filter((s) => s.when !== "open").map((s) => [s.sound, s.at]), [["in.tumbler", ["vault", "deposit"]]]);
});

test("with a lamp goes its glow in the air, and the light that is set into a table", () => {
  const glowOf = ({ meshes }) => meshes.flatMap((m) => Array.from(m.geometry.attributes.glowShine?.array ?? [])).reduce((a, b) => a + b, 0), lights = ({ meshes }) => { const { position: p, color: c } = meshes[2].geometry.attributes, out = []; for (let i = 0; i < p.count; i++) out.push(c.array[i * 4] + c.array[i * 4 + 1] + c.array[i * 4 + 2]); return out; };
  const [open, shut] = [drawn("club", true), drawn("club", false)], [a, b] = [lights(open), lights(shut)];
  assert.ok(glowOf(open) > 0 && glowOf(shut) < glowOf(open) * 0.6, `${glowOf(shut)} of ${glowOf(open)}`);
  const own = { ...P.interiors.common, ...P.interiors.club }, bright = (name) => [1, 3, 5].reduce((s, i) => s + parseInt(own[name].slice(i, i + 2), 16), 0), count = (list) => list.filter((v) => v === bright("accentA") || v === bright("accentB")).length;
  assert.ok(count(a) >= 16 && count(b) < count(a) / 4, `${count(b)} of ${count(a)}`);
});

test("shut it is the same house: nothing moves, nothing more is drawn, and no lamp is taken away", () => {
  for (const kit of SHUT) for (const template of plansOf(kit)) {
    // The boards in the windows of a bank hang over the counter.
    const [open, shut] = [drawn(kit, true, { template }), drawn(kit, false, { template })], inside = (h) => h.solids.filter((s) => s[6] !== "door" && !(kit === "bank" && s[1] > 0.12));
    assert.deepEqual(inside(shut), inside(open), `${kit}: what he can walk into`);
    assert.equal(shut.meshes.length, open.meshes.length);
    shut.meshes.forEach((m, i) => assert.ok(m.geometry.attributes.position.count <= open.meshes[i].geometry.attributes.position.count && m.type === open.meshes[i].type));
  }
});

test("what is out comes from the tokens alone: without them each of the six is as it was, and open, or one of the other three, it is so with them", () => {
  const before = { ...P, shut: {} };
  for (const kit of HOURS) {
    assert.deepEqual(attributes(drawn(kit, true)), attributes(drawn(kit, true, { palette: before })), `${kit}, open`);
    const [now, then] = [drawn(kit, false), drawn(kit, false, { palette: before })];
    if (SHUT.includes(kit)) assert.ok(lightOf(now) < lightOf(then) * 0.9, kit);
    else { assert.deepEqual(attributes(now), attributes(then), kit); assert.deepEqual(now.lamps, then.lamps, kit); }
  }
  const half = tilesOf(drawn("club", false, { palette: { ...P, shut: { club: { share: { "*": 0.5 } } } } })); tilesOf(drawn("club", true)).forEach((t, i) => assert.ok(Math.abs(half[i].light / t.light - 0.5) < 0.01));
  assert.deepEqual(Object.keys(P.shut).filter((k) => k !== "note").sort(), [...SHUT].sort());
  for (const kit of SHUT) for (const name of Object.keys({ ...P.shut[kit].share, ...P.shut[kit].second })) { const own = { ...P.interiors.common, ...P.interiors[kit] }; assert.ok(name === "*" || own[name] || own.lights[name], `${kit}: no light "${name}"`); }
});

test("SCENE: the lights go out when the last guest has gone, not before, and with the programs the card has", async () => {
  for (const kit of SHUT) {
    const traits = [TRAITS.indexOf("commercial")], site = { type: PLACES.findIndex((by) => by.commercial.includes(kit)), districtId: 0, cellX: 15, cellY: 15, alarmStage: 0 };
    site.id = Array.from({ length: 20 }, (_, id) => id).find((id) => placesOf([{ ...site, id }], traits).get(id) === kit);
    const stage = await openScene({ tiles: new Uint8Array(32 * 32).fill(1), size: 32, districts: { owner: new Uint8Array(32 * 32), traits } }), guest = { id: 0, x: 12, y: 11, facing: 1, runs: 0, stunned: 0 };
    const view = (open, guests) => streetView(32, { worldSeed: 1, agents: [operative(15, 15, { insideAreaId: 0, areaCol: 12, areaRow: 12, carryKind: 0 })], areas: [{ ...areaOf(kit), siteId: site.id, guests }], sites: [{ ...site, open }] });
    const house = () => { let g = null; stage.scene.traverse((o) => { if (o.userData.kit) g = o; }); return g; };
    stage.draw(view(1, [guest])); const open = house(); assert.equal(open.userData.kit, kit);
    stage.draw(view(0, [guest])); assert.equal(house(), open, "dark round a guest");
    const shaders = stage.shaders.length;
    stage.draw(view(0, [])); assert.notEqual(house(), open); assert.equal(stage.shaders.length, shaders, kit);
  }
});

test("the light boxes of a clinic hum only while they are lit", () => {
  const { small } = tokens.sound.bed.rooms.places.clinic;
  assert.deepEqual(small.filter((s) => s.at.includes("xray")).map((s) => [s.sound, s.when]), [["in.tube", "open"]]);
});
