// test/neon.test.js — large signs, small cold lights, a picture in the air (NV-4; specs/11, D97; S15).

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { blockMassing, roadFeatures, setTerrainTokens, createSurface, surfaceHeightAt } from "../client/js/terrain3d.js";
import { dressingPlan, buildDressing } from "../client/js/dressing.js";
import { layBoard, setName, LINE } from "../client/js/grand.js";
import { hidesStreet } from "../client/js/signage.js";
import { createLoudness } from "../client/js/loudness.js";
import { massIndex } from "../client/js/cutaway.js";
import { createGlow } from "../client/js/glow.js";
import { uncovered } from "../client/js/cityscape.js";
import { buildSignData, createSignPile, letterStrokes, LETTER_KEYS, LETTER_WIDE } from "../client/js/signs.js";
import { buildArea, setAreaTokens } from "../client/js/area3d.js";
import { buildAreaGrid } from "../engine/areas.js";
import { makeWorld, RULES } from "./helpers.js";
import { json, openScene } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { terrain, look } = tokens, { grand, holo } = tokens.dressing;
setTerrainTokens(terrain); setAreaTokens(tokens.areaPalette);
const cfg = { ...tokens.dressing, styles: terrain.districtStyles, walls: terrain.walls, beacon: terrain.roofDecor.beacon,
  lampWarm: terrain.road.lampWarm, lampCool: terrain.road.lampCool, storey: terrain.facade.storey, paints: tokens.traffic.paints };
const CITIES = [4711, 1000].map((seed) => {
  const world = makeWorld({ seed }), tiles = Array.from(world.map.cells), { size } = world, districts = { owner: Array.from(world.districtOwner), traits: world.districts.map((d) => d.trait) };
  const surface = createSurface(tiles, size, seed, districts), blocks = blockMassing(tiles, size, seed, districts), roads = roadFeatures(tiles, size, seed, terrain.road);
  const make = (loudness, more = {}) => dressingPlan({ tiles, size, seed, districts, blocks, roads, groundAt: (x, z) => surfaceHeightAt(surface, x, z) }, { ...cfg, ...more, loudness: { ...cfg.loudness, ...loudness } });
  // Every sign there could be, and the city as it is under the rule for loud views.
  return { seed, size, blocks, roads, make, tile: (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : tiles[y * size + x]), all: make({ most: Infinity, quiet: -1 }), plan: make() };
});
const boards = (plan) => plan.signs.filter((s) => s.kind === "grand"), cellBehind = (s) => [Math.floor(s.x - s.nx * 0.1), Math.floor(s.z - s.nz * 0.1)];

test("the large signs carry the names of the game's Firms, all of them and no other", () => {
  assert.deepEqual(grand.names, json("data/firms.json").firms.map((f) => f.name));
  for (const name of grand.names) for (const key of name.toUpperCase()) assert.ok(key === " " || LETTER_KEYS.includes(key), `no letter ${key}`);
  assert.ok(new Set(CITIES.flatMap(({ all }) => boards(all).map((s) => s.name))).size >= 12, "nearly every Firm is somewhere");
});

test("the letters are strokes on a grid, all different, and the sheet holds them and the glyphs as before", () => {
  assert.equal(new Set(LETTER_KEYS.map((k) => letterStrokes(k).map(String).sort().join("|"))).size, LETTER_KEYS.length - 1, "nought is the letter O, and nothing else is anything else");
  const data = buildSignData();
  assert.equal(data.length, 512 * 1024 * 4);
  LETTER_KEYS.forEach((key, i) => {
    let lit = 0;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (data[(((8 + Math.floor(i / 8)) * 64 + y) * 512 + (i % 8) * 64 + x) * 4] > 128) { lit++; assert.ok(x >= 8 && x < 56, `${key} is cut off at its side`); }
    assert.ok(lit > (key === "." ? 40 : 200), key);
  });
});

