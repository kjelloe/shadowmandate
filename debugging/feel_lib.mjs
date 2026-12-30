// debugging/feel_lib.mjs — the pure half of dbg_feel.mjs: which spots and walks
// are sampled, and how raw counts become the plan's quantities (specs/10,
// section 2). Tested in test/feel_probe.test.js; the pixels come from the real
// client renderer.

import { curveOf } from "../client/js/grade.js";

export const CLASSES = ["void", "road", "pavement", "openground", "alley", "plaza",
  "entrance", "yard", "rough", "water", "park", "underMass", "wall", "window", "roof",
  "fitting", "sign", "light", "person", "structure", "vehicle", "operative", "outline"];

// Tile id -> class, in tile-id order (0 open … 10 water).
export const TILE_CLASS = ["openground", "road", "alley", "plaza", "underMass", "entrance",
  "road", "road", "yard", "rough", "water"];

export const GROUND_CLASSES = ["road", "pavement", "openground", "alley", "plaza",
  "entrance", "yard", "rough", "water", "park", "underMass"];

const isRoad = (t) => t === 1 || t === 6;

export function seededRandom(seed = 12345) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
}

export function roadCells(tiles, size, margin = 2) {
  const out = [];
  for (let y = margin; y < size - margin; y++) {
    for (let x = margin; x < size - margin; x++) if (isRoad(tiles[y * size + x])) out.push([x, y]);
  }
  return out;
}

// 0 = the road runs east-west, 1 = north-south, -1 = junction or orphan.
export function roadAxis(tiles, size, x, y) {
  const at = (cx, cy) => cx >= 0 && cy >= 0 && cx < size && cy < size && isRoad(tiles[cy * size + cx]);
  const ew = at(x - 1, y) || at(x + 1, y), ns = at(x, y - 1) || at(x, y + 1);
  return ew && !ns ? 0 : ns && !ew ? 1 : -1;
}

// Kerb-side standing places on random street cells, views taken in rotation.
export function pickSpots(tiles, size, count, random) {
  const cells = roadCells(tiles, size);
  const out = [];
  for (let i = 0; i < count; i++) {
    const [x, y] = cells[Math.floor(random() * cells.length)];
    const axis = roadAxis(tiles, size, x, y);
    const side = random() < 0.5 ? -0.4 : 0.4;
    out.push({
      x: x + 0.5 + (axis === 1 ? side : 0), y: y + 0.5 + (axis === 0 ? side : 0),
      quarter: i % 4,
    });
  }
  return out;
}

// Of these spots the first `each` in every district that stand well inside it, so that
// what is measured there is that district and not its neighbours: { trait: [spot] }.
export function spotsInside(spots, size, { owner, traits }, each, reach = 3) {
  const out = {}, at = (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? null : traits[owner[y * size + x]]);
  for (const s of spots) {
    const cx = Math.floor(s.x), cy = Math.floor(s.y), trait = at(cx, cy), steps = [-reach, 0, reach];
    if (!steps.every((dx) => steps.every((dy) => at(cx + dx, cy + dy) === trait))) continue;
    const list = (out[trait] ??= []);
    if (list.length < each && !list.some((o) => Math.floor(o.x) === cx && Math.floor(o.y) === cy)) list.push(s);
  }
  return out;
}

// Kerb-side walks along the game's own routes, one point each 0.75 cell.
export function pickWalks(tiles, size, count, random, route) {
  const cells = roadCells(tiles, size);
  const walks = [];
  while (walks.length < count) {
    const a = cells[Math.floor(random() * cells.length)];
    const b = cells[Math.floor(random() * cells.length)];
    const d = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
    if (d < 10 || d > 24) continue;
    const path = route(a, b);
    if (path.length < 8) continue;
    const full = [{ x: a[0], y: a[1] }, ...path];
    const pts = [];
    for (let i = 0; i + 1 < full.length; i++) {
      const dx = full[i + 1].x - full[i].x, dy = full[i + 1].y - full[i].y;
      for (let k = 0; k < 4; k++) {
        pts.push({
          x: full[i].x + 0.5 + (dx * k) / 4 - dy * 0.4,
          y: full[i].y + 0.5 + (dy * k) / 4 + dx * 0.4,
          quarter: walks.length % 4,
        });
      }
    }
    walks.push(pts.filter((_, i) => i % 3 === 0));
  }
  return walks;
}

export function percentile(values, p = 0.5) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(p * (s.length - 1))];
}

// ── Smoothness ─────────────────────────────────────────────────────────────

// A route of the engine's path finder with several corners in it.
export function walkWithTurns(tiles, size, random, route) {
  const cells = roadCells(tiles, size, 6);
  for (;;) {
    const from = cells[Math.floor(random() * cells.length)], to = cells[Math.floor(random() * cells.length)];
    const path = [{ x: from[0], y: from[1] }, ...route(from, to)];
    let corners = 0;
    for (let i = 2; i < path.length; i++) {
      if ((path[i].x - path[i - 1].x) !== (path[i - 1].x - path[i - 2].x)) corners++;
    }
    if (corners >= 3 && path.length >= 18 && path.length <= 40) return { from, to };
  }
}

// When each view of a 10 Hz server is there, in ms: up to 12 ms early or late, and
// one in thirty held up by 60 ms, as on a real line.
export function arrivalTimes(n, random) {
  return Array.from({ length: n }, (_, k) => k * 100 + (random() - 0.5) * 24 + (random() < 1 / 30 ? 60 : 0)).sort((a, b) => a - b);
}

