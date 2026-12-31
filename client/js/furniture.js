// client/js/furniture.js — what stands in a place (specs/13): each thing a few boxes in its own frame. The kits in interior.js name them, the plan there says where.
//
// A CELL IS TEN METRES and a person 0.18: a chair is 0.045 to the seat, a table 0.075, a bar 0.11, a door 0.22.
// The frame: u along, w towards whoever stands before it, y up. A block is 0.6 by 0.3 ("row"), 0.3 by 0.3 ("one") or 0.6 by 0.6 ("four"),
// its middle at 0, 0. A niche: u from -long/2 to long/2, w 0 on the face of the wall, down to -deep behind it, up to 0.28 before it.
// `p`: the pen of area3d.js. Colours are names from tokens.interiors, never values.

const each = (list, fn) => list.forEach((a, i) => fn(a, i));
const across = (n, from, to) => Array.from({ length: n }, (_, i) => from + ((i + 0.5) * (to - from)) / n);

// ── Small things ──
export const chair = (p, u, w, face, cloth = "cloth") => {          // face: 1 looks at +w, -1 at -w
  p.box(u, 0.034, w, 0.05, 0.014, 0.05, cloth, 1.1); p.box(u, 0.05, w - face * 0.024, 0.048, 0.052, 0.01, cloth, 0.85); p.box(u, 0.004, w, 0.01, 0.03, 0.01, "steel"); p.box(u, 0, w, 0.044, 0.005, 0.01, "steel"); p.box(u, 0, w, 0.01, 0.005, 0.044, "steel");
};
// Chairs up for the night: seat down on the table, back over its edge, four pale legs in the air. Drawn a little large, or they are specks at play zoom.
export const chairUp = (p, u, y, w, dw) => {
  p.box(u, y, w, 0.062, 0.012, 0.062, "chair", 1.35); p.box(u, y - 0.05, w + dw * 0.036, 0.062, 0.062, 0.01, "chair", 0.9);
  for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(u + a * 0.026, y + 0.012, w + b * 0.026, 0.009, 0.066, 0.009, "chairLeg");
};
export const tableUp = (p, u, w, v) => {
  p.box(u, 0, w, 0.09, 0.008, 0.09, "dark"); p.box(u, 0.008, w, 0.02, 0.072, 0.02, "steel"); p.box(u, 0.08, w, 0.2, 0.012, 0.2, "linen");
  for (const a of [-0.052, 0.052]) for (const b of [-1, 1]) if (a < 0 || b > 0 || v * 7 % 1 > 0.25) chairUp(p, u + a, 0.092, w + b * 0.062, b);
};
export const crate = (p, u, y, w, a, high, b, k = 1) => { p.box(u, y, w, a, high, b, "crate", k); for (const s of [-1, 1]) p.box(u + s * (a / 2 - 0.008), y, w, 0.01, high + 0.002, b + 0.004, "crateEdge"); p.box(u, y + high, w, a, 0.004, b, "crateEdge", 1.5); };
export const pallet = (p, u, y, w, v, high = 0.1) => {
  p.box(u, y, w, 0.12, 0.014, 0.1, "wood");
  const kind = Math.floor(v * 4);
  if (kind === 0) crate(p, u, y + 0.014, w, 0.11, high * 0.85, 0.09);
  else if (kind === 1) for (const a of [-0.028, 0.028]) for (const b of [-0.022, 0.022]) { p.box(u + a, y + 0.014, w + b, 0.052, high * (a * b > 0 ? 0.9 : 0.6), 0.04, "carton", 1 + a * 3 + b * 4); }
  else if (kind === 2) { p.box(u, y + 0.014, w, 0.11, high * 0.75, 0.09, "sheet"); p.box(u, y + 0.014 + high * 0.75, w, 0.1, 0.006, 0.02, "steel", 1.4); }
  else for (const a of [-0.028, 0.028]) for (const b of [-0.024, 0.024]) p.cyl(u + a, y + 0.014, w + b, 0.022, high * 0.8, "drum");
};
const bottles = (p, u, y, w, long, v, tones = ["glassA", "glassB", "glassC"]) => { const n = Math.floor(long / 0.034); for (let i = 0; i < n; i++) { const r = (v * 97 + i * 0.618) % 1; if (r < 0.86) p.box(u - long / 2 + (i + 0.5) * (long / n), y, w, 0.013, 0.028 + r * 0.02, 0.013, tones[Math.floor(r * 23) % 3], 0.85 + r * 0.5); } };
const plant = (p, u, y, w, high, v) => { each(across(4, 0, 1), (t, i) => { const a = (v + i * 0.27) * 6.28; p.box(u + Math.cos(a) * 0.022, y + (i % 2) * 0.012, w + Math.sin(a) * 0.022, 0.034, high * (0.7 + 0.1 * i), 0.034, "leaf", 0.8 + 0.16 * i, a); }); };
export const planter = (p, u, w, long, deep, v) => { p.box(u, 0, w, long, 0.06, deep, "pot"); p.box(u, 0.06, w, long - 0.016, 0.004, deep - 0.016, "dark"); each(across(Math.max(1, Math.round(long / 0.07)), u - long / 2, u + long / 2), (a, i) => plant(p, a, 0.06, w, 0.085, v + i * 0.31)); };
const deskOf = (p, u, w, face, v, lampOn) => {
  p.box(u, 0.068, w, 0.15, 0.008, 0.078, "top"); for (const s of [-1, 1]) p.box(u + s * 0.07, 0, w, 0.006, 0.068, 0.07, "steel"); p.box(u - 0.05, 0.01, w, 0.034, 0.05, 0.06, "steel", 0.8);
  p.box(u, 0.076, w - face * 0.02, 0.012, 0.014, 0.01, "dark"); p.box(u, 0.088, w - face * 0.02, 0.056, 0.034, 0.005, "dark");
  if (v < 0.16) p.lit(u, 0.105, w - face * 0.017, face > 0 ? "w" : "-w", 0.05, 0.028, "screen", 0.8);
  else if (v < 0.5) p.box(u + 0.045, 0.076, w + face * 0.012, 0.024, 0.008 + v * 0.02, 0.03, "paper", 0.9);
  if (lampOn) { p.box(u - 0.055, 0.076, w - face * 0.02, 0.006, 0.05, 0.006, "steel"); p.box(u - 0.045, 0.122, w - face * 0.012, 0.034, 0.008, 0.02, "steel", 1.5); p.lit(u - 0.045, 0.1205, w - face * 0.012, "w", 0.03, 0.006, "warm"); p.pool(u, w + face * 0.05, "warm", 0.34, 2.6); p.halo(u - 0.045, 0.12, w, "warm", 0.05); }
};

const GOODS = ["goodsA", "goodsB", "goodsC", "goodsD", "goodsE"], FRUIT = ["goodsA", "goodsC", "goodsE", "leaf"], FLASKS = ["liquid", "glassP", "liquidB"];