test("one to a block, on a wall that looks on a street, over every head and under the roof", () => {
  for (const { seed, all, blocks, tile, size } of CITIES) {
    const list = boards(all), base = new Map(blocks.instances.filter((b) => !b.sub).map((b) => [`${b.x},${b.y}`, b])), block = new Map();
    assert.ok(list.length >= 10, `${seed}: ${list.length}`);
    const worn = new Set(blocks.decor.filter((d) => ["balcony", "pipes"].includes(d.kind)).map((d) => `${d.x},${d.y}`));
    // The number of each block.
    for (const b of base.values()) {
      if (block.has(`${b.x},${b.y}`)) continue;
      const todo = [[b.x, b.y]], id = block.size;
      while (todo.length) { const [x, y] = todo.pop(); if (tile(x, y) !== 4 || block.has(`${x},${y}`)) continue; block.set(`${x},${y}`, id); todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
    }
    assert.equal(new Set(list.map((s) => block.get(cellBehind(s).join()))).size, list.length, "two on one block");
    for (const s of list) {
      const [x, y] = cellBehind(s), half = s.wide / 2;
      assert.ok([1, 6].includes(tile(x + s.nx, y + s.nz)), "it looks on no street");
      assert.ok(s.y - s.high / 2 >= 0.27, `it begins at ${s.y - s.high / 2}`);
      for (const cell of s.cells) {
        const b = base.get(cell), wall = s.nx ? (s.nx > 0 ? b.x1 : b.x0) : (s.nz > 0 ? b.z1 : b.z0);
        assert.ok(s.y + s.high / 2 <= b.h - 0.05, "it stands over the roof");
        assert.ok(Math.abs((s.nx ? s.x : s.z) - wall) <= 0.03, "it does not lie on its wall");
        assert.equal(b.style, s.style);
        assert.equal(b.lot, base.get(s.cells[0]).lot, "over two houses");
        assert.ok(!worn.has(cell), "through a balcony or a pipe");
      }
      const own = s.cells.map((c) => base.get(c)), [from, to] = s.nx ? [Math.min(...own.map((b) => b.z0)), Math.max(...own.map((b) => b.z1))] : [Math.min(...own.map((b) => b.x0)), Math.max(...own.map((b) => b.x1))];
      assert.ok((s.nx ? s.z : s.x) - half >= from && (s.nx ? s.z : s.x) + half <= to, "it reaches round the corner");
      assert.ok(!hidesStreet(massIndex(blocks.instances, size), tile, { x: s.x, z: s.z, ax: s.nz, az: s.nx, half, low: s.y - s.high / 2, high: s.y + s.high / 2 }), "it hides somebody");
    }
    // Nothing else hangs on that wall, or goes through it.
    for (const s of list) for (const o of all.signs.concat(all.wall)) {
      if (o === s || o.nx !== s.nx || o.nz !== s.nz || !["blade", "banner", "screen", "stencil", "badge", "tube", "gate", "unit", "escape"].includes(o.kind) || o.roof) continue;
      const along = Math.abs(s.nx ? o.z - s.z : o.x - s.x), deep = Math.abs(s.nx ? o.x - s.x : o.z - s.z), tall = o.kind === "tube" || o.kind === "gate" ? 0.02 : o.high ?? 0.1;
      assert.ok(deep > 0.3 || along > s.wide / 2 || Math.abs(o.y - s.y) > (s.high + tall) / 2, `a ${o.kind} on the board at ${s.x},${s.z}`);
    }
  }
});

test("a board that is too loud goes, and its wall is as it would have been", () => {
  for (const { all, make } of CITIES) {
    const few = make({ most: 2.3 }), without = make({ most: Infinity, quiet: -1 }, { grand: { ...grand, share: {} } }), at = (s) => [s.kind, s.x.toFixed(3), s.y.toFixed(3), s.z.toFixed(3), s.nx, s.nz].join();
    const there = new Set(few.signs.map(at)), usual = new Set(without.signs.map(at)), stays = new Set(boards(few).flatMap((s) => s.cells));
    assert.ok(boards(few).length < boards(all).length && boards(few).length > 0);
    let back = 0;
    for (const s of boards(all)) for (const o of s.instead.flat()) {
      assert.ok(usual.has(at(o)), `a ${o.kind} that the wall would not have had`);
      if (s.cells.some((c) => stays.has(c))) assert.ok(!there.has(at(o)), "under a board that stays"); else if (there.has(at(o))) back++;
    }
    assert.ok(back > 0, "bare walls");
  }
});

test("whatever the limit, no view holds more, and a large sign is not the first to go", () => {
  const most = 2.3, count = (keep) => CITIES.map(({ make, tile, size, blocks }) => {
    const plan = make({ most, quiet: 1.4 }, { grand: { ...grand, keep } }), road = (x, y) => [1, 6].includes(tile(x, y));
    const loud = createLoudness({ road, size, index: massIndex(blocks.instances, size) }, cfg.loudness);
    loud.add(loud.weigh(plan.signs));
    assert.ok(Math.max(...loud.held) <= most + 1e-6, `${Math.max(...loud.held)} with keep ${keep}`);
    return boards(plan).length;
  }).reduce((a, b) => a + b);
  assert.ok(count(grand.keep) > count(1));
});

test("every name fits its board, in letters that can be read, lying, standing or running down", () => {
  const seen = CITIES.flatMap(({ all }) => boards(all)), ways = new Set();
  // Every name on every board that lies, and on those that stand the ones they have.
  const pairs = seen.flatMap((s) => (s.stands ? [s.name] : grand.names).map((name) => ({ ...s, name })));
  for (const { wide, high, name, stands } of pairs) {
    const { picture, lines, size, down } = layBoard({ wide, high, name, stands }, grand), margin = (stands ? grand.tall : grand).margin - 1e-6, inX = wide / 2 - margin, inY = high / 2 - margin;
    ways.add(stands ? (down ? "down" : "standing") : "lying");
    assert.ok(stands || !down);
    assert.equal(lines.map((l) => l.text).join(" "), name.toUpperCase());
    assert.ok(size >= (stands ? grand.letterLeast : 0.036) && size <= grand.letterMost, `${name}: letters of ${size.toFixed(3)} on ${wide} x ${high}`);
    const boxes = [[picture.x, picture.y, picture.size / 2, picture.size / 2], ...lines.map((l) => { const long = (l.text.length * size * LETTER_WIDE) / 2; return down ? [l.x, l.y, size / 2, long] : [l.x, l.y, long, size / 2]; })];
    for (const [x, y, hw, hh] of boxes) assert.ok(Math.abs(x) + hw <= inX && Math.abs(y) + hh <= inY, `${name} runs over the edge of ${wide} x ${high}`);
    boxes.forEach(([x, y, hw, hh], i) => boxes.slice(i + 1).forEach(([u, v, a, b]) => assert.ok(Math.abs(x - u) >= hw + a - 1e-6 || Math.abs(y - v) >= hh + b - 1e-6, `${name}: one thing on another`)));
  }
  assert.ok(ways.size >= 2);
  assert.deepEqual(setName("The Quiet Office", 1, 0.3, 9).lines, ["THE QUIET", "OFFICE"]);
  assert.deepEqual(setName("Iron Veil", 3, 0.2, 9).lines, ["IRON VEIL"]);
  assert.ok(LINE > 1);
});

test("a third of them stand, two storeys high and more, and neighbours differ in hue", () => {
  for (const { seed, all } of CITIES) {
    const list = boards(all), up = list.filter((s) => s.stands), share = up.length / list.length;
    assert.ok(share >= 0.25 && share <= 0.45, `${seed}: ${up.length} of ${list.length}`);
    for (const s of list) assert.equal(!!s.stands, s.high > s.wide * 1.2);
    for (const s of up) assert.ok(s.high >= 2 * terrain.facade.storey - 1e-6, `${s.high}`);
    const shops = list.filter((s) => s.style === "commercial"), far = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
    for (const s of shops) { const next = shops.filter((o) => o !== s).sort((a, b) => far(a, s) - far(b, s))[0]; if (far(next, s) < grand.alike) assert.notEqual(next.hex, s.hex, `two alike at ${s.x},${s.z}`); }
    assert.ok(new Set(shops.map((s) => s.hex)).size >= 2);
  }
  const green = CITIES.flatMap(({ all }) => boards(all)).filter((s) => s.style === "commercial"), share = green.filter((s) => s.hex === "#7FCB3E").length / green.length;
  assert.ok(share > 0.05 && share < 0.3, `now and then green: ${share}`);
});

test("the ground of a board is dark: what shines is writing, picture and frame", () => {
  assert.ok(Math.max(...grand.fill) <= 0.08);
  const [sign] = boards(CITIES[0].all), { group } = buildDressing({ ...CITIES[0].plan, roof: [], front: [], kerb: [], wall: [], road: [], parked: [], over: [], vents: [], lamps: [], studs: [], air: [], signs: [sign] }, cfg, { storey: cfg.storey, uniforms: { glowTick: { value: 0 }, glowNight: { value: 1 } }, look, vehicle: null });
  const lit = [], dark = [];
  group.traverse((o) => {
    if (o.userData.role !== "sign") return;
    const { color, position } = o.geometry.attributes, p = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < color.count; i += 4) {
      p.forEach((v, k) => v.fromBufferAttribute(position, i + k));
      const area = p[0].distanceTo(p[1]) * p[1].distanceTo(p[2]);
      (Math.max(color.getX(i), color.getY(i), color.getZ(i)) > 0.5 ? lit : dark).push(area);
    }
  });
  assert.ok(lit.length > 8 && dark.reduce((a, b) => a + b) > sign.wide * sign.high * 0.85, "a filled board");
});

