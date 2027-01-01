// test/areashape.test.js — the built shape of compounds, whichever place they are (BD-3; specs/12, S15, S17).

import { test } from "node:test";
import assert from "node:assert/strict";
import { houseShape, KITS, WALL, DOOR, COVER } from "../client/js/interior.js";
import { buildArea, setAreaTokens, WALL_H } from "../client/js/area3d.js";
import { TEMPLATE_COUNT, buildAreaGrid } from "../engine/areas.js";
import { RULES } from "./helpers.js";
import { json } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { width, height } = RULES.areas, SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
setAreaTokens(tokens.areaPalette);
const PLANS = Array.from({ length: TEMPLATE_COUNT }, (_, t) => t).flatMap((template) => [3, 7, 11].map((siteId) => {
  const tiles = Array.from(buildAreaGrid(4711, siteId, RULES.areas, template).tiles), at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? WALL : tiles[y * width + x]), area = { tiles, width, height, template, siteId };
  return { area, at, shape: houseShape(area) };
}));

test("what lies on a wall is no higher than its distance from the edge over the floor, in every place", () => {
  for (const { area, at } of PLANS) for (const kit of Object.keys(KITS)) for (const mesh of buildArea(area, 0, 0, { kit }).children) {
    const p = mesh.geometry.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const [x, y, z] = [p[i], p[i + 1], p[i + 2]], cx = Math.floor(x), cz = Math.floor(z), up = y - WALL_H;
      // The bead along the edge itself is 0.025 high.
      if (up <= 0.0301) continue;
      const far = [];
      for (let b = cz - 1; b <= cz + 1; b++) for (let a = cx - 1; a <= cx + 1; a++) if (at(a, b) !== WALL) far.push(Math.hypot(Math.max(a - x, 0, x - a - 1), Math.max(b - z, 0, z - b - 1)));
      assert.ok(up <= Math.min(1, ...far) + 1e-4, `${kit}: ${up.toFixed(3)} up, ${Math.min(...far).toFixed(3)} from the edge at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
  }
});

test("paint goes round every island and up from the gate, and never under a wall or an island", () => {
  for (const { at, shape } of PLANS) {
    let edges = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (at(x, y) === COVER) for (const [dx, dy] of SIDES) if (![WALL, COVER, DOOR].includes(at(x + dx, y + dy))) edges++;
    assert.equal(shape.lines.length, edges);
    for (const l of [...shape.lines, ...shape.lanes.flatMap((l) => [l, { x: l.x - 1, y: l.y }])]) assert.ok(![WALL, COVER].includes(at(l.x, l.y)));
    assert.ok(shape.lanes.length >= 2, "no lane from the gate");
  }
});

test("every wall over the floor has a ledge and piers at its ends, and every door a frame", () => {
  for (const { at, shape } of PLANS) for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (const [dx, dy] of SIDES) {
    const mine = (list) => list.filter((o) => o.x === x && o.y === y && o.dx === dx && o.dy === dy).length;
    if (at(x, y) === WALL && at(x + dx, y + dy) !== WALL) assert.ok(mine(shape.ledges) === 1 && mine(shape.piers) >= 1);
    if (at(x, y) === DOOR && at(x + dx, y + dy) === WALL) assert.equal(mine(shape.jambs), 1);
  }
});
