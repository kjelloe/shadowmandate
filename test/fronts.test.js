// test/fronts.test.js — depth on the walls along a street (CV-3; specs/14 candidate 7, Q224, S15).
//
// Upper floors stand out over the strip nobody walks on, canopies too, and under them stand columns, arches, glass and shutters.
// None of it may hide anybody or anything that was in sight, look like a way or cover, or stand over a door of the engine.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { blockMassing, roadFeatures, setTerrainTokens, createSurface, surfaceHeightAt, SETBACK } from "../client/js/terrain3d.js";
import { cityOf, cityTokens } from "../client/js/citylook.js";
import { dressingPlan } from "../client/js/dressing.js";
import { onFront } from "../client/js/cityscape.js";
import { outShape, footShape, boxOfOut } from "../client/js/fronts.js";
import { hungOn } from "../client/js/relief.js";
import { massIndex, massBefore } from "../client/js/cutaway.js";
import { azimuthFor } from "../client/js/scene.js";
import { makeWorld } from "./helpers.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { terrain, city: { houses: HABITS }, dressing: { depth } } = tokens, { facade } = terrain, { storey } = facade;
const KINDS = Object.keys(terrain.districtStyles), EPS = 1e-6, PITCH = Math.PI / 4;

// A real city with every kind on habit `n`, dressed; `change` edits the habits first.
function cityWith(seed, n, change = (h) => h) {
  const w = makeWorld({ seed }), size = w.size, tiles = Array.from(w.map.cells), districts = { owner: Array.from(w.districtOwner), traits: w.districts.map((d) => d.trait) };
  const houses = Object.fromEntries(Object.entries(HABITS).map(([k, all]) => [k, all.map(change)])), t = cityTokens({ ...tokens, city: { ...tokens.city, houses } }, { ...cityOf(seed, tokens), houses: Object.fromEntries(KINDS.map((k) => [k, n])) });
  setTerrainTokens(t.terrain);
  const blocks = blockMassing(tiles, size, seed, districts), surface = createSurface(tiles, size, seed, districts), own = t.terrain;
  const cfg = { ...t.dressing, relief: own.relief, door: facade.door, styles: own.districtStyles, walls: own.walls, beacon: own.roofDecor.beacon, lampWarm: t.look.lamps.warm.glow, lampCool: t.look.lamps.cool.glow, storey, paints: t.traffic.paints };
  const plan = dressingPlan({ tiles, size, seed, districts, blocks, roads: roadFeatures(tiles, size, seed, own.road), sites: w.sites, groundAt: (x, z) => surfaceHeightAt(surface, x, z) }, cfg);
  return { seed, n, size, tiles, districts, sites: w.sites, blocks, plan, at: (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : tiles[y * size + x]) };
}
const CITIES = [0, 1, 2, 3].flatMap((n) => [4711, 1000].map((seed) => cityWith(seed, n)));
const road = (c, x, y) => [1, 6].includes(c.at(x, y)), nameOf = (c, t) => `seed ${c.seed}, habit ${c.n}, ${t.kind ?? "piece"} of ${t.b.x},${t.b.y} side ${t.side}`;
const columnBox = (t) => ({ x: t.b.x, y: t.b.y, x0: Math.min(t.x, t.x + t.nx * t.by) - (t.nz ? t.half : 0), x1: Math.max(t.x, t.x + t.nx * t.by) + (t.nz ? t.half : 0), z0: Math.min(t.z, t.z + t.nz * t.by) - (t.nx ? t.half : 0), z1: Math.max(t.z, t.z + t.nz * t.by) + (t.nx ? t.half : 0), lift: 0, h: t.high });
// The small roof of a piece as three steps.
const hoodBoxes = (t) => (t.top ? [1, 2, 3].map((i) => ({ ...boxOfOut({ ...t, by: t.by * (1 - (i - 1) / 3) }), lift: t.y1 + ((i - 1) * (t.top - t.y1)) / 3, h: (t.top - t.y1) / 3 })) : []);
const boxesOf = (c) => [...c.plan.outs.flatMap((t) => [boxOfOut(t), ...hoodBoxes(t)]), ...c.plan.feet.filter((t) => t.kind === "column").map(columnBox)];