test("a strip over some doors, and studs at the ends of the stripes: flat and small", () => {
  for (const { plan, blocks, roads } of CITIES) {
    const doors = new Set(blocks.decor.filter((d) => d.kind === "door").map((d) => `${d.x},${d.y}`)), trims = plan.signs.filter((s) => s.kind === "trim");
    assert.ok(trims.length > 20 && trims.length < doors.size);
    for (const s of trims) assert.ok(doors.has(cellBehind(s).join()) && s.y > terrain.facade.door.height + 0.03, "over a door");
    assert.equal(plan.studs.length, roads.markings.filter((m) => m.crossing).length * 2);
    for (const s of plan.studs) assert.ok(s.y < 0.075 && cfg.stud.long < 0.03 && cfg.stud.wide < 0.03, "somebody would look for it in the legend");
  }
});

test("a picture in the air: over a stall, far from the next, over every head, a third of it there", () => {
  assert.ok(holo.high <= 0.6 && holo.low >= 0.3);
  for (const { plan, tile, size, blocks } of CITIES) {
    const index = massIndex(blocks.instances, size);
    assert.ok(plan.air.length >= 1);
    plan.air.forEach((s, i) => {
      assert.equal(tile(Math.floor(s.x), Math.floor(s.z)), 4, "over a road");
      assert.ok(plan.front.some((t) => t.kind === "stall" && t.x === s.x && t.z === s.z));
      for (const o of plan.air.slice(i + 1)) assert.ok(Math.max(Math.abs(o.x - s.x), Math.abs(o.z - s.z)) >= holo.apart);
      assert.ok(!hidesStreet(index, tile, { x: s.x, z: s.z, ax: s.nz, az: s.nx, half: s.size / 2, low: s.y - s.size / 2, high: s.y + s.size / 2 }), "it hides somebody");
    });
  }
});

