// client/js/terrain3d.js — the city as geometry (S12).
//
// Follows the sibling project's terrain-mesh approach: ONE vertex-coloured
// ground mesh rather than thousands of per-cell quads, plus instanced boxes for
// building mass. Everything derives from (tiles, seed), so it is reproducible
// and the renderer stays non-authoritative.
//
// THE HONESTY RULE, inherited: relief is SEMANTIC ONLY. Height must never
// imply something the simulation does not model — gameplay is flat 2D cells
// and stays that way. A raised kerb is decoration; it does not block sight or
// movement, and nothing here may suggest that it does.

import * as THREE from "three";
import { layOut, storeysOf, towerPieces, wallsOf, cellsUnder } from "./houses.js";

// Tile ids: 0 open, 1 street, 2 alley, 3 plaza, 4 block, 5 entrance,
// 6 transit, 7 checkpoint, 8 yard, 9 rough, 10 water.
//
// The tile COLOURS used to live here as float triples, hand-synced against a
// hex copy in minimap.js. They are style tokens now (D46) — Q41c is a judgement
// about the tile look, and it cannot be a token edit while the tiles are hard
// wired into two renderers that can drift apart.
let COLOUR = null, WALLS = null, WINDOWS = null, CLUTTER = null, ROAD = null;
let DISTRICT_STYLES = null, ROOF_DECOR = null, FACADE = null, WATER = null;

// Raw /255, deliberately NOT THREE.Color: these floats are written straight
// into a vertex-colour buffer, and three's colour management would sRGB-decode
// a Color and hand back linear values, darkening the whole ground about
// fivefold. A ground that renders "wrong but plausibly" is the hardest kind of
// render fault to spot, so the conversion stays explicit.
export function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// Signs, shop lights and beacons are drawn unlit, so their colour goes through
// THREE.Color: the screen then shows the authored hex. Written raw they came out
// washed, and nobody could say how close a sign was to a mark.
const lamplike = (hex, k = 1) => new THREE.MeshBasicMaterial({
  color: new THREE.Color(hex).multiplyScalar(k),
});

// Opacity, as a texture: `share(u, v)` over the unit square, 0 to 1.
export function fadeTexture(share, n = 32) {
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const v = Math.round(255 * Math.max(0, share((i % n + 0.5) / n, (Math.floor(i / n) + 0.5) / n)));
    data.set([v, v, v, 255], i * 4);
  }
  const tex = new THREE.DataTexture(data, n, n);
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
// Strongest in the middle of a disc, gone at its rim.
export const softDisc = () => fadeTexture((u, v) => 1 - 4 * ((u - 0.5) ** 2 + (v - 0.5) ** 2));

// For whoever wants less motion: a faulty lamp is one that is lit. What it blinked were its head, its halo, its
// reflection and its light on the street, all by its `state` (roadFeatures).
export function withoutFaults(tokens) {
  const { road } = tokens.terrain;
  return { ...tokens, terrain: { ...tokens.terrain, road: { ...road, litShare: road.litShare + road.blinkShare, blinkShare: 0 } } };
}

export function setTerrainTokens(terrain) {
  if (!terrain) {
    COLOUR = null; WALLS = null;
    WINDOWS = null; CLUTTER = null; ROAD = null;
    DISTRICT_STYLES = null; ROOF_DECOR = null; FACADE = null; WATER = null;
    return;
  }
  COLOUR = {};
  for (const [id, hex] of Object.entries(terrain.tiles)) COLOUR[Number(id)] = hexRgb(hex);
  COLOUR.unknown = hexRgb(terrain.unknown);
  WALLS = terrain.walls;
  WINDOWS = terrain.windows ?? null;
  CLUTTER = terrain.clutter ?? null;
  ROAD = terrain.road ?? null;
  DISTRICT_STYLES = terrain.districtStyles ?? null;
  ROOF_DECOR = terrain.roofDecor ?? null;
  FACADE = terrain.facade ?? null;
  WATER = terrain.water ?? null;
}

// Purely cosmetic relief. Yards and rough sit slightly proud. Beside a road the ground stays under
// the paving (0.036 up on a street): a yard's own height used to come through it at a corner, as a wedge.
export const KERB_GROUND = 0.024;
const RELIEF = { 0: 0, 1: 0.02, 2: 0, 3: 0.03, 4: 0, 5: 0.02, 6: 0.04, 7: 0.03, 8: 0.05, 9: 0.06, 10: 0 };
const NOISE = { 0: 0.05, 1: 0, 2: 0.01, 3: 0, 5: 0, 6: 0, 7: 0, 8: 0.07, 9: 0.09, 10: 0, 4: 0 };

export const BLOCK_TILE = 4;

// Deterministic hash — the same seeded micro-noise on every machine, so two
// players describing the same corner are describing the same corner.
export function hash2(seed, a, b) {
  let h = (seed ^ (a * 0x9e3779b1) ^ (b * 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff;
}

const tileAt = (tiles, size, x, y) =>
  tiles[Math.max(0, Math.min(size - 1, y)) * size + Math.max(0, Math.min(size - 1, x))];

// Height of a LATTICE point: the mean relief of its four touching cells, so
// borders blend instead of stepping.
function heightAt(tiles, size, seed, x, y) {
  let rel = 0, amp = 0, road = false;
  for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
    const t = tileAt(tiles, size, x + dx, y + dy);
    road ||= t === STREET_TILE;
    rel += RELIEF[t] ?? 0;
    amp += NOISE[t] ?? 0;
  }
  const high = rel / 4 + (hash2(seed, x, y) - 0.5) * (amp / 4);
  return road ? Math.min(high, KERB_GROUND) : high;
}

function blendedColour(tiles, size, x, y) {
  // Loud, not grey. A terrain built before the tokens loaded would render as a
  // uniform slab and look exactly like a citygen bug.
  if (!COLOUR) throw new Error("terrain3d: setTerrainTokens() was never called");
  let r = 0, g = 0, b = 0, n = 0;
  for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
    const t = tileAt(tiles, size, x + dx, y + dy);
    if (t === WATER_TILE) continue;                    // it ends at its edge
    const c = COLOUR[t] ?? COLOUR.unknown;
    r += c[0]; g += c[1]; b += c[2]; n++;
  }
  return n ? [r / n, g / n, b / n] : COLOUR[WATER_TILE];
}

// What a piece of ground is paved with, for citylook.js: a number per vertex.
const BARE = -1;                  // asphalt and open ground
export const WATER_PAVED = -3;    // water: a surface of its own, and no ground
const PAVING_KINDS = ["slabs", "brick", "plates", "concrete", "wide", "grid"], STONE = PAVING_KINDS.indexOf("wide"), WATER_TILE = 10;

// ── Water (CV-4) ────────────────────────────────────────────────────────────
// A cell of water is a basin: nine parts, of which those beside land are the stone edge and
// the rest is water, lower down. Cells beside each other are one basin, so a river needs nothing more.
const THIRDS = () => [0, WATER.wide, 1 - WATER.wide, 1];
const partOf = (u) => (u < WATER.wide ? 0 : u > 1 - WATER.wide ? 2 : 1);
const isWater = (tiles, size, x, y) => tileAt(tiles, size, x, y) === WATER_TILE;
// Is part (i, j) of that cell, each 0 to 2, its edge? A corner is one when any of the other cells that meet there is land.
function isRim(tiles, size, x, y, i, j) {
  const dx = i - 1, dy = j - 1;
  return (dx !== 0 && !isWater(tiles, size, x + dx, y)) || (dy !== 0 && !isWater(tiles, size, x, y + dy))
    || (dx !== 0 && dy !== 0 && !isWater(tiles, size, x + dx, y + dy));
}
function addBasin(out, tiles, size, seed, x, y) {
  const at = THIRDS(), rim = [0, 1, 2].map((i) => [0, 1, 2].map((j) => isRim(tiles, size, x, y, i, j)));
  const [stone, side, deep] = [hexRgb(WATER.rim), hexRgb(WATER.wall), COLOUR[WATER_TILE]];
  const quad = (corners, normal, colour, paved) => {
    const from = out.positions.length / 3;
    for (const p of corners) { out.positions.push(...p); out.normals.push(...normal); out.colours.push(...colour); out.paving.push(paved); }
    out.indices.push(from, from + 1, from + 2, from, from + 2, from + 3);
  };
  const ground = (u, v) => latticeAt(tiles, size, seed, x, y, u, v), top = (u, v) => ground(u, v) + WATER.high, water = () => WATER.level;
  const lies = (u0, v0, u1, v1, high, colour, paved) => quad([[u0, v0], [u0, v1], [u1, v1], [u1, v0]].map(([u, v]) => [x + u, high(u, v), y + v]), [0, 1, 0], colour, paved);
  // From a up to b, looking along (nx, nz).
  const stands = ([u0, v0], [u1, v1], low, high, nx, nz, colour) => quad([[u0, v0, low], [u1, v1, low], [u1, v1, high], [u0, v0, high]].map(([u, v, h]) => [x + u, h(u, v), y + v]), [nx, 0, nz], colour, STONE);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const [u0, u1, v0, v1] = [at[i], at[i + 1], at[j], at[j + 1]];
    if (!rim[i][j]) { lies(u0, v0, u1, v1, water, deep, WATER_PAVED); continue; }
    lies(u0, v0, u1, v1, top, stone, STONE);
    // Each side of a piece of edge: down to the water within the cell, down to the ground where the cell ends at land.
    for (const [dx, dz, a, b] of [[1, 0, [u1, v1], [u1, v0]], [-1, 0, [u0, v0], [u0, v1]], [0, 1, [u0, v1], [u1, v1]], [0, -1, [u1, v0], [u0, v0]]]) {
      const [ni, nj] = [i + dx, j + dz];
      if (ni >= 0 && nj >= 0 && ni < 3 && nj < 3) { if (!rim[ni][nj]) stands(a, b, water, top, dx, dz, side); } else if (!isWater(tiles, size, x + dx, y + dz)) stands(a, b, ground, top, dx, dz, stone);
    }
  }
}

