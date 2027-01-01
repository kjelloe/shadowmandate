// client/js/signs.js — the city's signs (CF-6, specs/10 5.4; S15).
//
// THE WRITING IS INVENTED. Every glyph is a few strokes between the points of a small
// grid, picked by a hash: it says nothing in any language and copies no alphabet, no
// brand and no name. The one thing with letters is a Firm's name on a large sign (Q190),
// and a painted number: strokes on a grid as well. What else can be read is the DISTRICT: each has pictures and shapes of
// its own, so that a street is known with the HUD hidden.
//
// All signs are one mesh per large piece of ground, lit by themselves, with one picture
// sheet. Which picture, how a tube flickers and which frame a screen shows are worked
// out in the shader.

import * as THREE from "three";
import { hash2 } from "./terrain3d.js";
import { GLOW_MODES } from "./glow.js";

// `night`: put out by day. `holo`: hangs in the air, one line of three, and shivers. `cut`: writing
// without a board of its own, on something that is lit already.
const MODES = { ...GLOW_MODES, night: 7, holo: 8, cut: 9 };
const ATLAS = 512, TILE = 64, ROWS = 16, HIGH = ROWS * TILE;
export const GLYPHS = 32;                 // rows 0 to 3, eight to a row
export const PICTURES = ["ring", "bowl", "moon", "leaf", "gear", "bolt", "hook", "waves", "shield", "columns", "flask", "cells", "clock"];
const SOLID = 32 + PICTURES.length;       // a plain lit tile
// One for each place a site can be (IN-4; interior.js): rows 13 to 15, on the sign of the house beside it.
export const PLACE_SIGNS = ["office", "bank", "archive", "shop", "store", "restaurant", "club", "laboratory", "clinic", "studio", "serverhall", "control", "power", "metro", "depot", "warehouse", "coldstore"];
const FIRST_PLACE = 104, CITY_TILE = 127;                 // the last tile: the glyph of this city (citylook.js cityOf)
export const SCREENS = 8;                        // rows 6 and 7, two tiles wide
// Letters and digits, from row 8 on: strokes between points "column row" of a grid of 3 x 5.
const LETTERS = {
  A: "00-03 03-14 14-23 23-20 02-22", B: "00-04 04-14 14-23 23-12 12-02 12-21 21-10 10-00", C: "24-14 14-03 03-01 01-10 10-20",
  D: "00-04 04-14 14-23 23-21 21-10 10-00", E: "24-04 04-00 00-20 02-12", F: "24-04 04-00 02-12", G: "24-14 14-03 03-01 01-10 10-20 20-22 22-12",
  H: "04-00 24-20 02-22", I: "14-10", J: "24-21 21-10 10-01", K: "04-00 24-02 02-20", L: "04-00 00-20", M: "00-04 04-12 12-24 24-20",
  N: "00-04 04-20 20-24", O: "14-03 03-01 01-10 10-21 21-23 23-14", P: "00-04 04-14 14-23 23-12 12-02", Q: "14-03 03-01 01-10 10-21 21-23 23-14 11-20",
  R: "00-04 04-14 14-23 23-12 12-02 12-20", S: "24-14 14-03 03-21 21-10 10-00", T: "04-24 14-10", U: "04-01 01-10 10-21 21-24", V: "04-10 10-24",
  W: "04-00 00-12 12-20 20-24", X: "04-20 24-00", Y: "04-12 24-12 12-10", Z: "04-24 24-00 00-20", ".": "10-10",
  0: "14-03 03-01 01-10 10-21 21-23 23-14", 1: "03-14 14-10", 2: "03-14 14-23 23-00 00-20", 3: "04-24 24-12 12-21 21-10 10-00", 4: "04-02 02-22 24-20",
  5: "24-04 04-02 02-12 12-21 21-10 10-00", 6: "24-02 02-01 01-10 10-21 21-12 12-02", 7: "04-24 24-10", 8: "12-03 03-14 14-23 23-12 12-01 01-10 10-21 21-12", 9: "22-12 12-03 03-14 14-23 23-22 22-00",
};
export const LETTER_KEYS = Object.keys(LETTERS), LETTER_WIDE = 0.75;      // of its height
const FIRST_LETTER = 64;
export const letterStrokes = (key) => LETTERS[key].split(" ").map((s) => [s[0], s[1], s[3], s[4]].map((n, i) => (i % 2 ? 8 + n * 12 : 14 + n * 18)));