const shaderOf = (group) => {
  let shader = null;
  group.traverse((o) => { if (o.userData.role === "sign") { shader = { uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader }; o.material.onBeforeCompile(shader); } });
  return shader;
};
const kindsIn = (group) => { const kinds = new Set(); group.traverse((o) => { const { pulse } = o.geometry?.attributes ?? {}; if (o.userData.role === "sign") for (let i = 0; i < pulse.count; i++) kinds.add(pulse.getX(i)); }); return kinds; };

test("all of it is in the one mesh of the signs; studs go out by day, and nothing shivers under reduced motion", () => {
  const { plan } = CITIES[0], build = (some) => buildDressing(some, cfg, { storey: cfg.storey, uniforms: { glowTick: { value: 0 }, glowNight: { value: 1 } }, look,
    vehicle: () => new THREE.BoxGeometry(0.1, 0.1, 0.3).setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(72).fill(0.2), 3)) });
  const { group } = build(plan), signsIn = (g) => g.children.filter((o) => o.userData.role === "sign").length;
  const without = build({ ...plan, studs: [], air: [], signs: plan.signs.filter((s) => !["grand", "trim"].includes(s.kind)) }).group;
  assert.equal(signsIn(group), signsIn(without), "a draw call more");
  assert.ok([7, 8, 9].every((k) => kindsIn(group).has(k)));
  const { fragmentShader } = shaderOf(group);
  assert.match(fragmentShader, /vKind > 6\.5 && vKind < 7\.5 && glowNight < 0\.05\) discard/);
  assert.match(fragmentShader, /mod\(floor\(gl_FragCoord\.y\), 3\.0\) > 0\.5\) discard/);
  assert.match(fragmentShader, /signUv\.x \+= \(1\.0 - step\(0\.5, glowStill\)\)/);
});

