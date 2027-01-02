// client/js/area3d.js — the compound diorama (S17 mission areas): a dressed place (interior.js, furniture.js) poured into the meshes
// a compound has: floor, walls, things, and what is lit.
//
// Like terrain3d, this file owns GEOMETRY only: every colour arrives through
// setAreaTokens from style_tokens.json (areaPalette). One build per area id;
// the mutable things — guards, occupants, the terminal, the objective — are
// drawn by scene.js through the same manifest-driven visual pool the street
// uses, so this file never learns what a guard looks like.
//
// WHAT STANDS HERE TELLS NO LIE ABOUT COVER OR SIGHT (S15; the rules in interior.js). Nothing in it moves or points, for whatever
// swept a floor would read as something that sees; only a dance floor changes its light, slowly, and not under reduced motion.

import * as THREE from "three";
import { hash2 } from "./terrain3d.js";
import { createCityLook, lampMap, mistMap, WALL_KINDS, PAVING_KINDS } from "./citylook.js";
import { createGlow } from "./glow.js";
import { createSignPile, glyphTile } from "./signs.js";
import { KITS, SIDES, WALL, DOOR, COVER, houseShape, interiorPlan } from "./interior.js";
import { DOORS, ISLANDS, LIES, LOW, NICHES } from "./furniture.js";

// Raw /255, deliberately NOT THREE.Color(hex): colour management would
// sRGB-decode the palette and darken the floor about fivefold — the same
// trap the street tiles document.
function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

let P = null, calm = null;
// `tone`: tokens.tone.compounds (LT-1b): a lamp at the door and cold strips; the walls may be darker, what stands in a room never is.
export function setAreaTokens(palette, tone = null) { P = palette; calm = tone?.on ? tone : null; }

export const WALL_H = 1.1;