// ── Islands: what stands on cover ──
export const ISLANDS = {
  // Restaurant
  tables: (p, { size, v }) => { if (size === "one") tableUp(p, 0, 0, v); else for (const w of size === "four" ? [-0.15, 0.15] : [0]) each([-0.155, 0.155], (u, i) => tableUp(p, u, w, Math.abs(v + i * 0.3 + w))); },
  booths: (p, { size, v }) => {
    const wide = size === "one" ? 1 : 2;
    each(across(wide, -0.15 * wide, 0.15 * wide), (u) => {
      for (const s of [-1, 1]) { p.box(u + s * 0.105, 0, 0, 0.05, 0.045, 0.24, "cloth"); p.box(u + s * 0.134, 0, 0, 0.018, 0.125, 0.25, "cloth", 0.78); p.box(u + s * 0.134, 0.125, 0, 0.022, 0.006, 0.254, "wood", 1.4); }
      p.box(u, 0.066, 0, 0.11, 0.008, 0.2, "top"); p.box(u, 0, 0, 0.012, 0.066, 0.012, "steel"); p.box(u, 0.074, -0.06, 0.016, 0.022, 0.016, "paper"); p.box(u + 0.02, 0.074, -0.06, 0.012, 0.03, 0.012, "glassB");
    });
    if (v < 0.6) p.pool(0, 0, "warm", 0.4, 2.0);
  },
  station: (p, { size, v }) => {
    const long = size === "one" ? 0.24 : 0.5;
    p.box(0, 0, 0, long, 0.1, 0.12, "wood"); p.box(0, 0.1, 0, long + 0.02, 0.008, 0.14, "top"); each(across(Math.round(long / 0.08), -long / 2, long / 2), (u, i) => { p.box(u, 0.012, 0.062, 0.07, 0.08, 0.004, "wood", 1.35); if ((v * 10 + i) % 3 > 1) p.cyl(u, 0.108, 0, 0.02, 0.03, "paper"); else p.box(u, 0.108, 0.01, 0.05, 0.012, 0.07, "steel", 1.5); });
    p.box(0, 0.108, -0.05, long, 0.09, 0.008, "wood", 0.8); planter(p, 0, -0.11, long, 0.05, v);
  },
  // Club
  round: (p, { size, v }) => each(size === "one" ? [0] : [-0.15, 0.15], (u, i) => {
    p.arc(u, 0, 0, 0.085, 0.13, 0.045, "cloth"); p.arc(u, 0, 0, 0.122, 0.14, 0.12, "cloth", 0.75); p.arc(u, 0.12, 0, 0.118, 0.143, 0.006, "trim");
    p.cyl(u, 0, 0.012, 0.008, 0.06, "steel"); p.cyl(u, 0.06, 0.012, 0.046, 0.008, "top"); p.cyl(u, 0.068, 0.012, 0.012, 0.018, (v * 9 + i) % 2 > 1 ? "lampA" : "lampB", 1); p.pool(u, 0.02, (v * 9 + i) % 2 > 1 ? "accentA" : "accentB", 0.36, 1.5);
  }),
  poles: (p, { size, v }) => each(size === "one" ? [[0, 0]] : [[-0.2, -0.05], [0, 0.05], [0.2, -0.04]], ([u, w], i) => { p.cyl(u, 0, w, 0.03, 0.006, "dark"); p.cyl(u, 0, w, 0.007, 0.1, "steel"); p.cyl(u, 0.1, w, 0.045, 0.008, "top"); p.arcLight(u, 0.099, w, 0.046, i % 2 ? "accentA" : "accentB"); each([0.6, 2.7, 4.8], (a) => { const [x, z] = [u + Math.cos(a + v * 6) * 0.072, w + Math.sin(a + v * 6) * 0.062]; p.cyl(x, 0, z, 0.006, 0.066, "steel"); p.cyl(x, 0.066, z, 0.017, 0.012, "cloth"); }); }),
  counter: (p, { size }) => {
    const long = size === "one" ? 0.28 : 0.58;
    p.box(0, 0, -0.02, long, 0.1, 0.09, "wood"); p.box(0, 0.1, -0.02, long + 0.012, 0.01, 0.12, "top"); p.lit(0, 0.086, 0.0265, "w", long - 0.02, 0.01, "accentA", 1); p.lit(0, 0.086, -0.0665, "-w", long - 0.02, 0.01, "accentA", 1);
    each(across(Math.round(long / 0.09), -long / 2, long / 2), (u) => { p.box(u, 0.012, 0.027, 0.07, 0.06, 0.004, "wood", 1.5); p.cyl(u, 0, 0.1, 0.006, 0.066, "steel"); p.cyl(u, 0.066, 0.1, 0.018, 0.012, "cloth"); }); p.pool(0, 0.08, "accentA", 0.42, 1.0);
    bottles(p, 0, 0.11, -0.03, long * 0.5, 0.31);
  },
  cases: (p, { size, v }) => each(size === "one" ? [[0, 0, 0.13]] : [[-0.18, 0, 0.12], [0, 0.01, 0.15], [0.17, -0.02, 0.09]], ([u, w, high], i) => {
    p.box(u, 0.012, w, 0.13, high, 0.11, "dark", 1.3); for (const s of [-1, 1]) for (const t of [-1, 1]) p.box(u + s * 0.063, 0.012, w + t * 0.053, 0.008, high + 0.003, 0.008, "steel", 1.7); for (const y of [0.012, high + 0.008]) for (const t of [-1, 1]) p.box(u, y, w + t * 0.054, 0.13, 0.006, 0.006, "steel", 1.7);
    p.box(u, 0.012 + high * 0.6, w, 0.133, 0.004, 0.113, "steel"); if (i === 1 || v < 0.3) p.box(u, high + 0.014, w, 0.05, 0.02, 0.04, "dark");
  }),
  // Shop
  // Shelves that stand free, goods to both sides, a price rail along each board.
  gondola: (p, { size, v }) => {
    const long = size === "one" ? 0.27 : 0.56, n = size === "one" ? 3 : 7;
    for (const z of size === "four" ? [-0.15, 0.15] : [0]) {
      p.box(0, 0, z, long, 0.02, 0.24, "steel", 0.8); p.box(0, 0.02, z, long, 0.24, 0.012, "shelf"); p.box(0, 0.26, z, long + 0.01, 0.014, 0.05, "shelfTop"); for (const s of [-1, 1]) p.box(s * (long / 2 + 0.003), 0, z, 0.012, 0.27, 0.2, "shelf", 0.85);
      for (const s of [-1, 1]) each([0.02, 0.1, 0.18], (y, r) => { const deep = [0.11, 0.085, 0.07][r]; p.box(0, y, z + s * (0.006 + deep / 2), long - 0.01, 0.008, deep, "shelf", 1.1); p.box(0, y, z + s * (0.008 + deep), long - 0.01, 0.014, 0.004, "rail"); each(across(n, -long / 2 + 0.01, long / 2 - 0.01), (u, i) => { const h = twig(v + s * 0.17 + 1, r * 7 + i); if (h > 0.1) p.box(u, y + 0.008, z + s * (0.006 + deep / 2), 0.068, 0.03 + 0.03 * ((h * 7) % 1), deep * 0.8, GOODS[Math.floor(((v + 1) * 13 + r * 3 + Math.floor(i / 2) + (s > 0 ? 2 : 0)) % GOODS.length)], 0.85 + 0.4 * h); }); });
    }
  },
  baskets: (p, { size, v }) => each(size === "one" ? [0] : [-0.15, 0.15], (u, i) => { for (let k = 0; k < 4 + Math.floor(twig(v, i) * 3); k++) { p.box(u, 0.004 + k * 0.026, 0, 0.15, 0.02, 0.11, k % 2 ? "basket" : "basket", 1 - 0.18 * (k % 2)); p.box(u, 0.02 + k * 0.026, 0, 0.16, 0.006, 0.12, "basket", 1.35); } p.box(u, 0.004, 0.09, 0.14, 0.05, 0.03, "carton"); }),
  // A chest freezer: white, a lit rim, glass on top.
  chest: (p, { size, v }) => {
    if (size === "one") { ISLANDS.produce(p, { size, v }); return; }
    for (const z of size === "four" ? [-0.15, 0.15] : [0]) {
      p.box(0, 0.012, z, 0.56, 0.1, 0.24, "white"); p.box(0, 0, z, 0.52, 0.012, 0.2, "dark"); p.box(0, 0.112, z, 0.57, 0.012, 0.25, "steel", 1.3); p.box(0, 0.124, z, 0.53, 0.003, 0.21, "ice"); for (const u of [-0.095, 0.095]) p.box(u, 0.124, z, 0.012, 0.006, 0.22, "white"); each(across(9, -0.25, 0.25), (u, i) => { for (const s of [-1, 1]) if (twig(v, i + s) > 0.25) p.box(u, 0.125, z + s * 0.05, 0.042, 0.006, 0.075, GOODS[(i + (s > 0 ? 2 : 0)) % GOODS.length], 1.15); });
      for (const s of [-1, 1]) p.lit(0, 0.098, z + s * 0.1215, s > 0 ? "w" : "-w", 0.54, 0.012, "strip"); p.pool(0, z + 0.12, "strip", 0.42, 1.6);
    }
  },
  // Bins on legs, tilted, one kind of fruit to each.
  produce: (p, { size, v }) => each(size === "one" ? [0] : [-0.15, 0.15], (u, i) => { p.box(u, 0, 0, 0.25, 0.06, 0.2, "wood", 1.2); for (const [a, b] of [[-0.06, -0.05], [0.06, -0.05], [-0.06, 0.05], [0.06, 0.05]]) { const t = FRUIT[Math.floor(twig(v, i * 4 + a * 20 + b * 40 + 9) * FRUIT.length)]; p.box(u + a, 0.06 + (b < 0 ? 0.02 : 0), b, 0.114, 0.026, 0.094, "wood", 1.6); for (const c of [-0.034, 0, 0.034]) for (const d of [-0.022, 0.022]) p.box(u + a + c, 0.086 + (b < 0 ? 0.02 : 0), b + d, 0.028, 0.016, 0.034, t, 0.9 + 6 * (c + d) * 0.6); } }),
  // A till with its belt.
  tills: (p, { v }) => {
    p.box(-0.02, 0, 0, 0.52, 0.09, 0.13, "white", 0.85); p.box(-0.06, 0.09, 0, 0.42, 0.006, 0.1, "dark"); p.box(-0.02, 0.012, 0.0655, 0.5, 0.02, 0.003, "strip", 0.6); p.box(0.2, 0.09, 0, 0.07, 0.07, 0.06, "steel", 1.2); p.lit(0.2, 0.14, 0.0315, "w", 0.055, 0.03, "screen", 0.8); p.box(0.13, 0.09, -0.05, 0.012, 0.16, 0.012, "steel", 1.4); p.box(0.13, 0.25, -0.05, 0.07, 0.04, 0.02, "white"); p.letter(0.13, 0.27, -0.038, 0.04, String(1 + Math.floor(v * 8)), "dark");
    chair(p, 0.2, 0.1, -1); each([-0.2, -0.12, 0], (u, i) => p.box(u, 0.096, (i - 1) * 0.02, 0.04, 0.03, 0.04, GOODS[i], 1.1)); p.pool(0.1, 0.05, "strip", 0.4, 1.2);
  },
  // Laboratory
  benches: (p, { size, v }) => {
    if (size === "one") {      // the end of a bench: a sink, a machine under its lamp
      p.box(0, 0.012, 0, 0.27, 0.082, 0.2, "white", 0.9); p.box(0, 0.094, 0, 0.29, 0.01, 0.23, "benchTop"); p.box(-0.07, 0.104, 0, 0.11, 0.075, 0.13, "white", 1.15); p.lit(-0.07, 0.145, 0.0655, "w", 0.08, 0.04, "screen", 0.6); p.cyl(-0.07, 0.179, 0, 0.04, 0.02, "steel", 1.6);
      for (let i = 0; i < 4; i++) p.cyl(0.03 + 0.032 * i, 0.104, 0.05 - 0.03 * (i % 3), 0.013, 0.03 + 0.02 * twig(v, i), FLASKS[i % 3], 1.2); p.box(0.1, 0.104, -0.08, 0.012, 0.13, 0.012, "steel", 1.7); p.pool(0, 0.1, "cool", 0.32, 1.4); return;
    }
    for (const z of size === "four" ? [-0.15, 0.15] : [0]) {
      p.box(0, 0.012, z, 0.54, 0.082, 0.2, "white", 0.9); p.box(0, 0, z, 0.5, 0.012, 0.17, "dark"); p.box(0, 0.094, z, 0.57, 0.01, 0.23, "benchTop"); for (const s of [-1, 1]) for (const u of across(6, -0.27, 0.27)) p.box(u, 0.03, z + s * 0.101, 0.078, 0.055, 0.003, "white", 1.15);
      // Down its middle a frame with bottles; before it glass, dishes, a burner.
      p.box(0, 0.15, z, 0.5, 0.006, 0.05, "steel", 1.6); p.box(0, 0.2, z, 0.5, 0.006, 0.04, "steel", 1.6); for (const u of [-0.25, 0, 0.25]) p.box(u, 0.104, z, 0.008, 0.11, 0.03, "steel", 1.4);
      each(across(10, -0.24, 0.24), (u, i) => { const h = twig(v, i); if (h > 0.2) p.cyl(u, 0.156, z, 0.013, 0.024 + 0.014 * h, FLASKS[i % 3], 1.1); if (h < 0.75) p.cyl(u, 0.206, z, 0.011, 0.03, FLASKS[(i + 1) % 3], 1.2); });
      for (const s of [-1, 1]) each(across(5, -0.25, 0.25), (u, i) => { const h = twig(v + 1, i * 2 + s); if (h < 0.3) { p.cyl(u, 0.104, z + s * 0.07, 0.022, 0.012, "glassP", 1.1); p.cyl(u, 0.116, z + s * 0.07, 0.009, 0.026, "glassP", 1.3); } else if (h < 0.5) p.box(u, 0.104, z + s * 0.07, 0.06, 0.03, 0.03, "white", 1.2); else if (h < 0.62) { p.box(u, 0.104, z + s * 0.07, 0.06, 0.035, 0.04, "dark"); p.lit(u, 0.123, z + s * 0.0905, s > 0 ? "w" : "-w", 0.045, 0.022, "screen", 0.7); } });
      p.pool(0, z + 0.1, "cool", 0.45, 1.4);
    }
  },
  // A steel vessel on legs with a pale band, as in a brewery.
  vessel: (p, { v }) => { for (const [a, b] of [[-0.06, -0.06], [0.06, -0.06], [-0.06, 0.06], [0.06, 0.06]]) p.box(a, 0, b, 0.012, 0.05, 0.012, "steel"); p.cyl(0, 0.045, 0, 0.105, 0.15, "vessel", 1); p.cyl(0, 0.1, 0, 0.108, 0.02, "liquid", 1); p.cyl(0, 0.195, 0, 0.08, 0.02, "vessel", 1.15); p.cyl(0, 0.215, 0, 0.03, 0.03, "steel", 1.7); p.box(0.075, 0.13, 0.075, 0.05, 0.05, 0.02, "white"); p.lit(0.075, 0.156, 0.0865, "w", 0.036, 0.024, "liquid", 0.9); },
  vessels: (p, { size, v }) => { if (size === "one") { ISLANDS.vessel(p, { v }); return; } for (const [i, u] of [-0.16, 0.16].entries()) { p.cyl(u, 0.012, 0, 0.12, 0.21, "vessel", i ? 0.9 : 1.05); p.cyl(u, 0, 0, 0.09, 0.012, "dark"); p.cyl(u, 0.07, 0, 0.123, 0.022, "liquid"); p.cyl(u, 0.17, 0, 0.123, 0.008, "steel", 1.7); p.cyl(u, 0.222, 0, 0.09, 0.02, "vessel", 1.2); p.cyl(u, 0.242, 0, 0.022, 0.03, "steel", 1.7); } p.box(0, 0.262, 0, 0.32, 0.014, 0.014, "steel", 1.8); p.pool(0, 0.1, "cool", 0.4, 1.2); },
  // Fume hoods: a cabinet, its pane half up, light inside.
  hoods: (p, { size }) => { for (const u of size === "one" ? [0] : [-0.145, 0.145]) { p.box(u, 0, -0.01, 0.28, 0.1, 0.24, "white", 0.85); p.box(u, 0.1, -0.12, 0.28, 0.17, 0.02, "white"); for (const s of [-1, 1]) p.box(u + s * 0.133, 0.1, -0.01, 0.014, 0.17, 0.24, "white"); p.box(u, 0.265, -0.01, 0.28, 0.02, 0.24, "white", 1.1); p.lit(u, 0.185, -0.108, "w", 0.25, 0.15, "cool", 0.55); p.box(u, 0.2, 0.1, 0.25, 0.066, 0.006, "glassP", 0.9); for (const [i, a] of [-0.07, 0, 0.07].entries()) p.cyl(u + a, 0.1, -0.03, 0.02, 0.04 + 0.02 * i, FLASKS[i], 1.1); p.pool(u, 0.14, "cool", 0.36, 1.8); } },
  scope: (p, { v }) => { p.box(0, 0.012, 0, 0.5, 0.08, 0.22, "white", 0.9); p.box(0, 0.092, 0, 0.54, 0.01, 0.24, "benchTop"); p.cyl(-0.12, 0.102, 0, 0.075, 0.045, "white", 1.15); p.cyl(-0.12, 0.147, 0, 0.06, 0.01, "steel", 1.5); p.box(0.08, 0.102, 0, 0.1, 0.012, 0.08, "dark"); p.box(0.05, 0.114, 0, 0.02, 0.1, 0.03, "steel", 1.5); p.box(0.09, 0.19, 0, 0.09, 0.03, 0.036, "white"); p.cyl(0.115, 0.15, 0, 0.012, 0.045, "dark", 1.4); p.box(0.2, 0.102, 0, 0.012, 0.09, 0.09, "dark"); p.lit(0.2, 0.17, 0.05, "w", 0.08, 0.05, "liquid", 0.6); p.pool(0.05, 0.08, "cool", 0.4, 1.8); },
  // Metro
  benchrow: (p, { size, v }) => { const long = size === "one" ? 0.27 : 0.56; for (const u of across(size === "one" ? 2 : 3, -long / 2, long / 2)) for (const s of [-1, 1]) p.box(u, 0, s * 0.03, 0.014, 0.045, 0.014, "steel"); for (const s of [-1, 1]) { for (const a of [0.018, 0.05]) p.box(0, 0.045, s * a, long, 0.01, 0.026, "bench", 1.1); } p.box(0, 0.055, 0, long, 0.06, 0.012, "bench", 0.8); p.box(0, 0.115, 0, long + 0.01, 0.01, 0.02, "steel", 1.6); if (size !== "one") p.pool(0, 0.1, "cool", 0.42, 1.1); },
  // The foot of a pillar in tiles, a sign round it: no higher than cover may be.
  column: (p, { v }) => { p.box(0, 0, 0, 0.2, 0.04, 0.2, "dark"); p.box(0, 0.04, 0, 0.17, 0.2, 0.17, "tile"); for (const y of [0.09, 0.14, 0.19]) p.box(0, y, 0, 0.174, 0.004, 0.174, "tileJoint"); p.box(0, 0.24, 0, 0.18, 0.05, 0.18, "lineB"); for (const [way, w] of [["w", 0.0915], ["-w", -0.0915]]) p.lit(0, 0.265, w, way, 0.15, 0.03, "pale", 0.5); },
  kiosk: (p, { size, v }) => { if (size === "one") { ISLANDS.column(p, { v }); return; } p.box(0, 0, 0, 0.5, 0.1, 0.24, "lineB", 0.8); p.box(0, 0.1, 0, 0.53, 0.01, 0.26, "steel", 1.3); p.box(0, 0.11, -0.1, 0.5, 0.17, 0.02, "dark"); for (const s of [-1, 1]) p.box(s * 0.245, 0.11, -0.02, 0.014, 0.17, 0.18, "lineB", 0.8); p.box(0, 0.275, -0.03, 0.54, 0.02, 0.22, "lineB", 1.2); for (let k = 0; k < 8; k++) p.box(-0.21 + k * 0.06, 0.12, 0.06, 0.054, 0.15, 0.006, "steel", k % 2 ? 1.5 : 1.2); p.lit(0, 0.285, 0.0805, "w", 0.4, 0.016, "cool"); each(across(6, -0.23, 0.23), (u, i) => p.box(u, 0.11, 0.1, 0.05, 0.02, 0.03, ["paper", "lineA", "pale"][i % 3], 0.9)); p.pool(0, 0.14, "cool", 0.42, 1.5); },
  tickets: (p, { size, v }) => each(size === "one" ? [0] : [-0.18, 0, 0.18], (u, i) => { p.box(u, 0, 0, 0.13, 0.25, 0.13, "lineA", 0.9); p.box(u, 0.25, 0, 0.14, 0.014, 0.14, "steel", 1.4); for (const [way, s] of [["w", 1], ["-w", -1]]) { p.box(u, 0.03, s * 0.066, 0.1, 0.06, 0.003, "steel", 1.3); p.lit(u, 0.185, s * 0.0665, way, 0.09, 0.06, "screen", (v * 10 + i) % 3 < 1 ? 0.3 : 0.75); p.box(u + 0.03, 0.115, s * 0.067, 0.03, 0.014, 0.004, "dark"); } if (i !== 1) p.pool(u, 0.12, "cool", 0.3, 1.4); }),
  // Power station
  pumps: (p, { size, v }) => {
    if (size === "one") { ISLANDS.valve(p, { v }); return; }
    for (const z of size === "four" ? [-0.15, 0.15] : [0]) { p.box(0, 0, z, 0.56, 0.025, 0.22, "steel", 0.8); p.lie(-0.12, 0.115, z, 0.24, 0.08, "machine", 1); for (const u of [-0.2, -0.16, -0.12, -0.08, -0.04]) p.lie(u, 0.115, z, 0.012, 0.087, "machine", 0.7); p.lie(0.03, 0.115, z, 0.07, 0.03, "steel", 1.6); p.lie(0.13, 0.115, z, 0.1, 0.1, "machineB", 1); p.lie(0.13, 0.115, z, 0.03, 0.112, "machineB", 0.75); p.cyl(0.13, 0.2, z, 0.04, 0.07, "pipeA", 1.1); p.cyl(0.13, 0.262, z, 0.058, 0.014, "steel", 1.6); p.lie(0.24, 0.115, z, 0.1, 0.045, "pipeA", 1.1); p.lie(0.285, 0.115, z, 0.014, 0.064, "steel", 1.6); p.box(-0.12, 0.19, z, 0.07, 0.03, 0.06, "dark"); p.lit(-0.12, 0.205, z + 0.0315, "w", 0.03, 0.012, "lampOk"); }
    p.pool(0, 0.1, "warm", 0.4, 1.0);
  },
  // Pipes out of the floor and in again, a hand wheel on each.
  valve: (p, { v }) => { p.box(0, 0, 0, 0.24, 0.02, 0.2, "steel", 0.8); for (const s of [-1, 1]) { p.cyl(s * 0.075, 0.02, 0, 0.032, 0.09, "pipeA"); p.cyl(s * 0.075, 0.03, 0, 0.044, 0.014, "steel", 1.6); } p.lie(0, 0.115, 0, 0.19, 0.034, "pipeA", 1.1); p.lie(0, 0.115, 0, 0.05, 0.05, "machineB"); p.cyl(0, 0.15, 0, 0.012, 0.07, "steel", 1.6); p.cyl(0, 0.215, 0, 0.066, 0.014, "wheelC", 1.1); p.cyl(0, 0.2295, 0, 0.045, 0.002, "dark", 0.9); p.box(0, 0.216, 0, 0.12, 0.016, 0.014, "wheelC"); },
  cabinets: (p, { size, v }) => each(size === "one" ? [0] : size === "four" ? [-0.2, 0, 0.2] : [-0.2, 0, 0.2], (u, i) => { p.box(u, 0, 0, 0.19, 0.025, 0.2, "dark"); p.box(u, 0.025, 0, 0.19, 0.245, 0.19, "cabinet", 1 - 0.1 * (i % 2)); for (const [way, s] of [["w", 1], ["-w", -1]]) { p.box(u, 0.045, s * 0.0965, 0.16, 0.14, 0.004, "cabinet", 1.25); for (const y of [0.06, 0.075, 0.09]) p.box(u, y, s * 0.099, 0.1, 0.005, 0.003, "dark"); p.box(u, 0.2, s * 0.0965, 0.16, 0.05, 0.004, "dark"); for (const [k, a] of [-0.05, -0.02, 0.01, 0.04].entries()) p.lit(u + a, 0.225, s * 0.0995, way, 0.014, 0.014, twig(v, i * 4 + k) > 0.3 ? "lampOk" : "pale", 0.9); p.box(u + 0.06, 0.13, s * 0.1, 0.01, 0.04, 0.006, "steel", 1.8); } p.box(u, 0.27, 0, 0.1, 0.02, 0.08, "steel"); }),
  // A transformer: ribs all round, three insulators on top.
  transformer: (p, { size, v }) => { if (size === "one") { ISLANDS.valve(p, { v }); return; } p.box(0, 0, 0, 0.54, 0.02, 0.26, "steel", 0.8); p.box(0, 0.02, 0, 0.4, 0.16, 0.15, "machineB"); for (const u of across(11, -0.2, 0.2)) for (const s of [-1, 1]) p.box(u, 0.035, s * 0.095, 0.014, 0.13, 0.05, "machineB", 1.25); p.box(0, 0.18, 0, 0.43, 0.014, 0.18, "machineB", 1.35); for (const u of [-0.13, 0, 0.13]) { for (const [y, r] of [[0.194, 0.034], [0.216, 0.029], [0.238, 0.024]]) p.cyl(u, y, 0, r, 0.014, "insulator", 1.1); p.cyl(u, 0.194, 0, 0.012, 0.08, "steel", 1.6); } p.box(-0.24, 0.02, 0.0, 0.05, 0.12, 0.12, "dark", 1.4); for (const s of [-1, 1]) p.box(0, 0.0, s * 0.14, 0.56, 0.012, 0.018, "hazard"); },
  // Office
  desks: (p, { size, v }) => {
    if (size === "one") { p.box(0, 0, 0, 0.02, 0.1, 0.24, "partition"); deskOf(p, 0.05, 0.0, 1, v, false); chair(p, 0.05, 0.085, -1); return; }
    p.box(0, 0.03, 0, 0.5, 0.085, 0.008, "partition"); p.box(0, 0.115, 0, 0.5, 0.004, 0.012, "trim");
    each([-0.16, 0, 0.16], (u, i) => { const a = (v * 13 + i * 0.37) % 1, b = (v * 29 + i * 0.53) % 1; deskOf(p, u, 0.045, 1, a, a > 0.9); deskOf(p, u, -0.045, -1, b, false); chair(p, u + 0.01, 0.112, -1); chair(p, u - 0.015, -0.112, 1); });
  },
  sofas: (p, { size, v }) => {
    const long = size === "one" ? 0.2 : 0.3, u0 = size === "one" ? 0 : -0.1;
    p.flat(0, 0, size === "one" ? 0.28 : 0.56, 0.28, "rug"); p.box(u0, 0.012, -0.09, long, 0.034, 0.08, "cloth"); p.box(u0, 0.012, -0.128, long, 0.08, 0.02, "cloth", 0.8); for (const s of [-1, 1]) p.box(u0 + s * (long / 2 - 0.01), 0.012, -0.09, 0.02, 0.055, 0.085, "cloth", 0.9);
    p.box(u0, 0.03, 0.02, 0.12, 0.006, 0.06, "top"); p.box(u0, 0, 0.02, 0.09, 0.03, 0.04, "dark"); p.box(u0 + 0.02, 0.036, 0.02, 0.03, 0.006, 0.022, "paper");
    if (size !== "one") planter(p, 0.2, 0, 0.09, 0.24, v);
  },
  boxes: (p, { size, v }) => each(size === "one" ? [0] : [-0.15, 0.15], (u, i) => { if ((v * 10 + i) % 2 > 1) planter(p, u, 0, 0.22, 0.12, v + i); else { p.box(u, 0, 0, 0.2, 0.13, 0.12, "steel"); for (const s of [-1, 1]) for (const y of [0.012, 0.052, 0.092]) p.box(u, y, s * 0.061, 0.19, 0.034, 0.003, "steel", 1.35); p.box(u - 0.04, 0.13, 0, 0.07, 0.03, 0.06, "carton"); p.box(u + 0.05, 0.13, 0.01, 0.05, 0.016, 0.05, "paper", 0.8); } }),
  // Warehouse
  // Crates of the size of a man, stacked: two or three high, set close, so that they are one mass from afar.
  stack: (p, { size, v }) => {
    const spots = size === "one" ? [[0, 0]] : size === "four" ? [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]] : [[-0.15, 0], [0.15, 0]];
    each(spots, ([u, w], i) => {
      const h = twig(v, i); p.box(u, 0, w, 0.27, 0.016, 0.25, "wood", 1.3);
      if (h < 0.3) { p.box(u, 0.016, w, 0.26, 0.2, 0.24, "sheet", 1.1); for (const a of [-0.08, 0.08]) p.box(u + a, 0.016, w, 0.014, 0.204, 0.244, "steel", 1.5); }
      else { const [a, b] = h < 0.65 ? [0.14, 0.12] : [0.12, 0.16]; crate(p, u - 0.065, 0.016, w, 0.125, a, 0.23); crate(p, u + 0.065, 0.016, w, 0.125, b, 0.23); p.box(u - 0.065, 0.016 + a, w - 0.04, 0.11, 0.09, 0.12, "carton", 1.1); if (h > 0.5) p.box(u + 0.06, 0.016 + b, w + 0.03, 0.1, 0.08, 0.14, "carton", 0.85); }
    });
  },
  drums: (p, { size, v }) => each(size === "one" ? [0] : [-0.15, 0.15], (u, i) => { p.box(u, 0, 0, 0.27, 0.016, 0.25, "wood", 1.3); for (const a of [-0.065, 0.065]) for (const b of [-0.06, 0.06]) { p.cyl(u + a, 0.016, b, 0.056, 0.15, "drum", 0.9 + 0.3 * twig(v, i + a * 9 + b * 5 + 2)); p.cyl(u + a, 0.09, b, 0.059, 0.008, "steel", 1.3); p.cyl(u + a, 0.166, b, 0.05, 0.004, "steel", 1.5); } }),
  rack: (p, { size, v }) => {
    if (size === "one") { pallet(p, 0, 0, -0.02, v, 0.17); return; }
    for (const z of size === "four" ? [-0.18, 0.18] : [-0.05]) {
      for (const u of [-0.285, 0, 0.285]) for (const s of [-1, 1]) p.box(u, 0, z + s * 0.05, 0.012, 0.295, 0.012, "upright");
      for (const y of [0.012, 0.15]) for (const s of [-1, 1]) p.box(0, y, z + s * 0.05, 0.57, 0.014, 0.008, "beam");
      each([-0.21, -0.075, 0.075, 0.21], (u, i) => { const a = (v * 17 + i * 0.41 + z) % 1, b = (v * 31 + i * 0.27 + z) % 1; if (a > 0.06 || a < 0) pallet(p, u, 0.022, z, a < 0 ? a + 1 : a, 0.11); if (b > 0.12) pallet(p, u, 0.164, z, b, 0.1); });
    }
  },
  pallets: (p, { size, v }) => each(size === "one" ? [[0, 0]] : [[-0.2, 0.01], [-0.05, -0.03], [0.16, 0]], ([u, w], i) => pallet(p, u, 0, w, (v * 11 + i * 0.37) % 1, 0.08 + 0.12 * ((v * 5 + i * 0.6) % 1))),
  forklift: (p, { size, v }) => {
    if (size === "one") { ISLANDS.pallets(p, { size, v }); return; }
    p.box(-0.06, 0.025, 0, 0.16, 0.06, 0.11, "truck"); p.box(-0.125, 0.03, 0, 0.035, 0.09, 0.105, "truck", 0.75); p.box(-0.07, 0.085, 0, 0.05, 0.02, 0.06, "dark"); p.box(-0.1, 0.1, 0, 0.012, 0.045, 0.06, "dark");
    for (const u of [-0.115, 0.01]) for (const s of [-1, 1]) { p.box(u, 0.085, s * 0.046, 0.007, 0.125, 0.007, "dark", 1.4); p.wheel(u, 0.024, s * 0.05, 0.024, 0.02, "dark"); } p.box(-0.052, 0.21, 0, 0.14, 0.008, 0.105, "truck", 0.8);
    for (const s of [-1, 1]) { p.box(0.035, 0.02, s * 0.03, 0.012, 0.235, 0.01, "steel"); p.box(0.1, 0.02, s * 0.024, 0.12, 0.006, 0.014, "steel", 1.4); } p.box(0.042, 0.13, 0, 0.008, 0.01, 0.07, "steel"); pallet(p, 0.115, 0.026, 0, v, 0.09); pallet(p, 0.232, 0, 0, (v * 7) % 1, 0.13);
  },
};