test("every kind of district has fronts, each city's its own, and the town halls are the sober ones", () => {
  for (const [kind, all] of Object.entries(HABITS)) {
    assert.equal(new Set(all.map((h) => JSON.stringify([h.front.out, h.front.canopy, h.front.foot]))).size, 4, `${kind}: two fronts alike`);
    for (const { front, name } of all) {
      assert.ok(front.out || front.canopy || front.foot, name);
      for (const by of [front.out?.by, front.canopy?.by, front.foot?.columns?.by]) assert.ok(by === undefined || (by > 0.035 && by <= 0.1), `${name}: ${by}`);
      if (front.lit) assert.ok(depth.tones[front.lit.tone], name);
    }
  }
  const most = (kind) => Math.max(...HABITS[kind].map(({ front }) => (front.lit ? front.lit.k * front.lit.share : 0)));
  assert.ok(most("government") <= most("commercial") / 2, "an office of state is lit like a shop");
  for (const c of CITIES) { const { outs, feet } = c.plan; assert.ok(outs.length > 60 && feet.length > 100, `${c.seed} ${c.n}: ${outs.length} ${feet.length}`); }
});

test("what stands out stays over the strip before a street, at most 0.1, above the heads and never over a door of the engine", () => {
  for (const c of CITIES) for (const t of c.plan.outs) {
    assert.ok(road(c, t.b.x + t.nx, t.b.y + t.nz), nameOf(c, t));
    assert.ok(t.by <= 0.1 + EPS && t.by < SETBACK, nameOf(c, t));
    const box = boxOfOut(t);
    assert.ok(box.x0 >= t.b.x - EPS && box.x1 <= t.b.x + 1 + EPS && box.z0 >= t.b.y - EPS && box.z1 <= t.b.y + 1 + EPS, `${nameOf(c, t)}: over another cell`);
    assert.ok(t.y0 > facade.door.height + 0.05, `${nameOf(c, t)}: ${t.y0}`);
  }
});

// Closer together than a piece stands out, or what it hides round a corner falls between them.
const STEPS = Array.from({ length: 13 }, (_, i) => -0.48 + i * 0.08), SPOTS = STEPS.flatMap((dx) => STEPS.map((dz) => [dx, dz]));

test("nobody on a street is hidden who was in sight, in any of the four views", () => {
  let watched = 0;
  for (const c of CITIES) {
    const plain = massIndex(c.blocks.instances, c.size), pieces = massIndex(boxesOf(c), c.size);
    for (let y = 0; y < c.size; y++) for (let x = 0; x < c.size; x++) if (road(c, x, y)) for (const [dx, dz] of SPOTS) for (const high of [0.02, 0.2, 0.42]) for (let q = 0; q < 4; q++) {
      const spot = [x + 0.5 + dx, high, y + 0.5 + dz, azimuthFor(q), PITCH];
      if (!massBefore(pieces, ...spot)) continue;
      watched++;
      assert.ok(massBefore(plain, ...spot), `seed ${c.seed}, habit ${c.n}: ${spot}`);
    }
  }
  assert.ok(watched > 1000, `the pieces stood before ${watched} places only: this proves nothing`);
});

test("doors, signs, shop windows and the fronts of sites are seen as before", () => {
  let seen = 0;
  for (const c of CITIES) {
    const pieces = massIndex(boxesOf(c), c.size), kept = hungOn({ ...c.plan, outs: [], feet: [], wall: [], hoods: [] }, c.blocks.decor.filter((d) => ["door", "shopfront"].includes(d.kind)), facade, storey);
    for (const [key, list] of kept) {
      const [side, x, y] = key.split(",").map(Number), [nx, nz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][side], b = c.blocks.instances.find((o) => o.x === x && o.y === y && !o.sub);
      if (!b || !road(c, x + nx, y + nz)) continue;
      const wall = nx ? (nx > 0 ? b.x1 : b.x0) : nz > 0 ? b.z1 : b.z0;
      for (const t of list) {
        const [from, to, low, high] = [Math.max(t.from, nx ? y : x), Math.min(t.to, (nx ? y : x) + 1), Math.max(t.low, 0.01), Math.min(t.high, b.h)];
        if (to - from < 0.02 || high <= low) continue;
        let hidden = 0, all = 0;
        for (let q = 0; q < 4; q++) if (nx * Math.sin(azimuthFor(q)) + nz * Math.cos(azimuthFor(q)) > 0) for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) {
          const l = from + ((i + 0.5) / 9) * (to - from), v = low + ((j + 0.5) / 5) * (high - low), o = wall + (nx + nz) * 0.004;
          all++;
          if (massBefore(pieces, nx ? o : l, v, nx ? l : o, azimuthFor(q), PITCH)) hidden++;
        }
        seen++;
        assert.ok(hidden / all <= 0.03, `seed ${c.seed}, habit ${c.n}, ${key} ${JSON.stringify(t)}: ${((hidden / all) * 100).toFixed(0)}% of it hidden`);
      }
    }
  }
  assert.ok(seen > 1500, `${seen}`);
});

