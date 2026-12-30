// test/roadwork.test.js — paint and iron in the street (BD-4; specs/12, S15).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildGround, roadFeatures, setTerrainTokens, createSurface, surfaceHeightAt, SIDEWALK_W, TRAIT_STYLES } from "../client/js/terrain3d.js";
import { roadworkPlan, buildRoadwork, LIES } from "../client/js/roadwork.js";
import { LANE } from "../client/js/traffic.js";
import { RING_DARK } from "../client/js/scene.js";
import { gradeAt } from "../client/js/grade.js";
import { lightFrom } from "../client/js/lighting.js";
import { azimuthFor } from "../client/js/scene.js";
import { rawColour, paintColour, shownColour, onScreen, colourApart, hueOf, hueApart, hexParts, brightnessOf } from "../debugging/feel_lib.mjs";
import { makeWorld } from "./helpers.js";
import { json, openScene } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { terrain, marks, look, lighting, lightingDay } = tokens, cfg = terrain.roadwork;
setTerrainTokens(terrain);
const CITIES = [4711, 1000, 90210].map((seed) => {
  const world = makeWorld({ seed }), tiles = Array.from(world.map.cells), { size } = world, districts = { owner: Array.from(world.districtOwner), traits: world.districts.map((d) => d.trait) };
  const features = roadFeatures(tiles, size, seed, terrain.road), surface = createSurface(tiles, size, seed, districts);
  return { seed, tiles, size, districts, features, groundAt: (x, z) => surfaceHeightAt(surface, x, z), plan: roadworkPlan({ tiles, size, districts }, features, cfg) };
});
const mid = ({ corners }) => [0, 1].map((k) => corners.reduce((s, c) => s + c[k], 0) / 4);
const road = ({ tiles, size }, x, y) => x >= 0 && y >= 0 && x < size && y < size && [1, 6].includes(tiles[y * size + x]);
const junction = (c, x, y) => road(c, x, y) && (road(c, x - 1, y) || road(c, x + 1, y)) && (road(c, x, y - 1) || road(c, x, y + 1));

test("nothing here is round, and everything faces up", () => {
  for (const { plan } of CITIES) for (const { kind, corners } of plan) {
    assert.equal(corners.length, 4);
    const [[ax, az], [bx, bz], [cx, cz], [dx, dz]] = corners;
    assert.ok((bx - ax) * (dz - az) - (bz - az) * (dx - ax) < 0, `a ${kind} looks down`);
    assert.ok(Math.abs(ax + cx - bx - dx) < 1e-9 && Math.abs(az + cz - bz - dz) < 1e-9, `a ${kind} is no parallelogram`);
  }
  assert.doesNotMatch(readFileSync(new URL("../client/js/roadwork.js", import.meta.url), "utf8"), /Cylinder|Circle|Torus|RingGeometry/);
});

test("dashes lie on the kerb stone of a pavement and end where another pavement begins", () => {
  for (const city of CITIES) {
    const dashes = city.plan.filter((t) => t.kind === "dash");
    assert.ok(dashes.length > 3 * city.features.sidewalks.length, `${dashes.length} on ${city.features.sidewalks.length}`);
    for (const t of dashes) for (const [x, z] of t.corners) {
      const cx = Math.floor(mid(t)[0]), cy = Math.floor(mid(t)[1]), off = [Math.abs(x - cx - 0.5), Math.abs(z - cy - 0.5)];
      assert.ok(road(city, cx, cy), "off the road's own cell");
      assert.ok(Math.max(...off) >= 0.5 - SIDEWALK_W - 1e-9, "a dash in the lane");
      assert.ok(Math.abs(t.y - city.groundAt(...mid(t)) - 0.0015) < 0.004, `a dash at ${t.y.toFixed(3)} over a pavement at ${city.groundAt(...mid(t)).toFixed(3)}`);
    }
  }
});

test("a line before every crossing, on the side of whoever drives toward it; hatching in works and port alone, clear of other paint", () => {
  for (const city of CITIES) {
    const arms = new Set(city.features.markings.filter((m) => m.crossing).map((m) => `${m.x},${m.y},${Math.sign(m.along)}`)), stops = city.plan.filter((t) => t.kind === "stop");
    assert.equal(stops.length, arms.size);
    for (const t of stops) {
      const [x, z] = mid(t), cx = Math.floor(x), cy = Math.floor(z), u = x - cx - 0.5, v = z - cy - 0.5, [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => junction(city, cx + a, cy + b) && u * a + v * b > 0.2);
      // Lanes run LANE to the right of the middle: right of (dx, dy) is (-dy, dx).
      const across = u * -dy + v * dx;
      assert.ok(across > 0 && Math.abs(across - LANE) < 0.05, `the line stands ${across.toFixed(2)} across`);
    }
    const hatches = city.plan.filter((t) => t.kind === "hatch"), lines = city.features.markings.map((m) => ({ x: m.x + 0.5 + (m.axis ? m.lane : m.along), z: m.y + 0.5 + (m.axis ? m.along : m.lane), hx: m.axis ? 0.0225 : m.len / 2, hz: m.axis ? m.len / 2 : 0.0225 }));
    for (const t of hatches) {
      const [x, z] = mid(t);
      assert.ok(["industrial", "port"].includes(TRAIT_STYLES[city.districts.traits[city.districts.owner[Math.floor(z) * city.size + Math.floor(x)]]]));
    }
    for (const t of [...hatches, ...stops]) {
      const xs = t.corners.map((c) => c[0]), zs = t.corners.map((c) => c[1]), [x, z] = mid(t);
      for (const l of lines.filter((m) => Math.abs(m.x - x) < 0.6 && Math.abs(m.z - z) < 0.6)) assert.ok(Math.min(...xs) >= l.x + l.hx - 1e-6 || Math.max(...xs) <= l.x - l.hx + 1e-6 || Math.min(...zs) >= l.z + l.hz - 1e-6 || Math.max(...zs) <= l.z - l.hz + 1e-6, `a ${t.kind} lies over a line`);
    }
    if (city.seed !== 1000) assert.ok(hatches.length > 50, `${hatches.length} bars`);
  }
});