// Per-frame movements -> what the eye minds. `uneven`: how much one frame's movement
// differs from the next one's, as a share of the average movement; 0 is a glide.
export function jumpStats(values) {
  if (values.length < 2) throw new Error("feel: no movement was measured");
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  let change = 0;
  for (let i = 1; i < values.length; i++) change += Math.abs(values[i] - values[i - 1]);
  return { p50: percentile(values), p95: percentile(values, 0.95), worst: Math.max(...values), mean,
    uneven: mean ? change / (values.length - 1) / mean : 0 };
}

// Pixel counts per class -> percent of the picture, plus the plan's groups.
export function pictureShares(counts) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (!total) throw new Error("feel: no pixels were counted");
  const pct = (...names) => (100 * names.reduce((a, n) => a + (counts[n] ?? 0), 0)) / total;
  return {
    ground: pct(...GROUND_CLASSES), road: pct("road"), pavement: pct("pavement"),
    otherGround: pct(...GROUND_CLASSES.filter((c) => c !== "road" && c !== "pavement")),
    face: pct("wall", "window"), wall: pct("wall"), window: pct("window"), roof: pct("roof"),
    dressing: pct("fitting", "sign", "light"), structure: pct("structure"),
    people: pct("person", "operative", "outline"), vehicle: pct("vehicle"), void: pct("void"),
  };
}

// `visible` is the share of the operative's own pixels that survive, 0..1.
export function hiddenStats(visible) {
  const n = visible.length;
  if (!n) throw new Error("feel: no frames were measured");
  const share = (f) => (100 * visible.filter(f).length) / n;
  return {
    n, whole: share((v) => v >= 0.95), gone: share((v) => v <= 0.02),
    underFifth: share((v) => v < 0.2), atLeast60: share((v) => v >= 0.6),
  };
}

// Wall to wall across a street at (x, z): the free width between the nearest
// building boxes on both sides, or null when one side is open.
export function wallToWall(boxes, x, z, axis) {
  let lo = -Infinity, hi = Infinity;
  const across = axis === 0 ? z : x, along = axis === 0 ? x : z;
  for (const b of boxes) {
    const [a0, a1, c0, c1] = axis === 0 ? [b.x0, b.x1, b.z0, b.z1] : [b.z0, b.z1, b.x0, b.x1];
    if (along < a0 || along > a1) continue;
    if (c1 <= across + 0.05) lo = Math.max(lo, c1);
    if (c0 >= across - 0.05) hi = Math.min(hi, c0);
  }
  const width = hi - lo;
  return Number.isFinite(width) ? width : null;
}

// ── What a surface looks like on screen, worked out from the tokens ─────────
// The renderer's own arithmetic for matt surfaces: light on the surface divided
// by pi, times its colour, then encoded for the screen. dbg_feel.mjs measures
// the same quantities in the picture; the two agree within a few steps, the
// difference being paint, lamp light and windows.

const decode = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const encode = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
export const hexParts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

// Colours the client writes raw into a surface, and colours it decodes first.
export const rawColour = (hex, k = 1) => hexParts(hex).map((c) => c * k);
export const paintColour = (hex) => hexParts(hex).map(decode);

// `grade`: from gradeAt (grade.js), if the picture's curve is wanted; `lamp`: linear light of a lamp on top.
// `place` is the client's own lightFrom; `angles` the lighting token block that
// holds them, `light` the block with colours and strengths (night or day).
export function shownColour(colour, normal, { light, angles, azimuth, place, grade = null, lamp = [0, 0, 0] }) {
  const got = paintColour(light.ambient.color).map((c) => c * light.ambient.intensity);
  for (const name of ["key", "bounce"]) {
    const from = place(angles[name], azimuth);
    const facing = Math.max(0, from.reduce((a, d, i) => a + d * normal[i], 0));
    paintColour(light[name].color).forEach((c, i) => { got[i] += c * light[name].intensity * facing; });
  }
  return onScreen(got.map((g, i) => colour[i] * (g / Math.PI + lamp[i])), grade);
}
// Linear light as the screen shows it, through the curve.
export const onScreen = (linear, grade = null) => (grade ? curveOf(linear, grade) : linear).map((c) => 255 * encode(Math.min(1, c)));
export const brightnessOf = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;

// Hue in degrees and saturation 0..1 (as in HSV) of 0..255 or 0..1 parts.
export function hueOf([r, g, b]) {
  const top = Math.max(r, g, b), span = top - Math.min(r, g, b);
  if (!span) return { hue: 0, saturation: 0 };
  const h = top === r ? ((g - b) / span) % 6 : top === g ? (b - r) / span + 2 : (r - g) / span + 4;
  return { hue: (h * 60 + 360) % 360, saturation: span / top };
}
export function hueApart(a, b) { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); }

function lab(parts) {
  const [r, g, c] = parts.map((v) => decode(v / 255));
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * c), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * c);
  const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.6300 * c);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}
// How strongly coloured, 0 for a grey (Oklab).
export const chromaOf = (parts) => Math.hypot(...lab(parts).slice(1));
// Difference as the eye takes it (Oklab); 0.02 is just visible side by side.
export function colourApart(a, b) {
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(...p.map((v, i) => v - q[i]));
}
export const shownRaw = (hex) => hexParts(hex).map((c) => 255 * encode(c));
export const shownPaint = (hex) => hexParts(hex).map((c) => c * 255);