// ── On open floor, under the knee: 0.5 by 0.5 at most ──
const cable = (p, w) => { for (const [u, z, a, b] of [[-0.12, w, 0.24, 0.012], [0, w - 0.05, 0.012, 0.1], [0.11, w - 0.1, 0.22, 0.012]]) p.flat(u, z, a, b, "dark", 1, 0.004); };
const twig = (v, i) => (v * 31 + i * 0.618) % 1;
export const LOW = {
  cubes: (p, { v }) => { each([[-0.13, -0.1], [0.12, -0.13], [0.02, 0.13]], ([u, w], i) => { p.box(u, 0, w, 0.09, 0.045, 0.09, i === Math.floor(v * 3) ? "cloth" : "stage", 1.25); p.box(u, 0.045, w, 0.084, 0.004, 0.084, i === Math.floor(v * 3) ? "cloth" : "top", 1.3); }); p.cyl(0, 0, 0, 0.05, 0.03, v < 0.5 ? "lampA" : "lampB", 0.9); p.pool(0, 0, v < 0.5 ? "accentA" : "accentB", 0.6, 1.3); },
  confetti: (p, { v }) => { for (let i = 0; i < 26; i++) { const a = (v * 7 + i * 0.618) % 1, b = (v * 13 + i * 0.755) % 1; p.flat((a - 0.5) * 0.56, (b - 0.5) * 0.56, 0.014 + 0.012 * a, 0.012 + 0.01 * b, ["lampA", "lampB", "pale", "trim"][i % 4], 0.8, 0.004); } },
  cables: (p, { v }) => { cable(p, 0.05); cable(p, 0.16); p.box(-0.2, 0, 0.1, 0.12, 0.05, 0.16, "dark", 1.5); for (const s of [-1, 1]) p.box(-0.2, 0.05, 0.1 + s * 0.07, 0.12, 0.004, 0.008, "steel", 1.6); p.box(0.2, 0, -0.06 + v * 0.02, 0.1, 0.03, 0.06, "steel"); },
  rug: (p, { v }) => { p.flat(0, 0, 0.54, 0.38, "rug", 1.1); for (const s of [-1, 1]) { p.flat(0, s * 0.165, 0.5, 0.016, "rugEdge", 1, 0.004); p.flat(s * 0.245, 0, 0.016, 0.34, "rugEdge", 1, 0.004); } p.flat(0, 0, 0.2, 0.12, "rugEdge", 0.8, 0.004); p.flat(0, 0, 0.13, 0.06, "rug", 1.3, 0.006); if (v < 0.35) p.box(0.05, 0.004, 0.02, 0.09, 0.045, 0.07, "carton"); },
  bucket: (p) => { p.flat(-0.02, 0.02, 0.36, 0.26, "wetPatch", 1, 0.0035); p.cyl(0.12, 0, -0.1, 0.032, 0.05, "steel", 1.5); p.box(0.12, 0.05, -0.1, 0.045, 0.003, 0.045, "water", 0.8); p.box(-0.1, 0, 0.1, 0.07, 0.05, 0.012, "sign_wet"); p.box(-0.1, 0, 0.125, 0.07, 0.05, 0.012, "sign_wet", 0.8); p.box(0.0, 0.006, -0.02, 0.3, 0.008, 0.012, "wood", 1.6); },
  herbs: (p, { v }) => { for (const [u, w] of [[-0.12, 0], [0.12, 0]]) { p.box(u, 0, w, 0.17, 0.034, 0.17, "pot"); p.box(u, 0.034, w, 0.15, 0.003, 0.15, "dark"); for (let i = 0; i < 6; i++) p.box(u - 0.05 + (i % 3) * 0.05, 0.034, w - 0.03 + Math.floor(i / 3) * 0.06, 0.03, 0.018, 0.03, "leaf", 0.8 + 0.5 * ((v * 9 + i * 0.4) % 1), i); } },
  poufs: (p, { v }) => { p.flat(0, 0, 0.52, 0.52, "rug", 1.15); p.flat(0, 0, 0.4, 0.4, "rug", 0.9, 0.004); each([[-0.13, -0.11], [0.13, -0.08], [-0.02, 0.14]], ([u, w], i) => { p.cyl(u, 0.004, w, 0.055, 0.042, i === Math.floor(v * 3) ? "accent" : "cloth", 1.1); p.cyl(u, 0.046, w, 0.05, 0.004, i === Math.floor(v * 3) ? "accent" : "cloth", 1.35); }); p.box(0.01, 0.004, 0.0, 0.08, 0.028, 0.08, "top"); },
  floorbox: (p, { v }) => { p.flat(0, 0, 0.16, 0.12, "steel", 1.5, 0.004); p.flat(0, 0, 0.13, 0.09, "dark", 1.2, 0.006); cable(p, 0.1); p.box(-0.18, 0, 0.13, 0.14, 0.05, 0.1, "carton"); p.box(-0.18, 0.05, 0.13, 0.02, 0.003, 0.1, "paper"); if (v < 0.6) p.box(-0.04, 0, 0.18, 0.1, 0.04, 0.09, "carton", 0.85); p.flat(0.16, -0.14, 0.05, 0.07, "paper", 1, 0.004); p.flat(0.2, -0.05, 0.07, 0.05, "paper", 0.85, 0.004); },
  tiles: (p, { v }) => { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (((v * 31 + i * 0.618 + j * 0.383) % 1) > 0.55) p.flat(-0.1875 + i * 0.125, -0.1875 + j * 0.125, 0.12, 0.12, (i + j) % 3 ? "rug" : "accent", 1.05); },
  empties: (p, { v }) => { each([[-0.14, -0.1, 1], [0.1, 0.08, 1 + Math.floor(v * 3)], [-0.12, 0.14, 1]], ([u, w, n]) => { for (let k = 0; k < n; k++) for (let i = 0; i < 4; i++) p.box(u, k * 0.017, w - 0.045 + i * 0.03, 0.17, 0.014, 0.02, "wood", 1.5 + (i % 2) * 0.2); }); },
  // A chair or two that nobody has put up yet lie folded beside a rug.
  chairsdown: (p, { v }) => { p.flat(0, 0, 0.5, 0.5, "rug", 1.1); p.flat(0, 0, 0.42, 0.42, "rugEdge", 0.8, 0.003); p.flat(0, 0, 0.39, 0.39, "rug", 1, 0.0045); for (const [u, w] of [[-0.09, 0.03], [0.1, -0.05]]) { p.box(u, 0.004, w, 0.12, 0.014, 0.12, "chair", 1.4); p.box(u, 0.018, w, 0.13, 0.012, 0.016, "chairLeg"); p.box(u, 0.018, w + 0.05, 0.13, 0.012, 0.016, "chairLeg"); p.box(u, 0.018, w - 0.05, 0.12, 0.03, 0.012, "chair"); } },
  // Somebody moves out, or in: cartons and a rolled carpet.
  moving: (p, { v }) => { p.flat(0, 0, 0.5, 0.42, "sheet", 1.2); for (const [i, [u, w, a]] of [[-0.15, -0.09, 0.15], [0.02, -0.1, 0.13], [-0.13, 0.09, 0.13]].entries()) { p.box(u, 0.002, w, a, 0.05, 0.13, "carton", 0.95 + 0.15 * i); p.box(u, 0.052, w, 0.02, 0.002, 0.13, "paper"); } p.box(0.1, 0.002, 0.1, 0.22, 0.036, 0.04, "accent"); p.box(0.18, 0.002, -0.08, 0.09, 0.03, 0.12, "paper", 0.9); },
  // Shop
  mat: (p, { v }) => { p.flat(0, 0, 0.54, 0.34, "matA"); for (let i = 0; i < 9; i++) p.flat(-0.24 + i * 0.06, 0, 0.014, 0.3, "matB", 1, 0.0035); for (const s of [-1, 1]) p.flat(0, s * 0.165, 0.54, 0.012, "rail", 0.9, 0.004); },
  basketlow: (p, { v }) => { for (const [i, [u, w]] of [[-0.13, -0.08], [0.1, 0.09], [0.13, -0.12]].entries()) { p.box(u, 0, w, 0.16, 0.034, 0.12, "basket", 0.8 + 0.15 * i); p.box(u, 0.034, w, 0.17, 0.007, 0.13, "basket", 1.3); p.box(u, 0.041, w, 0.13, 0.004, 0.09, "dark"); p.box(u, 0.041, w, 0.012, 0.012, 0.13, "steel", 1.6); } },
  flatboxes: (p, { v }) => { for (const [i, [u, w]] of [[-0.12, 0.02], [0.13, -0.06]].entries()) for (let k = 0; k < 3; k++) p.box(u + k * 0.006, k * 0.014, w - k * 0.008, 0.2 - k * 0.02, 0.012, 0.26 - k * 0.03, "carton", 0.8 + 0.18 * k + 0.1 * i); p.box(0.0, 0, 0.2, 0.16, 0.045, 0.1, GOODS[Math.floor(v * 5)]); p.box(0, 0.045, 0.2, 0.13, 0.004, 0.08, "carton", 1.2); },
  // Laboratory
  drain: (p, { v }) => { p.flat(0, 0, 0.5, 0.18, "lineA", 0.8); p.flat(0, 0, 0.46, 0.14, "dark", 1, 0.0035); for (let i = 0; i < 12; i++) p.flat(-0.21 + i * 0.038, 0, 0.014, 0.14, "steel", 1.5, 0.005); },
  racklow: (p, { v }) => { p.flat(0, 0, 0.52, 0.42, "sterile", 1); for (const [i, w] of [-0.1, 0.1].entries()) { p.box(0, 0, w, 0.4, 0.024, 0.12, "white", 1); for (let k = 0; k < 7; k++) for (const s of [-1, 1]) if (twig(v, k + i * 7 + s) > 0.2) p.box(-0.168 + k * 0.056, 0.024, w + s * 0.028, 0.026, 0.024, 0.026, FLASKS[(k + i) % 3], 1.1); } },
  bottlecrate: (p, { v }) => { for (const [u, w] of [[-0.13, 0.04], [0.12, -0.06]]) { p.box(u, 0, w, 0.2, 0.034, 0.16, "lineA", 0.85); p.box(u, 0.034, w, 0.18, 0.002, 0.14, "dark"); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if (twig(v, i + j * 4) > 0.15) p.box(u - 0.066 + i * 0.044, 0.034, w - 0.044 + j * 0.044, 0.024, 0.018, 0.024, (i + j) % 3 ? "glassP" : "liquid", 1.1); } },
  // Metro: studs that lead who cannot see, a case left behind, papers.
  blindway: (p, { v }) => { for (const [a, b, c, d] of [[0, 0, 0.56, 0.12], [0, 0, 0.12, 0.56]]) p.flat(a, b, c, d, "edge", 0.95); p.flat(0, 0, 0.2, 0.2, "edge", 1.15, 0.003); for (let i = 0; i < 6; i++) if (i !== 2 && i !== 3) for (const s of [-0.03, 0.03]) { p.flat(-0.23 + i * 0.092, s, 0.06, 0.016, "dark", 1.6, 0.0045); p.flat(s, -0.23 + i * 0.092, 0.016, 0.06, "dark", 1.6, 0.0045); } },
  luggage: (p, { v }) => { p.box(-0.08, 0, 0, 0.22, 0.05, 0.15, v < 0.5 ? "lineA" : "lineB"); for (const s of [-1, 1]) p.box(-0.08 + s * 0.06, 0.05, 0, 0.016, 0.003, 0.15, "steel", 1.6); p.box(-0.08, 0.02, 0.083, 0.06, 0.012, 0.014, "dark"); p.box(0.14, 0, 0.06, 0.12, 0.04, 0.1, "cloth"); p.flat(0.12, -0.12, 0.1, 0.07, "paper", 1, 0.004); },
  papers: (p, { v }) => { for (let i = 0; i < 9; i++) { const a = twig(v, i), b = twig(v + 1, i * 3); p.flat((a - 0.5) * 0.46, (b - 0.5) * 0.46, 0.07, 0.05, i % 3 ? "paper" : "lineA", 0.8 + 0.3 * a, 0.003 + i * 0.0004); } p.cyl(0.1, 0, 0.1, 0.05, 0.05, "steel", 1.2); p.cyl(0.1, 0.05, 0.1, 0.042, 0.003, "dark"); },
  // Power station: a channel with pipes under a grating, a tray for the oil, cable on a drum that lies.
  trench: (p, { v }) => { p.flat(0, 0, 0.56, 0.32, "hazard", 0.9); p.flat(0, 0, 0.52, 0.27, "dark", 0.8, 0.0035); for (const [i, w] of [-0.08, 0, 0.08].entries()) p.box(0, 0.002, w, 0.52, 0.02, 0.045, ["pipeA", "machine", "pipeB"][i], 1.1); for (let i = 0; i < 8; i++) p.box(-0.23 + i * 0.066, 0.024, 0, 0.012, 0.008, 0.27, "steel", 1.5); },
  drip: (p, { v }) => { p.box(0, 0, 0, 0.38, 0.016, 0.3, "steel", 0.9); p.box(0, 0.016, 0, 0.34, 0.002, 0.26, "dark", 0.8); p.cyl(-0.07, 0.016, -0.02, 0.055, 0.038, "drum", 1.1); p.cyl(-0.07, 0.054, -0.02, 0.045, 0.001, "dark"); p.box(0.09, 0.016, 0.05, 0.12, 0.03, 0.07, "wheelC", 1); p.box(0.09, 0.046, 0.05, 0.09, 0.006, 0.012, "steel", 1.6); },
  drumlow: (p, { v }) => { p.cyl(0, 0, 0, 0.17, 0.012, "wood", 1.4); p.cyl(0, 0.012, 0, 0.12, 0.028, v < 0.5 ? "pipeA" : "dark", 1.2); p.cyl(0, 0.04, 0, 0.17, 0.012, "wood", 1.6); p.cyl(0, 0.052, 0, 0.05, 0.002, "dark"); p.box(0.2, 0, 0.12, 0.14, 0.012, 0.012, "dark", 1.4); },
  jack: (p) => { for (const s of [-1, 1]) p.box(0.04, 0.012, s * 0.035, 0.24, 0.012, 0.026, "truck"); p.box(-0.1, 0, 0, 0.05, 0.05, 0.09, "truck", 0.8); p.box(-0.18, 0.03, 0, 0.12, 0.01, 0.012, "steel", 1.5); p.box(-0.24, 0.03, 0, 0.012, 0.012, 0.07, "steel", 1.5); for (let i = 0; i < 4; i++) p.box(0.08, 0.025, -0.045 + i * 0.03, 0.17, 0.014, 0.02, "wood", 1.6); },
  bay: (p, { v }) => { for (const s of [-1, 1]) { p.flat(0, s * 0.25, 0.54, 0.028, "beam"); p.flat(s * 0.256, 0, 0.028, 0.5, "beam"); } for (let i = 0; i < 4; i++) p.box(0, 0, -0.045 + i * 0.03, 0.17, 0.014, 0.02, "wood", 1.5); if (v < 0.5) p.box(0, 0.014, 0, 0.13, 0.034, 0.09, "carton"); },
};

