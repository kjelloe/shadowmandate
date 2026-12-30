// client/js/area3d.js — the compound diorama (S17 mission areas).
//
// Like terrain3d, this file owns GEOMETRY only: every colour arrives through
// setAreaTokens from style_tokens.json (areaPalette). One build per area id;
// the mutable things — guards, occupants, the terminal, the objective — are
// drawn by scene.js through the same manifest-driven visual pool the street
// uses, so this file never learns what a guard looks like.
//
// WHAT STANDS HERE TELLS NO LIE ABOUT COVER OR SIGHT (S15). Furniture is on wall and
// crate cells, where nobody can walk; paint is flat; and the lamps on the walls neither
// move nor point: a beam that swept a floor would read as something that sees. The same holds
// for the lit strips along the walls and the big painted number (NV-4).

import * as THREE from "three";
import { hash2 } from "./terrain3d.js";
import { createCityLook, lampMap, mistMap, WALL_KINDS, PAVING_KINDS } from "./citylook.js";
import { createGlow } from "./glow.js";
import { createPiles, pour } from "./bake.js";
import { createSignPile, glyphTile, LETTER_WIDE } from "./signs.js";
import { areaShape, buildAreaShape } from "./areashape.js";

// Raw /255, deliberately NOT THREE.Color(hex): colour management would
// sRGB-decode the palette and darken the floor about fivefold — the same
// trap the street tiles document. setRGB writes the floats straight through.
function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

let P = null;
export function setAreaTokens(palette) { P = palette; }

const AT_WALL = 4, AT_DOOR = 5, AT_COVER = 8, WALL_H = 1.1, CRATE_H = 0.5, CRATE_W = 0.72;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 10);

// The four plans (warehouse, office, works, transit) as floor and wall.
const AREA_DRESS = [
  { floor: "concrete", wall: "ribs" }, { floor: "grid", wall: "panels" }, { floor: "plates", wall: "ribs" }, { floor: "slabs", wall: "panels" },
];

