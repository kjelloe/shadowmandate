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
// move nor point: a beam that swept a floor would read as something that sees.

import * as THREE from "three";
import { hash2 } from "./terrain3d.js";
import { createCityLook, WALL_KINDS, PAVING_KINDS } from "./citylook.js";
import { createGlow } from "./glow.js";
import { createPiles, pour } from "./bake.js";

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
const BOX = new THREE.BoxGeometry(1, 1, 1);

// The four plans (warehouse, office, works, transit) as floor and wall.
export const AREA_DRESS = [
  { floor: "concrete", wall: "ribs" }, { floor: "grid", wall: "panels" }, { floor: "plates", wall: "ribs" }, { floor: "slabs", wall: "panels" },
];

// Everything that stands in the compound: flat tiles, walls with cap and skirting,
// crates with straps, and what hangs on the walls. `look`: tokens.look; `patch`: opens
// what stands between the camera and the operative.
export function buildArea(areaStatic, ox, oz, { look = null, patch = null } = {}) {
  const { tiles, width: w, height: h, template = 0 } = areaStatic, group = new THREE.Group();
  const dress = AREA_DRESS[template] ?? AREA_DRESS[0], at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? AT_WALL : tiles[y * w + x]);
  const floor = createPiles(64), walls = createPiles(64), things = createPiles(64), m = new THREE.Matrix4(), color = new THREE.Color(), emitters = [];
  const box = (pile, x, y, z, sx, sy, sz, hex, k = 1) => {
    const [r, g, b] = hexRgb(hex);
    pour(pile, BOX, m.makeScale(sx, sy, sz).setPosition(ox + x, y, oz + z), color.setRGB(r * k, g * k, b * k), PAVING_KINDS[dress.floor]);
  };
  const lamp = (x, y, z, nx, nz, hex, more) => emitters.push({ x: ox + x, y, z: oz + z, color: hex, radius: 0.17, strength: 0.75, floor: 0.012, wall: [nx, nz], ...more });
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
      box(walls, cx, WALL_H / 2, cz, 1, WALL_H, 1, P.wallTop);
      box(walls, cx, WALL_H + 0.001, cz, 1, 0.004, 1, P.wallTop, P.topShade);      // nobody walks up there
      for (const [dx, dy] of SIDES) {
        const next = at(x + dx, y + dy);
        if (next === AT_WALL) continue;
        // Cap, skirting, and here and there a cabinet, a pipe, a screen or a lamp.
        const face = (out, up, along, wide, high, deep, hex, k) => box(things, cx + dx * (0.5 + out) + (dx ? 0 : along), up, cz + dy * (0.5 + out) + (dy ? 0 : along), dx ? deep : wide, high, dy ? deep : wide, hex, k);
        face(-0.02, WALL_H + 0.01, 0, 1, 0.03, 0.05, P.cap);
        face(0.006, 0.035, 0, 1, 0.07, 0.014, P.skirting);
        const s = hash2(0xa4eb + dx * 7 + dy * 13, x, y);
        if (s < 0.16) {
          face(0.03, 0.62, 0, 0.09, 0.03, 0.06, P.fixture);
          lamp(cx + dx * 0.55 + (dx ? 0 : 0), 0.6, cz + dy * 0.55, dx, dy, s < 0.11 ? P.lampWarm : P.lampCool, { width: 0.03 });
        } else if (s < 0.28) { face(0.03, 0.22, 0.2, 0.2, 0.36, 0.06, P.fixture); face(0.062, 0.28, 0.2, 0.15, 0.16, 0.004, P.skirting); }
        else if (s < 0.40) { for (const a of [-0.3, -0.24]) face(0.025, WALL_H / 2, a, 0.03, WALL_H, 0.03, P.pipe); face(0.026, 0.7, 0, 1, 0.03, 0.03, P.pipe); }
        else if (s < 0.47 && template !== 0) { face(0.012, 0.42, -0.1, 0.26, 0.16, 0.024, P.fixture); lamp(cx + dx * 0.53 + (dx ? 0 : -0.1), 0.42, cz + dy * 0.53 + (dy ? 0 : -0.1), dx, dy, P.screen, { width: 0.1, tall: 0.06, radius: 0.07, strength: 0.5 }); }
      }
    }
  }
  const surface = look ? createCityLook(look) : null;
  const add = (pile, kind, role) => {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    if (kind !== "ground") patch?.(material);
    surface?.patch(material, kind, { kind: WALL_KINDS[dress.wall] });
    for (const geometry of pile.geometries({ extra: "paving" })) {
      const mesh = new THREE.Mesh(geometry, material);
      if (role) mesh.userData.role = role;
      group.add(mesh);
    }
  };
  add(floor, "ground"); add(walls, "mass"); add(things, "thing");
  const glow = surface && emitters.length ? createGlow(emitters, look.glow, surface.uniforms.cityNoise.value) : null;
  if (glow) { group.add(glow.group); glow.show({ halos: true, mirrors: false }); }
  // Always the same evening in here: dry, and lit by its own lamps.
  group.userData.frame = ({ tick, focus, toward, span, pixel, tilt }) => {
    const time = (tick % 36000) / 10;
    surface?.frame({ time, dark: 1, wet: 0.12, rain: 0, focus, toward, span, pixel });
    glow?.frame({ tick: Math.max(0, tick % 36000), dark: 1, wet: 0.25, toward, tilt });
  };
  return group;
}