// Cells to a mesh. All signs of a usual city are one draw call: they are some twenty
// thousand triangles, and a tall phone has few calls to spare.
const SIGN_CHUNK = 64;
// A tube's width in cells. On a small screen that is about one pixel, and a line of one pixel
// shimmers while the camera walks, so the shader keeps it `thinnest` pixels wide, up to twice
// its own width (debugging/dbg_tubes.mjs). FLAT_THIN: how much of the width of something
// that lies along a street the four views show.
export const TUBE_WIDE = 0.014;
const FLAT_THIN = 0.8165;

const soft = (d, w) => Math.max(0, Math.min(1, (w - d) / 1.6 + 0.5));
function stroke(px, py, [ax, ay, bx, by]) {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

// The strokes of glyph `g`: neighbours on a grid of 3 x 4 points, no stroke twice.
export function glyphStrokes(g) {
  const at = (c, r) => [14 + c * 18, 9 + r * 15.3], out = [], used = new Set();
  const n = 4 + Math.floor(hash2(0x617, g, 0) * 3);
  let c = Math.floor(hash2(0x617, g, 1) * 3), r = Math.floor(hash2(0x617, g, 2) * 4);
  for (let k = 0; out.length < n && k < 30; k++) {
    const nc = c + Math.floor(hash2(0x618, g, k) * 3) - 1, nr = r + Math.floor(hash2(0x619, g, k) * 3) - 1;
    if (nc < 0 || nr < 0 || nc > 2 || nr > 3 || (nc === c && nr === r)) continue;
    const key = [c + r * 3, nc + nr * 3].sort((p, q) => p - q).join();
    if (!used.has(key)) { used.add(key); out.push([...at(c, r), ...at(nc, nr)]); }
    // Now and then the pen is lifted.
    if (hash2(0x61a, g, k) < 0.25) { c = Math.floor(hash2(0x61b, g, k) * 3); r = Math.floor(hash2(0x61c, g, k) * 4); } else { c = nc; r = nr; }
  }
  return out;
}

const ringOf = (x, y, cx, cy, r, w) => soft(Math.abs(Math.hypot(x - cx, y - cy) - r), w);
const disc = (x, y, cx, cy, r) => soft(Math.hypot(x - cx, y - cy) - r, 0);
const lines = (x, y, w, list) => Math.max(...list.map((l) => soft(stroke(x, y, l), w)));
const boxed = (x, y, cx, cy, hx, hy) => soft(Math.max(Math.abs(x - cx) - hx, Math.abs(y - cy) - hy), 0);
const DRAWN = {
  ring: (x, y) => Math.max(ringOf(x, y, 32, 32, 21, 3), disc(x, y, 32, 32, 8)),
  bowl: (x, y) => Math.max(y < 30 ? disc(x, y, 32, 30, 20) : 0, lines(x, y, 2, [[10, 31, 54, 31], [22, 37, 25, 44], [25, 44, 22, 52], [32, 37, 35, 44], [35, 44, 32, 52], [42, 37, 45, 44], [45, 44, 42, 52]])),
  moon: (x, y) => Math.min(disc(x, y, 30, 32, 21), 1 - disc(x, y, 40, 38, 18)),
  leaf: (x, y) => Math.max(Math.min(disc(x, y, 22, 32, 24), disc(x, y, 42, 32, 24)) * (1 - lines(x, y, 1.2, [[32, 12, 32, 50]])), lines(x, y, 2, [[32, 6, 32, 14]])),
  gear: (x, y) => { const a = Math.atan2(y - 32, x - 32); return Math.min(disc(x, y, 32, 32, 18 + (Math.cos(a * 8) > 0 ? 5 : 0)), 1 - disc(x, y, 32, 32, 8)); },
  bolt: (x, y) => lines(x, y, 4, [[38, 56, 22, 33], [22, 33, 40, 31], [40, 31, 26, 8]]),
  hook: (x, y) => Math.max(lines(x, y, 3, [[32, 58, 32, 34], [24, 50, 40, 50]]), y < 26 || x < 32 ? ringOf(x, y, 32, 22, 13, 3) : 0),
  waves: (x, y) => Math.max(...[16, 32, 48].map((h) => soft(Math.abs(y - h - 5 * Math.sin((x + h) / 5.5)), 3))),
  shield: (x, y) => { const w = y > 26 ? 20 : 20 * Math.sqrt(Math.max(0, (y - 6) / 20)); return Math.min(boxed(x, y, 32, 32, w, 26), 1 - lines(x, y, 2.4, [[32, 14, 32, 52], [16, 38, 48, 38]])); },
  columns: (x, y) => Math.max(...[16, 27, 38, 49].map((c) => boxed(x, y, c - 0.5, 30, 3, 16)), boxed(x, y, 32, 52, 25, 3), boxed(x, y, 32, 10, 25, 3)),
  flask: (x, y) => { const w = y > 38 ? 6 : 6 + (38 - y) * 0.55; return Math.min(boxed(x, y, 32, 32, w, 24), 1 - boxed(x, y, 32, 32, Math.max(0, w - 4), y < 26 ? 0 : 24)); },
  clock: (x, y) => Math.max(ringOf(x, y, 32, 32, 25, 3), lines(x, y, 2.4, [[32, 32, 32, 49], [32, 32, 43, 25]]), ...[0, 1, 2, 3].map((k) => disc(x, y, 32 + 18 * Math.cos((k * Math.PI) / 2), 32 + 18 * Math.sin((k * Math.PI) / 2), 2.5))),
  cells: (x, y) => Math.max(...[[32, 32], [32, 50], [32, 14], [48, 41], [48, 23], [16, 41], [16, 23]].map(([cx, cy], i) => (i % 2 ? ringOf(x, y, cx, cy, 7, 1.6) : disc(x, y, cx, cy, 7)))),
};
const either = (...parts) => Math.max(...parts), without = (whole, ...parts) => Math.min(whole, ...parts.map((p) => 1 - p));
const PLACED = {
  office: (x, y) => either(without(boxed(x, y, 24, 32, 13, 26), ...[14, 24, 34, 44].flatMap((h) => [boxed(x, y, 18.5, h, 3, 2.5), boxed(x, y, 29.5, h, 3, 2.5)])), without(boxed(x, y, 47, 23, 8, 17), boxed(x, y, 47, 16, 3, 2.5), boxed(x, y, 47, 28, 3, 2.5))),
  bank: (x, y) => either(ringOf(x, y, 32, 32, 24, 3), ringOf(x, y, 32, 32, 9, 2.4), lines(x, y, 2.4, [[32, 41, 32, 53], [32, 23, 32, 11], [41, 32, 53, 32], [23, 32, 11, 32]])),
  archive: (x, y) => without(boxed(x, y, 32, 32, 20, 26), boxed(x, y, 32, 40.5, 16, 1.4), boxed(x, y, 32, 23.5, 16, 1.4), ...[49, 32, 15].map((h) => boxed(x, y, 32, h, 6, 2.2))),
  shop: (x, y) => either(without(y < 42 ? boxed(x, y, 32, 24, 13 + (42 - y) * 0.2, 17) : 0, lines(x, y, 1.6, [[25, 33, 25, 38], [39, 33, 39, 38]])), y >= 41 ? ringOf(x, y, 32, 42, 10, 2.4) : 0),
  store: (x, y) => either(lines(x, y, 2.6, [[32, 38, 10, 22], [32, 38, 54, 22], [10, 22, 54, 22], [32, 38, 32, 44]]), y > 45 || x > 32 ? ringOf(x, y, 32, 49, 6, 2.4) : 0),
  restaurant: (x, y) => either(lines(x, y, 2.8, [[21, 8, 21, 34], [44, 8, 44, 56]]), lines(x, y, 2, [[14, 56, 14, 38], [21, 56, 21, 38], [28, 56, 28, 38], [14, 37, 28, 37]]), y > 28 ? Math.min(boxed(x, y, 40, 43, 6, 14), disc(x, y, 46, 42, 14)) : 0),
  club: (x, y) => either(disc(x, y, 22, 17, 8), disc(x, y, 45, 23, 8), lines(x, y, 2.4, [[28, 18, 28, 50], [51, 24, 51, 55]]), lines(x, y, 4, [[29, 48, 50, 53]])),
  laboratory: (x, y) => either(without(either(boxed(x, y, 32, 44, 6, 12), y < 34 ? boxed(x, y, 32, 21, 6 + (34 - y) * 0.62, 13) : 0), either(boxed(x, y, 32, 46, 2.6, 14), y < 35 && y > 25 ? boxed(x, y, 32, 30, 2.6 + (34 - y) * 0.62, 5) : 0), disc(x, y, 27, 16, 3), disc(x, y, 38, 19, 2.4)), boxed(x, y, 32, 56, 9, 2.4)),
  clinic: (x, y) => either(boxed(x, y, 32, 32, 8, 24), boxed(x, y, 32, 32, 24, 8)),
  studio: (x, y) => either(without(boxed(x, y, 32, 27, 25, 18), boxed(x, y, 32, 27, 21, 14)), x > 25 && x < 42 && Math.abs(y - 27) < (42 - x) * 0.55 ? 1 : 0, lines(x, y, 1.8, [[32, 46, 20, 58], [32, 46, 44, 58]])),
  serverhall: (x, y) => either(...[14, 32, 50].map((h) => without(boxed(x, y, 32, h, 24, 7), disc(x, y, 16, h, 2.8), disc(x, y, 25, h, 2.8), boxed(x, y, 43, h, 8, 1.4)))),
  control: (x, y) => (y < 14 ? 0 : either(y > 18 ? ringOf(x, y, 32, 20, 26, 2.8) : 0, boxed(x, y, 32, 18, 28, 2.4), lines(x, y, 2.8, [[32, 20, 45, 38]]), y > 18 ? ringOf(x, y, 32, 20, 6, 3) : 0)),
  power: (x, y) => without(lines(x, y, 3, [[32, 57, 6, 10], [32, 57, 58, 10], [6, 10, 58, 10]]) || (y > 10 && Math.abs(x - 32) < (57 - y) * 0.55 ? 1 : 0), lines(x, y, 2.6, [[35, 44, 26, 28], [26, 28, 38, 27], [38, 27, 29, 14]])),
  metro: (x, y) => either(without(boxed(x, y, 32, 35, 18, 20), boxed(x, y, 32, 42, 13, 7), disc(x, y, 22, 24, 3), disc(x, y, 42, 24, 3)), lines(x, y, 2.4, [[22, 14, 14, 6], [42, 14, 50, 6]])),
  depot: (x, y) => either(without(boxed(x, y, 32, 36, 26, 14), boxed(x, y, 17, 40, 7, 5), boxed(x, y, 33, 40, 6, 5), boxed(x, y, 49, 40, 5, 5)), ringOf(x, y, 18, 19, 5, 3), ringOf(x, y, 46, 19, 5, 3)),
  warehouse: (x, y) => either(...[[18, 19], [46, 19], [32, 46]].map(([cx, cy]) => without(boxed(x, y, cx, cy, 12, 12), boxed(x, y, cx, cy + 7, 3, 5)))),
  coldstore: (x, y) => lines(x, y, 2.4, [0, 1, 2].flatMap((i) => { const a = Math.PI / 2 + (i * Math.PI) / 3, [c, s] = [Math.cos(a), Math.sin(a)], out = [[32 - c * 26, 32 - s * 26, 32 + c * 26, 32 + s * 26]]; for (const way of [1, -1]) for (const turn of [0.8, -0.8]) out.push([32 + way * c * 15, 32 + way * s * 15, 32 + way * (c * 15 + Math.cos(a + turn) * 10), 32 + way * (s * 15 + Math.sin(a + turn) * 10)]); return out; })),
};
// Moving pictures that sell nothing: a sun, bars, rain, a face without features.
function screenAt(f, u, v) {
  const t = f / SCREENS;
  switch (f % 4) {
    case 0: { const d = Math.hypot((u - 0.5) * 2, v - 0.45 - t * 0.2); return d < 0.3 ? 1 : 0.15 + 0.4 * Math.max(0, 1 - d) + (v < 0.4 && Math.floor(v * 20) % 2 ? 0.3 : 0); }
    case 1: { const b = Math.floor(u * 10), top = 0.2 + 0.7 * hash2(0x5c1, b, f); return v < top && u * 10 - b < 0.75 ? 0.35 + 0.65 * v / top : 0.12; }
    case 2: { const b = Math.floor(v * 7), l = hash2(0x5c2, b, f); return v * 7 - b < 0.55 && u > 0.08 && u < 0.2 + l * 0.7 ? 0.85 : 0.14; }
    default: { const head = Math.hypot((u - 0.35) * 2.1, (v - 0.62) * 1.15), body = Math.hypot((u - 0.35) * 1.3, v - 0.02); return head < 0.21 || body < 0.36 ? 0.95 : 0.2 + 0.35 * u + (u > 0.66 && Math.floor(v * 9 + f) % 2 ? 0.3 : 0); }
  }
}

let sheet = null;                         // the same for every city and the title, but for one tile
// `glyph`: the strokes of the city's own, from cityOf.
export function buildSignData(glyph = null) {
  if (!glyph) return plainSheet();
  const data = plainSheet().slice(), [left, low] = [(CITY_TILE % 8) * TILE, Math.floor(CITY_TILE / 8) * TILE];
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) data.fill(Math.round(255 * Math.max(0, ...glyph.map((l) => soft(stroke(x + 0.5, y + 0.5, l), CITY_PEN)))), ((low + y) * ATLAS + left + x) * 4, ((low + y) * ATLAS + left + x) * 4 + 3);
  return data;
}
export const CITY_PEN = 2.8;              // half as wide as its strokes
function plainSheet() {
  if (sheet) return sheet;
  const data = new Uint8Array(ATLAS * HIGH * 4).fill(255);
  const strokes = Array.from({ length: GLYPHS }, (_, g) => glyphStrokes(g));
  const letters = LETTER_KEYS.map(letterStrokes);
  for (let y = 0; y < HIGH; y++) {
    for (let x = 0; x < ATLAS; x++) {
      const col = Math.floor(x / TILE), row = Math.floor(y / TILE), tile = row * 8 + col, px = x % TILE + 0.5, py = y % TILE + 0.5;
      let k = 0;
      if (tile < GLYPHS) k = Math.max(0, ...strokes[tile].map((l) => soft(stroke(px, py, l), 4.4)));
      else if (tile < SOLID) k = Math.max(0, DRAWN[PICTURES[tile - GLYPHS]](px, py));
      else if (tile >= FIRST_PLACE) k = PLACE_SIGNS[tile - FIRST_PLACE] ? Math.max(0, PLACED[PLACE_SIGNS[tile - FIRST_PLACE]](px, py)) : 0;
      else if (tile >= FIRST_LETTER) k = letters[tile - FIRST_LETTER] ? Math.max(0, ...letters[tile - FIRST_LETTER].map((l) => soft(stroke(px, py, l), 5))) : 0;
      else if (row >= 6) k = screenAt((row - 6) * 4 + Math.floor(col / 2), ((col % 2) * TILE + px) / (2 * TILE), py / TILE);
      else k = 1;
      const v = Math.round(255 * Math.min(1, k));
      data[(y * ATLAS + x) * 4] = v; data[(y * ATLAS + x) * 4 + 1] = v; data[(y * ATLAS + x) * 4 + 2] = v;
    }
  }
  sheet = data;
  return data;
}