// The ground: one indexed mesh over the whole map.
// Two triangles per cell, split from the north-east corner to the south-west.
// groundHeightAt below reads the same split.
export function buildGround(tiles, size, seed) {
  const verts = (size + 1) * (size + 1);
  const positions = new Float32Array(verts * 3);
  const colours = new Float32Array(verts * 3);
  const paving = new Float32Array(verts).fill(BARE);
  let p = 0, c = 0;
  for (let y = 0; y <= size; y++) {
    for (let x = 0; x <= size; x++) {
      positions[p++] = x;
      positions[p++] = heightAt(tiles, size, seed, x, y);
      positions[p++] = y;
      const col = blendedColour(tiles, size, x, y);
      colours[c++] = col[0]; colours[c++] = col[1]; colours[c++] = col[2];
    }
  }
  const indices = [], basins = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const a = y * (size + 1) + x, b = a + 1;
      const d = a + (size + 1), e = d + 1;
      if (WATER && isWater(tiles, size, x, y)) { basins.push([x, y]); continue; }
      indices.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  const set = () => {
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    geo.setAttribute("paving", new THREE.BufferAttribute(paving, 1));
    geo.setIndex(indices);
  };
  set();
  geo.computeVertexNormals();
  if (basins.length) {
    // Basins after the lattice, with corners and normals of their own.
    const more = { positions: Array.from(positions), normals: Array.from(geo.attributes.normal.array), colours: Array.from(colours), paving: Array.from(paving), indices };
    for (const [x, y] of basins) addBasin(more, tiles, size, seed, x, y);
    for (const [name, list, width] of [["position", more.positions, 3], ["normal", more.normals, 3], ["color", more.colours, 3], ["paving", more.paving, 1]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(list, width));
    geo.setIndex(indices);
  }
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.userData.role = "ground";
  return ground;
}

// The lit-window sheet (playtest 3, finding 3). What makes a dark tower read
// as a TOWER instead of a hole in the render is its windows — the reference
// image is mostly windows. Built as raw RGBA bytes rather than a canvas so it
// is identical on every machine and testable without a DOM. Deterministic
// from the seed via hash2, like everything else here.
//
// Layout: SHEET_SLOTS x SHEET_SLOTS window slots, one per bay and storey, each
// SLOT_TEX texels square. Every wall takes its own stretch of the sheet, one row
// per storey, so a window has the same size on every building (specs/10, 4.1).
// The outer texels of a slot stay black; plain masonry and roofs read one of
// them (DARK_UV) — a glowing roof under the tilted camera would read as a lit
// plaza, which is a gameplay lie. A slot is lit with probability `density`, warm
// or cool by a second draw.
export const SHEET_SLOTS = 16, SLOT_TEX = 32;
export const WIN_TEX = SHEET_SLOTS * SLOT_TEX;
export const DARK_UV = 0.5 / WIN_TEX;
// `scale` above 1 is factory glazing (playtest 5: a WALL of glass, not an
// apartment grid): the pane fills its slot, and the slot itself is drawn that
// much wider. `warmShare` splits sodium interiors from screen glow, so a
// research district can read as monitors.
//
// Every slot holds a pane. Alpha says which: 255 is lit, UNLIT is dark glass (it
// emits nothing; citylook.js darkens the wall there), 0 is wall. A lit pane is a
// room and not a yellow square: brightest under the ceiling, a frame across it,
// here a blind half down, there somebody standing at it.
const UNLIT = 128;
// Where in its slot a window has its glass, in texels.
// `form`: a city's habit (CV-2): one pane, a band from bay to bay, a tall one, or two or three side by side.
// The middle of a slot, a little to its left, is glass in every form: litWindows (cityscape.js) reads it there.
const PANES = {
  plain: [{ y: 9, h: 15, all: [[8, 16]] }, { y: 9, h: 15, all: [[3, 26]] }],
  band: [{ y: 11, h: 11, all: [[1, 30]] }, { y: 13, h: 9, all: [[1, 30]] }],
  tall: [{ y: 6, h: 19, all: [[10, 12]] }, { y: 6, h: 19, all: [[3, 7], [12, 8], [22, 7]] }],
  pair: [{ y: 8, h: 16, all: [[6, 8], [18, 8]] }, { y: 8, h: 16, all: [[3, 11], [18, 11]] }],
};
const paneOf = (scale, form = "plain") => { const { y, h, all } = PANES[form][scale > 1 ? 1 : 0], x = all[0][0]; return { x, y, w: all.at(-1)[0] + all.at(-1)[1] - x, h, all }; };
export function buildWindowData(seed, windows, scale = 1) {
  const data = new Uint8Array(WIN_TEX * WIN_TEX * 4);
  const warm = hexRgb(windows.lit).map((c) => c * 255);
  const cool = hexRgb(windows.cool).map((c) => c * 255);
  const density = windows.density ?? 0.16;
  const warmShare = windows.warmShare ?? 0.72;
  const wideGlass = scale > 1;
  const pane = paneOf(scale, windows.form);
  for (let wy = 0; wy < SHEET_SLOTS; wy++) {
    for (let wx = 0; wx < SHEET_SLOTS; wx++) {
      const h = (salt) => hash2(seed ^ salt, wx, wy);
      const lit = h(0x33b1) < density;
      const c = h(0x77aa) < warmShare ? warm : cool;
      // A lit window differs in brightness a little from its neighbours, so a
      // facade reads as many rooms rather than one printed pattern.
      const dim = 0.6 + h(0x1234) * 0.4;
      const blind = h(0x2b11) < 0.4 ? Math.floor(3 + h(0x2b12) * 8) : 0;
      const somebody = !wideGlass && h(0x3c0d) < 0.12 ? 3 + Math.floor(h(0x3c0e) * 9) : -1;
      const bars = wideGlass ? 6 : 8;
      for (let py = 0; py < pane.h; py++) {
        for (let px = 0; px < pane.w; px++) {
          if (!pane.all.some(([from, wide]) => pane.x + px >= from && pane.x + px < from + wide)) continue;
          const i = ((wy * SLOT_TEX + pane.y + py) * WIN_TEX + wx * SLOT_TEX + pane.x + px) * 4;
          data[i + 3] = lit ? 255 : UNLIT;
          if (!lit) continue;
          // Rows run upward: py = 0 is the sill.
          let k = dim * (0.72 + (0.28 * py) / pane.h);
          if (px % bars === bars - 1 || (wideGlass && py === 7)) k *= 0.45;
          const down = pane.h - 1 - py;
          if (down < blind) k *= down % 3 === 2 ? 0.5 : 0.8;
          if (somebody >= 0) {
            const off = Math.abs(px - somebody - 1.5);
            if ((py < 7 && off < 2.6) || (py >= 7 && py < 10 && off < 1.6)) k *= 0.3;
          }
          for (let ch = 0; ch < 3; ch++) data[i + ch] = Math.round(Math.min(255, c[ch] * k));
        }
      }
    }
  }
  return data;
}

// ── Block massing (playtest 4, finding 1) ──────────────────────────────────
// The first pass extruded every mass CELL into its own hashed-height tower, so
// every city block read as a lone highriser and the city read as a bar chart —
// the playtest complaint verbatim. Massing now groups contiguous mass cells
// into BLOCKS (4-connectivity) and gives each block ONE architectural
// character from a template set, the way a real city has courtyard blocks and
// rowhouses and podium towers rather than towers everywhere.
//
// Pure functions ahead of the mesh build, so the properties are testable
// without inspecting instance matrices (the clutter pattern). The honesty rule
// is untouched: the drawn footprint is exactly the block tiles either way, and
// height still implies nothing the simulation does not model.

//
// THE STREET OPENED (specs/10, 3.3 and 4; D75). Walls stand SETBACK back from a
// kerb, on ground that is drawn as shop frontage and still cannot be walked:
// D55's "footprint is exactly the block tiles" now has that one exception, on
// road sides only. Heights are whole storeys of human size. What faces a road
// stays low; towers stand a cell back from it.

export const MASSING_MAX_H = 2.4;
export const SETBACK = 0.2;
// A street is one cell wide: a front higher than this hides whoever walks in its middle. A high city (`rise`, tokens.city)
// makes no front higher than it that was not so already; it grows behind its fronts.
const FRONT_MOST = 4;
// Cells of a multi-cell block overlap their neighbours slightly. Exactly
// touching boxes leave coincident faces that z-fight, and any visible seam
// splits the building back into the tower row this pass exists to kill.
export const MASSING_JOIN = 0.01;

export function blockRegions(tiles, size) {
  const seen = new Uint8Array(size * size);
  const regions = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const start = y * size + x;
      if (tiles[start] !== BLOCK_TILE || seen[start]) continue;
      seen[start] = 1;
      const cells = [];
      const stack = [[x, y]];
      while (stack.length) {
        const [cx, cy] = stack.pop();
        cells.push([cx, cy]);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          const ni = ny * size + nx;
          if (tiles[ni] !== BLOCK_TILE || seen[ni]) continue;
          seen[ni] = 1;
          stack.push([nx, ny]);
        }
      }
      // Row-major order gives a stable anchor (the north-west cell), which is
      // what every per-region hash draw keys on — determinism by construction.
      cells.sort((a, b) => (a[1] - b[1]) || (a[0] - b[0]));
      const inRegion = new Set(cells.map(([cx, cy]) => cy * size + cx));
      const interior = cells.filter(([cx, cy]) =>
        cx > 0 && cy > 0 && cx < size - 1 && cy < size - 1 &&
        [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => inRegion.has((cy + dy) * size + cx + dx)));
      regions.push({ cells, interior, anchor: cells[0] });
    }
  }
  return regions;
}

// Connected components (4-connectivity) within an arbitrary cell list.
function components(cells) {
  const inList = new Set(cells.map(([x, y]) => `${x},${y}`));
  const seen = new Set();
  const out = [];
  for (const [sx, sy] of cells) {
    const startKey = `${sx},${sy}`;
    if (seen.has(startKey)) continue;
    seen.add(startKey);
    const comp = [];
    const stack = [[sx, sy]];
    while (stack.length) {
      const [cx, cy] = stack.pop();
      comp.push([cx, cy]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = `${cx + dx},${cy + dy}`;
        if (!inList.has(key) || seen.has(key)) continue;
        seen.add(key);
        stack.push([cx + dx, cy + dy]);
      }
    }
    comp.sort((a, b) => (a[1] - b[1]) || (a[0] - b[0]));
    out.push(comp);
  }
  return out;
}

// Large regions split into PARCELS before templating. Measured on seed 4711:
// 59% of the map is mass and half the regions run 21–69 cells — one template
// painted across 69 cells is a monolith, which is the wall-of-windows the
// playtest saw. A hashed 2–4 cell grid pitch per region carves the block the
// way a real block carves into lots; grid buckets that land disconnected
// become separate parcels.
export const PARCEL_MAX = 9;
function parcelize(region, seed) {
  if (region.cells.length <= PARCEL_MAX) return [region.cells];
  const [ax, ay] = region.anchor;
  const pw = 2 + Math.floor(hash2(seed ^ 0x9a2c, ax, ay) * 3);
  const ph = 2 + Math.floor(hash2(seed ^ 0x2c9a, ax, ay) * 3);
  const byKey = new Map();
  for (const [x, y] of region.cells) {
    const key = `${Math.floor(x / pw)}:${Math.floor(y / ph)}`;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push([x, y]);
  }
  const parcels = [];
  for (const cells of byKey.values()) parcels.push(...components(cells));
  return parcels;
}

// District trait -> style key. A DELIBERATE mirror of the engine's TRAIT_*
// constants in citygen.js (0..5) — the client cannot import the engine, so a
// test asserts the two lists agree (the D46 duplicate-constants lesson).
export const TRAIT_STYLES = ["industrial", "residential", "commercial", "government", "research", "port"];

function styleAt(districts, size, x, y) {
  if (!districts?.owner || !districts?.traits || !DISTRICT_STYLES) return null;
  const trait = districts.traits[districts.owner[y * size + x]];
  const key = TRAIT_STYLES[trait] ?? null;
  return key && DISTRICT_STYLES[key] ? key : null;
}

// One character per parcel, keyed on the parcel anchor. Singles are towers or
// huts; short strips are slabs or stepped terraces; anything with a genuine
// interior can hollow into a courtyard; the rest split between podium-and-
// tower, rows and industrial sheds. The district style biases the pool
// (playtest 5): an industrial district grows sheds and stacks, a residential
// one rows and courtyards — the trait look, not just a tint. Weights are a
// look judgement, refined by eye against the gallery — the tests only pin
// that the variety EXISTS.
const STYLE_POOLS = {
  industrial: ["industrial", "industrial", "podium", "slab"],
  port: ["industrial", "industrial", "slab", "rows"],
  residential: ["rows", "rows", "courtyard", "slab"],
  government: ["slab", "courtyard", "podium", "slab"],
  research: ["slab", "podium", "rows", "slab"],
  commercial: ["podium", "rows", "industrial", "slab"],
};

function pickTemplate(cells, interior, seed, style, own) {
  const [ax, ay] = cells[0];
  const r = hash2(seed ^ 0xb10c, ax, ay);
  const n = cells.length;
  const lowRise = style === "industrial" || style === "port";
  if (n === 1) return r < (lowRise ? 0.25 : 0.6) ? "tower" : "hut";
  if (n <= 3) return r < 0.55 ? "slab" : "steps";
  if (interior.length && r < (style === "residential" ? 0.45 : 0.30)) return "courtyard";
  const pool = own ?? STYLE_POOLS[style] ?? STYLE_POOLS.commercial;
  return pool[Math.floor(hash2(seed ^ 0x5ab5, ax, ay) * pool.length) % pool.length];
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));