// ── Walls: niches, a cell deep and wide open to the room ──
const shelfWall = (p, from, to, w, ys, load) => { for (const y of ys) { p.box((from + to) / 2, y, w, to - from, 0.012, 0.1, "wood", 1.2); load?.(y + 0.012); } };
export const NICHES = {
  bar: (p, { long, deep, v }) => {
    const L = long - 0.16, back = -deep + 0.07;
    p.panel(0, 0.42, -deep + 0.012, L, 0.62, "backdrop"); p.box(0, 0, back + 0.01, L, 0.1, 0.12, "wood");
    each([0.17, 0.31, 0.45], (y, i) => { p.box(0, y, back, L, 0.012, 0.09, "top"); p.lit(0, y + 0.05, -deep + 0.02, "w", L - 0.04, 0.085, "barLight", 0.75 - i * 0.12); bottles(p, 0, y + 0.012, back + 0.01, L - 0.06, v + i * 0.23); });
    for (const u of across(long * 2 + 1, -L / 2 - 0.1, L / 2 + 0.1)) p.box(Math.max(-L / 2, Math.min(L / 2, u)), 0.1, back + 0.01, 0.02, 0.5, 0.11, "wood", 1.1); p.box(0, 0.6, back + 0.02, L + 0.04, 0.05, 0.14, "wood", 1.3);
    // The counter, its stools, and light under its edge.
    p.box(0, 0, 0.0, L, 0.1, 0.1, "wood"); p.box(0, 0.1, 0.0, L + 0.04, 0.012, 0.16, "top"); p.lit(0, 0.088, 0.0515, "w", L - 0.04, 0.012, "underLight"); for (const u of across(long * 6, -L / 2, L / 2)) p.box(u, 0.012, 0.052, 0.13, 0.06, 0.004, "wood", 1.45);
    each(across(long * 5, -L / 2, L / 2), (u, i) => { if ((v * 10 + i * 0.7) % 3 > 0.5) { p.cyl(u, 0, 0.17, 0.02, 0.005, "steel"); p.cyl(u, 0, 0.17, 0.006, 0.07, "steel"); p.cyl(u, 0.07, 0.17, 0.02, 0.012, "cloth"); } }); for (const u of across(long, -L / 2, L / 2)) { p.box(u, 0.112, -0.02, 0.05, 0.05, 0.012, "steel", 1.6); p.box(u + 0.2, 0.112, -0.03, 0.05, 0.035, 0.05, "dark"); p.pool(u, 0.12, "bar", 0.55, 2.0); }
    for (const u of across(long, -L / 2, L / 2)) p.halo(u, 0.32, -deep + 0.1, "bar", 0.12, 0.34, 0.4);
  },
  stage: (p, { long, deep, v }) => {
    const L = long - 0.14;
    p.box(0, 0, -deep / 2 + 0.08, L, 0.07, deep + 0.12, "dark", 1.2); p.lit(0, 0.05, 0.1415, "w", L - 0.02, 0.016, "accentB"); p.box(0, 0.07, -deep / 2 + 0.08, L, 0.003, deep + 0.12, "stage");
    // A wall of lit fields in own glyphs, off now and then.
    p.box(0, 0.16, -deep + 0.03, L * 0.62, 0.6, 0.03, "dark"); for (let r = 0; r < 4; r++) each(across(Math.round(L * 0.62 / 0.15), -L * 0.31, L * 0.31), (u, i) => { const h = (v * 57 + r * 0.37 + i * 0.619) % 1; p.lit(u, 0.24 + r * 0.142, -deep + 0.047, "w", 0.132, 0.126, h < 0.5 ? "accentA" : "accentB", h < 0.2 ? 0.12 : 0.24 + 0.3 * h); if (h > 0.45) p.glyph(u, 0.24 + r * 0.142, -deep + 0.049, 0.11, h, "pale", 0.55); });
    // The desk, and the towers of loudspeakers.
    p.box(0, 0.073, -0.2, 0.42, 0.1, 0.11, "dark", 1.6); p.box(0, 0.173, -0.2, 0.44, 0.008, 0.13, "steel"); p.lit(0, 0.12, -0.1435, "w", 0.36, 0.05, "accentA", 0.8); for (const s of [-1, 1]) { p.cyl(s * 0.12, 0.181, -0.2, 0.034, 0.008, "steel", 1.6); p.cyl(s * 0.12, 0.189, -0.2, 0.012, 0.003, "dark"); } p.box(0, 0.181, -0.2, 0.08, 0.014, 0.08, "dark", 1.8);
    for (const s of [-1, 1]) for (let r = 0; r < 4; r++) for (const c of [0, 1]) { const u = s * (L / 2 - 0.11 - c * 0.17), y = 0.073 + r * 0.17; if (c && r > 2) continue; p.box(u, y, -0.3, 0.16, 0.162, 0.16, "dark", 1.25); p.disc(u, y + 0.075, -0.218, 0.056, "steel", 0.9); p.disc(u, y + 0.075, -0.216, 0.03, "dark"); p.box(u, y + 0.15, -0.219, 0.15, 0.006, 0.004, "trim"); }
    for (const u of [-L / 4, L / 4]) p.pool(u, 0.12, u < 0 ? "accentA" : "accentB", 0.8, 2.2); for (const u of across(long - 2, -L * 0.3, L * 0.3)) p.halo(u, 0.45, -deep + 0.1, "accentA", 0.2, 0.36, 0.45);
  },
  lounge: (p, { long, deep, v }) => {
    const L = long - 0.16;
    for (const y of [0.3, 0.45, 0.6, 0.75]) p.box(0, y, -deep + 0.02, L, 0.11, 0.02, "cloth", 0.5 + y * 0.35); p.box(0, 0, -deep / 2 + 0.06, L, 0.03, deep, "stage"); p.lit(0, 0.018, 0.062 , "w", L - 0.02, 0.01, "accentB");
    p.box(0, 0.03, -deep + 0.09, L, 0.05, 0.13, "cloth"); p.box(0, 0.08, -deep + 0.04, L, 0.1, 0.04, "cloth", 0.8);
    each(across(long * 2, -L / 2, L / 2), (u, i) => { p.box(u + 0.21, 0.03, -deep + 0.2, 0.02, 0.15, 0.34, "cloth", 0.7); p.cyl(u, 0.03, -deep + 0.27, 0.01, 0.05, "steel"); p.cyl(u, 0.08, -deep + 0.27, 0.07, 0.008, "top"); p.cyl(u, 0.088, -deep + 0.27, 0.013, 0.02, i % 2 ? "lampA" : "lampB"); p.pool(u, -deep + 0.3, i % 2 ? "accentA" : "accentB", 0.5, 2.2); p.glyph(u, 0.52, -deep + 0.034, 0.22, (v + i * 0.31) % 1, i % 2 ? "accentA" : "accentB", 0.8); p.halo(u, 0.52, -deep + 0.05, i % 2 ? "accentA" : "accentB", 0.12, 0.1); });
  },
  cloak: (p, { long, deep, v }) => {
    const L = long - 0.16;
    p.box(0, 0, 0, L, 0.1, 0.09, "wood"); p.box(0, 0.1, 0, L + 0.03, 0.01, 0.12, "top"); p.lit(0, 0.088, 0.0465, "w", L - 0.04, 0.01, "accentB");
    for (const w of [-0.25, -0.48]) { p.lie(0, 0.24, w, L - 0.1, 0.006, "steel"); for (const s of [-1, 1]) p.box(s * (L / 2 - 0.05), 0, w, 0.01, 0.245, 0.01, "steel"); each(across(Math.floor(L / 0.045), -L / 2 + 0.08, L / 2 - 0.08), (u, i) => { const h = (v * 41 + i * 0.618 + w) % 1; if (Math.abs(h) > 0.45) p.box(u, 0.1 + 0.03 * Math.abs(h), w, 0.018, 0.13 - 0.03 * Math.abs(h), 0.055, ["cloth", "dark", "steel", "wood"][Math.floor(Math.abs(h) * 19) % 4], 1.1); }); }
    p.pool(0, 0.1, "accentB", 0.7, 1.4); p.lit(0, 0.62, -deep + 0.012, "w", L * 0.6, 0.02, "accentB", 0.8);
  },
  pass: (p, { long, deep, v }) => {
    // The kitchen: white tiles, steel, hoods; before it the pass with its warm lamps.
    const L = long - 0.14;
    p.panel(0, 0.4, -deep + 0.012, L, 0.8, "tile"); for (const y of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]) p.panel(0, y, -deep + 0.0135, L, 0.005, "tileJoint"); for (const u of across(long * 9, -L / 2, L / 2)) p.panel(u, 0.4, -deep + 0.0135, 0.004, 0.8, "tileJoint"); p.flat(0, -deep / 2, L, deep, "tileFloor", 1, 0.004);
    p.box(0, 0, -deep + 0.11, L, 0.09, 0.15, "steel", 1.2); p.box(0, 0.09, -deep + 0.11, L + 0.01, 0.006, 0.16, "steel", 1.9);
    each(across(long * 2, -L / 2, L / 2), (u, i) => {
      if (i % 2 === 0) { p.box(u, 0.016, -deep + 0.187, 0.2, 0.06, 0.004, "dark"); p.box(u, 0.08, -deep + 0.19, 0.18, 0.004, 0.006, "steel", 2.1); for (const a of [-0.05, 0.05]) { p.cyl(u + a, 0.096, -deep + 0.1, 0.03, 0.004, "dark"); if ((v * 10 + i) % 2 > 0.7) p.cyl(u + a, 0.1, -deep + 0.1, 0.026, 0.035, "steel", 1.8); } p.box(u, 0.34, -deep + 0.1, 0.34, 0.06, 0.18, "steel", 1.7); p.box(u, 0.4, -deep + 0.07, 0.2, 0.05, 0.12, "steel", 1.4); p.box(u, 0.45, -deep + 0.05, 0.1, 0.62, 0.08, "steel", 1.2); }
      else { p.box(u, 0.27, -deep + 0.06, 0.34, 0.008, 0.08, "steel", 1.8); each(across(6, u - 0.15, u + 0.15), (a, j) => { if ((v * 7 + j) % 3 > 0.8) p.cyl(a, 0.278, -deep + 0.06, 0.018, 0.02 + 0.006 * j, j % 2 ? "steel" : "paper", 1.5); p.box(a, 0.215, -deep + 0.025, 0.008, 0.045, 0.01, "steel", 1.9); }); }
    });
    p.box(0, 0, -0.02, L, 0.1, 0.12, "steel"); p.box(0, 0.1, -0.02, L + 0.02, 0.008, 0.15, "steel", 1.9); for (const u of across(long * 2, -L / 2, L / 2)) for (const s of [-1, 1]) p.box(u + s * 0.17, 0.108, -0.04, 0.01, 0.12, 0.01, "steel"); p.box(0, 0.22, -0.04, L, 0.008, 0.1, "steel", 1.8);
    each(across(long * 3, -L / 2, L / 2), (u, i) => { p.box(u, 0.185, -0.03, 0.03, 0.03, 0.03, "lampShade"); p.lit(u, 0.183, -0.0145, "w", 0.026, 0.01, "warm"); p.cyl(u + 0.05, 0.108, -0.01, 0.022, 0.006 + 0.012 * (i % 3), "paper"); if (i % 3 === 1) p.box(u, 0.228, -0.04, 0.12, 0.03, 0.06, "carton"); }); for (const u of across(long, -L / 2, L / 2)) { p.pool(u, 0.1, "warm", 0.75, 1.9); p.halo(u, 0.19, 0.0, "warm", 0.06, 0.4); }
    p.pool(0, -deep / 2, "cool", 0.9, 1.6);
  },
  boothwall: (p, { long, deep, v }) => {
    const L = long - 0.14;
    p.box(0, 0, -deep / 2, L, 0.025, deep, "stage", 1, 0); for (const y of [0.2, 0.3, 0.4]) p.box(0, y, -deep + 0.02, L, 0.09, 0.02, "wood", 1.05 + y); p.panel(0, 0.62, -deep + 0.012, L, 0.3, "backdrop");
    each(across(long * 2, -L / 2, L / 2), (u, i) => { const W = L / (long * 2); for (const s of [-1, 1]) { p.box(u + s * (W / 2 - 0.075), 0.025, -deep / 2 + 0.02, 0.07, 0.045, deep - 0.18, "cloth"); p.box(u + s * (W / 2 - 0.028), 0.025, -deep / 2 + 0.02, 0.028, 0.14, deep - 0.14, "cloth", 0.75); p.box(u + s * (W / 2 - 0.028), 0.165, -deep / 2 + 0.02, 0.032, 0.008, deep - 0.13, "wood", 1.6); } p.box(u, 0.09, -deep / 2 + 0.02, 0.14, 0.008, deep - 0.24, "top"); p.box(u, 0.025, -deep / 2 + 0.02, 0.014, 0.065, 0.3, "steel"); for (const w of [-0.12, 0.1]) p.box(u, 0.098, -deep / 2 + w, 0.016, 0.02, 0.016, "paper");
      p.box(u, 0.5, -deep + 0.05, 0.012, 0.012, 0.06, "steel"); p.box(u, 0.44, -deep + 0.08, 0.06, 0.05, 0.05, "lampShade", 1.2); p.lit(u, 0.436, -deep + 0.106, "w", 0.05, 0.012, "warm"); p.pool(u, -deep / 2 + 0.1, "warm", 0.6, 1.7); p.halo(u, 0.44, -deep + 0.11, "warm", 0.08); if ((v * 10 + i) % 2 > 1) { p.box(u, 0.6, -deep + 0.02, 0.2, 0.15, 0.012, "wood", 1.5); p.glyph(u, 0.675, -deep + 0.028, 0.12, (v + i * 0.3) % 1, "pale", 0.35); } });
  },
  shutters: (p, { long, v }) => {
    const L = long - 0.2;
    // The front to the street: shutters down, a little of the night under them, plants before them.
    each(across(long, -L / 2, L / 2), (u) => { const W = L / long - 0.06; p.box(u, 0.04, -0.1, W, 0.66, 0.012, "steel", 0.8); for (let i = 0; i < 16; i++) p.box(u, 0.05 + i * 0.041, -0.092, W, 0.012, 0.012, "steel", 1.35); p.box(u, 0.7, -0.08, W + 0.04, 0.09, 0.08, "wood"); p.lit(u, 0.022, -0.1, "w", W, 0.03, "street", 0.9); for (const s of [-1, 1]) p.box(u + s * (W / 2 + 0.014), 0, -0.08, 0.028, 0.74, 0.07, "wood"); planter(p, u, 0.1, W * 0.7, 0.1, v + u); });
  },
  windows: (p, { long, v }) => {
    const L = long - 0.12;
    // Tall panes, the city behind them, blinds at different heights.
    p.lit(0, 0.5, -0.16, "w", L, 0.86, "sky", 1); each(across(long * 5, -L / 2, L / 2), (u, i) => { const h = (v * 31 + i * 0.618) % 1, high = 0.2 + 0.5 * h; p.lit(u, 0.07 + high / 2, -0.157, "w", 0.12 + 0.07 * h, high, "tower", 1); for (let y = 0; y < Math.floor(high / 0.055); y++) for (const c of [-0.03, 0.0, 0.03]) if ((h * 91 + y * 0.37 + c * 9 + i) % 1 > 0.68) p.lit(u + c, 0.09 + y * 0.055, -0.154, "w", 0.014, 0.022, (h * 7 + y) % 2 > 1.3 ? "windowCool" : "windowWarm", 0.7); });
    p.box(0, 0, -0.08, L, 0.07, 0.16, "partition"); p.box(0, 0.07, -0.08, L, 0.008, 0.17, "trim"); p.box(0, 0.93, -0.08, L, 0.04, 0.16, "partition"); each(across(long * 2, -L / 2, L / 2), (u, i) => { const W = L / (long * 2), down = 0.12 + 0.5 * ((v * 17 + i * 0.43) % 1) ** 2; for (const s of [-1, 1]) p.box(u + (s * W) / 2, 0.07, -0.09, 0.022, 0.87, 0.1, "trim", 0.8); p.box(u, 0.45, -0.12, W, 0.012, 0.03, "trim", 0.7); for (let y = 0.92; y > 0.92 - down; y -= 0.024) p.box(u, y - 0.012, -0.1, W - 0.03, 0.014, 0.014, "blind"); });
    for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.16, "moon", 0.6, 1.3);
    if (v > 0.35) planter(p, 0, 0.12, L * 0.6, 0.09, v);
  },
  glassroom: (p, { long, deep, v }) => {
    // A meeting room inside the wall, behind glass; the back of the wall stands behind it.
    const L = long - 0.12;
    p.flat(0, -deep / 2, L, deep, "rug", 1, 0.004); p.panel(0, 0.42, -deep + 0.012, L, 0.84, "partition", 1.1); p.box(0, 0.24, -deep + 0.02, 0.5, 0.3, 0.02, "dark"); p.lit(0, 0.39, -deep + 0.032, "w", 0.46, 0.26, "screen", 0.55); each([[-0.12, 0.2], [0, 0.5], [0.12, 0.8]], ([u, g]) => p.glyph(u, 0.4, -deep + 0.034, 0.1, (g + v) % 1, "pale", 0.8));
    p.box(0, 0.07, -deep / 2 - 0.02, L * 0.66, 0.01, 0.17, "top"); for (const s of [-1, 1]) p.box(s * L * 0.22, 0, -deep / 2 - 0.02, 0.03, 0.07, 0.1, "steel"); each(across(Math.round(L * 0.66 / 0.09), -L * 0.33, L * 0.33), (u) => { chair(p, u, -deep / 2 + 0.105, -1); chair(p, u, -deep / 2 - 0.145, 1); });
    for (const u of across(long * 2 + 1, -L / 2 - 0.1, L / 2 + 0.1)) p.box(Math.max(-L / 2, Math.min(L / 2, u)), 0, -0.02, 0.014, 0.5, 0.02, "trim"); for (const y of [0, 0.49]) p.box(0, y, -0.02, L, 0.014, 0.022, "trim"); p.box(0, 0.2, -0.02, L, 0.05, 0.004, "frost"); for (const u of across(long * 2, -L / 2, L / 2)) p.lie(u, 0.36, -0.017, 0.12, 0.002, "frost");
    for (const s of [-1, 1]) p.lit(s * L * 0.2, 0.7, -deep + 0.014, "w", L * 0.3, 0.02, "cool"); for (const u of across(long, -L / 2, L / 2)) p.pool(u, -deep / 2, "cool", 0.75, 3.0); p.pool(0, 0.1, "cool", 0.8, 1.2);
  },
  copier: (p, { long, v }) => {
    const L = long - 0.14;
    p.panel(0, 0.4, -0.3, L, 0.8, "partition"); p.box(0, 0, -0.18, L, 0.1, 0.2, "partition", 0.8); p.box(0, 0.1, -0.18, L + 0.02, 0.008, 0.22, "top");
    // Pigeon holes over the counter.
    for (const y of [0.25, 0.33, 0.41, 0.49]) p.box(0, y, -0.24, L * 0.94, 0.006, 0.1, "trim"); for (const u of across(long * 7, -L * 0.47, L * 0.47)) { p.box(u, 0.25, -0.24, 0.006, 0.24, 0.1, "trim", 0.8); for (const y of [0.256, 0.336, 0.416]) if ((v * 77 + u * 13 + y * 29 + 9) % 1 > 0.4) p.box(u + 0.06, y, -0.23, 0.08, 0.02 + 0.03 * ((u * 31 + y * 7 + 9) % 1), 0.07, "paper", 0.75 + 0.3 * ((u * 17 + y + 9) % 1)); }
    each(across(long, -L / 2, L / 2), (u, i) => { p.box(u, 0, 0.08, 0.13, 0.11, 0.12, "paper", 0.72); p.box(u, 0.11, 0.075, 0.14, 0.02, 0.11, "dark"); p.lit(u - 0.03, 0.095, 0.1415, "w", 0.05, 0.016, "screen"); p.box(u + 0.1, 0.05, 0.08, 0.06, 0.006, 0.09, "steel"); p.box(u + 0.1, 0.056, 0.08, 0.04, 0.006, 0.06, "paper"); if (i % 2 === 0) { p.box(u - 0.2, 0, 0.1, 0.05, 0.08, 0.05, "steel"); p.box(u - 0.2, 0.08, 0.1, 0.042, 0.04, 0.042, "water"); } else planter(p, u - 0.22, 0.1, 0.09, 0.09, v); p.pool(u, 0.12, "cool", 0.62, 2.0); });
    p.lit(0, 0.58, -0.29, "w", L * 0.8, 0.018, "cool");
  },
  highrack: (p, { long, deep, v }) => {
    const L = long - 0.1, bays = long * 2, W = L / bays, D = Math.min(0.36, deep - 0.06), rows = [[-D / 2 - 0.1]];
    p.panel(0, 0.5, -deep + 0.012, L, 1, "shade");
    for (const [w] of rows) {
      for (let i = 0; i <= bays; i++) for (const s of [-1, 1]) { p.box(-L / 2 + i * W, 0, w + (s * D) / 2, 0.02, 0.98, 0.02, "upright"); if (s > 0) p.box(-L / 2 + i * W, 0, w + D / 2 + 0.014, 0.034, 0.05, 0.016, "beam", 1.2); }
      each([0.012, 0.25, 0.49, 0.73], (y, r) => { for (const s of [-1, 1]) p.box(0, y, w + (s * D) / 2, L, 0.026, 0.012, "beam"); p.box(0, y + 0.018, w, L, 0.006, D, "dark"); each(across(bays * 3, -L / 2, L / 2), (u, i) => { const h = (v * 131 + r * 0.383 + i * 0.618) % 1; if (h > 0.14) { p.box(u, y + 0.026, w + 0.06, 0.13, 0.014, 0.16, "wood"); const high = 0.09 + 0.09 * ((h * 7) % 1); if (h < 0.45) crate(p, u, y + 0.04, w + 0.06, 0.12, high, 0.15); else if (h < 0.75) { p.box(u, y + 0.04, w + 0.06, 0.12, high, 0.15, "carton", 0.8 + 0.4 * ((h * 13) % 1)); p.box(u, y + 0.04, w + 0.137, 0.014, high, 0.002, "paper", 0.7); p.box(u + 0.03, y + 0.05, w + 0.137, 0.03, 0.022, 0.002, "paper"); } else if (h < 0.9) p.box(u, y + 0.04, w + 0.06, 0.12, high * 0.8, 0.14, "sheet"); else for (const a of [-0.032, 0.032]) p.cyl(u + a, y + 0.04, w + 0.09, 0.028, 0.09, "drum"); } }); });
    }
    each(across(long, -L / 2, L / 2), (u, i) => { p.box(u, 0.88, -0.07, 0.16, 0.12, 0.01, "sign"); p.letter(u, 0.94, -0.063, 0.1, String.fromCharCode(65 + Math.floor((v * 26 + i) % 26)), "pale", 0.75); p.pool(u, 0.1, "work", 0.72, 1.7); }); p.pallet = null;
  },
  dock: (p, { long, deep, v }) => {
    const L = long - 0.14, W = L / long - 0.16;
    p.panel(0, 0.5, -deep + 0.012, L, 1, "shade");
    each(across(long, -L / 2, L / 2), (u, i) => {
      for (const s of [-1, 1]) { p.box(u + s * (W / 2 + 0.045), 0, -0.12, 0.05, 0.62, 0.06, "hazard"); for (const y of [0.04, 0.16, 0.28]) p.box(u + s * (W / 2 + 0.045), y, -0.088, 0.052, 0.05, 0.004, "dark"); } p.box(u, 0.6, -0.14, W + 0.14, 0.12, 0.12, "steel", 1.2);
      if ((i + Math.floor(v * 10)) % 2) { for (let k = 0; k < 14; k++) { p.box(u, k * 0.043, -0.13, W + 0.03, 0.04, 0.014, "steel", 0.95); p.box(u, k * 0.043 + 0.034, -0.121, W + 0.03, 0.007, 0.01, "steel", 1.6); } p.letter(u, 0.33, -0.119, 0.3, String(1 + ((i + Math.floor(v * 9)) % 9)), "pale", 0.5, "paint"); }
      // A lorry with its back to the open gate, half unloaded.
      else { p.box(u, 0.1, -deep / 2 - 0.12, W - 0.08, 0.012, deep - 0.3, "dark"); for (const s of [-1, 1]) p.box(u + s * (W / 2 - 0.04), 0.11, -deep / 2 - 0.1, 0.014, 0.36, deep - 0.32, "sheet", 1.1); p.box(u, 0.11, -deep + 0.08, W - 0.08, 0.36, 0.014, "sheet", 0.8); p.box(u, 0.47, -deep / 2 - 0.1, W - 0.06, 0.012, deep - 0.32, "sheet", 1.3); for (const s of [-1, 1]) { p.wheel(u + s * (W / 2 - 0.09), 0.045, -0.26, 0.045, 0.06, "dark"); p.lit(u + s * (W / 2 - 0.06), 0.085, -0.235, "w", 0.04, 0.014, "pale", 0.45); } pallet(p, u - 0.12, 0.112, -0.4, v, 0.18); pallet(p, u + 0.06, 0.112, -0.45, (v * 7) % 1, 0.14); p.box(u, 0.0, -0.05, W - 0.1, 0.02, 0.22, "steel", 1.4); p.pool(u, -0.3, "work", 0.5, 1.6); }
      p.box(u, 0.76, -0.09, 0.07, 0.03, 0.05, "steel"); p.lit(u, 0.775, -0.064, "w", 0.06, 0.02, "cool"); p.halo(u, 0.77, -0.04, "cool", 0.1); p.pool(u, 0.1, "cool", 0.7, 2.2);
    });
  },
  bench: (p, { long, v }) => {
    const L = long - 0.14;
    p.panel(0, 0.36, -0.3, L, 0.5, "sheet", 0.8); p.box(0, 0.078, -0.16, L, 0.012, 0.22, "wood", 1.2); for (const u of across(long * 2 + 1, -L / 2, L / 2)) p.box(u, 0, -0.16, 0.02, 0.078, 0.2, "steel"); each(across(long * 7, -L / 2, L / 2), (u, i) => { const h = (v * 37 + i * 0.618) % 1; p.box(u, 0.22 + 0.2 * h, -0.29, 0.014 + 0.05 * ((h * 5) % 1), 0.05 + 0.07 * ((h * 11) % 1), 0.012, ["steel", "drum", "paper", "beam"][Math.floor(h * 17) % 4], 1.2); if (h > 0.55) p.box(u, 0.09, -0.16, 0.05, 0.03 + 0.04 * h, 0.07, h > 0.8 ? "carton" : "steel"); });
    p.lit(0, 0.66, -0.28, "w", L * 0.7, 0.018, "cool"); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.08, "work", 0.6, 2.0);
  },
  // Along the walls of a room, in the strip where nobody goes.
  deskwall: (p, { long, v }) => {
    const L = long - 0.1;
    p.box(0, 0.24, -0.05, L, 0.2, 0.012, "partition", 1.25); p.box(0, 0.44, -0.05, L, 0.008, 0.02, "trim"); p.lit(0, 0.47, -0.05, "w", L * 0.8, 0.014, "cool"); each(across(long * 5, -L / 2, L / 2), (u, i) => { const h = (v * 43 + i * 0.618) % 1; if (h > 0.25) p.box(u, 0.27 + 0.05 * h, -0.042, 0.05 + 0.05 * h, 0.06 + 0.05 * ((h * 9) % 1), 0.003, h > 0.8 ? "screen" : "paper", 0.7 + 0.3 * h); });
    each(across(long * 3, -L / 2, L / 2), (u, i) => { const h = (v * 19 + i * 0.41) % 1; deskOf(p, u, 0.05, 1, h, h > 0.8); chair(p, u + 0.02 * h, 0.15, -1); }); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.12, "cool", 0.5, 1.3);
  },
  // Shelves to the ceiling with whatever a kit names in `load`: files, wine, spare parts.
  shelves: (p, { long, deep, v, load = ["carton", "paper", "steel"] }) => {
    const L = long - 0.12, bays = long * 3, W = L / bays;
    p.panel(0, 0.4, -deep + 0.012, L, 0.8, "shade"); for (let i = 0; i <= bays; i++) p.box(-L / 2 + i * W, 0, -deep / 2 + 0.02, 0.014, 0.66, deep - 0.06, "wood", 1.2);
    each([0, 0.13, 0.26, 0.39, 0.52, 0.65], (y, r) => { p.box(0, y, -deep / 2 + 0.02, L, 0.012, deep - 0.06, "wood", 1.35); if (r < 5) each(across(bays * 4, -L / 2, L / 2), (u, i) => { const h = (v * 71 + r * 0.383 + i * 0.618) % 1; if (h > 0.18) p.box(u, y + 0.012, -deep / 2 + 0.05, W / 4 - 0.012, 0.05 + 0.055 * ((h * 9) % 1), deep - 0.16, load[Math.floor(h * 31) % load.length], 0.75 + 0.45 * ((h * 5) % 1)); }); });
    p.lit(0, 0.7, -deep + 0.02, "w", L * 0.9, 0.014, "warm", 0.8); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.08, "warm", 0.55, 1.5);
  },
  // Where the objective is, and why.
  safe: (p, { long, deep, v }) => {
    const L = long - 0.1, D = Math.min(deep, 0.5);
    p.panel(0, 0.42, -D, L, 0.84, "wood"); for (const u of across(long * 4, -L / 2, L / 2)) p.box(u, 0.02, -D + 0.008, 0.012, 0.8, 0.014, "wood", 1.4); p.box(0, 0.78, -D + 0.01, L, 0.03, 0.03, "trim");
    // Behind a picture that stands open.
    p.box(0, 0.1, -D + 0.04, 0.34, 0.34, 0.07, "steel", 1.3); p.box(0, 0.125, -D + 0.078, 0.28, 0.29, 0.014, "steel", 1.9); p.disc(0.02, 0.27, -D + 0.087, 0.06, "dark", 1.4); p.disc(0.02, 0.27, -D + 0.089, 0.042, "trim", 1.3); p.box(0.02, 0.262, -D + 0.09, 0.13, 0.014, 0.01, "trim", 1.5); p.box(0.02, 0.204, -D + 0.09, 0.014, 0.13, 0.01, "trim", 1.5); for (const y of [0.17, 0.35]) p.box(-0.145, y, -D + 0.085, 0.02, 0.05, 0.02, "steel", 1.6); p.box(0.225, 0.1, -D + 0.17, 0.012, 0.36, 0.26, "wood", 1.6); p.box(0.218, 0.13, -D + 0.17, 0.004, 0.3, 0.2, "paper", 0.7);
    for (const s of [-1, 1]) { const u = s * (L / 2 - 0.24); for (const y of [0.0, 0.11, 0.22, 0.33, 0.44]) { p.box(u, y, -D + 0.07, 0.36, 0.01, 0.11, "wood", 1.2); if (y < 0.44) each(across(9, u - 0.16, u + 0.16), (a, i) => { const h = (v * 53 + y * 7 + i * 0.618) % 1; if (h > 0.2) p.box(a, y + 0.01, -D + 0.07, 0.024, 0.055 + 0.03 * h, 0.07, ["cloth", "paper", "wood", "steel"][Math.floor(h * 21) % 4], 0.9); }); } for (const t of [-1, 1]) p.box(u + t * 0.18, 0, -D + 0.07, 0.012, 0.45, 0.11, "wood", 1.2); }
    p.pool(0, -D + 0.25, "warm", 0.55, 3.4); p.box(0, 0.6, -D + 0.06, 0.16, 0.02, 0.05, "steel"); p.lit(0, 0.592, -D + 0.086, "w", 0.14, 0.012, "warm"); p.halo(0, 0.59, -D + 0.09, "warm", 0.07);
    // The desk he sits at, along the wall.
    p.box(0.02, 0.07, 0.16, 0.34, 0.012, 0.12, "wood", 1.7); for (const s of [-1, 1]) p.box(0.02 + s * 0.13, 0, 0.16, 0.06, 0.07, 0.11, "wood", 1.2); chair(p, 0.0, 0.06, 1, "leather"); p.box(-0.1, 0.082, 0.16, 0.05, 0.004, 0.035, "paper"); p.box(0.13, 0.082, 0.15, 0.006, 0.05, 0.006, "trim"); p.box(0.13, 0.13, 0.16, 0.05, 0.014, 0.03, "lampShade"); p.lit(0.13, 0.129, 0.176, "w", 0.044, 0.006, "warm");
  },
  till: (p, { long, deep, v }) => {
    // The back office: a night safe, the box of the till under a lamp, keys and papers.
    const L = long - 0.1, D = Math.min(deep, 0.46);
    p.panel(0, 0.42, -D, L, 0.84, "backdrop"); p.box(0, 0.07, -D + 0.12, L * 0.56, 0.012, 0.2, "wood", 1.5); for (const s of [-1, 1]) p.box(s * L * 0.24, 0, -D + 0.12, 0.1, 0.07, 0.18, "wood", 1.1); chair(p, 0.02, -D + 0.29, -1, "leather");
    p.box(-0.06, 0.082, -D + 0.12, 0.15, 0.03, 0.12, "steel", 1.3); p.box(-0.06, 0.112, -D + 0.09, 0.13, 0.05, 0.05, "dark", 1.6); p.lit(-0.06, 0.145, -D + 0.1165, "w", 0.08, 0.02, "screen"); p.box(0.13, 0.082, -D + 0.13, 0.06, 0.03, 0.08, "paper"); p.box(0.22, 0.082, -D + 0.1, 0.04, 0.05, 0.04, "carton");
    p.box(0.02, 0.24, -D + 0.012, 0.46, 0.22, 0.012, "wood", 1.3); each(across(9, -0.18, 0.22), (u, i) => { p.box(u, 0.38 - (i % 2) * 0.05, -D + 0.02, 0.01, 0.034, 0.006, "trim", 1.3); p.box(u, 0.28, -D + 0.02, 0.03, 0.04, 0.003, "paper", 0.8); });
    const s = L / 2 - 0.2; p.box(s, 0, -D + 0.15, 0.26, 0.3, 0.24, "steel", 1.1); p.box(s, 0.025, -D + 0.274, 0.22, 0.25, 0.012, "steel", 1.7); p.disc(s, 0.16, -D + 0.282, 0.045, "dark", 1.5); p.disc(s, 0.16, -D + 0.284, 0.03, "trim", 1.3); p.box(s, 0.154, -D + 0.286, 0.1, 0.012, 0.01, "trim", 1.4); p.box(s, 0.3, -D + 0.15, 0.12, 0.05, 0.1, "carton"); for (const y of [0.12, 0.24, 0.36]) { p.box(-s, y, -D + 0.08, 0.3, 0.01, 0.13, "wood"); each(across(4, -s - 0.13, -s + 0.13), (u, i) => p.box(u, y + 0.01, -D + 0.08, 0.06, 0.05 + 0.02 * ((v * 9 + i * 3 + y * 11) % 1), 0.1, i % 2 ? "carton" : "crate")); }
    p.box(0, 0.5, -D + 0.1, 0.22, 0.03, 0.08, "lampShade"); p.lit(0, 0.5, -D + 0.142, "w", 0.2, 0.012, "warm"); p.pool(0, -D + 0.24, "warm", 0.6, 3.4); p.pool(s, -D + 0.4, "warm", 0.45, 2.2); p.halo(0, 0.5, -D + 0.15, "warm", 0.07);
  },
  foreman: (p, { long, deep, v }) => {
    // The foreman's desk under the plan of the week, a cabinet of keys, a locker for what is not on any list.
    const L = long - 0.1, D = Math.min(deep, 0.46);
    p.panel(0, 0.42, -D, L, 0.84, "partition"); p.box(0, 0.2, -D + 0.012, 0.62, 0.3, 0.014, "paper", 0.7); for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) { const h = (v * 61 + r * 0.37 + c * 0.618) % 1; if (h > 0.3) p.box(-0.27 + c * 0.068, 0.225 + r * 0.066, -D + 0.021, 0.05 * (0.5 + h / 2), 0.04, 0.003, ["cloth", "drum", "beam", "dark"][Math.floor(h * 19) % 4], 1.1); }
    p.box(0, 0.07, -D + 0.13, 0.5, 0.012, 0.2, "wood", 1.5); for (const s of [-1, 1]) p.box(s * 0.2, 0, -D + 0.13, 0.09, 0.07, 0.18, "steel"); chair(p, 0.04, -D + 0.29, -1); p.box(-0.12, 0.082, -D + 0.1, 0.09, 0.055, 0.012, "dark"); p.lit(-0.12, 0.112, -D + 0.108, "w", 0.08, 0.042, "screen", 0.8); p.box(0.08, 0.082, -D + 0.14, 0.05, 0.01, 0.07, "paper"); p.box(0.17, 0.082, -D + 0.12, 0.03, 0.06, 0.03, "drum");
    const s = L / 2 - 0.22; for (const a of [-0.09, 0, 0.09]) { p.box(s + a, 0, -D + 0.1, 0.084, 0.24, 0.13, "locker"); p.box(s + a, 0.012, -D + 0.166, 0.072, 0.216, 0.004, "locker", 1.35); p.box(s + a + 0.022, 0.12, -D + 0.17, 0.006, 0.02, 0.004, "steel", 1.7); } p.box(-s, 0.16, -D + 0.03, 0.26, 0.24, 0.05, "steel"); each(across(6, -s - 0.11, -s + 0.11), (u, i) => { for (const y of [0.2, 0.3]) p.box(u, y, -D + 0.058, 0.012, 0.045, 0.004, i % 2 ? "trim" : "beam", 1.3); }); crate(p, -s, 0, -D + 0.14, 0.2, 0.1, 0.16);
    p.box(0, 0.6, -D + 0.1, 0.3, 0.024, 0.06, "steel"); p.lit(0, 0.6, -D + 0.132, "w", 0.28, 0.012, "warm"); p.pool(0, -D + 0.24, "warm", 0.62, 3.2); p.halo(0, 0.6, -D + 0.14, "warm", 0.07, 0.06);
  },
  // Club: a wall of loudspeakers, a lit line round it.
  speakers: (p, { long, deep, v }) => {
    const L = long - 0.16, n = Math.max(2, Math.round(L / 0.3));
    p.panel(0, 0.5, -deep + 0.012, L, 1, "backdrop"); p.box(0, 0, -deep / 2 + 0.06, L, 0.05, deep, "stage"); p.lit(0, 0.028, 0.062, "w", L - 0.02, 0.012, "accentA");
    each(across(n, -L / 2, L / 2), (u, i) => { for (let r = 0; r < 3; r++) { const h = r === 1 ? 0.24 : 0.2, y = [0.05, 0.255, 0.5][r]; p.box(u, y, -0.38, L / n - 0.02, h, 0.3, "dark", 1.4); p.disc(u, y + h * 0.46, -0.227, r === 1 ? 0.092 : 0.075, "steel", 0.9); p.disc(u, y + h * 0.46, -0.224, r === 1 ? 0.052 : 0.04, "dark"); p.box(u, y + h - 0.012, -0.226, L / n - 0.05, 0.006, 0.006, "trim"); } });
    p.lit(0, 0.74, -deep + 0.02, "w", L * 0.9, 0.02, "accentA"); for (const u of across(long, -L / 2, L / 2)) p.halo(u, 0.74, -deep + 0.05, "accentA", 0.12, 0.3, 0.4); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.1, "accentA", 0.7, 1.8);
  },
  // Restaurant: bottles lying in their racks, a ladder.
  winewall: (p, { long, deep, v }) => {
    const L = long - 0.14, n = Math.round(L / 0.085);
    p.panel(0, 0.42, -0.4, L, 0.84, "backdrop"); for (let r = 0; r <= 7; r++) p.box(0, 0.04 + r * 0.085, -0.31, L, 0.012, 0.18, "wood", 1.5); for (let k = 0; k <= long * 2; k++) p.box(-L / 2 + (k * L) / (long * 2), 0, -0.31, 0.02, 0.66, 0.19, "wood", 1.25);
    each(across(n, -L / 2, L / 2), (u, i) => { for (let r = 0; r < 7; r++) { const h = twig(v + r * 0.37, i); if (h > 0.22) p.box(u, 0.056 + r * 0.085, -0.26, 0.046, 0.046, 0.12, h > 0.7 ? "glassA" : h > 0.45 ? "glassB" : "dark", 1.1); } });
    p.box(L * 0.3, 0, -0.14, 0.012, 0.7, 0.03, "wood", 2); p.box(L * 0.3 + 0.1, 0, -0.14, 0.012, 0.7, 0.03, "wood", 2); for (let k = 0; k < 7; k++) p.box(L * 0.3 + 0.05, 0.08 + k * 0.09, -0.14, 0.1, 0.012, 0.02, "wood", 2.1);
    p.lit(0, 0.72, -0.38, "w", L * 0.9, 0.016, "warm"); for (const u of across(long, -L / 2, L / 2)) p.halo(u, 0.72, -0.35, "warm", 0.08, 0.3, 0.4); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.08, "warm", 0.62, 2.2);
  },
  // Office: where they get their coffee.
  pantry: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.5);
    p.panel(0, 0.42, -D, L, 0.84, "wood", 1.1); p.box(0, 0, -D + 0.12, L, 0.1, 0.2, "top", 0.7); p.box(0, 0.1, -D + 0.12, L + 0.01, 0.012, 0.22, "top", 1.15); p.box(0, 0.36, -D + 0.07, L * 0.9, 0.16, 0.12, "wood", 1.9); for (const u of across(long * 3, -L * 0.45, L * 0.45)) p.box(u + L * 0.45 / (long * 3), 0.37, -D + 0.132, 0.006, 0.14, 0.004, "dark");
    p.lit(0, 0.352, -D + 0.1, "w", L * 0.85, 0.012, "warm"); p.box(-L * 0.3, 0.112, -D + 0.1, 0.12, 0.13, 0.1, "steel", 1.6); p.box(-L * 0.3, 0.13, -D + 0.152, 0.08, 0.05, 0.004, "dark"); each(across(5, 0, L * 0.4), (u, i) => p.cyl(u, 0.112, -D + 0.12, 0.016, 0.03, i % 2 ? "paper" : "accent"));
    for (const u of [-L * 0.22, L * 0.22]) { p.cyl(u, 0, 0.12, 0.012, 0.1, "steel"); p.cyl(u, 0.1, 0.12, 0.075, 0.01, "top", 1.1); for (const s of [-1, 1]) { p.cyl(u + s * 0.12, 0, 0.12, 0.008, 0.07, "steel"); p.cyl(u + s * 0.12, 0.07, 0.12, 0.028, 0.012, "accent"); } p.pool(u, 0.1, "warm", 0.6, 2.2); }
  },
  // Shop: tall fridges with glass doors, lit from within.
  fridges: (p, { long, deep, v }) => {
    const L = long - 0.12, n = Math.round(L / 0.32), W = L / n;
    p.box(0, 0, -deep / 2 + 0.03, L, 0.05, deep - 0.06, "dark"); p.lit(0, 0.4, -0.42, "w", L, 0.66, "fridge", 0.62); p.box(0, 0.72, -0.3, L, 0.16, 0.5, "white"); p.lit(0, 0.8, -0.048, "w", L, 0.1, "strip", 0.9);
    for (const [r, y] of [0.05, 0.2, 0.35, 0.5].entries()) { p.box(0, y, -0.31, L, 0.01, 0.2, "ice"); each(across(n * 5, -L / 2, L / 2), (u, i) => { const h = twig(v + r * 0.29, i); if (h > 0.12) p.box(u, y + 0.01, -0.28, W / 5 - 0.012, 0.07 + 0.045 * ((h * 9) % 1), 0.14, GOODS[(Math.floor(i / 3) + r * 2 + Math.floor(v * 5)) % GOODS.length], 0.9 + 0.35 * h); }); }
    for (let i = 0; i <= n; i++) p.box(-L / 2 + i * W, 0.05, -0.08, 0.018, 0.68, 0.05, "white", 0.9); each(across(n, -L / 2, L / 2), (u) => { p.box(u + W / 2 - 0.035, 0.24, -0.045, 0.01, 0.2, 0.014, "steel", 1.8); });
    for (const u of across(long * 2, -L / 2, L / 2)) p.glyph(u, 0.8, -0.045, 0.085, (v + u * 0.37 + 5) % 1, "dark"); for (const u of across(long, -L / 2, L / 2)) { p.pool(u, 0.16, "strip", 0.95, 3.0); } for (const u of across(long, -L / 2, L / 2)) p.halo(u, 0.45, 0.0, "strip", 0.1, 0.32, 0.25);
  },
  // Shelves of goods to over a man's head, prices along each board.
  goodswall: (p, { long, deep, v }) => {
    const L = long - 0.12, bays = long * 2;
    p.panel(0, 0.45, -0.3, L, 0.9, "shelf", 0.8); for (let i = 0; i <= bays; i++) p.box(-L / 2 + (i * L) / bays, 0, -0.2, 0.014, 0.66, 0.2, "shelf", 1.1);
    for (const [r, y] of [0.02, 0.15, 0.28, 0.41, 0.54].entries()) { p.box(0, y, -0.19, L, 0.012, 0.2, "shelf", 1.25); p.box(0, y - 0.004, -0.087, L, 0.02, 0.005, "rail"); each(across(bays * 5, -L / 2, L / 2), (u, i) => { const h = twig(v + r * 0.29, i); if (h > 0.1) p.box(u, y + 0.012, -0.17, L / bays / 5 - 0.012, 0.06 + 0.04 * ((h * 9) % 1), 0.13, GOODS[(Math.floor(i / 4) + r + Math.floor(v * 5)) % GOODS.length], 0.8 + 0.45 * h); }); }
    p.box(0, 0.68, -0.18, L, 0.1, 0.2, "white", 0.85); p.lit(0, 0.73, -0.078, "w", L - 0.02, 0.07, "offer", 0.55); for (const u of across(long * 2, -L / 2, L / 2)) p.glyph(u, 0.73, -0.075, 0.065, (v + u * 0.31 + 5) % 1, "white", 0.9); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.1, "strip", 0.66, 2.0);
  },
  // Three tills in a row, their numbers on poles, the way out behind them shut.
  checkout: (p, { long, deep, v }) => {
    const L = long - 0.14;
    p.panel(0, 0.45, -deep + 0.012, L, 0.9, "band"); for (let k = 0; k < 9; k++) p.box(0, 0.1 + k * 0.06, -deep + 0.03, L * 0.94, 0.02, 0.014, "steel", 1.4); p.lit(0, 0.72, -deep + 0.03, "w", L * 0.8, 0.02, "strip");
    each(across(long * 2, -L / 2, L / 2), (u, i) => { p.box(u, 0, -0.26, 0.13, 0.09, 0.62, "white", 0.9); p.box(u, 0.09, -0.36, 0.1, 0.006, 0.4, "dark"); p.box(u, 0.012, 0.052, 0.12, 0.024, 0.003, "rail"); p.box(u, 0.09, -0.06, 0.08, 0.06, 0.07, "steel", 1.3); p.lit(u, 0.13, -0.0235, "w", 0.06, 0.03, "screen", i % 3 ? 0.35 : 0.8); p.box(u + 0.06, 0.09, -0.12, 0.012, 0.24, 0.012, "steel", 1.6); p.box(u + 0.06, 0.32, -0.12, 0.1, 0.09, 0.024, i % 3 ? "steel" : "white", 1.2); p.letter(u + 0.06, 0.365, -0.106, 0.08, String(i + 1), i % 3 ? "white" : "dark"); if (i % 2) chair(p, u + 0.15, -0.18, 1); });
    for (const u of across(long, -L / 2, L / 2)) p.pool(u, -0.1, "strip", 0.85, 2.2);
  },
  // Fruit and greens on slanting shelves under a mirror and a green blind.
  greens: (p, { long, deep, v }) => {
    const L = long - 0.12, n = long * 5;
    p.panel(0, 0.5, -0.5, L, 0.9, "wood"); p.panel(0, 0.52, -0.497, L * 0.94, 0.2, "ice", 0.7); for (const [r, [y, w]] of [[0.05, -0.02], [0.12, -0.16], [0.19, -0.3]].entries()) { p.box(0, 0, w, L, y, 0.14, "wood", 1.3); each(across(n, -L / 2, L / 2), (u, i) => { const t = FRUIT[(i + r * 2 + Math.floor(v * 4)) % 4]; p.box(u, y, w, L / n - 0.014, 0.022, 0.125, "wood", 1.8); for (const c of [-0.04, 0.0, 0.04]) for (const d of [-0.03, 0.03]) p.box(u + c, y + 0.022, w + d, 0.036, 0.016 + 0.01 * twig(v, i + c * 90), 0.05, t, 0.85 + 0.4 * twig(v, i + d * 70 + c * 50)); }); }
    each(across(long * 6, -L / 2, L / 2), (u, i) => p.box(u, 0.68, -0.2, L / (long * 6), 0.02, 0.34, i % 2 ? "leaf" : "white", 0.95)); p.lit(0, 0.665, -0.4, "w", L * 0.9, 0.014, "strip"); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.1, "cool", 0.8, 2.4);
  },
  // Laboratory: a room of glass inside the wall, white, a robot arm over a table.
  cleanroom: (p, { long, deep, v }) => {
    const L = long - 0.12;
    p.flat(0, -deep / 2, L, deep, "sterile", 1.3, 0.004); p.panel(0, 0.42, -deep + 0.012, L, 0.84, "white", 0.95); p.lit(0, 0.74, -deep + 0.02, "w", L * 0.94, 0.05, "cool");
    p.box(0, 0.012, -deep + 0.16, L * 0.8, 0.08, 0.16, "white", 0.9); p.box(0, 0.092, -deep + 0.16, L * 0.82, 0.01, 0.18, "benchTop"); each(across(long * 3, -L * 0.38, L * 0.38), (u, i) => { const h = twig(v, i); if (h < 0.35) { p.box(u, 0.102, -deep + 0.14, 0.14, 0.12, 0.1, "white", 1.1); p.lit(u, 0.17, -deep + 0.1915, "w", 0.1, 0.05, "liquid", 0.6); } else for (const c of [-0.05, 0, 0.05]) p.cyl(u + c, 0.102, -deep + 0.16, 0.018, 0.04 + 0.03 * twig(v, i + c * 30 + 3), FLASKS[Math.floor(h * 9 + c * 20 + 2) % 3], 1.1); });
    for (const u of across(Math.max(1, long - 2), -L * 0.36, L * 0.36)) { p.cyl(u, 0.0, -0.3, 0.05, 0.1, "white", 1.1); p.box(u, 0.1, -0.3, 0.03, 0.14, 0.03, "lineA"); p.box(u + 0.07, 0.23, -0.3, 0.18, 0.026, 0.026, "lineA", 1.1); p.box(u + 0.15, 0.16, -0.3, 0.02, 0.08, 0.02, "steel", 1.7); }
    // The glass, its frames, an air lock at one end.
    for (const u of across(long * 2 + 1, -L / 2 - 0.1, L / 2 + 0.1)) p.box(Math.max(-L / 2, Math.min(L / 2, u)), 0, -0.02, 0.016, 0.56, 0.022, "white"); for (const y of [0, 0.545]) p.box(0, y, -0.02, L, 0.018, 0.026, "white"); p.box(0, 0.16, -0.02, L, 0.03, 0.004, "lineA"); for (const u of across(long * 2, -L / 2, L / 2)) p.lie(u, 0.4, -0.017, 0.16, 0.002, "glassP");
    for (const s of [-1, 1]) p.box(L / 2 - 0.42 + s * 0.16, 0, 0.08, 0.016, 0.4, 0.2, "white", 0.9); p.box(L / 2 - 0.42, 0.4, 0.08, 0.34, 0.016, 0.2, "white"); p.lit(L / 2 - 0.42, 0.35, 0.1, "w", 0.22, 0.03, "liquid", 0.7);
    for (const u of across(long, -L / 2, L / 2)) { p.pool(u, -deep / 2, "cool", 0.85, 3.4); p.pool(u, 0.16, "cool", 0.7, 1.4); }
  },
  // Glass tanks from floor to ceiling, something pale in them, bubbles that stand still.
  tanks: (p, { long, deep, v }) => {
    const L = long - 0.14, n = long * 2;
    p.panel(0, 0.5, -deep + 0.012, L, 1, "band"); p.box(0, 0, -0.34, L, 0.08, 0.6, "white", 0.7); p.box(0, 0.78, -0.34, L, 0.07, 0.6, "white", 0.8); p.lie(0, 0.9, -0.3, L, 0.035, "steel", 1.6);
    each(across(n, -L / 2, L / 2), (u, i) => { const h = twig(v, i), tone = h < 0.7 ? "liquid" : "liquidB"; p.lit(u, 0.42, -0.245, "w", 0.26, 0.68, tone, 0.34 + 0.22 * h); for (const s of [-1, 1]) p.lit(u + s * 0.13, 0.42, -0.36, s > 0 ? "u" : "-u", 0.2, 0.68, tone, 0.24); p.box(u, 0.08, -0.38, 0.24, 0.7, 0.22, "dark"); for (const y of [0.08, 0.4, 0.755]) p.box(u, y, -0.36, 0.3, 0.02, 0.28, "steel", 1.6); for (const s of [-1, 1]) p.box(u + s * 0.135, 0.08, -0.232, 0.014, 0.7, 0.014, "steel", 1.7); for (let k = 0; k < 6; k++) p.lit(u - 0.09 + 0.18 * twig(v, i + k * 3), 0.16 + 0.1 * k, -0.242, "w", 0.016, 0.016, "pale", 0.8); p.halo(u, 0.42, -0.2, "liquidGlow", 0.14, 0.05, 0.4); });
    for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.1, "liquidGlow", 0.8, 1.6);
  },
  // Benches along the wall under hoods.
  hoodwall: (p, { long, deep, v }) => {
    const L = long - 0.14, n = Math.max(1, Math.round(L / 0.42));
    p.panel(0, 0.45, -0.42, L, 0.9, "white", 0.8);
    each(across(n, -L / 2, L / 2), (u, i) => { const W = L / n - 0.03; p.box(u, 0, -0.24, W, 0.1, 0.32, "white", 0.85); p.box(u, 0.1, -0.24, W, 0.01, 0.34, "benchTop"); p.lit(u, 0.24, -0.395, "w", W - 0.04, 0.24, "cool", 0.6); for (const s of [-1, 1]) p.box(u + s * (W / 2 - 0.01), 0.11, -0.25, 0.02, 0.3, 0.3, "white"); p.box(u, 0.38, -0.25, W, 0.09, 0.32, "white", 1.1); p.box(u, 0.47, -0.3, 0.09, 0.5, 0.09, "steel", 1.5); p.box(u, 0.29, -0.1, W - 0.04, 0.09, 0.006, "glassP"); each(across(4, u - W * 0.38, u + W * 0.38), (a, k) => p.cyl(a, 0.11, -0.25 + 0.05 * (k % 2), 0.02, 0.03 + 0.05 * twig(v, i * 4 + k), FLASKS[k % 3], 1.15)); p.box(u + W * 0.3, 0.05, -0.075, 0.02, 0.02, 0.006, "steel", 1.8); p.pool(u, 0.06, "cool", 0.55, 2.4); });
  },
  // Cold cabinets with round doors, or racks of samples behind glass.
  coldwall: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.5), n = long * 2, W = L / n;
    p.panel(0, 0.45, -D, L, 0.9, "white", 0.75);
    each(across(n, -L / 2, L / 2), (u, i) => { p.box(u, 0, -D / 2 - 0.02, W - 0.02, 0.62, D - 0.1, "white", 0.95); if (i % 2) { p.disc(u, 0.4, -0.066, W * 0.36, "steel", 1.7); p.disc(u, 0.4, -0.063, W * 0.28, "lineA"); p.box(u, 0.393, -0.062, W * 0.5, 0.014, 0.012, "steel", 1.8); p.disc(u, 0.16, -0.066, W * 0.26, "steel", 1.5); } else { p.lit(u, 0.33, -0.0685, "w", W * 0.7, 0.46, "fridge", 0.5); for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (twig(v, r * 5 + c + i) > 0.25) p.box(u + (c - 2) * W * 0.13, 0.13 + r * 0.088, -0.066, W * 0.08, 0.05, 0.01, FLASKS[(r + i) % 3], 1.1); p.box(u + W * 0.4, 0.25, -0.062, 0.01, 0.16, 0.014, "steel", 1.8); } p.lit(u, 0.585, -0.0685, "w", W * 0.4, 0.02, "liquid", 0.8); });
    for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.12, "cool", 0.62, 2.0);
  },
  // Metro: a train that stands at its platform, doors shut, light on inside.
  train: (p, { long, deep, v }) => {
    const L = long - 0.14, T = L - 0.16, u0 = -0.04, back = -deep + 0.012, W = 0.42, mid = -0.36, cars = Math.max(1, Math.round(T / 3));
    p.panel(0, 0.52, back, L, 1.04, "tile", 0.9); for (let k = 0; k < 6; k++) p.panel(0, 0.52 + k * 0.09, back + 0.0015, L, 0.006, "tileJoint"); p.panel(0, 0.78, back + 0.003, L, 0.09, "lineB"); for (const u of across(Math.max(1, Math.round(L / 2)), -L / 2, L / 2)) { p.box(u, 0.7, back + 0.01, 0.62, 0.22, 0.02, "dark"); for (let k = 0; k < 4; k++) p.glyph(u - 0.22 + k * 0.147, 0.81, back + 0.022, 0.13, (v + k * 0.23) % 1, "pale", 0.9); }
    p.flat(0, -deep / 2, L, deep, "dark", 0.7, 0.003); for (const w of [mid - 0.1, mid + 0.1]) p.box(0, 0.002, w, L, 0.008, 0.014, "steel", 1.6);
    for (let c = 0; c < cars; c++) {
      const C = T / cars, u = u0 - T / 2 + C * (c + 0.5), long1 = C - 0.05;
      p.box(u, 0.035, mid, long1 - 0.1, 0.04, W - 0.1, "dark"); p.box(u, 0.07, mid, long1, 0.1, W, "train"); p.box(u, 0.17, mid, long1, 0.14, W - 0.004, "dark", 1.2); p.box(u, 0.31, mid, long1, 0.035, W, "train", 1.1); p.box(u, 0.345, mid, long1 - 0.02, 0.025, W - 0.1, "train", 1.25); p.box(u, 0.105, mid + W / 2 + 0.001, long1, 0.03, 0.004, "lineA");
      for (const a of across(Math.max(1, Math.round(long1 / 0.9)), -long1 / 2, long1 / 2)) { p.box(u + a, 0.37, mid, 0.4, 0.03, 0.2, "steel", 1.4); for (let k = 0; k < 4; k++) p.box(u + a - 0.15 + k * 0.1, 0.4, mid, 0.02, 0.004, 0.18, "dark"); }
      const n = Math.max(2, Math.round(long1 / 0.3)); each(across(n, -long1 / 2 + 0.03, long1 / 2 - 0.03), (a, i) => { const door = i % 3 === 1; if (door) { p.box(u + a, 0.075, mid + W / 2 + 0.003, 0.22, 0.24, 0.008, "steel", 1.5); for (const s of [-1, 1]) p.lit(u + a + s * 0.05, 0.235, mid + W / 2 + 0.0085, "w", 0.07, 0.1, "carLight", 0.75); p.box(u + a, 0.075, mid + W / 2 + 0.008, 0.006, 0.24, 0.002, "dark"); } else p.lit(u + a, 0.24, mid + W / 2 + 0.0015, "w", 0.24, 0.1, "carLight", 0.85); });
      for (const a of [-long1 / 2 + 0.25, long1 / 2 - 0.25]) for (const s of [-0.07, 0.07]) p.wheel(u + a + s, 0.038, mid + W / 2 - 0.03, 0.034, 0.03, "steel");
    }
    // Its nose, sloped, with a dark pane.
    const n = u0 + T / 2; p.box(n - 0.01, 0.07, mid, 0.07, 0.1, W - 0.06, "train", 0.9); p.box(n + 0.0, 0.17, mid, 0.03, 0.12, W - 0.1, "dark", 1.6); for (const s of [-1, 1]) p.lit(n + 0.027, 0.115, mid + s * 0.13, "u", 0.05, 0.03, "pale", 0.8);
    // The edge of the platform: a pale line, studs behind it.
    p.flat(0, 0.03, L, 0.06, "edge", 1.15); p.flat(0, 0.1, L, 0.05, "lineB", 1, 0.003); for (const u of across(Math.round(L / 0.09), -L / 2, L / 2)) p.flat(u, 0.17, 0.05, 0.05, "edge", 0.8, 0.003);
    for (const u of across(long, -L / 2, L / 2)) { p.pool(u, 0.16, "carGlow", 0.75, 2.4); p.pool(u, mid, "cool", 0.6, 1.2); } for (const u of across(long, -L / 2, L / 2)) p.halo(u, 0.24, -0.1, "carGlow", 0.09, 0.32, 0.3);
  },
  // Ticket gates, all shut, crosses over them.
  gates: (p, { long, deep, v }) => {
    const L = long - 0.14, n = long * 3;
    p.panel(0, 0.5, -deep + 0.012, L, 1, "tile", 0.8); p.box(0, 0, -deep + 0.03, L * 0.9, 0.6, 0.02, "dark"); for (const u of across(long * 10, -L * 0.44, L * 0.44)) p.box(u, 0, -deep + 0.05, 0.012, 0.6, 0.012, "steel", 1.5); p.flat(0, -0.3, L, 0.6, "edge", 0.6, 0.0035);
    each(across(n, -L / 2, L / 2), (u, i) => { p.box(u, 0, -0.2, 0.09, 0.13, 0.42, "steel", 1.2); p.box(u, 0.13, -0.2, 0.1, 0.014, 0.44, "lineA"); p.box(u, 0.04, 0.012, 0.07, 0.06, 0.004, "dark"); if (i < n - 1) p.box(u + L / n / 2, 0.03, -0.2, L / n - 0.1, 0.09, 0.012, "glassP"); p.lit(u, 0.1, 0.0125, "w", 0.05, 0.03, i % 4 === 1 ? "pale" : "screen", 0.7); });
    p.box(0, 0.62, -0.1, L, 0.14, 0.05, "lineB"); each(across(long * 3, -L * 0.45, L * 0.45), (u, i) => p.glyph(u, 0.69, -0.073, 0.12, (v + i * 0.27) % 1, "pale", 0.9)); for (const u of across(long, -L / 2, L / 2)) { p.pool(u, -0.1, "cool", 0.8, 2.6); }
  },
  // Steps that lead up into the wall, a grille across them, handrails.
  steps: (p, { long, deep, v }) => {
    const L = long - 0.2, n = 9;
    p.panel(0, 0.5, -deep + 0.012, L, 1, "dark"); for (let k = 0; k < n; k++) { p.box(0, 0, -0.03 - k * 0.072, L, 0.035 * (k + 1), 0.072, "edge", 0.55 + 0.045 * k); p.box(0, 0.035 * (k + 1) - 0.004, 0.004 - k * 0.072, L, 0.008, 0.008, "edge", 1.2); }
    for (const u of [-L / 2 + 0.02, 0, L / 2 - 0.02]) for (let k = 0; k < 8; k++) p.box(u, 0.035 * (k + 1), -0.04 - k * 0.072, 0.014, 0.12, 0.014, "steel", 1.7);
    for (const s of [-1, 1]) p.box(s * (L / 2 + 0.03), 0, -deep / 2, 0.05, 0.96, deep, "tile", 0.8); p.box(0, 0.72, -0.08, L, 0.2, 0.08, "lineB"); each(across(long * 2, -L * 0.42, L * 0.42), (u, i) => p.glyph(u, 0.82, -0.037, 0.15, (v + i * 0.31) % 1, "pale", 0.9)); for (const u of across(long * 9, -L / 2, L / 2)) p.box(u, 0.33, -0.44, 0.01, 0.39, 0.01, "steel", 1.6); p.lit(0, 0.7, -0.2, "w", L * 0.9, 0.02, "cool"); for (const u of across(long, -L / 2, L / 2)) p.pool(u, -0.15, "cool", 0.75, 2.2);
  },
  // Lit posters in frames; they sell nothing we know.
  posters: (p, { long, deep, v }) => {
    const L = long - 0.14, n = Math.max(1, Math.round(L / 0.62));
    p.panel(0, 0.5, -deep + 0.004, L, 1, "tile", 0.85); for (let k = 0; k < 9; k++) p.panel(0, 0.1 + k * 0.1, -deep + 0.0055, L, 0.006, "tileJoint");
    each(across(n, -L / 2, L / 2), (u, i) => { const h = twig(v, i), tone = ["lineA", "lineB", "posterC"][Math.floor(h * 3)]; p.box(u, 0.24, -deep + 0.02, 0.44, 0.52, 0.03, "steel", 1.2); p.lit(u, 0.5, -deep + 0.0365, "w", 0.4, 0.48, tone, 0.62); p.lit(u, 0.42 + 0.1 * h, -deep + 0.0375, "w", 0.4, 0.09, "pale", 0.6); p.glyph(u, 0.6, -deep + 0.039, 0.24, (h * 7) % 1, "pale", 0.9); for (let k = 0; k < 3; k++) p.lit(u - 0.05, 0.36 - k * 0.03, -deep + 0.038, "w", 0.22 - 0.05 * k, 0.01, "pale", 0.6); p.pool(u, 0.14, "cool", 0.6, 1.8); });
    p.box(0, 0.045, 0.08, L * 0.8, 0.012, 0.09, "bench"); for (const s of [-1, 0, 1]) p.box(s * L * 0.34, 0, 0.08, 0.02, 0.045, 0.08, "steel");
  },
  // The lines of the net, knots where they meet: a net of nowhere.
  linemap: (p, { long, deep, v }) => {
    const L = long - 0.14, w0 = -deep + 0.03;
    p.panel(0, 0.5, -deep + 0.004, L, 1, "tile", 0.85); p.box(0, 0.16, -deep + 0.014, L * 0.92, 0.66, 0.03, "steel", 1.3); p.lit(0, 0.49, w0, "w", L * 0.88, 0.6, "mapPaper", 0.72);
    for (const [i, tone] of ["lineA", "lineB", "posterC", "dark"].entries()) { let u = -L * 0.4, y = 0.28 + 0.13 * i; for (let k = 0; k < 5; k++) { const to = 0.24 + 0.5 * twig(v + i * 0.3, k), next = u + L * 0.16; p.lit((u + next) / 2, y, w0 + 0.002 + i * 0.0006, "w", next - u + 0.02, 0.022, tone); p.lit(next, (y + to) / 2, w0 + 0.002 + i * 0.0006, "w", 0.022, Math.abs(to - y) + 0.02, tone); p.lit(next, to, w0 + 0.006, "w", 0.044, 0.044, "dark"); p.lit(next, to, w0 + 0.007, "w", 0.026, 0.026, "pale"); u = next; y = to; } }
    p.lit(0, 0.86, -deep + 0.02, "w", L * 0.8, 0.016, "cool"); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.12, "cool", 0.72, 2.6);
  },
  // Power station: a turbine and its generator, lying, as high as three men.
  turbine: (p, { long, deep, v }) => {
    const L = long - 0.14, y = 0.3, w = -0.33, part = (from, to, r, name, k = 1) => p.lie(L * (from + to - 1) / 2, y, w, L * (to - from), r, name, k);
    p.panel(0, 0.5, -deep + 0.012, L, 1, "shade"); p.box(0, 0, w, L, 0.05, 0.62, "steel", 0.7); p.box(0, 0.05, w, L * 0.94, 0.05, 0.4, "machineB", 0.7);
    part(0.05, 0.12, 0.09, "steel", 1.5); part(0.1, 0.4, 0.24, "machine"); part(0.4, 0.5, 0.07, "steel", 1.8); part(0.5, 0.62, 0.17, "machineB", 1.1); part(0.62, 0.74, 0.22, "machineB", 1); part(0.74, 0.92, 0.27, "machineB", 1.05); part(0.92, 0.96, 0.13, "steel", 1.5);
    for (const f of [0.1, 0.4]) part(f, f + 0.03 / L * 2, 0.262, "machine", 0.7); for (const f of [0.5, 0.62, 0.74, 0.915]) part(f, f + 0.05 / L, 0.285, "steel", 1.5);
    for (let k = 1; k < 9; k++) part(0.1 + k * 0.0333, 0.104 + k * 0.0333, 0.25, "machine", 1.35);
    // Bolts of light where one reads it, pipes down into the floor, a rail before it.
    p.box(L * (0.25 - 0.5), 0.5, w, L * 0.12, 0.05, 0.14, "machine", 0.8); for (const f of [0.56, 0.68, 0.83]) { p.cyl(L * (f - 0.5), 0.45, w, 0.055, 0.5, "pipeA"); p.cyl(L * (f - 0.5), 0.62, w, 0.075, 0.02, "steel", 1.6); } p.lie(L * 0.18, 0.95, w, L * 0.4, 0.06, "pipeA", 1.1);
    for (const f of [0.18, 0.32]) { p.box(L * (f - 0.5), 0.12, -0.075, 0.16, 0.16, 0.03, "cabinet"); p.lit(L * (f - 0.5) - 0.03, 0.22, -0.058, "w", 0.05, 0.05, "lampOk", 0.7); p.lit(L * (f - 0.5) + 0.04, 0.22, -0.058, "w", 0.03, 0.03, "pale", 0.6); }
    for (const u of across(long * 3 + 1, -L / 2, L / 2)) p.box(u, 0, 0.14, 0.012, 0.12, 0.012, "hazard"); for (const h of [0.065, 0.115]) p.box(0, h, 0.14, L, 0.01, 0.01, "hazard", 1.1);
    p.letter(L * (0.25 - 0.5), 0.72, -deep + 0.016, 0.34, String(1 + Math.floor(v * 4)), "hazard", 0.8); for (const u of across(long, -L / 2, L / 2)) { p.pool(u, -0.1, "warm", 0.85, 3.2); p.halo(u, 0.9, -0.12, "warm", 0.09); p.box(u, 0.9, -0.14, 0.09, 0.05, 0.06, "dark"); p.lit(u, 0.9, -0.109, "w", 0.07, 0.03, "warm"); }
  },
  // Pipes that come down a wall, thick and thin, wheels on them.
  pipewall: (p, { long, deep, v }) => {
    const L = long - 0.12, tones = ["pipeA", "pipeB", "machine", "steel", "pipeA"];
    p.panel(0, 0.5, -0.5, L, 1, "shade"); p.box(0, 0, -0.26, L, 0.03, 0.44, "steel", 0.8); each(across(Math.round(L / 0.24), -L / 2, L / 2), (u, i) => { const h = twig(v, i), r = 0.035 + 0.05 * h, top = h > 0.55 ? 1.0 : 0.6; p.cyl(u, 0, -0.28 + 0.05 * (i % 2), r, top, tones[i % 5], 1); for (const y of [0.18, 0.46]) p.cyl(u, y + 0.1 * h, -0.28 + 0.05 * (i % 2), r + 0.014, 0.02, "steel", 1.5); if (i % 2) { p.box(u, 0.3, -0.2 + 0.05, 0.02, 0.02, 0.09, "steel", 1.6); p.disc(u, 0.31, -0.1, 0.06, "wheelC"); p.disc(u, 0.31, -0.097, 0.042, "dark"); p.box(u, 0.303, -0.096, 0.11, 0.013, 0.01, "wheelC"); } else { p.disc(u, 0.5, -0.17, 0.034, "pale"); p.disc(u, 0.5, -0.168, 0.028, "dark"); } });
    for (const [y, r, n] of [[0.62, 0.05, "pipeB"], [0.78, 0.035, "pipeA"]]) p.lie(0, y, -0.3, L, r, n, 1.1); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.05, "warm", 0.75, 2.6); p.halo(0, 0.88, -0.2, "warm", 0.1, 0.05); p.lit(0, 0.88, -0.2, "w", 0.1, 0.03, "warm");
  },
  // Steel doors with small steady lights, a lever to each.
  switchwall: (p, { long, deep, v }) => {
    const L = long - 0.12, n = long * 4, W = L / n;
    p.panel(0, 0.45, -0.3, L, 0.9, "shade"); p.box(0, 0, -0.16, L, 0.025, 0.24, "dark"); each(across(n, -L / 2, L / 2), (u, i) => { p.box(u, 0.025, -0.17, W - 0.012, 0.56, 0.2, "cabinet", 0.92 + 0.1 * (i % 2)); p.box(u, 0.05, -0.067, W - 0.04, 0.28, 0.005, "cabinet", 1.25); for (let k = 0; k < 4; k++) p.box(u, 0.07 + k * 0.02, -0.063, W - 0.09, 0.007, 0.004, "dark"); p.box(u, 0.37, -0.067, W - 0.04, 0.17, 0.005, "dark"); for (let r = 0; r < 3; r++) for (const c of [-1, 0, 1]) { const h = twig(v + r * 0.3, i * 3 + c); p.lit(u + c * W * 0.24, 0.41 + r * 0.045, -0.0635, "w", 0.02, 0.016, h > 0.35 ? "lampOk" : "pale", h > 0.15 ? 0.9 : 0.2); } p.box(u + W * 0.28, 0.2, -0.05, 0.014, 0.06, 0.03, "wheelC"); });
    p.box(0, 0.6, -0.17, L, 0.03, 0.22, "steel"); for (const y of [0.68, 0.74, 0.8]) p.lie(0, y, -0.2, L, 0.016, "pipeB", 1.2); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.1, "warm", 0.62, 1.9);
  },
  // Three boilers with round doors, a red-hot nothing: they are cold.
  boilers: (p, { long, deep, v }) => {
    const L = long - 0.14;
    p.panel(0, 0.5, -deep + 0.012, L, 1, "shade"); p.box(0, 0, -0.3, L, 0.04, 0.6, "steel", 0.7);
    each(across(long, -L / 2, L / 2), (u, i) => { p.cyl(u, 0.04, -0.36, 0.3, 0.6, "machineB", 0.95 + 0.1 * (i % 2)); for (const y of [0.12, 0.34, 0.56]) p.cyl(u, y, -0.36, 0.31, 0.02, "steel", 1.5); p.cyl(u, 0.64, -0.36, 0.23, 0.05, "machineB", 1.2); p.cyl(u, 0.69, -0.36, 0.07, 0.4, "pipeA"); p.disc(u, 0.22, -0.045, 0.1, "steel", 1.6); p.disc(u, 0.22, -0.04, 0.078, "machine", 0.8); p.box(u, 0.213, -0.036, 0.2, 0.014, 0.012, "steel", 1.8); p.disc(u - 0.1, 0.44, -0.07, 0.036, "pale"); p.disc(u - 0.1, 0.44, -0.067, 0.029, "dark"); p.lit(u + 0.1, 0.44, -0.062, "w", 0.05, 0.03, "lampOk", 0.8); p.pool(u, 0.12, "warm", 0.8, 2.8); });
    p.lie(0, 0.95, -0.36, L, 0.06, "pipeB", 1.1);
  },
  // Where the objective is, in the places of IN-2. Shop: the stockroom's cage and the desk with the day's takings.
  stockroom: (p, { long, deep, v }) => {
    const L = long - 0.1, D = Math.min(deep, 0.5), c = L / 2 - 0.42;
    p.panel(0, 0.42, -D, L, 0.84, "band"); p.box(-0.1, 0.07, -D + 0.13, 0.5, 0.012, 0.2, "wood", 1.6); for (const s of [-1, 1]) p.box(-0.1 + s * 0.2, 0, -D + 0.13, 0.08, 0.07, 0.18, "steel"); chair(p, -0.06, -D + 0.3, -1); p.box(-0.22, 0.082, -D + 0.12, 0.15, 0.05, 0.12, "steel", 1.4); p.lit(-0.22, 0.112, -D + 0.1815, "w", 0.1, 0.02, "screen"); p.box(0, 0.082, -D + 0.13, 0.07, 0.03, 0.08, "paper"); p.box(0.08, 0.082, -D + 0.11, 0.04, 0.06, 0.04, "offer");
    // A safe in the wall, roll cages with goods on both sides.
    p.box(-0.1, 0.26, -D + 0.02, 0.26, 0.26, 0.04, "steel", 1.7); p.disc(-0.08, 0.39, -D + 0.043, 0.05, "dark", 1.4); p.disc(-0.08, 0.39, -D + 0.046, 0.034, "rail"); p.box(-0.08, 0.383, -D + 0.05, 0.11, 0.012, 0.01, "rail", 1.2);
    for (const u of [-c - 0.12, c + 0.1, c - 0.24]) { p.box(u, 0.02, -D + 0.16, 0.26, 0.012, 0.22, "steel"); for (let k = 0; k < 6; k++) for (const s of [-1, 1]) p.box(u - 0.125 + k * 0.05, 0.02, -D + 0.16 + s * 0.108, 0.006, 0.4, 0.006, "steel", 1.8); each([0.032, 0.14, 0.25], (y, i) => { for (const a of [-0.06, 0.06]) p.box(u + a, y, -D + 0.16, 0.11, 0.09, 0.19, i % 2 ? "carton" : GOODS[Math.floor(twig(v, i + a * 9 + u) * 4 + 4) % 5], 0.9 + a * 2); }); }
    p.box(-0.1, 0.6, -D + 0.08, 0.3, 0.024, 0.06, "steel"); p.lit(-0.1, 0.6, -D + 0.112, "w", 0.28, 0.012, "warm"); p.pool(-0.1, -D + 0.24, "warm", 0.66, 3.2); p.halo(-0.1, 0.6, -D + 0.13, "warm", 0.07, 0.06);
  },
  // Laboratory: the fridge with the samples, its door ajar, light on the floor before it.
  samples: (p, { long, deep, v }) => {
    const L = long - 0.1, D = Math.min(deep, 0.5);
    p.panel(0, 0.42, -D, L, 0.84, "white", 0.8); p.box(0, 0, -D + 0.14, 0.72, 0.66, 0.26, "white", 1); p.lit(0, 0.36, -D + 0.2725, "w", 0.62, 0.52, "fridge", 0.75); for (let r = 0; r < 5; r++) { p.box(0, 0.1 + r * 0.1, -D + 0.278, 0.62, 0.008, 0.012, "steel", 1.8); for (let c = 0; c < 9; c++) if (twig(v, r * 9 + c) > 0.15) p.box(-0.27 + c * 0.068, 0.108 + r * 0.1, -D + 0.28, 0.03, 0.055, 0.014, r === 2 && c === 4 ? "goodsC" : FLASKS[(r + c) % 3], 1.1); }
    p.box(0.38, 0.02, -D + 0.42, 0.024, 0.62, 0.3, "white", 1.1); p.box(0.36, 0.25, -D + 0.5, 0.012, 0.16, 0.014, "steel", 1.8); p.box(0, 0.68, -D + 0.14, 0.72, 0.07, 0.26, "lineA"); p.letter(0, 0.715, -D + 0.275, 0.06, "7", "white");
    const s = L / 2 - 0.3; p.box(-s, 0.012, -D + 0.12, 0.42, 0.08, 0.2, "white", 0.9); p.box(-s, 0.092, -D + 0.12, 0.44, 0.01, 0.22, "benchTop"); p.box(-s - 0.08, 0.102, -D + 0.1, 0.11, 0.08, 0.02, "dark"); p.lit(-s - 0.08, 0.142, -D + 0.1115, "w", 0.095, 0.06, "liquid", 0.6); chair(p, -s, -D + 0.3, -1); for (const u of [s - 0.08, s + 0.12]) { p.cyl(u, 0, -D + 0.14, 0.085, 0.36, "vessel"); p.cyl(u, 0.36, -D + 0.14, 0.03, 0.05, "steel", 1.6); p.cyl(u, 0.2, -D + 0.14, 0.088, 0.03, "liquid"); }
    p.pool(0, -D + 0.5, "cool", 0.75, 3.6); p.halo(0, 0.36, -D + 0.32, "cool", 0.16, 0.16, 0.5);
  },
  // Metro: the master's desk under his board of lamps, keys, the clock without figures.
  master: (p, { long, deep, v }) => {
    const L = long - 0.1, D = Math.min(deep, 0.46);
    p.panel(0, 0.42, -D, L, 0.84, "wood", 0.9); p.box(0, 0.24, -D + 0.02, L * 0.5, 0.3, 0.03, "dark"); for (let r = 0; r < 3; r++) { p.lit(0, 0.3 + r * 0.085, -D + 0.0365, "w", L * 0.46, 0.008, ["lineA", "lineB", "posterC"][r]); each(across(9, -L * 0.22, L * 0.22), (u, i) => p.lit(u, 0.3 + r * 0.085, -D + 0.038, "w", 0.022, 0.022, twig(v, i + r * 9) > 0.3 ? "pale" : "screen", 0.9)); }
    p.box(0, 0.07, -D + 0.14, L * 0.5, 0.014, 0.22, "wood", 1.8); for (const s of [-1, 1]) p.box(s * L * 0.2, 0, -D + 0.14, 0.12, 0.07, 0.2, "wood", 1.3); chair(p, 0.02, -D + 0.32, -1, "leather"); p.box(-0.18, 0.084, -D + 0.12, 0.2, 0.025, 0.1, "steel", 1.4); for (let k = 0; k < 5; k++) p.box(-0.25 + k * 0.035, 0.109, -D + 0.13, 0.008, 0.03, 0.008, "lineA"); p.box(0.14, 0.084, -D + 0.14, 0.1, 0.008, 0.07, "paper"); p.cyl(0.26, 0.084, -D + 0.12, 0.016, 0.03, "paper");
    const s = L / 2 - 0.24; p.disc(-s, 0.5, -D + 0.012, 0.11, "pale"); p.disc(-s, 0.5, -D + 0.015, 0.095, "dark"); p.box(-s, 0.5, -D + 0.018, 0.01, 0.075, 0.004, "pale"); p.box(-s + 0.025, 0.495, -D + 0.018, 0.055, 0.01, 0.004, "pale"); p.box(-s, 0, -D + 0.12, 0.34, 0.24, 0.18, "lineA", 0.8); for (const a of [-0.085, 0.085]) p.box(-s + a, 0.015, -D + 0.212, 0.15, 0.21, 0.004, "lineA", 1.05); for (const a of [-0.12, 0, 0.12]) { p.box(s + a, 0, -D + 0.1, 0.11, 0.34, 0.15, "steel", 1.1); p.box(s + a, 0.015, -D + 0.177, 0.095, 0.3, 0.004, "steel", 1.5); }
    p.box(0, 0.6, -D + 0.09, 0.4, 0.03, 0.08, "lampShade"); p.lit(0, 0.6, -D + 0.132, "w", 0.38, 0.012, "warm"); p.pool(0, -D + 0.26, "warm", 0.68, 3.4); p.halo(0, 0.6, -D + 0.15, "warm", 0.07, 0.1);
  },
  // Power station: the board on which the whole net is drawn, and the desk with the levers.
  mimic: (p, { long, deep, v }) => {
    const L = long - 0.1, D = Math.min(deep, 0.5), B = L * 0.92;
    p.panel(0, 0.45, -D, L, 0.9, "shade"); p.box(0, 0.2, -D + 0.03, B, 0.54, 0.05, "cabinet", 0.8); p.lit(0, 0.47, -D + 0.0565, "w", B - 0.05, 0.48, "board", 0.8);
    for (const [r, y] of [0.3, 0.42, 0.54, 0.65].entries()) { p.lit(0, y, -D + 0.058, "w", B * 0.86, 0.01, r % 2 ? "lampOk" : "pale", 0.7); each(across(7, -B * 0.4, B * 0.4), (u, i) => { const h = twig(v + r * 0.2, i); if (h > 0.45) p.lit(u, y + 0.05, -D + 0.0585, "w", 0.01, 0.1, r % 2 ? "lampOk" : "pale", 0.7); if (h > 0.3) p.lit(u, y, -D + 0.06, "w", 0.036, 0.036, h > 0.6 ? "lampOk" : "screen", 0.9); }); }
    p.box(0, 0, -D + 0.24, B * 0.7, 0.07, 0.16, "cabinet"); p.box(0, 0.07, -D + 0.24, B * 0.72, 0.014, 0.18, "steel", 1.4); each(across(9, -B * 0.32, B * 0.32), (u, i) => { p.box(u, 0.084, -D + 0.26, 0.012, 0.05, 0.012, "steel", 1.8); p.box(u, 0.13, -D + 0.26, 0.02, 0.018, 0.02, "wheelC"); p.lit(u, 0.05, -D + 0.3215, "w", 0.03, 0.016, i % 3 ? "lampOk" : "pale", 0.8); }); for (const u of [-0.2, 0.2]) chair(p, u, -D + 0.44, -1);
    p.box(0, 0.82, -D + 0.1, 0.5, 0.03, 0.07, "dark"); p.lit(0, 0.82, -D + 0.137, "w", 0.46, 0.014, "warm"); p.pool(0, -D + 0.4, "warm", 0.8, 3.2); for (const s of [-1, 1]) p.pool(s * L * 0.3, -D + 0.3, "warm", 0.6, 2.2); p.halo(0, 0.82, -D + 0.16, "warm", 0.08, 0.12);
  },
};