// ── A pile that is written straight into the arrays the card gets ──────────
// A compound is some ten thousand boxes along the axes: through matrices and lists they took most of the time of going in.
const FACES = [                            // normal, and the corners from outside
  [1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1], [-1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0], [0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], [0, 0, -1, 1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0], [0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 0],
].map((f) => Float32Array.from(f));
export const EAST = 1, WEST = 2, SOUTH = 4, NORTH = 8, TOP = 16, ROUND = 31;            // a box has no underside: it stands on something
function createPile(corners) {
  let n = 0, k = 0, position = new Float32Array(corners * 3), normal = new Int8Array(corners * 4), color = new Uint8Array(corners * 4), extra = new Float32Array(corners), index = new Uint32Array(corners * 1.5);
  const larger = (old, need) => { if (need <= old.length) return old; const a = new old.constructor(Math.max(need, old.length * 2)); a.set(old); return a; };
  const room = (more, edges) => { position = larger(position, (n + more) * 3); normal = larger(normal, (n + more) * 4); color = larger(color, (n + more) * 4); extra = larger(extra, n + more); index = larger(index, k + edges); };
  const byte = (v) => Math.round(255 * Math.min(1, v));
  return {
    // `faces`: which of its sides anybody can see.
    box(x0, y0, z0, sx, sy, sz, rgb, tone, kind, faces = ROUND) {
      room(20, 30);
      const r = byte(rgb[0] * tone), g = byte(rgb[1] * tone), b = byte(rgb[2] * tone);
      for (let f = 0; f < 5; f++) {
        if (!(faces & (1 << f))) continue;
        const F = FACES[f], first = n;
        for (let c = 3; c < 15; c += 3, n++) {
          const p = n * 3, q = n * 4;
          position[p] = x0 + F[c] * sx; position[p + 1] = y0 + F[c + 1] * sy; position[p + 2] = z0 + F[c + 2] * sz;
          normal[q] = F[0] * 127; normal[q + 1] = F[1] * 127; normal[q + 2] = F[2] * 127;
          color[q] = r; color[q + 1] = g; color[q + 2] = b; color[q + 3] = 255; extra[n] = kind;
        }
        index[k++] = first; index[k++] = first + 1; index[k++] = first + 2; index[k++] = first; index[k++] = first + 2; index[k++] = first + 3;
      }
    },
    // A ready shape, measured by s, turned by the nine numbers of `turn` (row by row), set down at x, y, z.
    shape({ position: from, normal: up, index: edges }, x, y, z, s, turn, rgb, tone, kind) {
      const count = from.length / 3, base = n, r = byte(rgb[0] * tone), g = byte(rgb[1] * tone), b = byte(rgb[2] * tone);
      room(count, edges.length);
      for (let i = 0; i < count; i++, n++) {
        const px = from[i * 3] * s[0], py = from[i * 3 + 1] * s[1], pz = from[i * 3 + 2] * s[2], ux = up[i * 3], uy = up[i * 3 + 1], uz = up[i * 3 + 2], p = n * 3, q = n * 4;
        for (let a = 0; a < 3; a++) { position[p + a] = [x, y, z][a] + turn[a * 3] * px + turn[a * 3 + 1] * py + turn[a * 3 + 2] * pz; normal[q + a] = 127 * (turn[a * 3] * ux + turn[a * 3 + 1] * uy + turn[a * 3 + 2] * uz); }
        color[q] = r; color[q + 1] = g; color[q + 2] = b; color[q + 3] = 255; extra[n] = kind;
      }
      for (const i of edges) index[k++] = base + i;
    },
    geometry(name) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(position.slice(0, n * 3), 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(normal.slice(0, n * 4), 4, true));
      geo.setAttribute("color", new THREE.BufferAttribute(color.slice(0, n * 4), 4, true));
      geo.setAttribute(name, new THREE.BufferAttribute(extra.slice(0, n), 1));
      geo.setIndex(new THREE.BufferAttribute(index.slice(0, k), 1));
      geo.computeBoundingSphere();
      return geo;
    },
  };
}
const shapeOf = (g, cut = 0) => ({ position: g.attributes.position.array, normal: g.attributes.normal.array, index: g.index.array.slice(0, g.index.count - cut) });
// Round things have few sides, more where they are large; those that stand have no underside either.
const STANDING = shapeOf(new THREE.CylinderGeometry(1, 1, 1, 8), 24), STOUT = shapeOf(new THREE.CylinderGeometry(1, 1, 1, 14), 42), LYING = shapeOf(new THREE.CylinderGeometry(1, 1, 1, 9)), DRUM = shapeOf(new THREE.CylinderGeometry(1, 1, 1, 18)), LARGE = 0.1;
const plateOf = (n) => shapeOf(new THREE.CircleGeometry(1, n).rotateX(-Math.PI / 2).translate(0, 0.5, 0)), PLATE = plateOf(18), SMALL_PLATE = plateOf(9), TUB = shapeOf(new THREE.CylinderGeometry(1, 1, 1, 18), 54), SMALL_TUB = shapeOf(new THREE.CylinderGeometry(1, 1, 1, 9), 27);
const UPRIGHT = [1, 0, 0, 0, 1, 0, 0, 0, 1], ALONG_X = [0, 1, 0, -1, 0, 0, 0, 0, 1], ALONG_Z = [1, 0, 0, 0, 0, -1, 0, 1, 0], ONES = [1, 1, 1];
const yawed = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const BOX = shapeOf(new THREE.BoxGeometry(1, 1, 1));
// Benches in a bow: one shape for each pair of radii.
const bows = new Map();
const bowOf = (r0, r1) => {
  const key = `${r0},${r1}`;
  if (!bows.has(key)) {
    const g = new THREE.LatheGeometry([[r0, 0], [r1, 0], [r1, 1], [r0, 1], [r0, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 12, Math.PI * 0.32, Math.PI * 1.36).toNonIndexed();
    g.computeVertexNormals();
    bows.set(key, { position: g.attributes.position.array, normal: g.attributes.normal.array, index: Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i) });
  }
  return bows.get(key);
};

const EX = [[1, 0], [0, -1], [-1, 0], [0, 1]], EW = SIDES;        // u and w of furniture.js in the world, by quarter turns
const SEEN = [SOUTH | EAST | WEST | TOP, EAST | SOUTH | NORTH | TOP, NORTH | EAST | WEST | TOP, WEST | SOUTH | NORTH | TOP];      // of a thing in a wall, whose back nobody sees

// Everything that stands in the compound. `kit`: which place it is (interior.js). `look`: tokens.look; `patch`: opens
// what stands between the camera and the operative; `open`: there are guests, by its hours (IN-8); `measure`: also say in userData.solids where each thing is, for the tests.
export function buildArea(area, ox, oz, { look = null, patch = null, kit: kitName = "warehouse", measure = false, open = false } = {}) {
  const wallTone = calm?.walls ?? 1, cold = calm && !calm.strip.not.includes(kitName), kit = KITS[kitName], own = { ...P.interiors.common, ...P.interiors[kitName] }, { width: w, height: h } = area, S = P.shape;
  const plan = interiorPlan(area, kit), { at, zones, site } = plan, group = new THREE.Group();
  const floor = createPile(8000), walls = createPile(10000), things = createPile(120000), signs = look ? createSignPile(look.signs) : null, emitters = [], lamps = [], strips = [], solids = [];
  // What is out in a place that is shut (`shut` in the tokens), as a share of its light: by the name of the light, or for every second lamp of that name; `paint`: the glass of a tile without its light. `nth`: which lamp is being drawn.
  // A lamp that is out is still there, as dark glass: the same meshes, and the same programs of the card.
  const dim = open ? null : P.shut[kitName];
  let nth = 0;
  // `wayOut`: the lamp at the door he can come in by, which burns always.
  let wayOut = false;
  const share = (name) => (!dim || wayOut ? 1 : dim.share[name] ?? ((nth % 2 && dim.second?.[name]) || (dim.share["*"] ?? 1)));
  const clock = { glowTick: { value: 0 }, glowNight: { value: 1 }, glowStill: { value: 0 } };
  const paint = (name) => { const hex = dim?.paint?.[name] ?? own[name] ?? P[name]; if (!hex) throw new Error(`${kitName}: no colour "${name}"`); return hex; };
  const rgbs = new Map(), rgbOf = (name) => { let c = rgbs.get(name); if (!c) rgbs.set(name, c = hexRgb(paint(name))); return c; };
  // What belongs to the walls but lies in the pile of things is as dark as they are.
  let from = "wall", ofWall = true;
  const dimmed = new Map(), rgbIn = (name) => { if (!ofWall || wallTone === 1) return rgbOf(name); let c = dimmed.get(name); if (!c) dimmed.set(name, c = rgbOf(name).map((v) => v * wallTone)); return c; };
  let front = null;                     // of the thing in a wall that is being drawn: how far its foot comes out of the wall
  const solid = (x0, y0, z0, x1, y1, z1) => { if (measure) solids.push([x0, y0, z0, x1, y1, z1, from]); if (front && y0 < 0.1) front.out = Math.max(front.out, front.of(x0, z0), front.of(x1, z1)); };
  const pavingOf = (zone) => PAVING_KINDS[kit.floor[zone] ?? kit.floor.hall], WIDE = PAVING_KINDS.wide;
  // By its middle on the ground and its foot.
  const thing = (x, y, z, sx, sy, sz, name, k = 1, faces = ROUND) => things.box(ox + x - sx / 2, y, oz + z - sz / 2, sx, sy, sz, rgbIn(name), k, 0, faces);
  // On the floor one sees the top of a thing and nothing else.
  const flat = (x, z, sx, sz, name, k = 1, y = 0.002, kind = WIDE) => floor.box(ox + x - sx / 2, y - 0.001, oz + z - sz / 2, sx, 0.002, sz, rgbOf(name), k, kind, TOP);
  const pool = (x, z, tone, reach, full) => { const t = own.lights[tone], strength = full * share(tone); lamps.push({ x: ox + x, z: oz + z, reach, strength, core: t.core, edge: t.edge }); };

  // The pen of furniture.js: a frame of its own at (x, z), turned by quarters. `faces`: which sides of its boxes are seen.
  const pen = (x, z, turn, faces = ROUND) => {
    const [ex, ez] = EX[turn], [wx, wz] = EW[turn], flip = turn % 2, inX = (u, v) => x + ex * u + wx * v, inZ = (u, v) => z + ez * u + wz * v;
    const facing = (d) => ({ w: [wx, wz], "-w": [-wx, -wz], u: [ex, ez], "-u": [-ex, -ez] })[d];
    const round = (shape, u, y, v, s, turned, name, k) => things.shape(shape, ox + inX(u, v), y, oz + inZ(u, v), s, turned, rgbIn(name), k, 0);
    const p = {
      open,
      box(u, y, v, su, sy, sv, name, k = 1, yaw = 0) {
        const px = inX(u, v), pz = inZ(u, v), sx = flip ? sv : su, sz = flip ? su : sv;
        if (yaw) things.shape(BOX, ox + px, y + sy / 2, oz + pz, [sx, sy, sz], yawed(yaw), rgbIn(name), k, 0); else thing(px, y, pz, sx, sy, sz, name, k, faces);
        solid(px - sx / 2, y, pz - sz / 2, px + sx / 2, y + sy, pz + sz / 2);
      },
      cyl(u, y, v, r, high, name, k = 1) { round(r > LARGE ? STOUT : STANDING, u, y + high / 2, v, [r, high, r], UPRIGHT, name, k); const px = inX(u, v), pz = inZ(u, v); solid(px - r * 0.9, y, pz - r * 0.9, px + r * 0.9, y + high, pz + r * 0.9); },
      lie(u, y, v, long, r, name, k = 1) { round(r > LARGE ? DRUM : LYING, u, y, v, [r, long, r], flip ? ALONG_Z : ALONG_X, name, k); const px = inX(u, v), pz = inZ(u, v), [hx, hz] = flip ? [r, long / 2] : [long / 2, r]; solid(px - hx, y - r, pz - hz, px + hx, y + r, pz + hz); },
      wheel(u, y, v, r, wide, name) { round(LYING, u, y, v, [r, wide, r], flip ? ALONG_X : ALONG_Z, name, 1); },
      // From one point to another across the front of a thing: a hand of a clock, a rail that climbs, a cord.
      bar(u0, y0, u1, y1, v, thick, deep, name, k = 1) {
        const long = Math.hypot(u1 - u0, y1 - y0), c = (u1 - u0) / long, s = (y1 - y0) / long, px = inX((u0 + u1) / 2, v), pz = inZ((u0 + u1) / 2, v), hu = (Math.abs(u1 - u0) + thick * Math.abs(s)) / 2, hy = (Math.abs(y1 - y0) + thick * Math.abs(c)) / 2, [hx, hz] = flip ? [deep / 2, hu] : [hu, deep / 2];
        things.shape(BOX, ox + px, (y0 + y1) / 2, oz + pz, [long, thick, deep], [c * ex, -s * ex, wx, s, c, 0, c * ez, -s * ez, wz], rgbIn(name), k, 0); solid(px - hx, (y0 + y1) / 2 - hy, pz - hz, px + hx, (y0 + y1) / 2 + hy, pz + hz);
      },
      disc(u, y, v, r, name, k = 1, thick = 0.004) {
        // In a wall one sees its face, and its rim if it is thick.
        const [plate, tub, whole] = r > LARGE / 2 ? [PLATE, TUB, DRUM] : [SMALL_PLATE, SMALL_TUB, LYING];
        round(faces === ROUND ? whole : thick > 0.004 ? tub : plate, u, y, v, [r, thick, r], [ex, wx, 0, 0, 0, -1, ez, wz, 0], name, k);
      },
      arc(u, y, v, r0, r1, high, name, k = 1) { round(bowOf(r0, r1), u, y, v, [1, high, 1], yawed((turn * Math.PI) / 2), name, k); const px = inX(u, v), pz = inZ(u, v); solid(px - r1, y, pz - r1, px + r1, y + high, pz + r1); },
      arcLight(u, y, v, r, name) { round(STANDING, u, y, v, [r, 0.006, r], UPRIGHT, name, share(name)); },
      panel(u, y, v, su, sy, name, k = 1) { thing(inX(u, v), y - sy / 2, inZ(u, v), flip ? 0.002 : su, sy, flip ? su : 0.002, name, k, SEEN[turn] & ~TOP); },
      flat(u, v, su, sv, name, k = 1, y = 0.002) { flat(inX(u, v), inZ(u, v), flip ? sv : su, flip ? su : sv, name, k, y); },
      lit(u, y, v, way, wide, high, name, k = 1) { const [nx, nz] = facing(way); signs?.solid(ox + inX(u, v), y, oz + inZ(u, v), nx, nz, wide, high, paint(name), { k: k * share(name) }); },
      glyph(u, y, v, size, r, name, k = 1) { signs?.glyph(ox + inX(u, v), y, oz + inZ(u, v), wx, wz, size, glyphTile(r), paint(name), { k, mode: "paint" }); },
      letter(u, y, v, size, key, name, k = 1) { signs?.letter(ox + inX(u, v), y, oz + inZ(u, v), wx, wz, size, key, paint(name), { k, mode: "paint" }); },
      pool(u, v, tone, reach, strength) { pool(inX(u, v), inZ(u, v), tone, reach, strength); },
      halo(u, y, v, tone, radius, width = 0, strength = 0.5) { emitters.push({ x: ox + inX(u, v), y, z: oz + inZ(u, v), color: own.lights[tone].glow, radius, strength: strength * share(tone), floor: 0.012, wall: [wx, wz], width }); },
    };
    return p;
  };

  // ── Floor ──
  const niche = new Map(plan.niches.flatMap((n) => Array.from({ length: n.long }, (_, i) => [n.side % 2 ? (n.y + i) * w + n.x : n.y * w + n.x + i, n])));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = at(x, y), n = niche.get(y * w + x), zone = t === DOOR ? "hall" : zones[y * w + x] ?? n?.zone ?? "hall";
    if (t === WALL && !n) continue;
    flat(x + 0.5, y + 0.5, 1, 1, t === DOOR ? "sill" : t === COVER ? "island" : `floor_${zone}`, 0.97 + hash2(0xf401, x, y) * 0.06, 0, pavingOf(zone));
    // A pattern laid in the floor, and a border of another tone along the walls.
    if (t === WALL || t === COVER || t === DOOR) continue;
    const kind = pavingOf(zone), inlay = kit.inlay[zone];
    if (inlay === "chequer") for (const i of [0, 0.5]) flat(x + 0.25 + i, y + 0.25 + i, 0.5, 0.5, "inlay", 1, 0.001, kind);
    // Panels of parquet, the boards of one brighter than those of the next, in darker frames.
    if (inlay === "parquet") { if ((x + y) % 2) flat(x + 0.5, y + 0.5, 1, 1, "inlay", 1, 0.001, kind); flat(x + 0.5, y, 1, 0.045, "border", 1, 0.0015); flat(x, y + 0.5, 0.045, 1, "border", 1, 0.0015); }
    if (inlay === "slabs") { flat(x + 0.5, y, 1, 0.026, "inlay", 1, 0.001, kind); flat(x, y + 0.5, 0.026, 1, "inlay", 1, 0.001, kind); }
    if (kit.inlay.border) for (const [dx, dy] of SIDES) if (at(x + dx, y + dy) === WALL) { flat(x + 0.5 + dx * 0.35, y + 0.5 + dy * 0.35, dx ? 0.3 : 1, dy ? 0.3 : 1, "border", 1, 0.002); flat(x + 0.5 + dx * 0.19, y + 0.5 + dy * 0.19, dx ? 0.02 : 1, dy ? 0.02 : 1, kit.lines, 0.9, 0.003); }
  }
  const lying = { flat: (x, z, sx, sz, name, k, y, kind) => flat(x, z, sx, sz, name, k, y, kind ? PAVING_KINDS[kind] : WIDE), plate: (x, z, sx, sz, name, k, more) => signs?.plate(ox + x, 0.006, oz + z, 1, 0, sx, sz, paint(name), { k: k * share(name), ...more, ...(dim?.paint?.[name] && { mode: "steady" }) }),
    letter: (x, z, size, key, name, k = 0.75) => signs?.letterLaid(ox + x, 0.006, oz + z, size, key, paint(name), { k, mode: "paint" }), pool, hash: (x, y) => hash2(0xf601 + site, x, y) };
  for (const o of plan.opens) LIES[o.kind](o, lying);
  if (area.objective && kit.goalRug) { const { x, y } = area.objective; LIES[kit.goalRug]({ x0: x - 1, x1: x + 2, y0: y - 0.5, y1: y + 1.5 }, lying); }

  // ── Walls ──
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (at(x, y) !== WALL) continue;
    const n = niche.get(y * w + x), [nx, nz] = n ? EW[n.side] : [0, 0], thick = n ? 1 - n.deep : 1, sx = nx ? thick : 1, sz = nz ? thick : 1, cx = x + 0.5 - (nx * (1 - thick)) / 2, cz = y + 0.5 - (nz * (1 - thick)) / 2;
    // Between two whole cells of wall nobody sees anything.
    const shut = (dx, dy) => x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && at(x + dx, y + dy) === WALL && !niche.has((y + dy) * w + x + dx) && !n;
    walls.box(ox + cx - sx / 2, 0, oz + cz - sz / 2, sx, WALL_H, sz, rgbOf("wall"), 1, 0, (shut(1, 0) ? 0 : EAST) | (shut(-1, 0) ? 0 : WEST) | (shut(0, 1) ? 0 : SOUTH) | (shut(0, -1) ? 0 : NORTH));
    walls.box(ox + cx - sx / 2, WALL_H, oz + cz - sz / 2, sx, 0.003, sz, rgbOf("wall"), P.topShade, 0, TOP);      // nobody walks up there
    for (const [dx, dy] of SIDES) {
      if (at(x + dx, y + dy) === WALL) continue;
      if (n && nx === dx && nz === dy) { const back = 0.48 - n.deep; thing(x + 0.5 + dx * back, WALL_H - 0.005, y + 0.5 + dy * back, dx ? 0.05 : 1, 0.03, dy ? 0.05 : 1, "cap"); continue; }
      const f = (out, up, high, deep, name) => thing(x + 0.5 + dx * (0.5 + out), up, y + 0.5 + dy * (0.5 + out), dx ? deep : 1, high, dy ? deep : 1, name);
      f(-0.02, WALL_H - 0.005, 0.03, 0.05, "cap"); f(0.006, 0, 0.04, 0.014, "skirting");
    }
  }
  drawHouse();
  const coldStrip = (p, u, v, y, halo = true) => { const { tone, wide, reach, strength } = calm.strip; p.lit(u, y, v, "w", wide, 0.022, tone); if (halo) p.halo(u, y, v + 0.007, tone, 0.07, wide / 2, 0.3); p.pool(u, v + 0.1, tone, reach, strength * (halo ? 1 : calm.strip.share)); };
  for (const [i, n] of plan.niches.entries()) {
    const mid = n.long / 2, [x, z] = n.side % 2 ? [n.x + (EW[n.side][0] > 0 ? 1 : 0), n.y + mid] : [n.x + mid, n.y + (EW[n.side][1] > 0 ? 1 : 0)], p = pen(x, z, n.side, SEEN[n.side]);
    ofWall = true; for (const s of [-1, 1]) { p.box(s * (mid - 0.03), 0, -n.deep / 2, 0.06, WALL_H, n.deep, "wall", 1.12); p.box(s * (mid - 0.03), 0, 0.012, 0.07, WALL_H, 0.03, "pier"); p.box(s * (mid - 0.03), WALL_H, -n.deep / 2, 0.06, 0.012, n.deep, "cap"); }
    ofWall = false;
    if (cold) { const [nx, nz] = EW[n.side]; front = { out: 0, of: (px, pz) => (px - x) * nx + (pz - z) * nz }; }
    nth = i;
    NICHES[n.kind](p, n);
    nth = 0;
    // A cold strip along its foot, where nothing stands before it.
    if (cold && front.out < calm.strip.outMost) {
      const out = Math.max(front.out, 0.028); p.box(0, 0, out + 0.01, n.long - 0.14, 0.055, 0.02, "dark", 1.3);
      for (let i = 0; i < n.long; i++) coldStrip(p, i + 0.5 - mid, out + 0.022, 0.034, false);
    }
    front = null;
  }
  from = "strip";
  // What is left of the walls: a band as high as a door, and here and there something on it.
  const c = kit.plain;
  for (const f of plan.plain) {
    const [dx, dy] = EW[f.side], p = pen(f.x + 0.5 + dx * 0.5, f.y + 0.5 + dy * 0.5, f.side, SEEN[f.side]), has = (k) => f.hangs.includes(k);
    ofWall = true; p.panel(0, 0.16, 0.004, 1, 0.24, c.band, 1); p.box(0, 0.28, 0.006, 1, 0.012, 0.012, "trim"); ofWall = false;
    nth = f.i >> 1;
    if (has("strip")) { p.lit(0, 0.315, 0.013, "w", 0.5, 0.016, c.strip); p.halo(0, 0.315, 0.02, c.strip, 0.07, 0.3, 0.22); p.pool(0, 0.12, c.strip, 0.5, 0.9); }
    if (cold && f.i % calm.strip.every === 0) coldStrip(p, 0, 0.013, calm.strip.y);
    if (has("sconce")) { p.box(0, 0.36, 0.02, 0.05, 0.05, 0.035, "lampShade", 1.2); p.lit(0, 0.356, 0.0385, "w", 0.042, 0.012, c.sconce); p.halo(0, 0.38, 0.03, c.sconce, 0.13); p.pool(0, 0.18, c.sconce, 0.55, 2.4); }
    if (c.pipes) for (const [y, r, name] of [[0.5, 0.026, "pipeA"], [0.57, 0.018, "pipeB"], [0.44, 0.014, "pipeA"]]) { p.lie(0, y, 0.035, 1, r, name); p.box(f.i % 2 ? 0.2 : -0.2, y - r - 0.004, 0.03, 0.02, 2 * r + 0.008, 0.05, "steel", 1.4); }
    if (has("lampHigh")) { p.box(0, 0.82, 0.03, 0.09, 0.06, 0.06, "dark"); p.lit(0, 0.845, 0.061, "w", 0.07, 0.034, c.lampHigh); p.halo(0, 0.845, 0.06, c.lampHigh, 0.13); p.pool(0, 0.25, c.lampHigh, 0.8, 2.6); }
    if (has("picture")) { p.box(0, 0.36, 0.008, 0.26, 0.2, 0.012, "trim"); p.box(0, 0.375, 0.015, 0.23, 0.17, 0.004, "cloth", 0.8); p.glyph(0, 0.46, 0.019, 0.13, f.v * 1.6, "pale", 0.4); }
    if (has("sign")) { p.box(0, 0.4, 0.01, 0.3, 0.24, 0.016, "dark"); p.glyph(-0.06, 0.52, 0.02, 0.17, f.v * 2, c.sign, 0.65); p.glyph(0.07, 0.52, 0.02, 0.17, (f.v * 7) % 1, c.sign, 0.65); }
    if (has("offer")) { p.box(0, 0.4, 0.01, 0.42, 0.26, 0.012, "white", 0.8); p.lit(0, 0.53, 0.0175, "w", 0.4, 0.24, "offer", 0.5); p.glyph(-0.1, 0.53, 0.019, 0.17, f.v, "white", 0.9); p.glyph(0.09, 0.53, 0.019, 0.17, (f.v * 7) % 1, "white", 0.9); }
    if (has("roundel")) { p.disc(0, 0.56, 0.012, 0.15, "lineA"); p.disc(0, 0.56, 0.016, 0.1, "pale", 0.8); p.box(0, 0.525, 0.02, 0.4, 0.07, 0.008, "lineB"); for (const s of [-1, 0, 1]) p.glyph(s * 0.11, 0.56, 0.026, 0.07, (f.v * 9 + s * 0.3 + 1) % 1, "pale", 0.9); }
  }
  nth = 0;
  for (const s of plan.stands) ISLANDS[s.kind](pen(s.x, s.z, s.turn), s);

  // ── Doors ──
  from = "door"; ofWall = true;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) === DOOR) {
    const alongX = at(x - 1, y) === WALL || at(x + 1, y) === WALL, p = pen(x + 0.5, y + 0.5, alongX ? 0 : 1);
    for (const s of [-1, 1]) { const [px, pz] = alongX ? [x + s, y] : [x, y - s]; if (at(px, pz) === WALL) DOORS[kit.door](p, s); }
  }
  // The one warm lamp: on a post in the door he can come in by, which everybody knows, at its corner to the room. Never at what a job is about.
  // It stands on the side of the door that the first view sees; from behind, the arm that holds on to the top of the wall says it is no floating light.
  ofWall = false;
  const jambs = !calm ? [] : (area.doors ?? []).flatMap((d) => EW.map(([dx, dy], side) => ({ d, dx, dy, side }))).filter(({ d, dx, dy }) => at(d.x - dx, d.y - dy) === WALL).sort((p, q) => q.dx + q.dy - p.dx - p.dy);
  if (jambs.length) {
    const { d, dx, dy, side } = jambs[0], { reach, strength, high } = calm.warm, v = 0.062, [ex, ez] = EX[side], room = (ex ? d.x + ex >= 0 && d.x + ex < w : d.y + ez >= 0 && d.y + ez < h) ? 1 : -1, u = 0.4 * room;
    const p = pen(d.x + 0.5 - dx * 0.5, d.y + 0.5 - dy * 0.5, side);
    wayOut = true;
    p.box(u, 0, 0.02, 0.05, 0.03, 0.04, "dark"); p.box(u, 0, 0.02, 0.022, high, 0.022, "dark", 1.4); p.box(u, high - 0.02, (v - 0.12) / 2, 0.026, 0.022, v + 0.12, "dark", 1.4); p.box(u, WALL_H, -0.1, 0.05, high - 0.02 - WALL_H, 0.04, "dark", 1.4); p.box(u, high - 0.03, v, 0.13, 0.03, 0.13, "lampShade", 1.2);
    for (const [way, a, b] of [["w", 0, 0.061], ["-w", 0, -0.061], ["u", 0.061, 0], ["-u", -0.061, 0]]) p.lit(u + a, high - 0.055, v + b, way, 0.12, 0.05, "warm");
    p.pool(u + 0.3 * room, 0.35, "warm", reach, strength);
    // The sign of an open house, lit on both sides, under the lamp. Off it is not there.
    if (open) { p.box(u, high - 0.3, v, 0.24, 0.15, 0.02, "dark"); for (const [way, k] of [["w", 1], ["-w", -1]]) p.lit(u, high - 0.225, v + k * 0.0115, way, 0.22, 0.13, "pale", 0.9); p.glyph(u, high - 0.225, v + 0.013, 0.12, 0.37, "dark", 1); p.pool(u + 0.2 * room, 0.5, "cool", 0.9, 1.8); }
    emitters.push({ x: ox + d.x + 0.5 - dx * (0.5 - v) + ex * u, y: high - 0.055, z: oz + d.y + 0.5 - dy * (0.5 - v) + ez * u, color: own.lights.warm.glow, radius: 0.13, strength: 0.6, floor: 0.012 });
    wayOut = false;
  }
  const over = kit.over && { ...kit.over, ...dim?.over };
  from = "island"; for (const b of plan.blocks) { ISLANDS[b.kind](pen(b.x, b.z, b.turn), b); if (over) pool(b.x, b.z, over.tone, over.reach, over.strength * (0.6 + 0.5 * b.v)); }
  from = "low"; for (const o of plan.low) LOW[o.kind](pen(o.x, o.z, o.turn), o);
  // Light from the ceiling, which is off with the roof.
  const up = { ...kit.ceiling, ...dim?.ceiling }, lively = open ? 1.35 : 1;
  for (let y = 1; y < h; y++) for (let x = 1; x < w; x++) if (zones[y * w + x] && x % up.every === 1 && y % up.every === (zones[y * w + x] === "hall" ? 1 : 0)) {
    nth = Math.floor(x / up.every) + Math.floor(y / up.every);
    if (up.panel) strips.push({ x0: ox + x + 0.5 - up.panel[0], x1: ox + x + 0.5 + up.panel[0], z0: oz + y + 0.5 - up.panel[1], z1: oz + y + 0.5 + up.panel[1], reach: up.reach, strength: up.strength * lively * share(up.tone), core: own.lights[up.tone].core });
    else pool(x + 0.5, y + 0.5, up.tone, up.reach, up.strength * lively);
  }

  // The house itself (houseShape): plates and small things on its walls, piers, the ledge, frames, lines.
  function drawHouse() {
    const shape = houseShape(area), bare = (x, y) => !niche.has(y * w + x), top = WALL_H + 0.03;
    // A niche opens the wall, so what lies on the wall there goes, and what hangs on its face.
    const whole = ({ x, y, dx, dy }) => { const n = niche.get(y * w + x); return !n || EW[n.side][0] !== dx || EW[n.side][1] !== dy; };
    const at2 = (x, y, z, sx, sy, sz, name, k) => thing(x, y - sy / 2, z, sx, sy, sz, name, k);
    for (const { x, y, open } of shape.tops) {
      if (!bare(x, y)) continue;
      const [e, west, s, n] = open.map((o) => (o ? 0.12 : 0)), sx = 1 - e - west, sz = 1 - n - s;
      walls.box(ox + x + west, WALL_H, oz + y + n, sx, 0.03, sz, rgbOf("wall"), S.slab, S.deck, (e ? EAST : 0) | (west ? WEST : 0) | (s ? SOUTH : 0) | (n ? NORTH : 0) | TOP);
    }
    for (const p of shape.piers) {
      if (!whole(p)) continue;
      const { x, y, dx, dy, end, last } = p, along = end * (last ? 0.5 - S.pier / 2 : 0.5), ax = Math.abs(dy), az = Math.abs(dx);
      at2(x + 0.5 + dx * (0.5 + S.pierOut / 2) + ax * along, WALL_H / 2 - 0.05, y + 0.5 + dy * (0.5 + S.pierOut / 2) + az * along, ax ? S.pier : S.pierOut, WALL_H - 0.1, az ? S.pier : S.pierOut, "pier");
    }
    for (const l of shape.ledges) {
      if (!whole(l)) continue;
      const { x, y, dx, dy } = l, course = (out, y0, high, k) => at2(x + 0.5 + dx * (0.5 + out / 2), y0, y + 0.5 + dy * (0.5 + out / 2), dx ? out : 1, high, dy ? out : 1, "pier", k);
      course(S.ledgeOut, WALL_H - 0.12, 0.035, 1.25); course(0.004, WALL_H - 0.16, 0.045, 0.35);
      for (const y0 of [0.38, 0.74]) course(0.003, y0, 0.016, 0.3);      // joints between the plates of the wall
    }
    for (const { x, y, dx, dy } of shape.jambs) for (const side of [-1, 1]) at2(x + 0.5 + dx * 0.47 + Math.abs(dy) * side * 0.47, WALL_H / 2, y + 0.5 + dy * 0.47 + Math.abs(dx) * side * 0.47, 0.06, WALL_H, 0.06, "frame", 0.8);
    for (const { x, y, dx, dy } of shape.lines) flat(x + 0.5 + dx * 0.4, y + 0.5 + dy * 0.4, dx ? 0.028 : 1, dy ? 0.028 : 1, kit.lines, 1, 0.0045);
    if (kit.paint) {
      for (const { x, y } of shape.lanes) flat(x, y + 0.5, 0.045, 0.5, kit.lines, 1, 0.004);
      for (const g of shape.gratings) { const put = (a, d, sx, sz, y, name, k) => flat(g.x + (g.alongX ? a : d), g.y + (g.alongX ? d : a), g.alongX ? sx : sz, g.alongX ? sz : sx, name, k, y); put(0, 0, 0.42, 0.16, 0.0025, "fixture"); put(0, 0, 0.39, 0.13, 0.0035, "skirting", 0.8); for (let i = 0; i < 7; i++) put(-0.165 + i * 0.055, 0, 0.018, 0.13, 0.0045, "fixture", 1.1); }
    }
    for (const t of shape.small) {
      if (!bare(Math.floor(t.x), Math.floor(t.y))) continue;
      const bar = (a, d, y, la, high, lc, name, k) => at2(t.x + (t.alongX ? a : d), y, t.y + (t.alongX ? d : a), t.alongX ? la : lc, high, t.alongX ? lc : la, name, k), pipe = pen(t.x, t.y, t.alongX ? 0 : 1);
      if (t.kind === "tray") { bar(0, -0.14, top + 0.02, 1, 0.012, 0.16, "fixture"); for (const d of [-0.21, -0.07]) bar(0, d, top + 0.035, 1, 0.03, 0.008, "pipe", 1.4); for (const d of [-0.17, -0.13, -0.1]) pipe.lie(0, top + 0.036, d, 1, 0.012, "pipe", 1 + d); }
      if (t.kind === "duct") { bar(0, 0.08, top + 0.07, 0.9, 0.11, 0.2, "fixture"); for (const a of [-0.3, 0, 0.3]) bar(a, 0.08, top + 0.07, 0.02, 0.124, 0.214, "pipe", 1.3); }
      if (t.kind === "vents") for (const a of [-0.2, 0.05, 0.27]) { pipe.cyl(a, top, 0, 0.045, 0.14, "fixture"); pipe.cyl(a, top + 0.135, 0, 0.065, 0.02, "cap", 0.6); }
      if (t.kind === "hatch") { bar(0, 0, top + 0.02, 0.36, 0.04, 0.36, "fixture"); bar(0, 0, top + 0.043, 0.28, 0.008, 0.28, "skirting"); }
    }
  }

  // ── Into meshes ──
  const surface = look ? createCityLook(look) : null;
  surface?.lampsOf(lampMap(lamps, strips, ox, oz, w, h));
  // Mist lies where there is a reason for it: in a cold store, and in no other place.
  if (kit.mist) surface?.mistOf(mistMap(() => look.mist.indoors, w, h));
  Object.assign(group.userData, { free: () => surface?.free(), solids, plan, kit: kitName, grade: own.grade });
  for (const [pile, kind] of [[floor, "ground"], [walls, "mass"], [things, "thing"]]) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    if (kind === "mass") material.color.setScalar(wallTone);
    if (kind !== "ground") patch?.(material);
    surface?.patch(material, kind, { kind: WALL_KINDS[kit.wall] });
    group.add(new THREE.Mesh(pile.geometry(kind === "mass" ? "deck" : "paving"), material));
  }
  const lit = signs?.build(clock, patch);
  if (lit) group.add(lit);
  const glow = surface && emitters.length ? createGlow(emitters, look.glow, surface.uniforms.cityNoise.value, { flat: true }) : null;
  if (glow) { group.add(glow.group); glow.show({ halos: true, mirrors: true }); }
  // Always the same evening in here: lit by its own lamps. But the scene lights its floor by the hour, so
  // mist has the floor's own colour: the blue of the night lay on a grey floor in blotches.
  group.userData.frame = ({ tick, focus, toward, span, pixel, tilt, still }) => {
    const now = Math.max(0, tick % 36000);
    clock.glowTick.value = now; clock.glowStill.value = still ? 1 : 0;
    surface?.frame({ time: now / 10, dark: 1, wet: kit.wet, rain: 0, focus, toward, span, pixel, still, mistOwn: look.mist.indoorsLift });
    glow?.frame({ tick: now, dark: 1, wet: kit.wet, toward, tilt, still });
  };
  return group;
}