// The massing itself: box descriptors in cell units. `sub` marks the boxes
// that ride on a base cell (podium towers, factory stacks) rather than being
// the cell's own mass. Every height carries a per-cell jitter term — two
// coplanar roofs in the overlap strip would z-fight, and a dead-flat block
// reads as printed rather than built.
// Streets a facade can address (for balconies and pipes); a road face is one a
// shop or a front door opens on.
const FACES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const faceOn = (kinds) => (tiles, size, x, y) => {
  for (const [dx, dy] of FACES) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
    if (kinds.includes(tiles[ny * size + nx])) return [dx, dy];
  }
  return null;
};
const streetFace = faceOn([1, 6, 2]);
const roadFace = faceOn([1, 6]);

// The ground plan of one cell's mass: back from every kerb, a hair over the
// line to its neighbours inside the block, and its own width when it stands
// alone.
function cellBox(tiles, size, seed, x, y, joined) {
  const half = joined ? 0.5 : (0.86 + hash2(seed ^ 0x51ed, x, y) * 0.10) / 2;
  const reach = ([dx, dy]) => {
    if (isRoad(tiles, size, x + dx, y + dy)) return Math.min(half, 0.5 - SETBACK);
    const nx = x + dx, ny = y + dy;
    const inside = nx >= 0 && ny >= 0 && nx < size && ny < size && tiles[ny * size + nx] === BLOCK_TILE;
    return inside ? half + MASSING_JOIN : half;
  };
  const [e, w, south, north] = FACES.map(reach);
  return { x0: x + 0.5 - w, x1: x + 0.5 + e, z0: y + 0.5 - north, z1: y + 0.5 + south };
}
const centredBox = (x, y, w) =>
  ({ x0: x + 0.5 - w / 2, x1: x + 0.5 + w / 2, z0: y + 0.5 - w / 2, z1: y + 0.5 + w / 2 });

// How far up its storey range a cell of this template goes, 0..1.
function storeyShare(template, { k, n, j, parcelRoll, x, y, phase }) {
  switch (template) {
    case "tower": return 0.6 + j * 0.4;
    case "slab": return 0.15 + parcelRoll * 0.6;
    case "steps": return 0.8 - (k / Math.max(1, n - 1)) * 0.8;
    case "courtyard": return 0.15 + parcelRoll * 0.4;
    case "podium": return 0.05 + j * 0.2;
    case "rows": return (x + y + phase) % 2 ? 0.45 : 0.05;
    default: return j * 0.2;                    // huts and industrial sheds
  }
}

// Shared instancing helpers. These lived inside the decor builder until parks
// (playtest 13, finding 7) needed the same two lines; a second copy is how the
// tile palette ended up in three places and two colour spaces.
const lambert = (hex) => new THREE.MeshLambertMaterial({
  color: new THREE.Color().setRGB(...hexRgb(hex)),
});
const _m = new THREE.Matrix4();
const _pos = new THREE.Vector3(), _scl = new THREE.Vector3();
const _quat = new THREE.Quaternion();
function put(mesh, i, px, py, pz, sx = 1, sy = 1, sz = 1) {
  _quat.identity();
  _pos.set(px, py, pz); _scl.set(sx, sy, sz);
  _m.compose(_pos, _quat, _scl);
  mesh.setMatrixAt(i, _m);
}

// A point on a decoration's wall: `out` cells in front of it, `along` it.
function onWall(d, y, out, along = 0) {
  return [d.x + 0.5 + d.dirX * (d.wall + out) + (d.dirX ? 0 : along), y,
    d.y + 0.5 + d.dirZ * (d.wall + out) + (d.dirZ ? 0 : along)];
}

export function blockMassing(tiles, size, seed, districts = null) {
  if (!FACADE) throw new Error("terrain3d: setTerrainTokens() was never called");
  const { storey, rise = 1 } = FACADE;
  const maxStoreys = Math.floor(MASSING_MAX_H / storey);
  const regions = blockRegions(tiles, size);
  const instances = [];
  const decor = [];
  for (const region of regions) {
    // Joining is a REGION property: parcels inside one block terrace
    // against each other, distinguished by height and paint, not by gaps.
    const joined = region.cells.length > 1;
    const [rx, ry] = region.anchor;
    const style = styleAt(districts, size, rx, ry);
    region.style = style;
    const styleCfg = style ? DISTRICT_STYLES[style] : null;
    const ranges = styleCfg?.storeys ?? FACADE.storeys;
    const habit = styleCfg?.houses, road = (x, y) => x >= 0 && y >= 0 && x < size && y < size && isRoad(tiles, size, x, y);
    const parcels = habit ? layOut(region, habit, { road, hash: (salt, a, b) => hash2(seed ^ salt, a, b), carve: (cells) => components(cells).flatMap((part) => parcelize({ cells: part, anchor: part[0] }, seed)) })
      : parcelize(region, seed).map((cells) => ({ cells, form: "lots", like: cells[0] }));
    region.parcels = [];
    for (const laid of parcels) {
      const { cells, form, like: [lx, ly] } = laid, own = form === "lots" ? null : laid;
      const [ax, ay] = cells[0];
      const n = cells.length;
      const inParcel = new Set(cells.map(([x, y]) => y * size + x));
      const interior = cells.filter(([x, y]) =>
        [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => inParcel.has((y + dy) * size + x + dx)));
      const template = own ? (own.spots ? `${habit.tower.shape} towers` : form) : pickTemplate(cells, interior, seed, style, laid.pool);
      region.parcels.push({ cells, template });
      // Tone is anchored per PARCEL so each building on the block reads as one
      // paint, with a small per-cell drift for weathering.
      const baseTone = hash2(seed ^ 0x9e37, lx, ly);
      // Which of the district's wall colours the building wears.
      const paint = Math.min(2, Math.floor(baseTone * 3));
      const parcelRoll = hash2(seed ^ 0x51ab, lx, ly), like = ly * size + lx;
      const inSet = new Set(interior.map(([x, y]) => y * size + x));
      const phase = hash2(seed ^ 0x0517, ax, ay) < 0.5 ? 0 : 1;
      const fronts = cells.filter(([x, y]) => roadFace(tiles, size, x, y));
      // One front door per building that has a street front.
      const [doorX, doorY] = fronts.length
        ? fronts[Math.floor(hash2(seed ^ 0xd007, ax, ay) * fronts.length) % fronts.length] : [-1, -1];
      const cap = own?.top && own.top.shape !== "flat" ? { ...own.top, axis: own.axis, turned: own.top.turns && hash2(seed ^ 0xc210, lx, ly) < 0.5 } : null, before = instances.length;
      for (let k = 0; k < n; k++) {
        const [x, y] = cells[k];
        const j = hash2(seed, x, y);
        const front = roadFace(tiles, size, x, y);
        const [lo, hi] = front ? ranges.front : ranges.back;
        const well = template === "courtyard" && inSet.has(y * size + x);
        const share = storeyShare(template, { k, n, j, parcelRoll, x, y, phase });
        const asked = lo + share * (hi - lo), risen = Math.round(asked * rise);
        const storeys = own ? storeysOf(own, x, y, { ranges, rise, roll: parcelRoll, most: maxStoreys, cap, frontMost: FRONT_MOST, front, foot: habit.tower?.foot }) : well ? 1 : Math.min(maxStoreys, Math.max(2, front ? Math.min(risen, Math.max(FRONT_MOST, Math.round(asked))) : risen));
        // The parapet differs by a hair from cell to cell: two coplanar roofs in
        // the overlap strip would z-fight.
        const h = storeys * storey + FACADE.parapet * (1 + 0.1 * (cap ? hash2(seed ^ 0x9a7a, ax, ay) : hash2(seed ^ 0x9a7a, x, y)));
        const tone = clamp01(baseTone + (cap ? 0 : (hash2(seed ^ 0x0b70, x, y) - 0.5) * 0.12));
        const box = cellBox(tiles, size, seed, x, y, joined);
        instances.push({ x, y, ...box, h, storeys, tone, paint, style, sub: false, lot: ay * size + ax, ...(habit && { form: template, like, ...(habit.front && { front: habit.front }) }) });
        const wallAt = ([dx, dy]) => (dx ? Math.abs((dx > 0 ? box.x1 : box.x0) - x - 0.5)
          : Math.abs((dy > 0 ? box.z1 : box.z0) - y - 0.5));
        const on = (dir) => ({ x, y, dirX: dir[0], dirZ: dir[1], wall: wallAt(dir), style });

        // ── Roof and facade decoration (playtest 5) ──
        // Slimmer setback tops on the tall buildings, never on a street front…
        const extra = 1 + Math.floor(j * 2);
        if (!own && !laid.behind && !front && storeys >= 5 && storeys + extra <= maxStoreys && hash2(seed ^ 0x5e7b, x, y) < 0.3) {
          instances.push({
            x, y, ...centredBox(x, y, 0.55), lift: h, h: extra * storey, storeys: extra,
            tone: clamp01(baseTone - 0.06), paint, style, sub: true,
          });
        }
        // Behind a long house they would stand in a crowd.
        // …antenna masts on the towers, water tanks on the mid-rise…
        if (cap) { /* its roof carries nothing */ } else if (storeys >= 7 && hash2(seed ^ 0x0a57, x, y) < 0.22) {
          decor.push({ kind: "mast", x, y, top: h, h: 0.3 + j * 0.3 });
        } else if (storeys >= 3 && storeys < 7 && hash2(seed ^ 0x7a2c, x, y) < 0.14) {
          decor.push({ kind: "tank", x, y, top: h });
        }
        // …gardens on residential flats, balconies and shopfronts on the
        // street-facing residential/commercial facades.
        if (styleCfg?.garden && !cap && storeys <= 5 && hash2(seed ^ 0x9a2d, x, y) < 0.13) {
          decor.push({ kind: "garden", x, y, top: h });
        }
        const isDoor = x === doorX && y === doorY;
        if (isDoor) decor.push({ kind: "door", ...on(front) });
        const face = streetFace(tiles, size, x, y);
        if (face && styleCfg?.balcony && storeys >= 3 && habit?.front?.balcony !== false) {
          decor.push({ kind: "balcony", ...on(face), floors: Math.min(4, storeys - 2) });
        }
        const shop = front && !isDoor && styleCfg?.shopfront && hash2(seed ^ 0x5a0f, x, y) < 0.5;
        if (shop) decor.push({ kind: "shopfront", ...on(front) });
        if (front && !shop && hash2(seed ^ 0xb125, x, y) < FACADE.binChance) {
          decor.push({ kind: "bin", ...on(front), along: hash2(seed ^ 0xb126, x, y) < 0.5 ? -0.3 : 0.3 });
        }
        // DC-2: NEON on the street faces — the
        // commercial identity lever. The roll picks colour and shape too, so
        // one hash decides the whole sign and reruns are stable.
        if (face && styleCfg?.neon && storeys >= 3
          && hash2(seed ^ 0x2e02, x, y) < (styleCfg.neonDensity ?? 0)) {
          decor.push({ kind: "neon", ...on(face), top: h, variant: hash2(seed ^ 0x7e01, x, y) });
        }
        // …and industrial facades grow external PIPE runs, the works worn
        // on the outside of the building.
        if (face && styleCfg?.pipes && hash2(seed ^ 0x9199, x, y) < (styleCfg.pipeDensity ?? 0)) {
          decor.push({ kind: "pipes", ...on(face), top: h, variant: hash2(seed ^ 0x9139, x, y) });
        }
      }
      if (own?.top || form === "hall") {
        const mine = instances.slice(before), all = { x0: Math.min(...mine.map((b) => b.x0)), x1: Math.max(...mine.map((b) => b.x1)), z0: Math.min(...mine.map((b) => b.z0)), z1: Math.max(...mine.map((b) => b.z1)), y: Math.max(...mine.map((b) => b.h)), axis: own.axis };
        if (cap) Object.assign(cap, all, { wall: FACADE.tones ? tonesOf(mine[0], seed)[1] : 1 });
        const hall = form === "hall" ? { ...all, cap } : null;
        // A works chimney on a mill smokes as the stacks do.
        for (const [i, c] of (cap?.chimneys ?? []).entries()) if (c.smoke && hash2(seed ^ 0x50e7, ax + i, ay) < (styleCfg?.smokeDensity ?? 0)) {
          const along = 0.5 * (cap.axis === "x" ? cap.x0 + cap.x1 : cap.z0 + cap.z1) + (c.along - 0.5) * (cap.axis === "x" ? cap.x1 - cap.x0 : cap.z1 - cap.z0), across = cap.axis === "x" ? cap.z0 + c.s * (cap.z1 - cap.z0) : cap.x0 + c.s * (cap.x1 - cap.x0);
          const [sx, sz] = cap.axis === "x" ? [along, across] : [across, along];
          decor.push({ kind: "smoke", x: sx - 0.5, y: sz - 0.5, top: cap.y + cap.rise + c.high, style, variant: hash2(seed ^ 0x5e11, ax, ay) });
        }
        for (const b of mine) { if (cap) b.cap = cap; if (hall) b.hall = hall; }
      }
      // On every third roof along a street something low, no higher than it is in from the edge: it hides nothing.
      const { along } = own?.spots ? habit.tower : {};
      if (along) for (const b of instances.slice(before)) if (roadFace(tiles, size, b.x, b.y) && (b.x + b.y) % 3 === 0) {
        const dome = along.shape === "dome", half = Math.min(b.x1 - b.x0, b.z1 - b.z0) / 2 - (dome ? 0.15 : storey + 0.02), [cx, cz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2], box = { x0: cx - half, x1: cx + half, z0: cz - half, z1: cz + half };
        if (dome) box.cut = half * 0.58;
        instances.push({ x: b.x, y: b.y, ...box, lift: b.h, h: dome ? 0.05 : storey, storeys: dome ? 0 : 1, tone: b.tone, paint, style, sub: true, lot: b.lot, like, last: true, tower: along.shape, ...(dome && { cap: { shape: "dome", rise: along.rise, y: b.h + 0.05, ...box } }) });
      }
      // Towers stand on the roof of their house, away from every street.
      for (const [i, spot] of (own?.spots ?? []).entries()) {
        const { shape, storeys: [least, most], less = 0, top } = habit.tower, under = instances.filter((b) => !b.sub && spot.cells.some(([x, y]) => x === b.x && y === b.y)), foot = Math.min(...under.map((b) => b.h)), [x, y] = spot.cells[0];
        const wanted = Math.round((least + hash2(seed ^ 0xc204, ax, ay) * (most - least)) * rise) - spot.nth * less;
        const tall = (n) => towerPieces(spot, shape, n), topped = (p) => (top ? top.rise * Math.min(1, (p.x1 - p.x0) / 1.4) : 0), room = Math.floor((MASSING_MAX_H - foot - topped(tall(3).at(-1)) - FACADE.parapet) / storey), pieces = tall(Math.min(room, wanted - under[0].storeys));
        pieces.forEach((p, k) => {
          const last = k === pieces.length - 1, lift = foot + p.up * storey, h = p.storeys * storey + (last ? FACADE.parapet : 0);
          instances.push({ x, y, cells: spot.cells, ...p, lift, h, tone: clamp01(baseTone - 0.06), paint, style, sub: true, lot: ay * size + ax, like, tower: shape, last,
            ...(last && top && { cap: { ...top, rise: topped(p), y: lift + h, x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, cut: p.cut, v: hash2(seed ^ 0xc205, ax + i, ay) } }) });
        });
      }
      // The vertical accents: towers out of a podium, stacks out of a works. A
      // tower keeps one cell away from the street; a stack is thin enough not
      // to hide anybody.
      if (template === "podium" || template === "industrial") {
        const count = template === "podium"
          ? Math.max(1, Math.round(n / 6))
          : 1 + (hash2(seed ^ 0x57ac, ax, ay) < 0.4 ? 1 : 0);
        const ranked = (template === "podium" ? cells.filter(([x, y]) => !roadFace(tiles, size, x, y)) : [...cells])
          .sort((a, b) => hash2(seed ^ 0x7071, a[0], a[1]) - hash2(seed ^ 0x7071, b[0], b[1]));
        for (let t = 0; t < Math.min(count, ranked.length); t++) {
          const [x, y] = ranked[t];
          const j = hash2(seed ^ 0x7071, x, y);
          const [lo, hi] = ranges.back;
          const storeys = Math.min(maxStoreys, Math.max(Math.round(lo * rise) + 3, Math.round(hi * (0.75 + j * 0.25) * rise)));
          const stackH = 1.6 + j * 0.7;
          instances.push(template === "podium"
            ? { x, y, ...centredBox(x, y, 0.58), h: storeys * storey, storeys, tone: clamp01(baseTone - 0.1), paint, style, sub: true }
            : { x, y, ...centredBox(x, y, 0.16), h: stackH, storeys: 0, tone: clamp01(baseTone - 0.15), paint, style, sub: true });
          // "Industrial area, with smoke coming out" (playtest 13, finding 7).
          // Emitted WITH the stack rather than placed independently, so a plume
          // can never end up hanging over open ground with nothing under it.
          if (template === "industrial"
            && hash2(seed ^ 0x50e7, x, y) < (styleCfg?.smokeDensity ?? 0)) {
            decor.push({ kind: "smoke", x, y, top: stackH, style,
              variant: hash2(seed ^ 0x5e11, x, y) });
          }
        }
      }
    }
    // Single-parcel regions keep the flat template field the tests and any
    // probe read; a carved block is honestly "mixed".
    region.template = region.parcels.length === 1 ? region.parcels[0].template : "mixed";
  }
  return { regions, instances, decor: withRoom(decor, instances, size) };
}

