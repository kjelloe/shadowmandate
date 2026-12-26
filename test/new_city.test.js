// test/new_city.test.js — a season change gives the same page another city (S12,
// D33). What was built for the old one has to go, from the picture and from the
// graphics card.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openScene, operative, streetView } from "./feel_scene.js";

const SIZE = 16;
function city(street) {
  const tiles = new Array(SIZE * SIZE).fill(4);
  for (let x = 0; x < SIZE; x++) tiles[street * SIZE + x] = 6;
  return tiles;
}
const districts = () => ({ owner: new Array(SIZE * SIZE).fill(0), traits: [0] });
const mass = (stage) => {
  const found = [];
  stage.scene.traverse((o) => { if (o.userData.role === "mass") found.push(o); });
  return found;
};
// Everything of a group that lives on the graphics card.
function onTheCard(group) {
  const all = new Set();
  group.traverse((o) => {
    if (!o.isMesh) return;
    all.add(o.geometry);
    if (o.isInstancedMesh) all.add(o);
    for (const m of [o.material].flat()) {
      all.add(m);
      for (const v of Object.values(m)) if (v?.isTexture) all.add(v);
    }
  });
  return [...all];
}
const compound = (width) => ({ id: 0, width, height: 6, tiles: new Array(width * 6).fill(0),
  guards: [], terminals: [], occupants: [], doors: [], objective: { x: 2, y: 2 } });
const indoors = (width) => streetView(SIZE, { areas: [compound(width)],
  agents: [operative(4, 4, { insideAreaId: 0, areaCol: 2, areaRow: 2 })] });

test("SCENE: another city replaces the one on screen, and the old one is freed", async () => {
  const stage = await openScene({ tiles: city(4), size: SIZE, districts: districts() });
  stage.draw(streetView(SIZE, { agents: [operative(4, 4)] }));
  const [before] = mass(stage), parts = onTheCard(before.parent.parent);
  assert.ok(parts.some((p) => p.isTexture), "nothing here has a texture; the test proves nothing");
  const kept = new Set(parts);
  for (const p of parts) p.addEventListener("dispose", () => kept.delete(p));

  assert.equal(stage.client.setTerrain(city(11), SIZE, 4711, districts()), true);
  const now = mass(stage);
  assert.equal(now.length, 1, "two cities in one picture");
  assert.notEqual(now[0], before);
  assert.deepEqual([...kept].map((p) => p.type ?? p.constructor.name), [], "left on the graphics card");
});

test("SCENE: the traffic drives in the new city's streets", async () => {
  const stage = await openScene({ tiles: city(4), size: SIZE, districts: districts() });
  const rows = () => {
    const z = new Set();
    for (let tick = 0; tick < 300; tick += 20) {
      stage.draw(streetView(SIZE, { tick, agents: [operative(8, 8)] }));
      for (const c of stage.cars()) z.add(Math.floor(c.z));
    }
    return z;
  };
  assert.deepEqual([...rows()], [4]);
  stage.client.setTerrain(city(11), SIZE, 4711, districts());
  assert.deepEqual([...rows()], [11]);
});

test("SCENE: nobody walks from his place in the old city to his place in the new one", async () => {
  const stage = await openScene({ tiles: city(4), size: SIZE, districts: districts() });
  const drawn = (cell) => {
    stage.draw(streetView(SIZE, { agents: [operative(cell, 4)] }));
    return stage.people("agent")[0].position.x;
  };
  const there = drawn(4);
  stage.client.setTerrain(city(11), SIZE, 4711, districts());
  assert.ok(Math.abs(drawn(6) - there - 2) < 1e-9);
});

test("SCENE: the same city handed over again is not built again", async () => {
  const stage = await openScene({ tiles: city(4), size: SIZE, districts: districts() });
  const [before] = mass(stage);
  assert.equal(stage.client.setTerrain(city(4), SIZE, 4711, districts()), false);
  assert.equal(mass(stage)[0], before);
  // The same streets under another seed or another trait look different.
  assert.equal(stage.client.setTerrain(city(4), SIZE, 4712, districts()), true);
  assert.equal(stage.client.setTerrain(city(4), SIZE, 4712, { ...districts(), traits: [1] }), true);
});

test("SCENE: a compound of the old city is not shown for the one with its number in the new city", async () => {
  const stage = await openScene({ tiles: city(4), size: SIZE, districts: districts() });
  const floor = () => {
    let found = null;
    stage.scene.traverseVisible((o) => { if (!found && o.isMesh && o.geometry.attributes.position?.getX(0) <= -50) found = o; });
    return found;
  };
  stage.draw(indoors(12));
  const old = floor();
  assert.ok(old, "no compound was drawn");
  let freed = false;
  old.geometry.addEventListener("dispose", () => { freed = true; });
  stage.client.setTerrain(city(11), SIZE, 4711, districts());
  stage.draw(indoors(9));
  assert.notEqual(floor(), old);
  assert.ok(freed, "left on the graphics card");
});

test("the page hands over every city it is sent, not only the first", () => {
  const main = readFileSync(new URL("../client/js/main.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.ok(/if \(session\.tiles && renderer\.setTerrain\([^;]*\)\) \{\s*minimap\.setTiles\(/.test(main));
});
