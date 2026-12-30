// test/areashape.test.js — the built shape of compounds (BD-3; specs/12, S15, S17).
//
// Crates are the only thing in a compound that may read as cover: the engine knows no other.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { areaShape, buildAreaShape, WALL, CRATE, LONG, LONG_THINGS } from "../client/js/areashape.js";
import { buildArea, setAreaTokens } from "../client/js/area3d.js";
import { buildAreaGrid } from "../engine/areas.js";
import { RULES } from "./helpers.js";
import { json } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), P = tokens.areaPalette, WALL_H = 1.1;
setAreaTokens(P);
const PLANS = [0, 1, 2, 3].flatMap((template) => [3, 7, 11].map((id) => {
  const { width, height } = RULES.areas, tiles = Array.from(buildAreaGrid(4711, id, RULES.areas, template).tiles), at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? WALL : tiles[y * width + x]);
  const plan = areaShape({ tiles, width, height, template, id }), parts = [];
  buildAreaShape(plan, { WALL_H, P, put: (pile, kind, x, y, z, sx, sy, sz, hex, k, lean) => { const [w, h, d] = kind === "cyl" ? (lean === "x" ? [sy, 2 * sx, 2 * sz] : lean === "z" ? [2 * sx, 2 * sz, sy] : [2 * sx, sy, 2 * sz]) : [sx, sy, sz]; parts.push({ pile, kind, lean, x, y, z, w, h, d, r: sx, hex }); } });
  return { template, id, width, height, tiles, at, plan, parts };
}));
const cellOf = ({ at }, p) => at(Math.floor(p.x), Math.floor(p.z));