// A tower or a stack on a roof leaves no garden and no tank its ground; a mast stands on top of the tower, its tip as high as before.
// And where there is a tank there is no garden.
function withRoom(decor, instances, size) {
  const base = new Map(), above = new Map(), tanks = new Set();
  for (const b of instances) if (!b.sub) base.set(b.y * size + b.x, b); else for (const [x, y] of cellsUnder(b)) above.set(y * size + x, [...(above.get(y * size + x) ?? []), b]);
  for (const d of decor) if (d.kind === "tank") tanks.add(d.y * size + d.x);
  const out = [];
  for (const d of decor) {
    const key = d.y * size + d.x, b = base.get(key);
    if (d.kind === "garden" ? above.has(key) || tanks.has(key) : false) continue;
    if (ROOF_ROUND[d.kind] && above.has(key)) {
      const [x, z] = roundOnRoof(d, b), half = ROOF_ROUND[d.kind][2] || 0.025, under = above.get(key).filter((s) => x + half > s.x0 && x - half < s.x1 && z + half > s.z0 && z - half < s.z1);
      if (under.length) {
        const top = Math.max(...under.map((s) => (s.lift ?? 0) + s.h)), left = d.kind === "mast" ? d.top + d.h - top : 0;
        if (left >= 0.1) out.push({ ...d, top, h: left });
        continue;
      }
    }
    out.push(d);
  }
  return out;
}

// One window sheet and material per district style, so an industrial facade can
// carry factory glazing while a research block glows like a wall of monitors —
// the texture is per MATERIAL, so styles need their own mesh each (there are at
// most seven: six traits plus unstyled).
function blockMaterialFor(seed, styleKey, styleIdx) {
  // `vertexColors` needs the geometry to HAVE colours: asked for on a box that
  // had none, it once rendered every wall in the city pure black.
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const styleCfg = styleKey ? DISTRICT_STYLES?.[styleKey] : null;
  const windows = { ...WINDOWS, ...(styleCfg?.windows ?? {}) };
  if (WINDOWS) {
    const tex = new THREE.DataTexture(
      buildWindowData(seed ^ (styleIdx * 0x0101), windows, windows.scale ?? 1),
      WIN_TEX, WIN_TEX);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    mat.emissive = new THREE.Color(1, 1, 1);
    mat.emissiveMap = tex;
  }
  mat.userData.windows = !!WINDOWS;
  mat.userData.style = styleKey;
  return { mat, bay: FACADE.bay * (windows.scale ?? 1) };
}

// A pile of quads becoming one mesh.
function quadPile() {
  const position = [], normal = [], uv = [], color = [], paving = [], index = [];
  return {
    // Corners run anticlockwise seen from outside; uvs follow them.
    quad(corners, n, uvs, rgb, kind = null) {
      const base = position.length / 3;
      corners.forEach((c, i) => { position.push(...c); normal.push(...n); uv.push(...uvs[i]); color.push(...rgb); if (kind !== null) paving.push(kind); });
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    },
    geometry() {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
      if (paving.length) geo.setAttribute("paving", new THREE.Float32BufferAttribute(paving, 1));
      geo.setIndex(index);
      return geo;
    },
  };
}

// How high the next cell's building covers this wall: a wall nobody can see is
// not built, and one that rises above its neighbour starts at the neighbour's
// roof.
function coveredBy(next, b, [dx]) {
  if (!next) return null;
  const spans = dx ? next.z0 <= b.z0 + 1e-6 && next.z1 >= b.z1 - 1e-6
    : next.x0 <= b.x0 + 1e-6 && next.x1 >= b.x1 - 1e-6;
  return spans ? next : null;
}

const tonesOf = (b, seed) => (b.front ? FACADE.frontTones : FACADE.tones ? FACADE.tones[Math.floor(hash2(seed ^ 0x70e5, b.like ?? b.lot, 1) * FACADE.tones.length)] : [1, 1]);

// What relief.js asks of a wall: how many windows stand side by side on it, and which part of a bay is glass.
export function baysOn(b, [dx]) {
  const scale = DISTRICT_STYLES?.[b.style]?.windows?.scale ?? WINDOWS?.scale ?? 1, { x, w, y, h } = paneOf(scale, DISTRICT_STYLES?.[b.style]?.windows?.form);
  return { bays: Math.max(1, Math.round((dx ? b.z1 - b.z0 : b.x1 - b.x0) / (FACADE.bay * scale))), pane: { from: x / SLOT_TEX, to: (x + w) / SLOT_TEX, sill: y / SLOT_TEX, head: (y + h) / SLOT_TEX } };
}
// The colour a house is painted in, a little weathered.
export const paintOf = (b) => { const weather = 0.94 + b.tone * 0.12; return hexRgb(((b.style && DISTRICT_STYLES?.[b.style]?.walls) || WALLS)[b.paint]).map((c) => c * weather); };

