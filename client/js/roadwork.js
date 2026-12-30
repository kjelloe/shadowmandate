// client/js/roadwork.js — what is painted and let into the street (BD-4; specs/12, S15): dashes on the
// kerb, a line before a crossing, hatching there in works and port, and a grating in the middle of a junction.
//
// ALL OF IT IS FLAT AND SQUARE. Our marks are rings and amber means NOTICED, so nothing here is round and nothing is amber
// (test/roadwork.test.js). It lies a hair over its ground, not at the height of the older lines, or it would cover people's feet. It is poured into
// the mesh of the road's paint: no draw call.

import * as THREE from "three";
import { CHUNK } from "./bake.js";
import { hexRgb, TRAIT_STYLES, SIDEWALK_W, STREET_TILE, TRANSIT_TILE } from "./terrain3d.js";

export const LIES = 0.003;                       // over its ground
const KERB_TOP = 0.006;                          // half a kerb stone over `h` (terrain3d.js)
const HATCHED = new Set(["industrial", "port"]);

// Rectangles and slanted bars, each { kind, corners: [[x, z] x 4], y? } with its corners anticlockwise from above.
export function roadworkPlan({ tiles, size, districts = null }, { sidewalks, markings }, cfg) {
  const out = [], road = (x, y) => x >= 0 && y >= 0 && x < size && y < size && (tiles[y * size + x] === STREET_TILE || tiles[y * size + x] === TRANSIT_TILE);
  const styleAt = (x, y) => (districts?.owner ? TRAIT_STYLES[districts.traits[districts.owner[y * size + x]]] : null);
  const rect = (kind, x0, x1, z0, z1, more) => out.push({ kind, corners: [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], ...more });
  // Along the street, `a` to `b`, and across it, `c` to `d`, as a rectangle of the city.
  const box = (kind, cx, cz, alongX, a, b, c, d, more) => (alongX ? rect(kind, cx + a, cx + b, cz + c, cz + d, more) : rect(kind, cx + c, cx + d, cz + a, cz + b, more));

  // ── On the kerb stone ──
  const { long, wide, each, inset } = cfg.dash;
  for (const s of sidewalks) {
    const cx = s.x + 0.5, cz = s.y + 0.5, alongX = s.dx === 0, side = s.dx + s.dy, edge = 0.5 - SIDEWALK_W, from = (a, b) => [a, b].map((v) => v * side).sort((m, n) => m - n), across = from(edge + inset, edge + inset + wide);
    // Where the street bends, the other pavement begins.
    const free = (end) => (road(s.x + (alongX ? end : 0), s.y + (alongX ? 0 : end)) ? 0.5 : 0.5 - SIDEWALK_W), n = Math.round(1 / each);
    // Dark stone, so that the pale paint on it can be seen by day.
    box("stone", cx, cz, alongX, -free(-1), free(1), ...from(edge, edge + 2 * inset + wide), { y: s.h + KERB_TOP + 0.0008 });
    for (let i = 0; i < n; i++) {
      const mid = -0.5 + (i + 0.5) * each;
      if (mid - long / 2 >= -free(-1) && mid + long / 2 <= free(1)) box("dash", cx, cz, alongX, mid - long / 2, mid + long / 2, ...across, { y: s.h + KERB_TOP + 0.0015 });
    }
  }
  // ── Before a crossing ──
  const mouths = new Map();
  for (const m of markings) if (m.crossing) mouths.set(`${m.x},${m.y},${Math.sign(m.along)}`, m);
  for (const { x, y, axis, along } of mouths.values()) {
    const end = Math.sign(along), cx = x + 0.5, cz = y + 0.5, half = 0.5 - SIDEWALK_W - 0.02, alongX = axis === 0;
    // On the side of whoever drives toward it: to the right of the way there (traffic.js, rightOf).
    const right = alongX ? end : -end, across = [0.02 * right, half * right].sort((m, n) => m - n), at = (v) => v.map((w) => w * end).sort((m, n) => m - n);
    box("stop", cx, cz, alongX, ...at(tiles[y * size + x] === STREET_TILE ? cfg.stop : cfg.stopAvenue), ...across);
    if (tiles[y * size + x] !== STREET_TILE || !HATCHED.has(styleAt(x, y))) continue;
    const [a, b] = at(cfg.hatch.from), { pitch, bar } = cfg.hatch, lean = b - a;
    for (let c = -half; c + bar + lean <= half + 1e-9; c += pitch) {
      const p = (l, w) => (alongX ? [cx + l, cz + w] : [cx + w, cz + l]), four = [p(a, c), p(b, c + lean), p(b, c + lean + bar), p(a, c + bar)];
      out.push({ kind: "hatch", corners: turned(four) });
    }
  }
  // ── In the middle of a junction ──
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!road(x, y) || !((road(x - 1, y) || road(x + 1, y)) && (road(x, y - 1) || road(x, y + 1)))) continue;
    const cx = x + 0.5, cz = y + 0.5, h = cfg.grate.half, rim = cfg.grate.rim;
    rect("rim", cx - h, cx + h, cz - h, cz + h);
    rect("plate", cx - h + rim, cx + h - rim, cz - h + rim, cz + h - rim, { over: 1 });
    const n = cfg.grate.bars, room = 2 * (h - rim), step = room / n;
    for (let i = 0; i < n; i++) rect("slot", cx - h + rim * 2, cx + h - rim * 2, cz - h + rim + (i + 0.3) * step, cz - h + rim + (i + 0.7) * step, { over: 2 });
  }
  return out;
}
// Anticlockwise seen from above, whichever way it was written.
function turned(c) {
  const [[ax, az], [bx, bz], , [dx, dz]] = c;
  return (bx - ax) * (dz - az) - (bz - az) * (dx - ax) < 0 ? c : [c[0], c[3], c[2], c[1]];
}

// One mesh to a colour and CHUNK of ground, standing where it is: bake.js sorts a mesh by its place, and one for the
// whole city would be sent to the card with every picture. It pours them into the paint. `groundAt`: the height of the drawn ground.
export function buildRoadwork(plan, groundAt, colours) {
  const group = new THREE.Group(), kinds = new Map();
  for (const t of plan) {
    const [x, z] = t.corners[0], [cx, cz] = [Math.floor(((x + t.corners[2][0]) / 2) / CHUNK), Math.floor(((z + t.corners[2][1]) / 2) / CHUNK)], key = `${t.kind},${cx},${cz}`;
    if (!kinds.has(key)) kinds.set(key, { kind: t.kind, ox: (cx + 0.5) * CHUNK, oz: (cz + 0.5) * CHUNK, list: [] });
    kinds.get(key).list.push(t);
  }
  for (const { kind, ox, oz, list } of kinds.values()) {
    const position = [], normal = [], index = [];
    for (const { corners, y, over = 0 } of list) {
      const base = position.length / 3;
      for (const [x, z] of corners) { position.push(x - ox, y ?? groundAt(x, z) + LIES + over * 0.0012, z - oz); normal.push(0, 1, 0); }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3)); geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(...hexRgb(colours[kind])) }));
    mesh.position.set(ox, 0, oz);
    mesh.userData.role = "paint"; mesh.userData.work = kind;
    group.add(mesh);
  }
  return group;
}