// ── What lies on the largest pieces of open floor ──────────────────────────
// `f.flat`: paint; `f.plate`: a tile with light in it; `f.pool`: light on the floor. All of it flat.
const frame = (flat, cx, cz, sx, sz, t, name, k = 1, y = 0.005) => { for (const s of [-1, 1]) { flat(cx, cz + s * (sz - t) / 2, sx, t, name, k, y); flat(cx + s * (sx - t) / 2, cz, t, sz, name, k, y); } };
const middle = ({ x0, y0, x1, y1 }, inset) => [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0 - 2 * inset, y1 - y0 - 2 * inset];
export const LIES = {
  dance(o, { flat, plate, pool, hash }) {
    const [cx, cz, sx, sz] = middle(o, 0.5), step = 0.25, x0 = cx - sx / 2, y0 = cz - sz / 2;
    flat(cx, cz, sx, sz, "dark"); frame(flat, cx, cz, sx + 0.05, sz + 0.05, 0.05, "trim", 1, 0.006);
    for (let j = 0; j < sz / step; j++) for (let i = 0; i < sx / step; i++) {
      // Rings of colour from the middle, a tile dark here and there; the light wanders slowly through them.
      const far = Math.max(Math.abs(i + 0.5 - sx / step / 2), Math.abs(j + 0.5 - sz / step / 2)), ring = Math.floor(far), h = hash(i, j);
      plate(x0 + (i + 0.5) * step, y0 + (j + 0.5) * step, step - 0.022, step - 0.022, ring % 4 < 2 ? "danceA" : "danceB", h < 0.1 ? 0.12 : 0.15 + 0.11 * h, { mode: "run", phase: (ring * 0.09 + h * 0.1) % 1 });
    }
    for (let x = x0 + 1; x < x0 + sx; x += 2) for (let z = y0 + 1; z < y0 + sz; z += 2) pool(x, z, (x + z) % 4 < 2 ? "accentA" : "accentB", 1.3, 0.9);
  },
  carpet(o, { flat }) {
    const [cx, cz, sx, sz] = middle(o, 0.25);
    flat(cx, cz, sx, sz, "rug"); for (const [i, t] of [[0.08, 0.03], [0.15, 0.012]]) frame(flat, cx, cz, sx - 2 * i, sz - 2 * i, t, "rugEdge");
    // Woven in: a row of lozenges down the middle, a pair of stripes to each side.
    const alongX = sx > sz, long = Math.max(sx, sz), wide = Math.min(sx, sz), n = Math.floor(long / 0.5);
    for (let i = 0; i < n; i++) { const a = ((i - (n - 1) / 2) * (long - 0.6)) / n; for (const [r, name, k] of [[0.3, "rugEdge", 0.75], [0.2, "rug", 1.25], [0.08, "rugEdge", 1]]) flat(alongX ? cx + a : cx, alongX ? cz : cz + a, r, r, name, k, 0.004 + (0.3 - r) * 0.01); for (const s of [-1, 1]) flat(alongX ? cx + a : cx + s * wide * 0.3, alongX ? cz + s * wide * 0.3 : cz + a, alongX ? 0.3 : 0.05, alongX ? 0.05 : 0.3, "rugEdge", 0.8, 0.004); }
  },
  bays({ x0, y0, x1, y1 }, { flat, letter, hash }) {
    for (let x = x0; x <= x1; x++) flat(x, (y0 + y1) / 2, 0.04, y1 - y0 - 0.4, "beam"); for (const z of [y0 + 0.2, y1 - 0.2]) flat((x0 + x1) / 2, z, x1 - x0, 0.04, "beam");
    for (let x = x0; x < x1; x++) if ((x - x0) % 3 === 0) for (let i = 0; i < 9; i++) flat(x + 0.5, y0 + 0.36 + (i * (y1 - y0 - 0.7)) / 8, 0.7, 0.035, "beam", 0.8); else letter(x + 0.5, y1 - 0.75, 0.62, String(1 + Math.floor(hash(x, y0) * 9)), "beam");
  },
  // Office: a field of carpet of another colour with a light border, a big glyph woven in.
  zone(o, { flat, glyph, hash }) {
    const [cx, cz, sx, sz] = middle(o, 0.2), warm = hash(o.x0, o.y0) < 0.5 ? "zoneA" : "zoneB";
    flat(cx, cz, sx, sz, warm, 1, 0.002, "carpet"); frame(flat, cx, cz, sx - 0.16, sz - 0.16, 0.05, "rugEdge", 0.9);
    const n = Math.floor((sx - 0.6) / 1), m = Math.floor((sz - 0.6) / 1); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if ((i + j) % 2) { const x = cx + i - (n - 1) / 2, z = cz + j - (m - 1) / 2; flat(x, z, 0.5, 0.5, warm, 1.22, 0.004, "carpet"); flat(x, z, 0.26, 0.26, warm === "zoneA" ? "zoneB" : "zoneA", 1.05, 0.0055, "carpet"); }
  },
  // Shop: arrows along the aisle, a band on each side.
  aisle(o, { flat, hash }) {
    const [cx, cz, sx, sz] = middle(o, 0.3), alongX = sx > sz, long = Math.max(sx, sz), wide = Math.min(sx, sz), put = (a, b, la, lb, name, k = 1, y = 0.003) => (alongX ? flat(cx + a, cz + b, la, lb, name, k, y) : flat(cx + b, cz + a, lb, la, name, k, y));
    for (const s of [-1, 1]) { put(0, (s * wide) / 2, long, 0.09, "matA"); put(0, s * (wide / 2 - 0.08), long, 0.03, "matB"); }
    for (let i = 0; i < Math.floor(long); i++) { const a = i - (Math.floor(long) - 1) / 2, d = hash(i, o.y0) < 0.5 ? 1 : -1; if (i % 2) for (let k = 0; k < 5; k++) for (const s of [-1, 1]) put(a + d * (0.12 - k * 0.05), s * k * 0.045, 0.09, 0.05, "matA", 1.1); else { put(a, 0, 0.44, 0.44, "offerFloor"); put(a, 0, 0.34, 0.34, "matB", 1, 0.0045); put(a, 0, 0.2, 0.2, "offerFloor", 1.1, 0.006); } }
  },
  // Laboratory: a white field one enters over a mat, striped at its rim.
  sterile(o, { flat }) {
    const [cx, cz, sx, sz] = middle(o, 0.25);
    flat(cx, cz, sx, sz, "sterile"); frame(flat, cx, cz, sx, sz, 0.05, "lineA"); const n = Math.round(sx / 0.22); for (let i = 0; i < n; i++) for (const s of [-1, 1]) if (i % 2) flat(cx - sx / 2 + ((i + 0.5) * sx) / n, cz + s * (sz / 2 - 0.12), 0.1, 0.09, "lineA", 0.9, 0.004);
    flat(cx, cz, 0.62, 0.62, "lineA", 0.85, 0.004); flat(cx, cz, 0.5, 0.5, "sterile", 1, 0.0055); flat(cx, cz, 0.3, 0.09, "lineA", 1, 0.007); flat(cx, cz, 0.09, 0.3, "lineA", 1, 0.007);
  },
  // Metro: the middle of a platform, a pale band with studs, a dark one with the line's colour.
  platform(o, { flat }) {
    const [cx, cz, sx, sz] = middle(o, 0.2), alongX = sx > sz, long = Math.max(sx, sz), wide = Math.min(sx, sz), put = (a, b, la, lb, name, k = 1, y = 0.003) => (alongX ? flat(cx + a, cz + b, la, lb, name, k, y) : flat(cx + b, cz + a, lb, la, name, k, y));
    for (const s of [-1, 1]) { put(0, s * (wide / 2 - 0.06), long, 0.12, "edge"); put(0, s * (wide / 2 - 0.17), long, 0.05, "lineB"); for (let i = 0; i < long / 0.16; i++) put(-long / 2 + 0.08 + i * 0.16, s * (wide / 2 - 0.06), 0.06, 0.05, "dark", 1.8, 0.0045); }
    for (let i = 0; i < Math.floor(long / 1.5); i++) { const a = (i + 0.5 - Math.floor(long / 1.5) / 2) * 1.5; put(a, 0, 0.6, 0.3, "lineB", 0.9); put(a, 0, 0.5, 0.2, "edge", 0.9, 0.0045); put(a, 0, 0.36, 0.05, "lineB", 1, 0.006); }
  },
  // Power station: boards of steel over the ducts, hazard paint at both edges.
  duckboard(o, { flat }) {
    const [cx, cz, sx, sz] = middle(o, 0.3), alongX = sx > sz, long = Math.max(sx, sz), wide = Math.min(sx, sz), put = (a, b, la, lb, name, k = 1, y = 0.003) => (alongX ? flat(cx + a, cz + b, la, lb, name, k, y) : flat(cx + b, cz + a, lb, la, name, k, y));
    put(0, 0, long, wide, "board1"); for (const s of [-1, 1]) for (let i = 0; i < long / 0.2; i++) put(-long / 2 + 0.1 + i * 0.2, s * (wide / 2 - 0.05), 0.2, 0.1, i % 2 ? "dark" : "hazard", 1.1, 0.0045);
    for (let i = 0; i < Math.floor(long / 0.5); i++) { const a = -long / 2 + 0.25 + i * 0.5; put(a - 0.25, 0, 0.02, wide - 0.2, "dark", 1, 0.0045); if (i % 3 === 1) for (let k = 0; k < 7; k++) put(a, (k - 3) * ((wide - 0.4) / 7), 0.36, 0.035, "dark", 1, 0.0045); }
  },
};