export function keptIn(b, x, z, half) {
  const keep = (FACADE.roofKeep ?? 0) + half, within = (v, lo, hi) => (lo + keep > hi - keep ? (lo + hi) / 2 : Math.max(lo + keep, Math.min(hi - keep, v)));
  return [within(x, b.x0, b.x1), within(z, b.z0, b.z1)];
}
// Where on its cell a mast and a tank stand, and half of what they take; and the ground of a garden, GARDEN_H high.
export const ROOF_ROUND = { mast: [0.68, 0.36, 0], tank: [0.3, 0.66, 0.09] }, GARDEN_H = 0.05;
export const roundOnRoof = (d, b) => { const [x, z, half] = ROOF_ROUND[d.kind]; return keptIn(b, d.x + x, d.y + z, half); };
export function gardenBox(b) {
  const half = (lo, hi) => Math.min(0.29, (hi - lo) / 2 - (FACADE.roofKeep ?? 0)), [hx, hz, x, z] = [half(b.x0, b.x1), half(b.z0, b.z1), (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
  return { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz };
}

// Which pane of the sheet a place on a wall of this box shows, for whatever stands before that wall with the same windows (fronts.js): (along, high) -> uv.
const sheetAt = (b, seed) => [0x2b5f, 0x2b60].map((salt) => Math.floor(hash2(seed ^ salt, b.x, b.y) * SHEET_SLOTS));
export function paneUv(b, side, seed) {
  const [offU, offV] = sheetAt(b, seed), dir = FACES[side], { bays } = baysOn(b, dir), [from, to] = dir[0] ? [b.z0, b.z1] : [b.x0, b.x1], back = side === 0 || side === 3;
  return (l, y) => [(offU + side * 5 + bays * (back ? to - l : l - from) / (to - from)) / SHEET_SLOTS, (offV + y / FACADE.storey) / SHEET_SLOTS];
}

// The facade kit (specs/10, 4.2). From below: a plinth without windows, storeys
// of one window row each, a ledge under every third, a parapet. Windows are
// whole and of one size on every building; no wall stretches them.
function buildFacade(pile, b, next, rgb, bay, seed) {
  const { storey, ledge, plinthShade, ledgeShade, parapetShade } = FACADE;
  const lift = b.lift ?? 0, dark = [DARK_UV, DARK_UV];
  const shaded = (k) => rgb.map((c) => Math.min(1, c * k));
  // A house has a base and what stands on it, in two tones; which is the lighter one is its own.
  const [base, upper] = b.sub ? [1, 1] : tonesOf(b, seed);
  const [offU, offV] = sheetAt(b, seed);
  wallsOf(b).forEach(([[ax, az], [bx, bz], dir], side) => {
    const bays = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / bay));
    const cover = coveredBy(next[side], b, dir);
    const strip = (y0, y1, shade, v0 = null, v1 = null) => {
      const u0 = (offU + side * 5) / SHEET_SLOTS, u1 = u0 + bays / SHEET_SLOTS;
      const uvs = v0 === null ? [dark, dark, dark, dark] : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      pile.quad([[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], [dir[0], 0, dir[1]], uvs, shaded(shade));
    };
    if (!b.storeys) { strip(lift, lift + b.h, 1); return; }
    const first = cover ? Math.min(b.storeys, cover.storeys) : 0;
    for (let s = first; s < b.storeys; s++) {
      const y = lift + s * storey, row = offV + s;
      if (s === 0 && !b.sub) { strip(y, y + storey, plinthShade * base); continue; }
      const cutIn = s % 3 === 0 ? ledge : 0;
      if (cutIn) strip(y, y + ledge, ledgeShade);
      strip(y + cutIn, y + storey, s < (b.front?.out?.from ?? 0) ? base * FACADE.plinthShade : upper, (row + cutIn / storey) / SHEET_SLOTS, (row + 1) / SHEET_SLOTS);
    }
    const eaves = lift + b.storeys * storey;
    if (lift + b.h > eaves + 1e-6 && !(cover && cover.h >= b.h)) strip(eaves, lift + b.h, parapetShade);
  });
  const top = lift + b.h, c = b.cut ?? 0, flat = (z1, z0, in1, in0) => pile.quad([[b.x0 + in1, top, z1], [b.x1 - in1, top, z1], [b.x1 - in0, top, z0], [b.x0 + in0, top, z0]],
    [0, 1, 0], [dark, dark, dark, dark], shaded(FACADE.roofShade));
  if (c) { flat(b.z1, b.z1 - c, c, 0); flat(b.z0 + c, b.z0, 0, c); }
  flat(b.z1 - c, b.z0 + c, 0, 0);
}

// Building mass over the massing descriptors, plus the decoration meshes.
export function buildBlocks(tiles, size, seed, districts = null) {
  if (!WALLS || !FACADE) throw new Error("terrain3d: setTerrainTokens() was never called");
  const { instances, decor } = blockMassing(tiles, size, seed, districts);
  if (!instances.length) return null;
  const group = new THREE.Group();
  group.userData.boxes = instances;
  group.userData.decor = decor;

  const byStyle = new Map(), baseAt = new Map();
  for (const inst of instances) {
    const key = inst.style ?? "";
    if (!byStyle.has(key)) byStyle.set(key, []);
    byStyle.get(key).push(inst);
    if (!inst.sub) baseAt.set(inst.y * size + inst.x, inst);
  }
  let styleIdx = 0;
  for (const [styleKey, list] of byStyle) {
    const { mat, bay } = blockMaterialFor(seed, styleKey || null, styleIdx++);
    const pile = quadPile();
    for (const b of list) {
      const next = b.sub ? [] : FACES.map(([dx, dy]) =>
        (b.x + dx < 0 || b.x + dx >= size ? null : baseAt.get((b.y + dy) * size + b.x + dx)));
      buildFacade(pile, b, next, paintOf(b), bay, seed);
    }
    const mesh = new THREE.Mesh(pile.geometry(), mat);
    // Named, because the tests used to find building mass by the material's
    // `vertexColors` flag — the very flag that painted it black.
    mesh.userData.role = "mass";
    mesh.userData.boxes = list.length;
    mesh.castShadow = false;
    group.add(mesh);
  }

  // ── The decoration meshes (playtest 5) ──
  const kinds = new Map();
  for (const d of decor) {
    if (!kinds.has(d.kind)) kinds.set(d.kind, []);
    kinds.get(d.kind).push(d);
  }
  // What stands on a roof keeps clear of the band along its edges (relief.js).
  const onRoof = (d) => roundOnRoof(d, baseAt.get(d.y * size + d.x));
  // Balconies expand to one slab per floor before instancing.
  const balconies = [];
  for (const b of kinds.get("balcony") ?? []) {
    for (let f = 1; f <= b.floors; f++) {
      balconies.push({ ...b, fy: (f + 1) * FACADE.storey });
    }
  }
  const styleHex = (d, field, fallback) =>
    (d.style && DISTRICT_STYLES?.[d.style]?.[field]) || fallback;

  if (ROOF_DECOR) {
    const masts = kinds.get("mast") ?? [];
    if (masts.length) {
      const mast = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.03, 1, 0.03), lambert(ROOF_DECOR.mast), masts.length);
      const tip = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.05, 0.05, 0.05),
        lamplike(ROOF_DECOR.beacon),
        masts.length);
      for (let i = 0; i < masts.length; i++) {
        const d = masts[i];
        const [mx, mz] = onRoof(d);
        put(mast, i, mx, d.top + d.h / 2, mz, 1, d.h, 1);
        put(tip, i, mx, d.top + d.h + 0.02, mz);
      }
      mast.instanceMatrix.needsUpdate = true; tip.instanceMatrix.needsUpdate = true;
      group.add(mast, tip);
    }
    const tanks = kinds.get("tank") ?? [];
    if (tanks.length) {
      const tank = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.14, 7), lambert(ROOF_DECOR.tank), tanks.length);
      for (let i = 0; i < tanks.length; i++) {
        const d = tanks[i];
        const [tx, tz] = onRoof(d);
        put(tank, i, tx, d.top + 0.07, tz);
      }
      tank.instanceMatrix.needsUpdate = true;
      group.add(tank);
    }
  }
  const gardens = kinds.get("garden") ?? [];
  if (gardens.length) {
    const hex = styleHex(gardens[0].style ? gardens[0] : { style: "residential" }, "garden", null)
      ?? DISTRICT_STYLES?.residential?.garden;
    if (hex) {
      const garden = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, GARDEN_H, 1), lambert(hex), gardens.length);
      for (let i = 0; i < gardens.length; i++) {
        const d = gardens[i];
        const g = gardenBox(baseAt.get(d.y * size + d.x));
        put(garden, i, (g.x0 + g.x1) / 2, d.top + GARDEN_H / 2, (g.z0 + g.z1) / 2, g.x1 - g.x0, 1, g.z1 - g.z0);
      }
      garden.instanceMatrix.needsUpdate = true;
      group.add(garden);
    }
  }
  if (balconies.length) {
    const hex = DISTRICT_STYLES?.residential?.balcony;
    if (hex) {
      const slab = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.5, 0.035, 0.5), lambert(hex), balconies.length);
      for (let i = 0; i < balconies.length; i++) {
        const b = balconies[i];
        put(slab, i,
          ...onWall(b, b.fy, 0.05), b.dirX ? 0.2 : 1, 1, b.dirZ ? 0.2 : 1);
      }
      slab.instanceMatrix.needsUpdate = true;
      group.add(slab);
    }
  }
  // DC-2's neon is emitted by the massing and drawn by dressing.js, as signs.
  // DC-2: industrial pipe runs — a vertical line up the facade with a stub
  // elbow near the top. Utility, not decoration: the works worn outside.
  const pipes = kinds.get("pipes") ?? [];
  if (pipes.length) {
    const hex = DISTRICT_STYLES?.industrial?.pipes;
    if (hex) {
      const run = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1), lambert(hex), pipes.length);
      const stub = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1), lambert(hex), pipes.length);
      for (let i = 0; i < pipes.length; i++) {
        const d = pipes[i];
        const off = 0.18 + d.variant * 0.5;   // where along the face it climbs
        const px = d.x + 0.5 + d.dirX * (d.wall + 0.03) + (d.dirX ? 0 : (off - 0.5) * 0.6);
        const pz = d.y + 0.5 + d.dirZ * (d.wall + 0.03) + (d.dirZ ? 0 : (off - 0.5) * 0.6);
        put(run, i, px, d.top * 0.5, pz, 0.05, d.top * 0.96, 0.05);
        put(stub, i,
          px + (d.dirZ ? 0.09 : 0), d.top * (0.62 + d.variant * 0.25),
          pz + (d.dirX ? 0.09 : 0),
          d.dirX ? 0.05 : 0.2, 0.05, d.dirZ ? 0.05 : 0.2);
      }
      run.instanceMatrix.needsUpdate = true;
      stub.instanceMatrix.needsUpdate = true;
      group.add(run, stub);
    }
  }
  // SMOKE (playtest 13, finding 7). Where each plume starts; atmosphere.js draws
  // them, off the world tick.
  const smokes = kinds.get("smoke") ?? [];
  if (smokes.length) {
    const hex = DISTRICT_STYLES?.industrial?.smoke;
    if (hex) {
      group.userData.smoke = smokes.map((d) => ({ x: d.x + 0.5, y: d.top, z: d.y + 0.5, phase: d.variant, hex }));
    }
  }

  const shopfronts = kinds.get("shopfront") ?? [];
  if (shopfronts.length) {
    // Bucketed by style so a residential café strip and a commercial neon
    // strip carry their own colour.
    const byStyle = new Map();
    for (const d of shopfronts) {
      if (!styleHex(d, "shopfront", null)) continue;
      if (!byStyle.has(d.style)) byStyle.set(d.style, []);
      byStyle.get(d.style).push(d);
    }
    // Sized to a person: a dim window at street level and an awning over the
    // frontage. The lit sign above head height is dressing.js's.
    const wide = (d, w) => (d.dirX ? [0.02, w] : [w, 0.02]);
    for (const list of byStyle.values()) {
      const hex = styleHex(list[0], "shopfront", null);
      const glass = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.12, 1), lamplike(hex, FACADE.shopGlass), list.length);
      const awning = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.012, 1), lambert(styleHex(list[0], "accent", FACADE.awning)), list.length);
      for (let i = 0; i < list.length; i++) {
        const d = list[i];
        const [gx, gz] = wide(d, 0.5);
        put(glass, i, ...onWall(d, 0.12, 0), gx, 1, gz);
        put(awning, i, ...onWall(d, 0.215, 0.055), d.dirX ? 0.11 : 0.56, 1, d.dirX ? 0.56 : 0.11);
      }
      for (const m of [glass, awning]) { m.instanceMatrix.needsUpdate = true; group.add(m); }
    }
  }

  // Front doors nobody can use (D75/Q71): dark, shut, no glow, no ring. The
  // doors that open are the lit kiosks.
  const boxesOn = (list, hex, size3, y, out, along = () => 0) => {
    if (!list.length) return;
    const [w, h, deep] = size3;
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lambert(hex), list.length);
    list.forEach((d, i) => put(mesh, i, ...onWall(d, y, out, along(d)),
      d.dirX ? deep : w, h, d.dirX ? w : deep));
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  };
  const { door } = FACADE, doors = kinds.get("door") ?? [];
  const frames = new Map();
  for (const d of doors) {
    const hex = styleHex(d, "accent", FACADE.doorFrame);
    frames.set(hex, [...(frames.get(hex) ?? []), d]);
  }
  for (const [hex, list] of frames) boxesOn(list, hex, [door.width + 0.03, door.height + 0.055, 0.02], (door.height + 0.055) / 2, 0);
  boxesOn(doors, FACADE.doorLeaf, [door.width, door.height, 0.028], door.height / 2 + 0.036, 0);
  boxesOn(kinds.get("bin") ?? [], FACADE.bin, [0.06, 0.08, 0.05], 0.076, 0.04, (d) => d.along);
  return group;
}