const tileUv = (tile) => { const c = tile % 8, r = Math.floor(tile / 8), e = 0.5 / TILE; return [(c + e) / 8, (r + e) / ROWS, (c + 1 - e) / 8, (r + 1 - e) / ROWS]; };
const letterUv = (key) => { const [u0, v0, u1, v1] = tileUv(FIRST_LETTER + LETTER_KEYS.indexOf(key)), cut = (1 - LETTER_WIDE) / 16; return [u0 + cut, v0, u1 - cut, v1]; };
export const glyphTile = (h) => Math.floor(h * GLYPHS) % GLYPHS;
export const pictureTile = (name) => (name === "city" ? CITY_TILE : GLYPHS + PICTURES.indexOf(name));
export const placeTile = (kind) => FIRST_PLACE + PLACE_SIGNS.indexOf(kind);

// Collects lit faces and becomes meshes.
export function createSignPile(look) {
  const piles = new Map(), color = new THREE.Color();
  const face = (corners, uv, hex, k, mode, phase, frames = 0, grow = [0, 0, 0, 0]) => {
    const key = `${Math.floor(corners[0][0] / SIGN_CHUNK)},${Math.floor(corners[0][2] / SIGN_CHUNK)}`;
    if (!piles.has(key)) piles.set(key, { position: [], color: [], uv: [], pulse: [], index: [] });
    const p = piles.get(key), base = p.position.length / 3;
    color.set(hex).multiplyScalar(k);
    const [u0, v0, u1, v1] = uv;
    [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].forEach(([u, v], i) => {
      p.position.push(...corners[i]); p.color.push(color.r, color.g, color.b); p.uv.push(u, v); p.pulse.push(mode, phase, frames, grow[i]);
    });
    p.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  // A face `wide` by `high` round (x, y, z), looking along (nx, nz).
  const panel = (x, y, z, nx, nz, wide, high, uv, hex, { k = 1, mode = "steady", phase = 0, frames = 0 } = {}) => {
    const ax = nz * wide / 2, az = -nx * wide / 2, h = high / 2;
    face([[x - ax, y - h, z - az], [x + ax, y - h, z + az], [x + ax, y + h, z + az], [x - ax, y + h, z - az]], uv, hex, k, MODES[mode], phase, frames);
  };
  // A face lying on its back, `along` it runs (ax, az); its top points along (-az, ax) turned.
  // `thin`: it may be drawn wider, each side its own way: 1 and 2 are along x and z.
  const flat = (x, y, z, ax, az, wide, deep, uv, hex, { k = 1, mode = "steady", phase = 0, thin = false } = {}) => {
    const [px, pz] = [ax * wide / 2, az * wide / 2], [qx, qz] = [az * deep / 2, -ax * deep / 2];
    face([[x - px - qx, y, z - pz - qz], [x + px - qx, y, z + pz - qz], [x + px + qx, y, z + pz + qz], [x - px + qx, y, z - pz + qz]], uv, hex, k, MODES[mode], phase, 0,
      thin ? [-1, -1, 1, 1].map((side) => side * (az ? Math.sign(az) : -2 * Math.sign(ax))) : undefined);
  };
  return {
    panel,
    // On the ground of a roof: a glyph, and a plain lit strip.
    laid: (x, y, z, ax, az, size, tile, hex, more) => flat(x, y, z, ax, az, size, size, tileUv(tile), hex, more),
    tube: (x, y, z, ax, az, long, hex, more) => flat(x, y, z, ax, az, long, TUBE_WIDE, tileUv(SOLID), hex, { ...more, thin: true }),
    glyph: (x, y, z, nx, nz, size, tile, hex, more) => panel(x, y, z, nx, nz, size, size, tileUv(tile), hex, more),
    // `down`: it is one of a line that runs down.
    letter: (x, y, z, nx, nz, size, key, hex, { down = false, k = 1, mode = "steady", phase = 0 } = {}) => {
      if (!down) return panel(x, y, z, nx, nz, size * LETTER_WIDE, size, letterUv(key), hex, { k, mode, phase });
      const w = (size * LETTER_WIDE) / 2, [ax, az] = [(nz * size) / 2, (-nx * size) / 2];
      return face([[x - ax, y + w, z - az], [x - ax, y - w, z - az], [x + ax, y - w, z + az], [x + ax, y + w, z + az]], letterUv(key), hex, k, MODES[mode], phase);
    },
    // A letter painted on a floor, its top to the north.
    letterLaid: (x, y, z, size, key, hex, more) => flat(x, y, z, 1, 0, size * LETTER_WIDE, size, letterUv(key), hex, more),
    // A small plain plate lying on the ground.
    plate: (x, y, z, ax, az, long, wide, hex, more) => flat(x, y, z, ax, az, long, wide, tileUv(SOLID), hex, more),
    // A plain pane that leans back: `lean` 0 lies on its back, a quarter turn stands. Its foot is toward (nx, nz).
    slant: (x, y, z, nx, nz, wide, deep, lean, hex, { k = 1, mode = "steady", phase = 0 } = {}) => {
      const [dx, dy, dz] = [(nx * Math.cos(lean) * deep) / 2, (-Math.sin(lean) * deep) / 2, (nz * Math.cos(lean) * deep) / 2], ax = (nz * wide) / 2, az = (-nx * wide) / 2;
      face([[x - ax + dx, y + dy, z - az + dz], [x + ax + dx, y + dy, z + az + dz], [x + ax - dx, y - dy, z + az - dz], [x - ax - dx, y - dy, z - az - dz]], tileUv(SOLID), hex, k, MODES[mode], phase);
    },
    solid: (x, y, z, nx, nz, wide, high, hex, more) => panel(x, y, z, nx, nz, wide, high, tileUv(SOLID), hex, more),
    screen: (x, y, z, nx, nz, wide, high, hex, phase) => panel(x, y, z, nx, nz, wide, high, [0.5 / ATLAS, 6 / ROWS + 0.5 / HIGH, 0.25 - 0.5 / ATLAS, 7 / ROWS - 0.5 / HIGH], hex, { phase, frames: SCREENS }),
    build(uniforms, patch) {
      if (!piles.size) return null;
      const map = new THREE.DataTexture(buildSignData(look.glyph), ATLAS, HIGH);
      map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
      map.generateMipmaps = true; map.anisotropy = 4; map.needsUpdate = true;
      const mat = new THREE.MeshBasicMaterial({ map, vertexColors: true });
      const { glowTick, glowNight, glowStill = { value: 0 }, glowPixel = { value: 0 } } = uniforms, cfg = { value: new THREE.Vector4(look.panel, look.day, look.frameSeconds, look.runSeconds) };
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { glowTick, glowNight, glowStill, glowPixel, signLook: cfg });
        shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
          attribute vec4 pulse; uniform float glowTick, glowStill, glowPixel; uniform vec4 signLook; varying float vPulse, vScreen, vKind; varying vec2 vPanel;`)
          .replace("#include <begin_vertex>", `#include <begin_vertex>
            if (pulse.w != 0.0) {
              float more = sign(pulse.w) * 0.5 * clamp(${(look.thinnest / FLAT_THIN).toFixed(4)} * glowPixel - ${TUBE_WIDE}, 0.0, ${TUBE_WIDE});
              if (abs(pulse.w) < 1.5) transformed.x += more; else transformed.z += more;
            }`)
          .replace("#include <uv_vertex>", `#include <uv_vertex>
            float signT = glowTick / 10.0 + pulse.y * 40.0;
            float signAt = mod(signT, 9.0 + 14.0 * pulse.y);
            vPulse = pulse.x > 2.5 && signAt < 1.3 && mod(signAt, 0.55) > 0.33 ? 0.5 : 1.0;
            // Light that walks along the writing, never below half.
            if (pulse.x > 4.5 && pulse.x < 5.5) vPulse = 0.55 + 0.45 * smoothstep(-0.3, 0.7, cos(6.2832 * (glowTick / 10.0 / signLook.w - pulse.y)));
            // Reduced motion, or a slow machine: every sign stands still (specs/10, 5.4).
            if (glowStill > 0.5) { vPulse = 1.0; signT = 0.0; }
            vKind = pulse.x;
            vScreen = pulse.x > 5.5 && pulse.x < 6.5 ? -1.0 : pulse.z;
            vPanel = position.xy * 90.0;
            if (pulse.z > 0.5) {
              float frame = mod(floor(signT / signLook.z + pulse.y * 40.0 * glowStill), pulse.z);
              vMapUv += vec2(mod(frame, 4.0) * 0.25, floor(frame / 4.0) / ${ROWS}.0);
            }`);
        shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
          uniform float glowTick, glowNight, glowStill; uniform vec4 signLook; varying float vPulse, vScreen, vKind; varying vec2 vPanel;`)
          .replace("#include <map_fragment>", `
            bool holo = vKind > 7.5 && vKind < 8.5;
            // Studs in the road are put out by day.
            if (vKind > 6.5 && vKind < 7.5 && glowNight < 0.05) discard;
            vec2 signUv = vMapUv;
            if (holo) {
              // A third of it is there. Now and then a band of it slips sideways.
              if (mod(floor(gl_FragCoord.y), 3.0) > 0.5) discard;
              float band = floor(vPanel.y * 0.4), beat = floor(glowTick * 0.8);
              signUv.x += (1.0 - step(0.5, glowStill)) * step(0.9, fract(sin(band * 12.9898 + beat * 78.233) * 43758.5)) * 0.008 * sin(band * 3.0 + beat);
            }
            float signLit = texture2D(map, signUv).r;
            if (vKind > 7.5 && signLit < 0.4) discard;
            // Paint has no board behind it.
            if (vScreen < -0.5 && signLit < 0.4) discard;
            // A screen has lines, and one that crawls.
            if (vScreen > 0.5) signLit *= 0.82 + 0.18 * step(0.4, fract(vPanel.y)) + 0.1 * smoothstep(0.1, 0.0, abs(fract(vPanel.y / 24.0 - glowTick * 0.02 * (1.0 - glowStill)) - 0.5));
            diffuseColor.rgb *= (signLook.x + (1.0 - signLook.x) * signLit) * vPulse * mix(vKind > 6.5 && vKind < 7.5 ? 0.0 : signLook.y, 1.0, vScreen < -0.5 ? 1.0 : glowNight);`);
      };
      mat.customProgramCacheKey = () => "sign";
      patch?.(mat);
      const group = new THREE.Group();
      for (const p of piles.values()) {
        const geo = new THREE.BufferGeometry();
        for (const [name, width] of [["position", 3], ["color", 3], ["uv", 2], ["pulse", 4]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(p[name], width));
        geo.setIndex(p.index);
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, mat);
        mesh.userData.role = "sign"; mesh.userData.live = true;
        group.add(mesh);
      }
      return group;
    },
  };
}