test("nothing at the foot of a wall looks like a way in, and nothing stands before it that could be cover", () => {
  const kinds = new Set();
  for (const c of CITIES) for (const t of c.plan.feet) {
    kinds.add(t.kind);
    assert.ok(road(c, t.b.x + t.nx, t.b.y + t.nz), nameOf(c, t));
    const corners = [];
    footShape(t, terrain.relief.shades, (quad) => corners.push(...quad));
    const out = Math.max(...corners.map(([x, , z]) => (x - t.x) * t.nx + (z - t.z) * t.nz));
    // A column is thinner than a man and stands at the wall; the rest is flat on it.
    if (t.kind === "column") assert.ok(out <= 0.1 && t.half * 2 <= 0.09, `${nameOf(c, t)}: ${out}`);
    else assert.ok(out <= 0.03, `${nameOf(c, t)}: ${out}`);
    // Glass begins over a wall as high as the knee.
    if (t.kind === "glass" || t.kind === "arch") assert.ok(t.low >= 0.05 && corners.some(([, y]) => y === 0), nameOf(c, t));
    assert.ok(t.high <= t.b.h - 0.02);
  }
  assert.deepEqual([...kinds].sort(), ["arch", "column", "glass", "shutter"]);
});

test("every face of a front looks the way its normal says, and away from what it is part of", () => {
  const seen = new Set(), [a, b, c] = Array.from({ length: 3 }, () => new THREE.Vector3());
  for (const city of CITIES) {
    // Seen from the middle of the thing: `high` counts for what stands out, which is one body.
    const look = (name, [mx, my, mz], high, draw) => draw((quad, normal) => {
      const [x, y, z] = [0, 1, 2].map((i) => quad.reduce((sum, p) => sum + p[i], 0) / quad.length);
      assert.ok((x - mx) * normal[0] + (high ? (y - my) * normal[1] : 0) + (z - mz) * normal[2] > (normal[1] > 0.99 ? -EPS : 0), `${name}: a face looks inward`);
      a.set(...quad[0]); b.set(...quad[1]).sub(a); c.set(...quad[2]).sub(a);
      const across = b.cross(c), n = new THREE.Vector3(...normal);
      assert.ok(Math.abs(n.length() - 1) < 1e-6, name);
      if (across.length() > 1e-9) assert.ok(across.normalize().dot(n) > 0.99, `${name} turned away`);
    });
    for (const t of city.plan.outs) { seen.add(`${t.side} ${t.thin ? "canopy" : t.top ? "hood" : "ledge"}`); look(nameOf(city, t), [t.x + (t.nx * t.by) / 2, (t.y0 + t.y1) / 2, t.z + (t.nz * t.by) / 2], true, (put) => outShape(t, { seed: city.seed, upper: 1 }, terrain.relief.shades, put)); }
    for (const t of city.plan.feet) { seen.add(`${t.side} ${t.kind}`); look(nameOf(city, t), [t.x, 0, t.z], false, (put) => footShape(t, terrain.relief.shades, put)); }
  }
  assert.equal(seen.size, 4 * 7, [...seen].sort().join(", "));
});