// ── Street clutter (playtest 3, finding 3 — the deferred half) ─────────────
// The reference city is CLUTTERED at ground level: crates, drums, ducting,
// dumped tarps. Purely cosmetic set dressing, deterministic per seed like
// everything else here.
//
// THE HONESTY RULE APPLIES HARDEST HERE. Gameplay is flat 2D cells with
// entities at cell CENTRES, so clutter (a) only lands on alleys, yards and
// rough ground — streets stay clear because they are the navigation surface,
// (b) sits OFF the cell centre so it can never cover a standing agent, and
// (c) stays knee-high so it cannot read as an obstacle the simulation does
// not model.

export const CLUTTER_TILES = new Set([2, 8, 9]);
export const CLUTTER_KINDS = ["crate", "barrel", "vent", "tarp"];
// The exclusion ring around a cell centre, in cell units. Entities stand at
// the centre; nothing decorative may sit within this radius of one.
export const CLUTTER_CLEARANCE = 0.2;

// Pure placement, split from the mesh build so it is testable without
// inspecting instance matrices. Offsets are drawn from [CLEARANCE+0.06, 0.38]
// and pushed to one side per axis, so every prop keeps the clearance ring by
// construction rather than by luck.
export function looseIn(tiles, size, seed, density, built) {
  const quarter = (x, z) => `${Math.floor(x * 2)},${Math.floor(z * 2)}`, taken = new Set(built.flatMap((t) => t.quarters.map(([x, z]) => quarter(x, z))));
  return clutterPlacements(tiles, size, seed, density).filter((c) => !taken.has(quarter(c.x + 0.5 + c.dx, c.y + 0.5 + c.dz)));
}
export function clutterPlacements(tiles, size, seed, density) {
  const out = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!CLUTTER_TILES.has(tiles[y * size + x])) continue;
      if (hash2(seed ^ 0xc1a7, x, y) >= density) continue;
      const n = hash2(seed ^ 0x5eed, x, y) < 0.35 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const salt = k * 0x101;
        out.push({
          x, y,
          kind: CLUTTER_KINDS[Math.floor(hash2((seed + salt) ^ 0x9a11, x, y) * CLUTTER_KINDS.length) % CLUTTER_KINDS.length],
          dx: (hash2((seed + salt) ^ 0x0ff1, x, y) < 0.5 ? -1 : 1)
            * (CLUTTER_CLEARANCE + 0.06 + hash2((seed + salt) ^ 0x0ff2, x, y) * 0.12),
          dz: (hash2((seed + salt) ^ 0x0ff3, x, y) < 0.5 ? -1 : 1)
            * (CLUTTER_CLEARANCE + 0.06 + hash2((seed + salt) ^ 0x0ff4, x, y) * 0.12),
          rot: hash2((seed + salt) ^ 0x0ff5, x, y) * Math.PI * 2,
          s: 0.8 + hash2((seed + salt) ^ 0x0ff6, x, y) * 0.4,
        });
      }
    }
  }
  return out;
}

// Base geometry per kind: footprint and height in cell units. Re-sized for
// the D60 world scale (figures at 1/8 of a cell): a crate is about one
// figure-height, a drum is chest-high — props keep their human proportions
// while the city towers over everyone.
const CLUTTER_GEO = {
  crate: () => new THREE.BoxGeometry(0.1, 0.1, 0.1),
  barrel: () => new THREE.CylinderGeometry(0.032, 0.035, 0.095, 7),
  vent: () => new THREE.BoxGeometry(0.15, 0.06, 0.11),
  tarp: () => new THREE.BoxGeometry(0.18, 0.045, 0.15),
};
const CLUTTER_BASE_H = { crate: 0.1, barrel: 0.095, vent: 0.06, tarp: 0.045 };

// ── Parks (playtest 13, finding 7) ─────────────────────────────────────────
// "Residential areas should have some parks." Residential was the one district
// whose identity was carried almost entirely by window temperature — a warm
// glow and nothing on the ground. A park is the cheapest thing that says
// somebody LIVES here rather than works here.
//
// Grown on OPEN and YARD ground only. Never on roads (they are the playfield),
// never on building mass, and never on a door cell — a tree in a doorway is
// exactly the class of prop the clutter clearance rule exists to prevent.
export const PARK_TILES = [0, 8];      // T_OPEN, T_YARD

export function parkPlacements(tiles, size, seed, districts = null) {
  if (!districts?.owner || !districts?.traits) return [];
  const out = [];
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      if (styleAt(districts, size, x, y) !== "residential") continue;
      const t = tiles[y * size + x];
      if (!PARK_TILES.includes(t)) continue;
      const cfg = DISTRICT_STYLES?.residential?.park;
      if (!cfg) continue;
      if (hash2(seed ^ 0x9a4c, x, y) >= (cfg.density ?? 0)) continue;
      // Two or three trees per cell, off-centre and never all in a line, plus
      // a path stripe on about a third of them so a park reads as somewhere
      // people walk rather than a green square.
      const trees = [];
      const n = 2 + (hash2(seed ^ 0x7ee5, x, y) < 0.45 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const hx = hash2(seed ^ (0x1100 + i * 7), x, y);
        const hz = hash2(seed ^ (0x2200 + i * 13), x, y);
        trees.push({
          dx: -0.34 + hx * 0.68, dz: -0.34 + hz * 0.68,
          s: 0.7 + hash2(seed ^ (0x3300 + i), x, y) * 0.6,
          alt: hash2(seed ^ (0x4400 + i), x, y) < 0.4,
        });
      }
      // Shrubs in the corners and low hedges along the edges, both below a man's knee and none of them near the middle of the
      // cell, where people stand: nothing here is cover, and nothing looks like it.
      const shrubs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].filter((_, i) => hash2(seed ^ (0x5500 + i), x, y) < cfg.shrubs)
        .map(([cx, cz], i) => ({ dx: cx * (0.3 + hash2(seed ^ (0x6600 + i), x, y) * 0.08), dz: cz * (0.3 + hash2(seed ^ (0x7700 + i), x, y) * 0.08), s: 0.7 + hash2(seed ^ (0x8800 + i), x, y) * 0.5 }));
      const hedges = [[0, -1], [1, 0], [0, 1], [-1, 0]].filter(([ex, ez], i) => tiles[(y + ez) * size + x + ex] !== t && hash2(seed ^ (0x9900 + i), x, y) < cfg.hedges).map(([ex, ez]) => ({ ex, ez }));
      out.push({ x, y, trees, shrubs, hedges, path: hash2(seed ^ 0x5c0f, x, y) < 0.34 });
    }
  }
  return out;
}

// A man is 0.182 high.
export const SHRUB_H = 0.075, HEDGE_H = 0.06;
const LAWN_LIFT = 0.012, PATH_LIFT = 0.008, LAWN_INSET = 0.04, PATH_HALF = 0.06;

// The lawn's four corners (north-west, south-west, south-east, north-east) and
// its path, ON the relief of their cell.
function lawnHeights(tiles, size, seed, x, y) {
  const at = (cx, cy) => heightAt(tiles, size, seed, cx, cy) + LAWN_LIFT;
  const h00 = at(x, y), h01 = at(x, y + 1), h11 = at(x + 1, y + 1), h10 = at(x + 1, y);
  const mean = (h00 + h01 + h11 + h10) / 4;
  return { h00, h01, h11, h10, mean, path: mean + PATH_LIFT };
}

export function buildParks(tiles, size, seed, districts = null) {
  const cfg = DISTRICT_STYLES?.residential?.park;
  const spots = parkPlacements(tiles, size, seed, districts);
  if (!cfg || !spots.length) return null;
  const group = new THREE.Group();

  // Lawn: one merged quad set, laid a hair above the ground so it wins the
  // depth fight with the tile beneath it without z-fighting.
  // FOLLOW THE GROUND. A flat quad at a constant height is buried by the
  // terrain's own relief: a YARD cell sits at 0.05 and the first cut laid the
  // lawn at 0.012, so every park on a yard was underground and the ones on open
  // ground showed as thin strips where the noise dipped below the quad. Found
  // by recolouring the lawn magenta and looking — it renders "wrong but
  // plausibly" in the intended green.
  const lawnPos = [];
  const pathPos = [];
  for (const p of spots) {
    const x0 = p.x + LAWN_INSET, x1 = p.x + 1 - LAWN_INSET;
    const z0 = p.y + LAWN_INSET, z1 = p.y + 1 - LAWN_INSET;
    // The cell's four lattice corners, so the lawn sits ON the relief rather
    // than through it.
    const { h00, h01, h11, h10, mean, path: hm } = lawnHeights(tiles, size, seed, p.x, p.y);
    lawnPos.push(x0, h00, z0, x0, h01, z1, x1, h11, z1,
      x0, h00, z0, x1, h11, z1, x1, h10, z0);
    if (p.path) {
      const a = p.y + 0.5 - PATH_HALF, b = p.y + 0.5 + PATH_HALF;
      pathPos.push(x0, hm, a, x0, hm, b, x1, hm, b,
        x0, hm, a, x1, hm, b, x1, hm, a);
    }
    p.groundH = mean;
  }
  const quads = (positions, hex) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const normals = new Float32Array(positions.length);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    return new THREE.Mesh(geo, lambert(hex));
  };
  group.add(quads(lawnPos, cfg.lawn));
  if (pathPos.length) group.add(quads(pathPos, cfg.path));

  // Trees: trunk plus a two-tone canopy, instanced per colour so a stand of
  // them is three draw calls rather than one per tree.
  const all = spots.flatMap((p) => p.trees.map((t) => ({ ...t, x: p.x, y: p.y, g: p.groundH ?? 0 })));
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.022, 0.03, 1, 5), lambert(cfg.trunk), all.length);
  const main = all.filter((t) => !t.alt), alt = all.filter((t) => t.alt);
  const canopy = (list, hex) => {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1, 1, 6), lambert(hex), list.length);
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      put(m, i, t.x + 0.5 + t.dx, t.g + 0.16 * t.s + 0.11 * t.s,
        t.y + 0.5 + t.dz, 0.13 * t.s, 0.26 * t.s, 0.13 * t.s);
    }
    m.instanceMatrix.needsUpdate = true;
    return m;
  };
  for (let i = 0; i < all.length; i++) {
    const t = all[i];
    put(trunks, i, t.x + 0.5 + t.dx, t.g + 0.08 * t.s, t.y + 0.5 + t.dz, 1, 0.16 * t.s, 1);
  }
  trunks.instanceMatrix.needsUpdate = true;
  group.add(trunks);
  const a = canopy(main, cfg.foliage), b = canopy(alt, cfg.foliageAlt);
  if (a) group.add(a);
  if (b) group.add(b);
  const shrubs = spots.flatMap((p) => p.shrubs.map((b) => ({ ...b, x: p.x + 0.5 + b.dx, z: p.y + 0.5 + b.dz, g: p.groundH })));
  const low = (geometry, hex, list) => {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(geometry, lambert(hex), list.length);
    list.forEach((b, i) => put(mesh, i, ...b));
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  };
  low(new THREE.IcosahedronGeometry(1, 0), cfg.shrub, shrubs.flatMap((b) => [[0, 0, 1], [0.045, 0.02, 0.75], [-0.02, 0.045, 0.7]].map(([ox, oz, k]) => [b.x + ox * b.s, b.g + SHRUB_H * 0.42 * k * b.s, b.z + oz * b.s, 0.042 * k * b.s, SHRUB_H * 0.55 * k * b.s, 0.042 * k * b.s])));
  // In two pieces, so that there is always a way through.
  low(new THREE.BoxGeometry(1, 1, 1), cfg.hedge, spots.flatMap((p) => p.hedges.flatMap(({ ex, ez }) => [-0.26, 0.26].map((along) => [p.x + 0.5 + ex * 0.42 + (ex ? 0 : along), p.groundH + HEDGE_H / 2, p.y + 0.5 + ez * 0.42 + (ez ? 0 : along), ex ? 0.05 : 0.3, HEDGE_H, ez ? 0.05 : 0.3]))));
  for (const m of group.children) m.userData.role = "park";
  // What the wind moves: see SWAY in citylook.js.
  for (const m of [a, b]) if (m) m.userData.leaves = true;
  return group;
}