test("a square grating in the middle of every junction, and nowhere else", () => {
  for (const city of CITIES) {
    const rims = city.plan.filter((t) => t.kind === "rim");
    let n = 0;
    for (let y = 0; y < city.size; y++) for (let x = 0; x < city.size; x++) if (junction(city, x, y)) n++;
    assert.equal(rims.length, n);
    for (const t of rims) { const [x, z] = mid(t); assert.ok(junction(city, Math.floor(x), Math.floor(z)) && Math.abs(x % 1 - 0.5) < 1e-9 && Math.abs(z % 1 - 0.5) < 1e-9); }
  }
});

test("it lies on the ground as it is drawn: over it, and under nobody's boots", () => {
  const { tiles, size, seed, plan, groundAt } = CITIES[0], group = buildRoadwork(plan, groundAt, cfg.colors), ground = buildGround(tiles, size, seed).geometry.attributes.position;
  let seen = 0;
  for (const mesh of group.children.filter((m) => !["dash", "stone"].includes(m.userData.work))) {
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 5) {
      const over = p.getY(i) - groundAt(p.getX(i) + mesh.position.x, p.getZ(i) + mesh.position.z);
      assert.ok(over >= LIES - 1e-6 && over < 0.0061, `${mesh.userData.work} ${over.toFixed(4)} over the ground`); seen++;
    }
  }
  assert.ok(seen > 500 && ground.count);
});

test("no colour of it is near a mark that has a hue, and every ring stands out on it", () => {
  const rings = ["agentUnseen", "agentNoticed", "agentBurned", "protected", "rival", "patrol", "patrolAlert", "patrolDown", "objective", "pinned", "ownHq", "rivalHq"], hues = Object.values(marks).filter((h) => typeof h === "string" && h.startsWith("#")).map((h) => hueOf(hexParts(h))).filter((h) => h.saturation >= 0.3);
  for (const [kind, hex] of Object.entries(cfg.colors)) {
    const own = hueOf(hexParts(hex));
    assert.ok(own.saturation < 0.3 || hues.every((m) => hueApart(m.hue, own.hue) >= 20), `${kind} has a mark's colour`);
    for (const style of TRAIT_STYLES) for (const [light, dark] of [[lightingDay, 0], [lighting, 1]]) {
      const grade = gradeAt(look.grade, { [style]: 1 }, dark), view = { light, angles: lighting, azimuth: azimuthFor(0), place: lightFrom, grade }, shown = shownColour(rawColour(hex), [0, 1, 0], view), edge = onScreen([RING_DARK, RING_DARK, RING_DARK], grade);
      for (const m of rings) { const colour = onScreen(paintColour(marks[m]), grade); if (colourApart(colour, shown) < 0.1) assert.ok(colourApart(edge, shown) >= 0.2, `${m} is lost on a ${kind} in ${style}`); }
      if (kind === "stone") assert.ok(colourApart(shown, shownColour(rawColour(cfg.colors.dash), [0, 1, 0], view)) >= 0.15, "the dashes cannot be seen on their stone");
      if (kind !== "dash") assert.ok(brightnessOf(shown) < brightnessOf(shownColour(rawColour(terrain.districtStyles[style].paving[0]), [0, 1, 0], view)) * 1.35, `${kind} outshines the paving`);
    }
  }
});

test("SCENE: it is poured into the paint of the road, not one mesh more", async () => {
  const { tiles, size, seed, districts } = CITIES[1], stage = await openScene({ tiles, size, seed, districts });
  const paint = []; stage.scene.traverse((o) => { if (o.isMesh && o.userData.role === "paint") paint.push(o); });
  assert.ok(paint.length >= 1 && paint.length <= Math.ceil(size / 24) ** 2 && paint.every((o) => !o.userData.work));
  // Each lies in its own piece of ground, or the whole city's would be drawn in every picture.
  for (const o of paint) { o.geometry.computeBoundingBox(); const { min, max } = o.geometry.boundingBox; assert.ok(max.x - min.x < 26 && max.z - min.z < 26, `one of ${(max.x - min.x).toFixed(0)} cells`); }
  for (const hex of Object.values(cfg.colors)) assert.ok(paint.some((o) => { const c = o.geometry.attributes.color, want = hexParts(hex); for (let i = 0; i < c.count; i++) if (want.every((v, k) => Math.abs([c.getX(i), c.getY(i), c.getZ(i)][k] - v) < 0.004)) return true; return false; }), `${hex} is not in it`);
});