test("nothing stands on the floor but a frame at a door: it lies on walls, hangs flat on them, or is paint", () => {
  for (const c of PLANS) for (const p of c.parts) {
    if (p.y - p.h / 2 >= WALL_H - 0.005) { assert.equal(cellOf(c, p), WALL, "something hangs over the floor"); continue; }
    if (p.y + p.h / 2 <= 0.01) { assert.equal(p.pile, "floor"); continue; }
    // How far it reaches out of the wall it belongs to.
    const reach = [[p.x - p.w / 2 + 1e-5, p.z], [p.x + p.w / 2 - 1e-5, p.z], [p.x, p.z - p.d / 2 + 1e-5], [p.x, p.z + p.d / 2 - 1e-5]].map(([x, z]) => (c.at(Math.floor(x), Math.floor(z)) === WALL ? 0 : Math.min(...[[Math.floor(x) - 1, 0, x - Math.floor(x)], [Math.floor(x) + 1, 0, Math.ceil(x) - x]].filter(([cx]) => c.at(cx, Math.floor(z)) === WALL).map(([, , far]) => far),
      ...[[Math.floor(z) - 1, z - Math.floor(z)], [Math.floor(z) + 1, Math.ceil(z) - z]].filter(([cz]) => c.at(Math.floor(x), cz) === WALL).map(([, far]) => far))));
    assert.ok(Math.max(...reach) <= 0.0601, `it reaches ${Math.max(...reach).toFixed(3)} into the room at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
  }
});

test("nothing on a wall is higher than its distance from the edge over the floor", () => {
  for (const c of PLANS) for (const p of c.parts) {
    if (p.y - p.h / 2 < WALL_H - 0.005) continue;
    const rim = p.kind === "cyl" && p.lean ? [0, 30, 45, 60, 90].map((g) => [p.r * Math.sin((g * Math.PI) / 180), p.y + p.r * Math.cos((g * Math.PI) / 180)]) : [[null, p.y + p.h / 2]];
    for (const [half, top] of rim) {
      const hw = half === null || p.lean === "x" ? p.w / 2 : half, hd = half === null || p.lean === "z" ? p.d / 2 : half, x = Math.floor(p.x), z = Math.floor(p.z), far = [];
      if (c.at(x, z - 1) !== WALL) far.push(p.z - hd - z); if (c.at(x, z + 1) !== WALL) far.push(z + 1 - p.z - hd);
      if (c.at(x - 1, z) !== WALL && !(p.w > 1)) far.push(p.x - hw - x); if (c.at(x + 1, z) !== WALL && !(p.w > 1)) far.push(x + 1 - p.x - hw);
      assert.ok(top - WALL_H <= Math.min(...far, 1) + 1e-6, `${(top - WALL_H).toFixed(3)} up, ${Math.min(...far).toFixed(3)} from the edge, plan ${c.template}`);
    }
  }
});

test("each plan has a long thing of its own on its outer walls, and no other plan has it", () => {
  assert.equal(new Set(LONG_THINGS).size, 4);
  for (const c of PLANS) {
    assert.ok(c.plan.long.length >= 4 && c.plan.long.every((t) => t.kind === LONG_THINGS[c.template]), `${c.plan.long.length} in plan ${c.template}`);
    for (const t of c.plan.long) for (let i = 0; i < LONG; i++) assert.equal(c.at(Math.floor(t.x + (t.alongX ? i - 1 : 0)), Math.floor(t.y + (t.alongX ? 0 : i - 1))), WALL);
    const sides = new Set(c.plan.long.map((t) => `${t.alongX}${t.alongX ? t.y < 1 : t.x < 1}`));
    assert.ok(sides.size >= 4, "some view shows none");
  }
});

test("only crates have the colours of crates, and nothing shines", () => {
  const crates = new Set([P.crate, P.crateEdge, P.crateSmall]);
  for (const c of PLANS) for (const p of c.parts) assert.ok(!crates.has(p.hex), "it would pass for a crate");
  for (const c of PLANS) assert.ok(c.parts.every((p) => ![P.strip, P.panel, P.screen, P.lampWarm, P.lampCool].includes(p.hex)));
});

test("paint goes round every group of crates and up from the gate, and never under a wall or a crate", () => {
  for (const c of PLANS) {
    let edges = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (c.at(x, y) === CRATE) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (![WALL, CRATE, 5].includes(c.at(x + dx, y + dy))) edges++;
    assert.equal(c.plan.lines.length, edges);
    for (const l of [...c.plan.lines, ...c.plan.lanes.flatMap((l) => [l, { x: l.x - 1, y: l.y }])]) assert.ok(![WALL, CRATE].includes(c.at(l.x, l.y)));
    assert.ok(c.plan.lanes.length >= 2, "no lane from the gate");
  }
});

test("a number painted over two cells of a wall has no pier through it", () => {
  const { width, height, tiles, at } = PLANS[6], pair = [];
  for (let y = 1; y < height - 1 && !pair.length; y++) for (let x = 1; x < width - 2; x++) if ([0, 1].every((i) => at(x + i, y) === WALL && at(x + i, y + 1) === 0)) { pair.push([x, y], [x + 1, y]); break; }
  const through = (plan) => plan.piers.filter((p) => p.dy === 1 && p.y === pair[0][1] && p.x === pair[0][0] && p.end === 1).length, plain = new Set(pair.map(([x, y]) => `${x},${y},0,1`));
  assert.equal(through(areaShape({ tiles, width, height, template: 2, id: 3 })), 1);
  assert.equal(through(areaShape({ tiles, width, height, template: 2, id: 3 }, plain)), 0);
});

test("it is poured into the meshes a compound had, in reach of the cut-away, and is the same whenever he comes", () => {
  const { width, height, tiles } = PLANS[3], opened = [], make = () => buildArea({ id: 3, tiles, width, height, template: 1 }, 0, 0, { look: tokens.look, patch: (m) => opened.push(m) }), group = make(), again = make();
  const meshes = (g) => { const out = []; g.traverse((o) => { if (o.isMesh && o.material instanceof THREE.MeshLambertMaterial) out.push(o); }); return out; };
  assert.equal(meshes(group).length, 3, "floor, walls and things");
  assert.ok(meshes(group).slice(1).every((m) => opened.includes(m.material)));
  meshes(group).forEach((m, i) => assert.deepEqual(m.geometry.attributes.position.array, meshes(again)[i].geometry.attributes.position.array));
  let triangles = 0; for (const m of meshes(group)) triangles += m.geometry.index.count / 3;
  assert.ok(triangles < 60000, `${triangles} triangles`);
});