// `built`: what stands in yards (yards.js); a crate gives way to it.
export function buildClutter(tiles, size, seed, built = []) {
  if (!CLUTTER) return null;
  const placements = looseIn(tiles, size, seed, CLUTTER.density ?? 0.55, built);
  if (!placements.length) return null;
  const byKind = {};
  for (const p of placements) (byKind[p.kind] ??= []).push(p);
  const group = new THREE.Group();
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3(), scl = new THREE.Vector3();
  const quat = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const [kind, list] of Object.entries(byKind)) {
    const mesh = new THREE.InstancedMesh(
      CLUTTER_GEO[kind](),
      new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(...hexRgb(CLUTTER[kind])) }),
      list.length);
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      quat.setFromAxisAngle(up, p.rot);
      pos.set(p.x + 0.5 + p.dx, (CLUTTER_BASE_H[kind] * p.s) / 2, p.y + 0.5 + p.dz);
      scl.set(p.s, p.s, p.s);
      m.compose(pos, quat, scl);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = false;
    group.add(mesh);
  }
  return group;
}

// ── Road dressing (playtest 5) ─────────────────────────────────────────────
// "The gray streets need to be proper streets": 2-lane streets with centre
// dashes, 4-lane transit avenues with a double centre line and lane dashes,
// and kerbside lamp posts — some lit, some dead, some blinking. Same honesty
// contract as the clutter: markings are paint (flat), lamps stand OFF cell
// centres, and none of it implies anything the simulation does not model.

export const STREET_TILE = 1;
export const TRANSIT_TILE = 6;
const lineHeight = (t) => (t === TRANSIT_TILE ? 0.062 : 0.042);   // above the relief
// Sidewalk width in cell units. Sized by the D60 ruling: the agent walks it
// alongside three OTHERS — four 8x-scaled figures abreast (4 x 0.4 x 0.125).
export const SIDEWALK_W = 0.2;
export const LAMP_KERB = 0.38;       // perpendicular offset — ON the sidewalk
                                     // (0.30..0.50 from the centre line) and
                                     // outside the clearance ring

const CROSSING_DEEP = 0.2, CROSSING_LANES = [-0.24, -0.12, 0, 0.12, 0.24];

const isRoad = (tiles, size, x, y) => {
  if (x < 0 || y < 0 || x >= size || y >= size) return false;
  const t = tiles[y * size + x];
  return t === STREET_TILE || t === TRANSIT_TILE;
};

const isJunction = (tiles, size, x, y) => isRoad(tiles, size, x, y)
  && (isRoad(tiles, size, x - 1, y) || isRoad(tiles, size, x + 1, y))
  && (isRoad(tiles, size, x, y - 1) || isRoad(tiles, size, x, y + 1));

// Pure: where the paint, the kerbs and the posts go. Markings carry an axis
// (0 = the road runs east-west, 1 = north-south) and a lane offset;
// intersections get no paint, which is also what real intersections do.
// Playtest 6 ("streets need to be much more refined"): a street cell is a
// full 4-lane carriageway now — double solid centre line plus a dash per
// outer lane — a transit avenue adds solid edge lines on top, and every road
// edge that borders non-road gets a SIDEWALK strip.
export function roadFeatures(tiles, size, seed, road) {
  const all = { markings: [], lamps: [], sidewalks: [], corners: [] };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cell = roadCell(tiles, size, seed, road, x, y);
      if (!cell) continue;
      for (const kind of Object.keys(all)) all[kind].push(...cell[kind]);
    }
  }
  return all;
}

// One cell of the above, or null off the road. Everything it holds stays inside
// the cell, which is what lets surfaceHeightAt ask about a single one.
function roadCell(tiles, size, seed, road, x, y) {
  const t = tiles[y * size + x];
  if (t !== STREET_TILE && t !== TRANSIT_TILE) return null;
  const markings = [];
  const lamps = [];
  const sidewalks = [];
  const corners = [];
  const { litShare, blinkShare, lampGap, warmShare = 0.7 } = road;
  const ew = isRoad(tiles, size, x - 1, y) || isRoad(tiles, size, x + 1, y);
  const ns = isRoad(tiles, size, x, y - 1) || isRoad(tiles, size, x, y + 1);
  const axis = ew && !ns ? 0 : ns && !ew ? 1 : -1;
  const yLift = lineHeight(t);

  // Sidewalks hug every edge that faces off the road — intersections
  // included, which is what keeps the kerb line continuous around
  // corners.
  for (const [dx, dy] of FACES) {
    if (isRoad(tiles, size, x + dx, y + dy)) continue;
    sidewalks.push({ x, y, dx, dy, h: yLift - 0.006 });
  }

  // The pavement turns the corner: where two streets meet, the square between
  // the two kerbs belongs to it.
  for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    if (isRoad(tiles, size, x + dx, y) && isRoad(tiles, size, x, y + dy)
      && !isRoad(tiles, size, x + dx, y + dy)) corners.push({ x, y, dx, dy, h: yLift - 0.006 });
  }

  if (axis >= 0) {
    const [ax, ay] = axis === 0 ? [1, 0] : [0, 1];
    // Stripes across the mouth of every junction arm.
    const mouths = [-1, 1].filter((end) => isJunction(tiles, size, x + ax * end, y + ay * end));
    for (const end of mouths) {
      for (const lane of CROSSING_LANES) {
        markings.push({ x, y, axis, lane, len: CROSSING_DEEP, along: end * (0.5 - CROSSING_DEEP / 2), solid: 0, crossing: 1, h: yLift });
      }
    }
    // Lines stop short of a crossing.
    const from = mouths.includes(-1) ? -0.5 + CROSSING_DEEP + 0.05 : -0.5;
    const to = mouths.includes(1) ? 0.5 - CROSSING_DEEP - 0.05 : 0.5;
    const solid = (lane) => markings.push({ x, y, axis, lane, len: to - from, along: (from + to) / 2, solid: 1, h: yLift });
    const dash = (lane, along) => {
      if (along - 0.13 >= from && along + 0.13 <= to) markings.push({ x, y, axis, lane, len: 0.26, along, solid: 0, h: yLift });
    };
    if (t === TRANSIT_TILE) {
      // An avenue, 4 lanes: double solid centre line, a dash per outer lane,
      // solid edge lines.
      for (const lane of [-0.03, 0.03, -0.38, 0.38]) solid(lane);
      dash(-0.21, 0); dash(0.21, 0);
    } else {
      // A street, 2 lanes (D75, which revises the four of playtest 6): one
      // broken centre line. Four lanes were each narrower than a car.
      dash(0, -0.25); dash(0, 0); dash(0, 0.25);
    }
  }

  // Lamps stand by rule (specs/10, 5.2): one each lampGap cells along the street,
  // on alternating sides, none on a junction. Only which of them are broken is
  // chance.
  if (axis >= 0) {
    const [along, row] = axis === 0 ? [x, y] : [y, x];
    const start = hash2(seed ^ 0x1a90, row, axis) * lampGap;
    const n = Math.ceil((along - start) / lampGap), at = start + n * lampGap;
    if (at < along + 1) {
      const r = hash2(seed ^ 0x57a7, x, y);
      const state = r < litShare ? "lit"
        : r < litShare + blinkShare
          ? (hash2(seed ^ 0x0b1b, x, y) < 0.5 ? "blinkA" : "blinkB")
          : "off";
      const warm = hash2(seed ^ 0x3a3a, x, y) < warmShare;
      const side = (n % 2 ? 1 : -1) * LAMP_KERB, off = at - along - 0.5;
      lamps.push({ x, y, dx: axis === 0 ? off : side, dz: axis === 0 ? side : off, state, warm, h: yLift - 0.006 });
    }
  }
  return { markings, lamps, sidewalks, corners };
}

// Drawn thickness of kerbs and paint, shared by the meshes and by
// surfaceHeightAt.
const KERB_THICK = 0.012, PAINT_THICK = 0.008, PAINT_WIDTH = 0.045;

// Proportioned for 1/8-cell figures (playtest 12): a lamp is ~5 figure
// heights, which is what a street light actually is.
export const LAMP_H = 0.5;
// How far the head hangs out over the road from its post.
const LAMP_ARM = 0.09;
export function lampReach(l) {
  return Math.abs(l.dx) >= Math.abs(l.dz) && Math.abs(Math.abs(l.dx) - LAMP_KERB) < 1e-9
    ? { ax: -Math.sign(l.dx) * LAMP_ARM, az: 0 } : { ax: 0, az: -Math.sign(l.dz) * LAMP_ARM };
}

// The meshes. One instanced mesh per material; the blinking lamps' glowing
// parts land in two groups (A and B, opposite phases) that the scene toggles
// per frame — a city where every faulty tube blinks in unison reads as a
// stage set.
// Paving (specs/10, 3.3): slabs with dark joints in one of three tones, on the
// pavement, on its corners, and on the frontage — the strip between the kerb
// and the walls. The frontage has a tone of its own, because nobody can walk on
// it: its cell is a building.
const SLAB = 0.25, PAVING_SLABS = 8, SLAB_TEX = 16;
function buildPavingData(seed) {
  const n = PAVING_SLABS * SLAB_TEX, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const joint = x % SLAB_TEX === 0 || y % SLAB_TEX === 0;
      const tone = ROAD.slabTones[Math.floor(hash2(seed, Math.floor(x / SLAB_TEX), Math.floor(y / SLAB_TEX)) * 3) % 3];
      const v = Math.round(255 * (joint ? ROAD.slabJoint : tone));
      data.set([v, v, v, 255], (y * n + x) * 4);
    }
  }
  return { data, size: n };
}