// Everything that stands in the compound: flat tiles, walls with cap and skirting,
// crates with straps, and what hangs on the walls. `look`: tokens.look; `patch`: opens
// what stands between the camera and the operative.
export function buildArea(areaStatic, ox, oz, { look = null, patch = null } = {}) {
  const { tiles, width: w, height: h, template = 0 } = areaStatic, group = new THREE.Group();
  const dress = AREA_DRESS[template] ?? AREA_DRESS[0], at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? AT_WALL : tiles[y * w + x]);
  const floor = createPiles(64), walls = createPiles(64), things = createPiles(64), m = new THREE.Matrix4(), color = new THREE.Color(), emitters = [], lamps = [];
  const box = (pile, x, y, z, sx, sy, sz, hex, k = 1, extra = PAVING_KINDS[dress.floor]) => {
    const [r, g, b] = hexRgb(hex);
    pour(pile, BOX, m.makeScale(sx, sy, sz).setPosition(ox + x, y, oz + z), color.setRGB(r * k, g * k, b * k), extra);
  };
  const signs = look ? createSignPile(look.signs) : null, clock = { glowTick: { value: 0 }, glowNight: { value: 1 } };
  // A big number, painted over two cells of wall, where the plan has such a wall: whose it is,
  // nobody says. Those walls carry nothing else.
  const wide = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const [dx, dy] of SIDES) {
    const [ax, ay] = [Math.abs(dy), Math.abs(dx)];
    if (at(x, y) === AT_WALL && at(x + ax, y + ay) === AT_WALL && x + ax < w && y + ay < h && [[0, 0], [ax, ay]].every(([i, j]) => ![AT_WALL, AT_DOOR, AT_COVER].includes(at(x + i + dx, y + j + dy)))) wide.push([hash2(0xa4ec + dx * 3 + dy * 5, x, y), x, y, dx, dy]);
  }
  let panelAt = null;
  const numbers = [], plain = new Set(), text = String(1 + Math.floor(hash2(0xa4ed, areaStatic.id ?? 0, template) * 98)).padStart(2, "0");
  // One lit panel of glyphs, on the first such wall; in a plan without one, on any wall.
  const single = [];
  if (!wide.length) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const [dx, dy] of SIDES) if (at(x, y) === AT_WALL && at(x + dx, y + dy) === 0) single.push([hash2(0xa4ec + dx * 3 + dy * 5, x, y), x, y, dx, dy]);
  const [first] = (wide.length ? wide : single).sort((a, b) => a[0] - b[0]);
  if (first) {
    const [, x, y, dx, dy] = first, half = wide.length ? 0.5 : 0, cols = wide.length ? 4 : 2, cx = x + 0.5 + Math.abs(dy) * half + dx * 0.51, cz = y + 0.5 + Math.abs(dx) * half + dy * 0.51, cell = 0.2;
    plain.add(`${x},${y},${dx},${dy}`);
    if (half) plain.add(`${x + Math.abs(dy)},${y + Math.abs(dx)},${dx},${dy}`);
    box(things, cx, 0.6, cz, dx ? 0.02 : cols * cell + 0.08, 3 * cell + 0.06, dy ? 0.02 : cols * cell + 0.08, P.skirting);
    for (let row = 0; row < 3; row++) for (let col = 0; col < cols; col++) {
      const v = hash2(0xa4ef + template, col + row * 8, areaStatic.id ?? 0), along = (col - (cols - 1) / 2) * cell;
      if (v < 0.8) signs?.glyph(ox + cx + dy * along + dx * 0.013, 0.6 + (1 - row) * cell, oz + cz - dx * along + dy * 0.013, dx, dy, cell * 0.86, glyphTile(v / 0.8), P.panel, { k: 0.85 });
    }
    panelAt = { x: cx + dx * 0.03, z: cz + dy * 0.03, dx, dy, half: (cols * cell) / 2 };
  }
  for (const [, x, y, dx, dy] of wide.sort((a, b) => a[0] - b[0])) {
    if (numbers.length >= P.numbers) break;
    if (numbers.some((n) => n.dx === dx && n.dy === dy)) continue;       // one to a side, so each view has its own
    if ([[x, y], [x + Math.abs(dy), y + Math.abs(dx)]].some(([i, j]) => plain.has(`${i},${j},${dx},${dy}`))) continue;
    numbers.push({ x, y, dx, dy });
    plain.add(`${x},${y},${dx},${dy}`); plain.add(`${x + Math.abs(dy)},${y + Math.abs(dx)},${dx},${dy}`);
  }
  for (const { x, y, dx, dy } of numbers) {
    // From the left as one stands before it: along (dy, -dx).
    const cx = x + 0.5 + Math.abs(dy) * 0.5 + dx * 0.504, cz = y + 0.5 + Math.abs(dx) * 0.5 + dy * 0.504, size = 0.66;
    [...text].forEach((key, i) => { const along = (i - 0.5) * size * LETTER_WIDE; signs?.letter(ox + cx + dy * along, 0.6, oz + cz - dx * along, dx, dy, size, key, P.number, { k: 0.45, mode: "paint" }); });
  }
  // What lies on the walls, stands before them and is painted on the floor (areashape.js).
  const lying = { x: new THREE.Matrix4().makeRotationZ(Math.PI / 2), z: new THREE.Matrix4().makeRotationX(Math.PI / 2) }, piles = { floor, walls, things }, shape = areaShape(areaStatic, plain);
  buildAreaShape(shape, { WALL_H, P,
    put(pile, kind, x, y, z, sx, sy, sz, hex, k = 1, lean = null, extra = PAVING_KINDS[dress.floor]) {
      const [r, g, b] = hexRgb(hex);
      m.makeScale(sx, sy, sz); if (lean) m.premultiply(lying[lean]);
      pour(piles[pile], kind === "cyl" ? CYL : BOX, m.setPosition(ox + x, y, oz + z), color.setRGB(Math.min(1, r * k), Math.min(1, g * k), Math.min(1, b * k)), extra);
    } });
  const lamp = (x, y, z, nx, nz, hex, more) => emitters.push({ x: ox + x, y, z: oz + z, color: hex, radius: 0.17, strength: 0.75, floor: 0.012, wall: [nx, nz], ...more });
  if (panelAt) lamp(panelAt.x, 0.6, panelAt.z, panelAt.dx, panelAt.dy, P.panel, { width: panelAt.half, tall: 0.28, radius: 0.08, strength: 0.4 });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = at(x, y), cx = x + 0.5, cz = y + 0.5, r = hash2(0xa4ea, x * 3 + template, y);
      box(floor, cx, -0.025, cz, 1, 0.05, 1, P.tiles[String(t)] ?? P.tiles["0"]);
      if (t === AT_DOOR) {
        // A mat, and hatching along the sill.
        for (let i = 0; i < 6; i++) box(floor, x + 0.12 + i * 0.152, 0.002, y + 0.08, 0.075, 0.006, 0.07, P.hatch);
      }
      if (t === AT_COVER) {
        const half = CRATE_W / 2;
        box(things, cx, CRATE_H / 2, cz, CRATE_W, CRATE_H, CRATE_W, P.crate, 0.88 + r * 0.24);
        for (const y0 of [0.04, CRATE_H - 0.04]) box(things, cx, y0, cz, CRATE_W + 0.02, 0.05, CRATE_W + 0.02, P.crateEdge);
        for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(things, cx + px * (half - 0.02), CRATE_H / 2, cz + pz * (half - 0.02), 0.06, CRATE_H, 0.06, P.crateEdge);
        if (r < 0.5) box(things, cx + (r - 0.25) * 0.6, CRATE_H + 0.06, cz - 0.08, 0.3, 0.12, 0.24, P.crateSmall);
        else box(things, cx, CRATE_H + 0.012, cz, 0.5, 0.024, 0.44, P.sheet);
      }
      if (t !== AT_WALL) continue;
      box(walls, cx, WALL_H / 2, cz, 1, WALL_H, 1, P.wallTop, 1, 0);
      box(walls, cx, WALL_H + 0.001, cz, 1, 0.004, 1, P.wallTop, P.topShade, 0);      // nobody walks up there
      for (const [dx, dy] of SIDES) {
        const next = at(x + dx, y + dy);
        if (next === AT_WALL) continue;
        // Cap, skirting, and here and there a cabinet, a pipe, a screen or a lamp.
        const face = (out, up, along, wide, high, deep, hex, k) => box(things, cx + dx * (0.5 + out) + (dx ? 0 : along), up, cz + dy * (0.5 + out) + (dy ? 0 : along), dx ? deep : wide, high, dy ? deep : wide, hex, k);
        face(-0.02, WALL_H + 0.01, 0, 1, 0.03, 0.05, P.cap);
        face(0.006, 0.035, 0, 1, 0.07, 0.014, P.skirting);
        if (plain.has(`${x},${y},${dx},${dy}`)) continue;
        // A cold strip low on the wall at every so many cells along it, and no cabinet there.
        const strip = (dx ? y : x) % P.stripEvery === 0, roll = hash2(0xa4eb + dx * 7 + dy * 13, x, y), s = strip && roll >= 0.16 && roll < 0.28 ? 1 : roll;
        if (strip) {
          const along = 0.12, [px, pz] = [cx + dx * 0.512 + (dx ? 0 : along), cz + dy * 0.512 + (dy ? 0 : along)];
          face(0.004, 0.16, along, 0.46, 0.05, 0.008, P.skirting);
          signs?.solid(ox + px, 0.16, oz + pz, dx, dy, 0.42, 0.022, P.strip);
          lamp(px, 0.16, pz, dx, dy, P.strip, { width: 0.19, tall: 0.01, radius: 0.09, strength: 0.5 });
        }
        if (s < 0.16) {
          face(0.03, 0.62, 0, 0.09, 0.03, 0.06, P.fixture);
          lamp(cx + dx * 0.55 + (dx ? 0 : 0), 0.6, cz + dy * 0.55, dx, dy, s < 0.11 ? P.lampWarm : P.lampCool, { width: 0.03 });
          if (look) lamps.push({ x: ox + cx + dx * 0.68, z: oz + cz + dy * 0.68, ...(s < 0.11 ? look.lamps.warm : look.lamps.cool), ...look.lamps.indoors });
        } else if (s < 0.28) { face(0.03, 0.22, 0.2, 0.2, 0.36, 0.06, P.fixture); face(0.062, 0.28, 0.2, 0.15, 0.16, 0.004, P.skirting); }
        else if (s < 0.40) { for (const a of [-0.3, -0.24]) face(0.025, WALL_H / 2, a, 0.03, WALL_H, 0.03, P.pipe); face(0.026, 0.7, 0, 1, 0.03, 0.03, P.pipe); }
        else if (s < 0.47 && template !== 0) { face(0.012, 0.42, -0.1, 0.26, 0.16, 0.024, P.fixture); signs?.solid(ox + cx + dx * 0.526 + (dx ? 0 : -0.1), 0.42, oz + cz + dy * 0.526 + (dy ? 0 : -0.1), dx, dy, 0.22, 0.12, P.screen, { k: 0.8 }); lamp(cx + dx * 0.53 + (dx ? 0 : -0.1), 0.42, cz + dy * 0.53 + (dy ? 0 : -0.1), dx, dy, P.screen, { width: 0.1, tall: 0.06, radius: 0.07, strength: 0.5 }); }
      }
    }
  }
  const surface = look ? createCityLook(look) : null;
  surface?.lampsOf(lampMap(lamps, [], ox, oz, w, h));
  surface?.mistOf(mistMap(() => look.mist.indoors, w, h));
  group.userData.free = () => surface?.free();
  const add = (pile, kind, role) => {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    if (kind !== "ground") patch?.(material);
    surface?.patch(material, kind, { kind: WALL_KINDS[dress.wall] });
    for (const geometry of pile.geometries({ extra: kind === "mass" ? "deck" : "paving" })) {
      const mesh = new THREE.Mesh(geometry, material);
      if (role) mesh.userData.role = role;
      group.add(mesh);
    }
  };
  add(floor, "ground"); add(walls, "mass"); add(things, "thing");
  const lit = signs?.build(clock, patch);
  if (lit) group.add(lit);
  const glow = surface && emitters.length ? createGlow(emitters, look.glow, surface.uniforms.cityNoise.value, { flat: true }) : null;
  if (glow) { group.add(glow.group); glow.show({ halos: true, mirrors: true }); }
  // Always the same evening in here: a damp floor, and lit by its own lamps. But the scene lights its floor by the hour, so the
  // mist has the floor's own colour: the blue of the night lay on a grey floor in blotches.
  group.userData.frame = ({ tick, focus, toward, span, pixel, tilt }) => {
    const time = (tick % 36000) / 10;
    clock.glowTick.value = Math.max(0, tick % 36000);
    surface?.frame({ time, dark: 1, wet: look.wet.indoors, rain: 0, focus, toward, span, pixel, mistOwn: look.mist.indoorsLift });
    glow?.frame({ tick: Math.max(0, tick % 36000), dark: 1, wet: look.wet.indoors, toward, tilt });
  };
  return group;
}