// ── In a compound ──────────────────────────────────────────────────────────

const compound = (template, id = 3, more = { look }) => {
  const grid = buildAreaGrid(4711, id, RULES.areas, template), { width, height } = RULES.areas, tiles = Array.from(grid.tiles);
  return { group: buildArea({ id, tiles, width, height, template }, 0, 0, more), tiles, width, height };
};
const facesIn = (group) => {
  const out = [];
  group.traverse((o) => {
    if (o.userData.role !== "sign") return;
    const { position, pulse } = o.geometry.attributes;
    for (let i = 0; i < position.count; i += 4) out.push({ kind: pulse.getX(i), at: [0, 1, 2, 3].map((k) => new THREE.Vector3().fromBufferAttribute(position, i + k)) });
  });
  return out;
};
test("in a compound light and number hang on walls, stand still and are the same whenever he comes", () => {
  for (let template = 0; template < 4; template++) {
    const { group, tiles, width } = compound(template), faces = facesIn(group), paint = faces.filter((f) => f.kind === 6);
    assert.ok(faces.length > 5);
    for (const { kind, at } of faces) {
      assert.ok(kind === 0 || kind === 6, "it blinks or walks");
      const mid = at.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(4), normal = at[1].clone().sub(at[0]).cross(at[2].clone().sub(at[0])).normalize();
      assert.ok(Math.abs(normal.y) < 1e-6 && Math.min(...at.map((p) => p.y)) > 0.1, "it lies on the floor");
      const cell = (k) => tiles[Math.floor(mid.z + normal.z * k) * width + Math.floor(mid.x + normal.x * k)];
      assert.ok(cell(-0.1) === 4 && cell(0.1) !== 4, "it hangs in the air");
    }
    assert.ok(paint.length <= 2 * tokens.areaPalette.numbers && paint.length % 2 === 0, `${paint.length} digits`);
    const ways = paint.map(({ at: [a, b, c] }) => b.clone().sub(a).cross(c.clone().sub(a)).normalize().toArray().map(Math.round).join());
    assert.equal(new Set(ways).size, paint.length / 2, "two numbers look the same way");
    const key = (f) => f.at.map((p) => p.toArray().map((v) => v.toFixed(3))).join();
    assert.deepEqual(facesIn(compound(template).group).map(key), faces.map(key));
  }
  assert.ok([0, 1, 2, 3].some((t) => facesIn(compound(t).group).some((f) => f.kind === 6)), "no number anywhere");
  assert.equal(facesIn(compound(0, 3, {}).group).length, 0, "and it is built without a look too");
});

test("a compound has a strip at every second cell along its walls, and one lit panel of glyphs", () => {
  for (let template = 0; template < 4; template++) {
    const { group, tiles, width, height } = compound(template), at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 4 : tiles[y * width + x]);
    const lit = facesIn(group).filter((f) => f.kind === 0).map(({ at: p }) => ({ high: Math.abs(p[2].y - p[0].y), mid: p.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(4) }));
    const strips = lit.filter((f) => f.high < 0.03), glyphs = lit.filter((f) => f.high > 0.16 && f.high < 0.18);
    let faces = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (at(x, y) === 4) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (at(x + dx, y + dy) !== 4) faces++;
    assert.ok(strips.length > faces * 0.38 && strips.length < faces * 0.6, `${template}: ${strips.length} strips on ${faces} walls`);
    assert.ok(strips.every((s) => s.mid.y < 0.2), "along the skirting");
    assert.ok(glyphs.length >= 5 && glyphs.length <= 12, `${glyphs.length} glyphs`);
    assert.ok(glyphs.every((g) => g.mid.distanceTo(glyphs[0].mid) < 1.2), "two panels");
  }
});