function buildPaving(tiles, size, sidewalks, corners, districts) {
  const walked = quadPile(), front = quadPile();
  const flat = (pile, x0, x1, z0, z1, y, rgb, kind) => {
    const at = (x, z) => [x / (SLAB * PAVING_SLABS), z / (SLAB * PAVING_SLABS)];
    pile.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0],
      [at(x0, z1), at(x1, z1), at(x1, z0), at(x0, z0)], rgb, kind);
  };
  const toneOf = (hexes, laid = "slabs") => {
    const [paving, frontage] = hexes.map(hexRgb);
    return { kind: PAVING_KINDS.indexOf(laid), paving, frontage, edge: paving.map((c) => Math.min(1, c * ROAD.kerbShade)) };
  };
  const plain = toneOf([ROAD.sidewalk, ROAD.frontage]);
  const byStyle = new Map(Object.entries(DISTRICT_STYLES ?? {}).map(([k, v]) => [k, toneOf(v.paving, v.laid)]));
  const toneAt = (x, y) => byStyle.get(styleAt(districts, size, x, y)) ?? plain;
  // One strip along a cell edge, from `near` to `far` cells off its centre.
  const strip = (pile, s, near, far, y, rgb, kind) => {
    const cx = s.x + 0.5, cz = s.y + 0.5;
    const [a, b] = [near, far].map((d) => (s.dx ? cx + s.dx * d : cz + s.dy * d)).sort((m, n) => m - n);
    if (s.dx) flat(pile, a, b, cz - 0.5, cz + 0.5, y, rgb, kind); else flat(pile, cx - 0.5, cx + 0.5, a, b, y, rgb, kind);
  };
  for (const s of sidewalks) {
    const top = s.h + KERB_THICK / 2, { paving, frontage, edge, kind } = toneAt(s.x, s.y);
    strip(walked, s, 0.5 - SIDEWALK_W, 0.5, top, paving, kind);
    // The kerb stone: the street side of the pavement, a light edge going down.
    const k = 0.5 - SIDEWALK_W, cx = s.x + 0.5 + s.dx * k, cz = s.y + 0.5 + s.dy * k;
    const [px, pz] = [Math.abs(s.dy) * 0.5, Math.abs(s.dx) * 0.5];
    const ends = wallsOf({ x0: cx - px, x1: cx + px, z0: cz - pz, z1: cz + pz }).find(([, , [nx, nz]]) => nx === -s.dx && nz === -s.dy);
    const uv = [0.5 / (PAVING_SLABS * SLAB_TEX) * 5, 0.5 / (PAVING_SLABS * SLAB_TEX) * 5];
    const [[ax, az], [bx, bz]] = ends;
    walked.quad([[ax, 0, az], [bx, 0, bz], [bx, top, bz], [ax, top, az]], [-s.dx, 0, -s.dy], [uv, uv, uv, uv], edge, kind);
    const nx = s.x + s.dx, ny = s.y + s.dy;
    if (nx >= 0 && ny >= 0 && nx < size && ny < size && tiles[ny * size + nx] === BLOCK_TILE) {
      strip(front, s, 0.5, 0.5 + SETBACK + 0.01, top, frontage, kind);
    }
  }
  for (const c of corners) {
    const cx = c.x + 0.5, cz = c.y + 0.5, inner = 0.5 - SIDEWALK_W;
    const [x0, x1] = [cx + c.dx * inner, cx + c.dx * 0.5].sort((m, n) => m - n);
    const [z0, z1] = [cz + c.dy * inner, cz + c.dy * 0.5].sort((m, n) => m - n);
    const { paving, kind } = toneAt(c.x, c.y);
    flat(walked, x0, x1, z0, z1, c.h + KERB_THICK / 2, paving, kind);
  }
  const { data, size: n } = buildPavingData(0x51ab);
  const map = new THREE.DataTexture(data, n, n);
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.NearestFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true; map.needsUpdate = true;
  return [[walked, "pavement"], [front, "frontage"]].map(([pile, role]) => {
    const mesh = new THREE.Mesh(pile.geometry(), new THREE.MeshLambertMaterial({ map, vertexColors: true }));
    mesh.userData.role = role;
    return mesh;
  });
}

export function buildRoads(tiles, size, seed, districts = null) {
  if (!ROAD) return null;
  const { markings, lamps, sidewalks, corners } = roadFeatures(tiles, size, seed, ROAD);
  if (!markings.length && !lamps.length && !sidewalks.length) return null;
  const group = new THREE.Group();
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3(), scl = new THREE.Vector3();
  const quat = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const basic = (hex, opacity) => new THREE.MeshBasicMaterial({
    ...(hex ? { color: new THREE.Color().setRGB(...hexRgb(hex)) } : {}),
    ...(opacity !== undefined
      ? { transparent: true, opacity, depthWrite: false } : {}),
  });

  if (sidewalks.length && ROAD.sidewalk) group.add(...buildPaving(tiles, size, sidewalks, corners, districts));

  if (markings.length) {
    const paint = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, PAINT_THICK, 1),
      new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(...hexRgb(ROAD.marking)) }),
      markings.length);
    for (let i = 0; i < markings.length; i++) {
      const k = markings[i];
      pos.set(
        k.x + 0.5 + (k.axis === 0 ? k.along : k.lane),
        k.h,
        k.y + 0.5 + (k.axis === 0 ? k.lane : k.along));
      scl.set(k.axis === 0 ? k.len : PAINT_WIDTH, 1, k.axis === 0 ? PAINT_WIDTH : k.len);
      quat.identity();
      m.compose(pos, quat, scl);
      paint.setMatrixAt(i, m);
    }
    paint.instanceMatrix.needsUpdate = true;
    paint.userData.role = "paint";
    group.add(paint);
  }

  if (lamps.length) {
    const postGeo = new THREE.CylinderGeometry(0.009, 0.016, LAMP_H, 6);
    const posts = new THREE.InstancedMesh(
      postGeo,
      new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(...hexRgb(ROAD.lampPost)) }),
      lamps.length);
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i];
      pos.set(l.x + 0.5 + l.dx, LAMP_H / 2, l.y + 0.5 + l.dz);
      scl.set(1, 1, 1); quat.identity();
      m.compose(pos, quat, scl);
      posts.setMatrixAt(i, m);
    }
    posts.instanceMatrix.needsUpdate = true;
    // A bracket reaches over the kerb, with the head at its end.
    const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.014, 1), posts.material.clone(), lamps.length);
    lamps.forEach((l, i) => {
      const { ax, az } = lampReach(l);
      put(arms, i, l.x + 0.5 + l.dx + ax / 2, LAMP_H - 0.004, l.y + 0.5 + l.dz + az / 2, Math.abs(ax) || 0.012, 1, Math.abs(az) || 0.012);
    });
    arms.instanceMatrix.needsUpdate = true;
    // Opened no further than a man is wide, or the lamp would hang in the air.
    posts.userData.bake = arms.userData.bake = "post";
    group.add(posts, arms);

    // Heads and cones: warm and cool light in one draw call each, the colour is
    // the lamp's own.
    const blink = { A: [], B: [] };
    const headGeo = new THREE.BoxGeometry(0.055, 0.016, 0.055);
    const coneGeo = new THREE.ConeGeometry(0.3, LAMP_H - 0.06, 16, 1, true);
    // Light has no rim: the cone fades downward.
    const coneFade = fadeTexture((u, v) => v);
    const glow = [], heads = [], dead = new THREE.Color().setRGB(...hexRgb(ROAD.lampOff));
    const glowing = (opacity, alphaMap) => {
      const m = basic(null, opacity);
      m.alphaMap = alphaMap;
      glow.push({ material: m, opacity });
      return m;
    };
    const place = (mesh, i, l, y) => {
      const { ax, az } = lampReach(l);
      quat.identity(); scl.set(1, 1, 1);
      mesh.setMatrixAt(i, m.compose(pos.set(l.x + 0.5 + l.dx + ax, y, l.y + 0.5 + l.dz + az), quat, scl));
    };
    const [warm, cool] = [ROAD.lampWarm, ROAD.lampCool].map((hex) => basic(hex).color.multiplyScalar(ROAD.headBright)), shown = new THREE.Color();
    for (const state of ["off", "lit", "blinkA", "blinkB"]) {
      const list = lamps.filter((l) => l.state === state);
      if (!list.length) continue;
      const head = new THREE.InstancedMesh(headGeo, state === "off" ? new THREE.MeshLambertMaterial({ color: dead }) : basic(null), list.length), parts = [head];
      list.forEach((l, i) => place(head, i, l, LAMP_H));
      if (state !== "off") {
        const cone = new THREE.InstancedMesh(coneGeo, glowing(ROAD.cone, coneFade), list.length);
        parts.push(cone);                                    // what it throws on the ground is in the lamp map (citylook.js)
        list.forEach((l, i) => {
          place(cone, i, l, (LAMP_H - 0.04) / 2 + 0.02);
          for (const mesh of parts) mesh.setColorAt(i, l.warm ? warm : cool);
        });
        // By day a head is what a dead one is: `lit` 0 to 1.
        let last = 1;
        heads.push({ mesh: head, dim(lit) {
          if (lit === last) return;
          last = lit;
          list.forEach((l, i) => head.setColorAt(i, shown.lerpColors(dead, l.warm ? warm : cool, lit)));
          head.instanceColor.needsUpdate = true;
        } });
      }
      for (const p of parts) { p.instanceMatrix.needsUpdate = true; group.add(p); }
      if (state === "blinkA") blink.A.push(...parts);
      if (state === "blinkB") blink.B.push(...parts);
    }
    // The scene toggles these by tick phase; posts stay, only the glow blinks.
    group.userData.blink = blink;
    group.userData.glow = glow;
    group.userData.heads = heads;
    group.userData.lamps = lamps;
    for (const o of group.children) if (glow.some((g) => g.material === o.material) || heads.some((h) => h.mesh === o)) o.userData.live = true;
  }
  return group;
}

// ── What a foot stands on (specs/10, 3.1) ──────────────────────────────────
// Figures used to be placed at height 0 while everything they walk on is drawn
// above it: relief up to 0.06, kerbs at 0.042, the avenue at 0.062. With
// figures 0.18 tall their boots were always inside the ground.

export function createSurface(tiles, size, seed, districts = null) {
  const lawns = new Map(parkPlacements(tiles, size, seed, districts)
    .map((p) => [p.y * size + p.x, { hasPath: p.path, ...lawnHeights(tiles, size, seed, p.x, p.y) }]));
  return { tiles, size, seed, lawns };
}

function groundHeightAt({ tiles, size, seed }, x, y, u, v) {
  if (WATER && isWater(tiles, size, x, y)) return isRim(tiles, size, x, y, partOf(u), partOf(v)) ? latticeAt(tiles, size, seed, x, y, u, v) + WATER.high : WATER.level;
  return latticeAt(tiles, size, seed, x, y, u, v);
}
// (u, v) of the lattice that the ground is drawn on.
function latticeAt(tiles, size, seed, x, y, u, v) {
  const h = (dx, dy) => heightAt(tiles, size, seed, x + dx, y + dy);
  const ne = h(1, 0), sw = h(0, 1);
  if (u + v <= 1) { const nw = h(0, 0); return nw + (ne - nw) * u + (sw - nw) * v; }
  const se = h(1, 1);
  return se + (sw - se) * (1 - u) + (ne - se) * (1 - v);
}

function lawnHeightAt(lawn, u, v) {
  const s = (u - LAWN_INSET) / (1 - 2 * LAWN_INSET), t = (v - LAWN_INSET) / (1 - 2 * LAWN_INSET);
  if (s < 0 || s > 1 || t < 0 || t > 1) return -Infinity;
  const { h00, h01, h11, h10 } = lawn;
  const grass = t >= s ? h00 + (h01 - h00) * t + (h11 - h01) * s
    : h00 + (h10 - h00) * s + (h11 - h10) * t;
  return lawn.hasPath && Math.abs(v - 0.5) <= PATH_HALF ? Math.max(grass, lawn.path) : grass;
}

// The top of the lines and stripes of the road round (px, pz): between them the ground lies lower. Light that falls on a road lies on this.
export function paintTopAt({ tiles, size }, px, pz) {
  const t = tiles[Math.max(0, Math.min(size - 1, Math.floor(pz))) * size + Math.max(0, Math.min(size - 1, Math.floor(px)))];
  return t === STREET_TILE || t === TRANSIT_TILE ? lineHeight(t) + PAINT_THICK / 2 : 0;
}

// The height of the topmost drawn ground at (px, pz), in cells.
export function surfaceHeightAt(surface, px, pz) {
  const { tiles, size, seed, lawns } = surface;
  const x = Math.max(0, Math.min(size - 1, Math.floor(px)));
  const y = Math.max(0, Math.min(size - 1, Math.floor(pz)));
  const u = px - x, v = pz - y, cx = u - 0.5, cz = v - 0.5;
  let top = groundHeightAt(surface, x, y, u, v);
  const lawn = lawns.get(y * size + x);
  if (lawn) top = Math.max(top, lawnHeightAt(lawn, u, v));
  const road = ROAD ? roadCell(tiles, size, seed, ROAD, x, y) : null;
  if (!road) return top;
  for (const s of road.sidewalks) {
    if (cx * s.dx + cz * s.dy >= 0.5 - SIDEWALK_W) top = Math.max(top, s.h + KERB_THICK / 2);
  }
  for (const c of road.corners) {
    if (cx * c.dx >= 0.5 - SIDEWALK_W && cz * c.dy >= 0.5 - SIDEWALK_W) top = Math.max(top, c.h + KERB_THICK / 2);
  }
  for (const m of road.markings) {
    const along = m.axis === 0 ? cx : cz, across = m.axis === 0 ? cz : cx;
    if (Math.abs(along - m.along) <= m.len / 2 && Math.abs(across - m.lane) <= PAINT_WIDTH / 2) {
      top = Math.max(top, m.h + PAINT_THICK / 2);
    }
  }
  return top;
}