test("light falls only from a front that is lit, and a window stands out with its floor", () => {
  for (const c of CITIES) {
    const lots = new Set(c.plan.outs.concat(c.plan.feet).filter((t) => t.lit).map((t) => t.b.like ?? t.b.lot));
    assert.ok(lots.size > 0 && c.plan.light.length > 0);
    // A house is lit as a whole: over the pavement, at the edge of its floors and behind its glass.
    const { outs, feet } = c.plan, ofLot = (t) => t.b.like ?? t.b.lot;
    for (const t of outs) assert.equal(!!t.lit, lots.has(ofLot(t)), nameOf(c, t));
    assert.ok(outs.some((t) => t.lit) && outs.some((t) => !t.lit) && feet.some((t) => !t.lit));
    assert.ok(c.plan.light.length >= outs.filter((t) => t.lit).length);
    assert.equal(c.plan.glass.length, c.plan.feet.filter((t) => t.lit).length);
  }
  const { plan } = CITIES.find((c) => c.plan.outs.some((t) => !t.thin && t.nx)), t = plan.outs.find((o) => !o.thin && o.nx), w = { x: t.x, z: (t.from + t.to) / 2, y: (t.y0 + t.y1) / 2, wall: [t.nx, 0] };
  assert.equal(onFront(w, plan.outs).x, t.x + t.nx * t.by);
  assert.equal(onFront({ ...w, y: t.y0 - 0.2 }, plan.outs).x, t.x);
  assert.equal(onFront({ ...w, wall: [-t.nx, 0] }, plan.outs).x, t.x);
});

test("the fronts come from the seed alone, and a habit without one has none", () => {
  const again = cityWith(4711, 0), first = CITIES.find((c) => c.seed === 4711 && c.n === 0), told = (c) => JSON.stringify([c.plan.outs, c.plan.feet, c.plan.glass, c.plan.light].map((l) => l.map(({ b, ...t }) => t)));
  assert.equal(told(again), told(first));
  const bare = cityWith(4711, 0, ({ front, ...h }) => ({ ...h, front: { balcony: front.balcony } }));
  assert.ok(bare.plan.displays.length > 200);
  for (const what of ["signs", "displays", "fronts", "posts"]) assert.equal(first.plan[what].length, bare.plan[what].length, `${what}: the fronts took some away`);
  assert.deepEqual([bare.plan.outs.length, bare.plan.feet.length, bare.plan.glass.length, bare.plan.light.length], [0, 0, 0, 0]);
});

test("SCENE: fronts cost no draw call, open with their house, and the lowest level keeps the floors and drops the feet", async () => {
  const { tiles, size, districts } = CITIES[0], stage = await openScene({ tiles, size, seed: 8085, districts }), mass = [];
  stage.scene.traverse((o) => { if (o.isMesh && o.userData.role === "mass") mass.push(o); });
  assert.equal(new Set(mass.map((o) => `${o.material.uuid} ${o.userData.chunk}`)).size, mass.length, "a mesh beside the houses'");
  const { plan } = stage.client.inspect().city, piece = plan.outs.find((t) => !t.thin && t.nx), column = plan.feet.find((t) => t.kind === "column" && t.nx);
  assert.ok(piece && column);
  const drawn = (x, y, z) => mass.some(({ geometry: { index, attributes: { position: p }, drawRange } }) => { for (let i = 0; i < Math.min(index.count, drawRange.count); i++) { const k = index.getX(i); if (Math.abs(p.getX(k) - x) + Math.abs(p.getY(k) - y) + Math.abs(p.getZ(k) - z) < 1e-3) return true; } return false; });
  const edge = [piece.x + piece.nx * piece.by, piece.y1, piece.from], foot = [column.x + column.nx * column.by, column.high, column.mid - column.half * 0.42];
  assert.deepEqual([drawn(...edge), drawn(...foot)], [true, true]);
  stage.client.setQuality("low");
  assert.deepEqual([drawn(...edge), drawn(...foot)], [true, false]);
  stage.draw(streetView(size, { agents: [operative(8, 8)] }));
  for (const { material } of mass) { const shader = { ...THREE.ShaderLib.lambert, uniforms: {} }; material.onBeforeCompile(shader); assert.match(shader.fragmentShader, /if \(cutShare > cutGrain\(gl_FragCoord\.xy\)\) discard/); }
});