test("a sign does not drown its own writing, and what it throws into the street is whole", () => {
  const sign = boards(CITIES[0].all)[0], [light] = buildDressing({ ...CITIES[0].plan, roof: [], front: [], kerb: [], wall: [], road: [], parked: [], over: [], vents: [], lamps: [], studs: [], air: [], signs: [sign] }, cfg, { storey: cfg.storey, uniforms: { glowTick: { value: 0 }, glowNight: { value: 1 } }, look, vehicle: null }).emitters;
  assert.ok(light.self > 0 && light.self < 0.5);
  const { parts } = createGlow([light], look.glow, new THREE.Texture()), strong = (mesh) => Math.max(...mesh.geometry.attributes.glowShine.array);
  assert.ok(Math.abs(strong(parts.halo) / strong(parts.mirror) - light.self) < 1e-6 && Math.abs(strong(parts.wash) / strong(parts.mirror) - light.self) < 1e-6);
});

test("on a narrow board a long name runs down beside the edge, each letter lying on its side", () => {
  const board = { wide: 0.3, high: 0.9, name: "The Directorate", stands: true }, { lines, size, down, picture } = layBoard(board, grand);
  assert.ok(down && lines.length === 2 && lines[0].x > lines[1].x, "the first line on the right, as a page turned a quarter");
  for (const l of lines) {
    const long = (l.text.length * size * LETTER_WIDE) / 2;
    assert.ok(Math.abs(l.x) + size / 2 <= board.wide / 2 - 0.02 && l.y - long >= -board.high / 2 + 0.02 && l.y + long <= picture.y - picture.size / 2, l.text);
  }
  const pile = createSignPile(look.signs), corners = (o) => { const { position: p, uv } = o.geometry.attributes; return [0, 1, 2, 3].map((i) => ({ x: p.getX(i), y: p.getY(i), u: uv.getX(i), v: uv.getY(i) })); };
  pile.letter(5, 1, 5, 0, 1, 0.1, "A", "#FF3FA4", { down: true });
  const [a, b, c] = corners(pile.build({ glowTick: { value: 0 }, glowNight: { value: 1 } }).children[0]);
  assert.ok(b.u > a.u && b.y < a.y && Math.abs(b.x - a.x) < 1e-6, "along the letter is down");
  assert.ok(c.v > b.v && c.x > b.x && Math.abs(c.y - b.y) < 1e-6, "its top is on the right");
});

test("a window that a board hangs over lights no street, and the ones beside it do", () => {
  const board = { kind: "grand", x: 5, y: 0.7, z: 6.02, nx: 0, nz: 1, wide: 1, high: 0.4 }, at = (x, y, more = {}) => ({ x, y, z: 6, wall: [0, 1], ...more });
  const kept = [at(5.6, 0.7), at(5, 0.3), at(5, 0.7, { wall: [0, -1] }), at(5, 0.7, { z: 3 })];
  assert.deepEqual(uncovered([at(5, 0.7), at(4.6, 0.6), ...kept], [board]), kept);
  assert.deepEqual(uncovered(kept, [{ ...board, kind: "blade" }]), kept);
  const back = [{ x: 5, y: 0.7, z: 6, wall: [-1, 0] }];
  assert.deepEqual(uncovered(back, [{ ...board, x: 5, z: 6, nx: 1, nz: 0 }]), back, "on the other side of the house");
});

test("SCENE: so it is in the city as it is built", async () => {
  const state = makeWorld({ seed: 4711 }), stage = await openScene({ tiles: Array.from(state.map.cells), size: state.size, seed: 4711, districts: { owner: Array.from(state.districtOwner), traits: state.districts.map((d) => d.trait) } });
  const { windows, plan } = stage.client.inspect().city;
  assert.ok(windows.length > 1000 && boards(plan).length > 20);
  assert.equal(uncovered(windows, plan.signs).length, windows.length);
});