// ── The frame at a door ────────────────────────────────────────────────────
// `s`, on which side of the way through. 0.24 of the cell at most, so the way stays free.
export const DOORS = {
  padded(p, s) { p.box(s * 0.38, 0, 0, 0.24, 0.46, 0.14, "wood", 0.9); p.box(s * 0.38, 0.46, 0, 0.26, 0.03, 0.17, "trim"); p.box(s * 0.272, 0.0, 0.18, 0.02, 0.24, 0.24, "cloth"); for (const y of [0.05, 0.11, 0.17]) p.box(s * 0.26, y, 0.18, 0.004, 0.012, 0.2, "trim"); p.lit(s * 0.38, 0.36, 0.072, "w", 0.16, 0.014, "accentA"); p.lit(s * 0.38, 0.36, -0.072, "-w", 0.16, 0.014, "accentA"); p.pool(s * 0.2, 0.3, "accentA", 0.5, 1.4); p.pool(s * 0.2, -0.3, "accentA", 0.5, 1.4); },
  swing(p, s) { p.box(s * 0.38, 0, 0, 0.24, 0.46, 0.14, "wood"); p.box(s * 0.38, 0.46, 0, 0.26, 0.03, 0.17, "trim"); p.box(s * 0.272, 0.02, 0.17, 0.014, 0.21, 0.2, "wood", 1.5); p.box(s * 0.262, 0.15, 0.17, 0.004, 0.05, 0.05, "paper"); p.box(s * 0.262, 0.03, 0.17, 0.004, 0.04, 0.17, "trim"); p.pool(s * 0.2, 0.25, "warm", 0.5, 1.6); },
  glass(p, s) { p.box(s * 0.47, 0, 0, 0.06, 0.5, 0.1, "trim"); p.box(s * 0.27, 0, 0, 0.02, 0.5, 0.03, "trim"); for (const y of [0, 0.25, 0.486]) p.box(s * 0.36, y, 0, 0.2, 0.014, 0.03, "trim"); p.box(s * 0.36, 0.13, 0, 0.18, 0.03, 0.006, "frost"); p.box(s * 0.272, 0, 0.16, 0.012, 0.24, 0.012, "trim"); p.pool(s * 0.2, 0, "cool", 0.55, 1.6); },
  strips(p, s) { p.box(s * 0.44, 0, 0, 0.12, 0.62, 0.2, "steel"); for (const y of [0.04, 0.18, 0.32]) p.box(s * 0.44, y, 0, 0.126, 0.06, 0.206, "hazard"); p.box(s * 0.34, 0.0, 0, 0.012, 0.6, 0.012, "steel", 1.5); p.cyl(s * 0.3, 0, 0.24, 0.022, 0.1, "hazard"); p.pool(s * 0.2, 0, "work", 0.55, 1.6); },
  // Metro: a gate that stands open, its box with a pale lamp.
  gate(p, s) { p.box(s * 0.42, 0, 0, 0.16, 0.52, 0.16, "tile", 0.8); p.box(s * 0.42, 0.52, 0, 0.18, 0.1, 0.18, "lineB"); p.box(s * 0.3, 0, 0, 0.07, 0.14, 0.34, "steel", 1.3); p.box(s * 0.3, 0.14, 0, 0.08, 0.014, 0.36, "lineA"); for (const [w, way] of [[0.171, "w"], [-0.171, "-w"]]) p.lit(s * 0.3, 0.1, w, way, 0.04, 0.03, "pale", 0.8); p.pool(s * 0.2, 0, "cool", 0.6, 1.6); },
};
