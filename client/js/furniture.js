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
// With guests in the house (IN-8) the chairs are down, round a candle.
export const tableUp = (p, u, w, v) => {
  p.box(u, 0, w, 0.09, 0.008, 0.09, "dark"); p.box(u, 0.008, w, 0.02, 0.072, 0.02, "steel"); p.box(u, 0.08, w, 0.2, 0.012, 0.2, "linen");
  if (p.open) { for (const b of [-1, 1]) { const at = b * 0.116; p.box(u, 0.034, w + at, 0.056, 0.012, 0.056, "chair", 1.35); p.box(u, 0.046, w + at + b * 0.026, 0.056, 0.052, 0.01, "chair", 0.9); for (const a of [-0.022, 0.022]) p.box(u + a, 0, w + at, 0.009, 0.034, 0.045, "chairLeg"); } p.cyl(u, 0.092, w, 0.01, 0.022, "paper", 1.3); for (const way of ["w", "-w"]) p.lit(u, 0.122, w + (way === "w" ? 0.004 : -0.004), way, 0.014, 0.018, "warm"); p.cyl(u - 0.055, 0.092, w + 0.03, 0.02, 0.006, "paper", 1.1); return; }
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

const DRESS = ["dressA", "dressB", "dressC", "dressD", "dressE", "dressF"], BOOKS = ["bookA", "bookB", "bookC", "file"], CORDS = ["cordA", "cordB", "cordC"];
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
  // Its kitchen: a range of steel with its plates and pans, a table to work at, and what is in the store.
  range: (p, { size, v }) => {
    const long = size === "one" ? 0.27 : 0.57;
    for (const z of size === "four" ? [-0.15, 0.15] : [0]) {
      p.box(0, 0.014, z, long, 0.082, 0.22, "steel", 1.2); p.box(0, 0, z, long - 0.04, 0.014, 0.18, "dark"); p.box(0, 0.096, z, long + 0.012, 0.007, 0.24, "steel", 1.9);
      for (const s of [-1, 1]) { p.box(0, 0.085, z + s * 0.122, long, 0.006, 0.008, "steel", 2.1); each(across(size === "one" ? 1 : 3, -long / 2, long / 2), (u) => { p.box(u, 0.026, z + s * 0.1115, 0.14, 0.05, 0.003, "dark"); p.box(u, 0.069, z + s * 0.114, 0.11, 0.005, 0.005, "steel", 2.0); }); }
      each(across(size === "one" ? 2 : 4, -long / 2, long / 2), (u, i) => { for (const s of [-1, 1]) { const h = twig(v + 0.3, i * 2 + s + 1); p.box(u, 0.103, z + s * 0.055, 0.1, 0.003, 0.085, "dark"); if (h > 0.45) { p.cyl(u, 0.106, z + s * 0.055, 0.034, 0.03 + 0.03 * h, h > 0.75 ? "copper" : "steel", h > 0.75 ? 1 : 1.7); p.cyl(u, 0.136 + 0.03 * h, z + s * 0.055, 0.03, 0.003, "dark"); p.box(u + 0.05, 0.128 + 0.02 * h, z + s * 0.055, 0.05, 0.007, 0.009, "steel", 1.4); } } });
      p.box(0, 0.103, z, long - 0.02, 0.05, 0.008, "steel", 1.3);
    }
    p.pool(0, 0.12, "cool", 0.45, 1.3);
  },
  prep: (p, { size, v }) => {
    const long = size === "one" ? 0.27 : 0.57;
    for (const z of size === "four" ? [-0.15, 0.15] : [0]) {
      for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(a * (long / 2 - 0.015), 0, z + b * 0.09, 0.012, 0.082, 0.012, "steel", 1.4); p.box(0, 0.022, z, long - 0.02, 0.007, 0.19, "steel"); p.box(0, 0.082, z, long, 0.009, 0.22, "steel", 1.95);
      each(across(size === "one" ? 1 : 3, -long / 2, long / 2), (u, i) => { const h = twig(v, i); if (h < 0.4) { p.box(u, 0.091, z, 0.12, 0.008, 0.08, "wood", 1.9); p.box(u + 0.01, 0.099, z + 0.01, 0.06, 0.003, 0.012, "steel", 2.2); } else if (h < 0.75) for (let k = 0; k < 3; k++) p.cyl(u, 0.091 + k * 0.008, z - 0.03, 0.04, 0.006, "paper", 1.1 - 0.12 * (k % 2)); else { p.cyl(u, 0.091, z, 0.045, 0.03, "steel", 1.6); p.cyl(u, 0.119, z, 0.037, 0.003, "leaf", 1.2); } p.box(u, 0.029, z, 0.1, 0.035, 0.12, i % 2 ? "carton" : "tile", 0.9); });
    }
  },
  provisions: (p, { size, v }) => each(size === "one" ? [[0, 0]] : size === "four" ? [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]] : [[-0.15, 0], [0.15, 0]], ([u, w], i) => {
    const h = twig(v, i); p.box(u, 0, w, 0.26, 0.014, 0.23, "wood", 1.2);
    if (h < 0.35) each([[-0.06, -0.05], [0.06, -0.05], [0, 0.05]], ([a, b], k) => { p.cyl(u + a, 0.014, w + b, 0.052, 0.085 + 0.02 * k, "linen", 0.95 - 0.1 * k); p.cyl(u + a, 0.099 + 0.02 * k, w + b, 0.024, 0.02, "linen", 1.15); });
    else if (h < 0.7) for (let k = 0; k < 2 + (h > 0.5 ? 1 : 0); k++) { const y = 0.014 + k * 0.066; p.box(u, y, w, 0.24, 0.058, 0.2, "crate", 1.1 - 0.1 * k); p.box(u, y + 0.058, w, 0.22, 0.004, 0.18, FRUIT[(i + k) % FRUIT.length], 1.05); }
    else { for (const [a, k] of [[-0.062, 0], [0.062, 1]]) { p.box(u + a, 0.014, w, 0.115, 0.13 + 0.05 * k, 0.2, "carton", 1 - 0.15 * k); p.box(u + a, 0.144 + 0.05 * k, w, 0.115, 0.003, 0.03, "paper"); } }
  }),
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
  // Bank
  // Desks one stands at, sloped to both sides, a lamp and a pen on each.
  writing: (p, { size, v }) => each(size === "one" ? [0] : [-0.15, 0.15], (u, i) => {
    p.box(u, 0, 0, 0.12, 0.012, 0.14, "marbleDark"); p.box(u, 0.012, 0, 0.07, 0.085, 0.09, "wood", 1.1); for (const s of [-1, 1]) { p.box(u, 0.097, s * 0.075, 0.26, 0.008, 0.09, "wood", 1.6); p.box(u, 0.105, s * 0.032, 0.26, 0.01, 0.03, "wood", 1.8); p.box(u + (twig(v, i + s) - 0.5) * 0.12, 0.106, s * 0.08, 0.06, 0.003, 0.05, "paper"); p.box(u + 0.1, 0.106, s * 0.07, 0.008, 0.024, 0.008, "brass", 1.2); }
    p.cyl(u, 0.105, 0, 0.022, 0.006, "brass"); p.box(u, 0.111, 0, 0.007, 0.075, 0.007, "brass"); p.box(u, 0.182, 0, 0.13, 0.022, 0.045, "lampGreen"); for (const [way, s] of [["w", 1], ["-w", -1]]) p.lit(u, 0.18, s * 0.0235, way, 0.12, 0.007, "warm"); p.pool(u, 0.05, "warm", 0.4, 2.4); p.halo(u, 0.18, 0, "warm", 0.05);
  }),
  // Posts of brass with a thick rope from one to the next.
  posts: (p, { size }) => {
    const spots = size === "one" ? [[-0.11, -0.1], [0.11, -0.1], [0.11, 0.11]] : [[-0.26, 0.07], [-0.09, -0.06], [0.09, 0.07], [0.26, -0.06]];
    each(spots, ([u, w], i) => {
      p.cyl(u, 0, w, 0.034, 0.008, "brass", 0.8); p.cyl(u, 0.008, w, 0.009, 0.1, "brass", 1.1); p.cyl(u, 0.108, w, 0.016, 0.018, "brass", 1.35);
      const to = spots[i + 1]; if (!to) return;
      for (let k = 0; k < 7; k++) { const t = (k + 0.5) / 7; p.box(u + (to[0] - u) * t, 0.05 + 0.16 * (t - 0.5) ** 2, w + (to[1] - w) * t, 0.034, 0.02, 0.028, "rope", 1 + 0.12 * (k % 2)); }
    });
  },
  // A counter of its own: marble, a grille of brass over it, a window to each side.
  teller: (p, { size }) => {
    const long = size === "one" ? 0.27 : 0.56, n = size === "one" ? 1 : 2;
    p.box(0, 0, 0, long, 0.02, 0.2, "marbleDark"); p.box(0, 0.02, 0, long - 0.02, 0.075, 0.17, "marble", 0.9); p.box(0, 0.095, 0, long, 0.012, 0.21, "marble", 1.15); for (const u of across(n * 2, -long / 2, long / 2)) for (const s of [-1, 1]) p.box(u, 0.03, s * 0.086, 0.1, 0.052, 0.003, "marbleDark", 1.1);
    for (let i = 0; i <= n * 2; i++) p.box(-long / 2 + 0.012 + (i * (long - 0.024)) / (n * 2), 0.107, 0, 0.014, 0.165, 0.02, "brass"); for (const y of [0.18, 0.272]) p.box(0, y, 0, long, 0.012, 0.022, "brass", 1.2); for (const u of across(n * 9, -long / 2 + 0.015, long / 2 - 0.015)) p.box(u, 0.192, 0, 0.005, 0.08, 0.005, "brass", 1.3);
    each(across(n, -long / 2, long / 2), (u) => { p.box(u - 0.05, 0.107, 0.07, 0.05, 0.004, 0.03, "paper"); p.box(u + 0.06, 0.107, -0.06, 0.06, 0.02, 0.04, "leather"); p.pool(u, 0.1, "warm", 0.4, 1.8); });
  },
  urn: (p, { v }) => { p.box(0, 0, 0, 0.17, 0.016, 0.17, "marbleDark"); p.box(0, 0.016, 0, 0.13, 0.07, 0.13, "marble", 0.95); p.box(0, 0.086, 0, 0.16, 0.012, 0.16, "marble", 1.15); p.cyl(0, 0.098, 0, 0.035, 0.02, "brass"); p.cyl(0, 0.118, 0, 0.075, 0.04, "marble", 1.05); p.cyl(0, 0.158, 0, 0.088, 0.01, "brass", 1.1); plant(p, 0, 0.165, 0, 0.1, v); },
  marblebench: (p, { size }) => { const long = size === "one" ? 0.26 : 0.54; for (const s of [-1, 1]) p.box(s * (long / 2 - 0.05), 0, 0, 0.05, 0.04, 0.12, "marbleDark"); p.box(0, 0.04, 0, long, 0.012, 0.15, "marble", 1.1); each(across(size === "one" ? 1 : 2, -long / 2, long / 2), (u) => { p.box(u, 0.052, 0, 0.24, 0.02, 0.13, "leather", 1.5); p.box(u, 0.072, 0, 0.2, 0.002, 0.1, "leather", 1.8); }); },
  // Archive
  // Shelves on rails, shut against each other, a wheel to turn on the end of each.
  compact: (p, { size, v }) => {
    const n = size === "one" ? 2 : 4, gap = 1 + Math.floor(v * 2);
    for (const w of [-0.1, 0.1]) p.box(0, 0, w, n * 0.14, 0.008, 0.012, "steel", 1.5);
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * 0.13 + (size === "one" ? 0 : i <= gap ? -0.02 : 0.02);
      p.box(u, 0.012, 0, 0.115, 0.255, 0.24, "cabinet", 1 - 0.08 * (i % 2)); p.box(u, 0.267, 0, 0.12, 0.01, 0.25, "cabinet", 1.3);
      for (const s of [-1, 1]) { p.disc(u, 0.13, s * 0.126, 0.045, "steel", 1.7); p.box(u, 0.126, s * 0.13, 0.086, 0.009, 0.005, "steel", 1.8); p.box(u, 0.087, s * 0.13, 0.009, 0.086, 0.005, "steel", 1.8); p.box(u, 0.21, s * 0.122, 0.06, 0.036, 0.004, "paper"); }
      if (twig(v, i) > 0.4) p.box(u, 0.277, (twig(v, i + 4) - 0.5) * 0.1, 0.08, 0.016, 0.1, i % 2 ? "file" : "paper", 0.9);
    }
  },
  // Tables to read at: open books, green lamps.
  reading: (p, { size, v }) => {
    const long = size === "one" ? 0.27 : 0.57;
    p.box(0, 0.07, 0, long, 0.01, 0.17, "top"); p.box(0, 0.08, 0, long, 0.012, 0.01, "wood", 1.5); for (const s of [-1, 1]) p.box(s * (long / 2 - 0.03), 0, 0, 0.02, 0.07, 0.14, "wood");
    each(across(size === "one" ? 1 : 2, -long / 2, long / 2), (u, i) => {
      p.cyl(u, 0.08, 0, 0.02, 0.006, "brass"); p.box(u, 0.086, 0, 0.007, 0.05, 0.007, "brass"); p.box(u, 0.134, 0, 0.12, 0.02, 0.05, "lampGreen"); for (const [way, s] of [["w", 1], ["-w", -1]]) p.lit(u, 0.132, s * 0.026, way, 0.11, 0.006, "warm"); p.pool(u, 0, "warm", 0.42, 2.8); p.halo(u, 0.13, 0, "warm", 0.05);
      for (const s of [-1, 1]) { const h = twig(v, i * 2 + s); chair(p, u + 0.03 * s, s * 0.115, -s, "leather"); if (h > 0.25) for (const t of [-1, 1]) p.box(u + 0.09 * (h > 0.6 ? 1 : -1) + t * 0.02, 0.08, s * 0.05, 0.038, 0.006, 0.05, "paper", t > 0 ? 1.05 : 0.9); else for (let k = 0; k < 3; k++) p.box(u - 0.08, 0.08 + k * 0.012, s * 0.05, 0.05, 0.011, 0.04, BOOKS[k]); }
    });
  },
  // A chest of small drawers, one of them out.
  cards: (p, { size }) => {
    const long = size === "one" ? 0.26 : 0.54, n = size === "one" ? 3 : 6;
    p.box(0, 0, 0, long, 0.03, 0.18, "wood", 0.8); p.box(0, 0.03, 0, long, 0.13, 0.2, "wood", 1.1); p.box(0, 0.16, 0, long + 0.014, 0.01, 0.22, "top");
    for (const s of [-1, 1]) for (let r = 0; r < 3; r++) each(across(n, -long / 2 + 0.006, long / 2 - 0.006), (u) => { p.box(u, 0.036 + r * 0.041, s * 0.102, 0.076, 0.034, 0.005, "wood", 1.75); if ((r + Math.round(u * 40)) % 2) p.box(u, 0.05 + r * 0.041, s * 0.106, 0.04, 0.016, 0.003, "paper", 0.95); });
    p.box(0.08, 0.17, 0, 0.06, 0.03, 0.17, "wood", 1.8); p.box(0.08, 0.2, 0, 0.045, 0.006, 0.15, "paper"); p.box(-0.07, 0.17, 0, 0.07, 0.024, 0.09, "bookB");
  },
  bookcart: (p, { v }) => { for (const s of [-1, 1]) { p.box(s * 0.12, 0.02, 0, 0.012, 0.19, 0.13, "wood", 1.5); for (const w of [-0.05, 0.05]) p.wheel(s * 0.1, 0.012, w, 0.012, 0.012, "dark"); } for (const [r, y] of [0.03, 0.115].entries()) { p.box(0, y, 0, 0.24, 0.01, 0.13, "wood", 1.3); each(across(9, -0.11, 0.11), (u, i) => { const h = twig(v, i + r * 5); if (h > 0.15) p.box(u, y + 0.01, 0, 0.02, 0.045 + 0.025 * h, 0.09, BOOKS[Math.floor(h * 17) % 4], 0.9 + 0.3 * h); }); } p.box(0, 0.19, 0, 0.25, 0.01, 0.14, "wood", 1.6); },
  // A case with a map under glass, a globe beside it.
  globe: (p, { size, v }) => {
    if (size === "one") { ISLANDS.bookcart(p, { v }); return; }
    p.box(-0.06, 0, 0, 0.4, 0.09, 0.22, "wood"); p.box(-0.06, 0.09, 0, 0.42, 0.012, 0.24, "wood", 1.6); p.box(-0.06, 0.102, 0, 0.38, 0.003, 0.2, "paper", 0.9); for (let k = 0; k < 9; k++) p.box(-0.22 + k * 0.04, 0.105, (twig(v, k) - 0.5) * 0.12, 0.05, 0.002, 0.03 + 0.05 * twig(v, k + 3), k % 3 ? "file" : "bookB", 1.2);
    p.cyl(0.21, 0, 0, 0.045, 0.012, "wood"); p.box(0.21, 0.012, 0, 0.012, 0.06, 0.012, "brass"); for (const [y, r] of [[0.072, 0.035], [0.087, 0.057], [0.105, 0.068], [0.13, 0.068], [0.152, 0.057], [0.168, 0.035]]) p.cyl(0.21, y, 0, r, r > 0.06 ? 0.025 : 0.018, "globe", 0.8 + y * 2.4); p.cyl(0.21, 0.125, 0, 0.078, 0.008, "brass");
  },
  // Department store
  // Clothes on rails, one colour beside the next.
  clothes: (p, { size, v }) => {
    const c0 = Math.floor(v * 6);
    if (size === "one") { p.cyl(0, 0, 0, 0.06, 0.008, "steel", 1.6); p.cyl(0, 0.008, 0, 0.008, 0.22, "steel", 1.7); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; p.box(Math.cos(a) * 0.075, 0.065 + 0.02 * twig(v, i), Math.sin(a) * 0.075, 0.09, 0.13 - 0.02 * twig(v, i), 0.026, DRESS[(Math.floor(i / 3) + c0) % DRESS.length], 0.85 + 0.35 * twig(v, i * 3), -a); } p.cyl(0, 0.2, 0, 0.12, 0.008, "steel", 1.8); return; }
    for (const z of size === "four" ? [-0.15, 0.15] : [0]) {
      for (const s of [-1, 1]) { p.box(s * 0.27, 0, z, 0.012, 0.225, 0.012, "steel", 1.7); p.box(s * 0.27, 0, z, 0.014, 0.012, 0.2, "steel", 1.5); } p.box(0, 0.22, z, 0.55, 0.01, 0.012, "steel", 1.8);
      each(across(17, -0.255, 0.255), (u, i) => { const h = twig(v + z + 1, i), c = DRESS[(Math.floor(i / 4) + c0) % DRESS.length]; p.box(u, 0.07 + 0.035 * h, z, 0.024, 0.135 - 0.035 * h, 0.17, c, 0.8 + 0.4 * h); p.box(u, 0.205, z, 0.02, 0.014, 0.07, c, 1.1); });
      p.pool(0, z, "white", 0.45, 1.6);
    }
  },
  // Tables in two steps with folded things on them.
  folded: (p, { size, v }) => {
    const wide = size === "one" ? 1 : 2, c0 = Math.floor(v * 6);
    for (const z of size === "four" ? [-0.15, 0.15] : [0]) {
      p.box(0, 0, z, 0.24 * wide, 0.064, 0.2, "plinth", 0.75); p.box(0, 0.064, z, 0.27 * wide, 0.012, 0.25, "plinth", 1.1); p.box(0, 0.076, z, 0.17 * wide, 0.05, 0.09, "plinth", 0.95);
      each(across(3 * wide, -0.125 * wide, 0.125 * wide), (u, i) => {
        for (const s of [-1, 1]) for (let k = 0; k < 2 + Math.floor(twig(v, i * 2 + s) * 3); k++) p.box(u, 0.076 + k * 0.011, z + s * 0.083, 0.062, 0.01, 0.058, DRESS[(i + (s > 0 ? 2 : 0) + c0) % DRESS.length], 0.85 + 0.16 * (k % 3));
        for (let k = 0; k < 2 + Math.floor(twig(v, i + 9) * 4); k++) p.box(u, 0.126 + k * 0.011, z, 0.058, 0.01, 0.066, DRESS[(i + 1 + c0) % DRESS.length], 1 + 0.16 * (k % 2));
      });
      p.pool(0, z + 0.05, "white", 0.42, 1.8);
    }
  },
  // Tailors' dummies on stands: a body, no head, no arms, no legs, so that nobody takes one for a man.
  dummies: (p, { size, v }) => {
    const wide = size === "one" ? 0.24 : 0.54; p.box(0, 0, 0, wide, 0.035, 0.24, "plinth", 1.05); p.box(0, 0.035, 0, wide - 0.03, 0.004, 0.21, "plinth", 1.3);
    each(size === "one" ? [[0, 0]] : [[-0.17, 0.03], [0, -0.04], [0.17, 0.03]], ([u, w], i) => { const c = DRESS[(i * 2 + Math.floor(v * 6)) % DRESS.length]; p.cyl(u, 0.039, w, 0.035, 0.006, "steel", 1.6); p.cyl(u, 0.045, w, 0.006, 0.07, "steel", 1.7); p.box(u, 0.1, w, 0.085, 0.045, 0.055, c, 0.85); p.box(u, 0.145, w, 0.062, 0.03, 0.044, c, 1); p.box(u, 0.175, w, 0.088, 0.045, 0.05, c, 1.15); p.cyl(u, 0.22, w, 0.014, 0.014, "plinth", 1.4); p.cyl(u, 0.234, w, 0.018, 0.005, "steel", 1.7); });
    p.pool(0, 0.06, "white", 0.5, 2.6);
  },
  // Cases of glass, lit from under their lid, a few small things in each.
  vitrine: (p, { size, v }) => each(size === "one" ? [0] : [-0.15, 0.15], (u, i) => {
    p.box(u, 0, 0, 0.2, 0.09, 0.18, "plinth", 0.65); p.box(u, 0.09, 0, 0.24, 0.01, 0.22, "steel", 1.6); for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(u + a * 0.112, 0.1, b * 0.102, 0.008, 0.125, 0.008, "steel", 1.6); p.box(u, 0.225, 0, 0.24, 0.012, 0.22, "steel", 1.7); for (const [way, s] of [["w", 1], ["-w", -1]]) p.lit(u, 0.216, s * 0.105, way, 0.21, 0.01, "display");
    for (let k = 0; k < 5; k++) { const h = twig(v, i * 5 + k), a = u - 0.08 + k * 0.04, w = 0.04 * (h - 0.5); if (k % 2) p.box(a, 0.1, w, 0.026, 0.03 + 0.04 * h, 0.026, DRESS[(k + i) % DRESS.length], 1.3); else { p.cyl(a, 0.1, w, 0.014, 0.036 + 0.03 * h, "glassP", 1.2); p.cyl(a, 0.136 + 0.03 * h, w, 0.007, 0.014, "brass", 1.2); } } p.pool(u, 0.1, "white", 0.42, 2.4);
  }),
  // Clinic
  // Rows of joined chairs, back to back, a small table among them.
  waiting: (p, { size, v }) => {
    const n = size === "one" ? 2 : 5, t = size === "one" ? 9 : 1 + Math.floor(v * 3);
    p.box(0, 0.026, 0, n * 0.105, 0.012, 0.02, "steel", 1.5); each(across(n, -n * 0.0525, n * 0.0525), (u, i) => { p.box(u, 0, 0, 0.014, 0.03, 0.18, "steel", 1.3); for (const s of [-1, 1]) if (i === t && s > 0) { p.box(u, 0.045, 0.06, 0.09, 0.008, 0.09, "white"); p.box(u, 0.053, 0.06, 0.05, 0.004, 0.036, "paper"); } else { const c = i % 2 ? "seatA" : "seatB"; p.box(u, 0.038, s * 0.065, 0.088, 0.014, 0.078, c, 1.1); p.box(u, 0.052, s * 0.022, 0.088, 0.075, 0.014, c, 0.9); } });
  },
  // A bed on wheels, its rail up, a blanket folded at the foot, a stand beside it.
  gurney: (p, { size }) => {
    const long = size === "one" ? 0.25 : 0.42, u0 = size === "one" ? 0 : -0.06;
    for (const a of [-1, 1]) for (const b of [-1, 1]) { p.wheel(u0 + a * (long / 2 - 0.03), 0.014, b * 0.055, 0.014, 0.012, "dark"); p.box(u0 + a * (long / 2 - 0.03), 0.02, b * 0.055, 0.01, 0.05, 0.01, "steel", 1.6); } p.box(u0, 0.066, 0, long, 0.012, 0.14, "steel", 1.5); p.box(u0, 0.078, 0, long - 0.01, 0.024, 0.13, "white", 1.1); p.box(u0 - long / 2 + 0.05, 0.102, 0, 0.075, 0.018, 0.1, "white", 1.25); p.box(u0 + long * 0.22, 0.1, 0, long * 0.42, 0.008, 0.138, "curtainA", 1.1); p.box(u0 + long * 0.36, 0.108, 0, 0.05, 0.016, 0.138, "curtainB", 1.1);
    for (const s of [-1, 1]) { p.box(u0, 0.135, s * 0.07, long * 0.5, 0.007, 0.006, "steel", 1.8); for (const a of [-1, 0, 1]) p.box(u0 + a * long * 0.24, 0.09, s * 0.07, 0.006, 0.048, 0.006, "steel", 1.8); }
    if (size !== "one") { p.cyl(0.22, 0, 0.02, 0.04, 0.008, "steel", 1.4); p.cyl(0.22, 0.008, 0.02, 0.006, 0.25, "steel", 1.7); p.box(0.22, 0.255, 0.02, 0.08, 0.006, 0.006, "steel", 1.7); p.box(0.245, 0.195, 0.02, 0.034, 0.058, 0.014, "glassP", 1.1); }
  },
  // The desk one is received at: a bow with a pale band, a screen, green at both ends.
  reception: (p, { size, v }) => {
    if (size === "one") { ISLANDS.medcart(p, { v }); return; }
    p.arc(0, 0, 0, 0.09, 0.145, 0.1, "white", 0.95); p.arc(0, 0.1, 0, 0.08, 0.148, 0.01, "seatB", 1.1); for (const s of [-1, 1]) { p.box(s * 0.2, 0, -0.02, 0.13, 0.1, 0.1, "white", 0.9); p.box(s * 0.2, 0.1, -0.02, 0.15, 0.01, 0.13, "seatB", 1.1); p.lit(s * 0.2, 0.06, 0.0315, "w", 0.11, 0.012, "soft"); planter(p, s * 0.225, 0.09, 0.09, 0.07, v + s); } p.box(-0.17, 0.11, -0.03, 0.07, 0.05, 0.008, "dark"); p.lit(-0.17, 0.137, -0.035, "-w", 0.06, 0.036, "screen", 0.8); p.box(0.19, 0.11, 0, 0.05, 0.004, 0.04, "paper"); chair(p, 0, 0.02, 1, "seatA"); p.pool(0, 0.08, "soft", 0.45, 1.8);
  },
  medcart: (p, { v }) => { for (const a of [-1, 1]) for (const b of [-1, 1]) { p.wheel(a * 0.085, 0.012, b * 0.06, 0.012, 0.012, "dark"); p.box(a * 0.085, 0.014, b * 0.06, 0.009, 0.14, 0.009, "steel", 1.7); } p.box(0, 0.03, 0, 0.18, 0.045, 0.13, "white"); p.box(0, 0.08, 0, 0.18, 0.045, 0.13, "white", 1.1); for (const s of [-1, 1]) for (const y of [0.05, 0.1]) p.box(0, y, s * 0.067, 0.07, 0.008, 0.006, "steel", 1.8); p.box(0, 0.148, 0, 0.2, 0.008, 0.15, "steel", 1.8); p.box(-0.04, 0.156, 0.02, 0.08, 0.008, 0.06, "curtainA"); for (let k = 0; k < 4; k++) p.cyl(0.03 + 0.022 * k, 0.156, -0.04 + 0.03 * (k % 2), 0.009, 0.025 + 0.02 * twig(v, k), k % 2 ? "glassP" : "white", 1.2); },
  // Chairs with two large wheels.
  wheelchair: (p, { size }) => each(size === "one" ? [0] : [-0.14, 0.13], (u, i) => { const f = i ? -1 : 1; for (const s of [-1, 1]) { p.lie(u + s * 0.058, 0.05, -f * 0.02, 0.008, 0.05, "dark"); p.lie(u + s * 0.058, 0.05, -f * 0.02, 0.0095, 0.038, "steel", 1.7); p.box(u + s * 0.058, 0.1, 0, 0.012, 0.008, 0.1, "seatA"); p.box(u + s * 0.05, 0.1, -f * 0.055, 0.008, 0.075, 0.008, "steel", 1.7); p.box(u + s * 0.05, 0.17, -f * 0.075, 0.01, 0.01, 0.045, "dark"); } p.box(u, 0.058, 0, 0.1, 0.012, 0.085, "seatB", 1.1); p.box(u, 0.07, -f * 0.05, 0.1, 0.09, 0.012, "seatB", 0.9); p.box(u, 0.014, f * 0.085, 0.08, 0.007, 0.04, "steel", 1.6); }),
  // Studio
  // Cameras on their stands, under a hood or with the nose to the floor: they see nothing.
  camera: (p, { size, v }) => each(size === "one" ? [0] : [-0.14, 0.14], (u, i) => {
    for (const a of [0.5, 2.6, 4.7]) for (const [r, h] of [[0.085, 0.012], [0.05, 0.05], [0.022, 0.09]]) p.box(u + Math.cos(a + v) * r, 0, Math.sin(a + v) * r, 0.018, h, 0.018, "steel", 1.2);
    p.cyl(u, 0.02, 0, 0.018, 0.13, "steel", 1.5); p.box(u, 0.15, 0, 0.07, 0.016, 0.06, "steel", 1.3);
    if ((i + Math.floor(v * 10)) % 2) { p.box(u, 0.166, 0, 0.085, 0.085, 0.14, "hood"); p.box(u, 0.251, 0, 0.07, 0.016, 0.11, "hood", 1.25); p.box(u, 0.11, 0.055, 0.09, 0.06, 0.01, "hood", 0.85); }
    else { p.box(u, 0.166, -0.01, 0.07, 0.08, 0.13, "body", 1.1); p.box(u, 0.246, -0.02, 0.03, 0.018, 0.08, "body", 1.5); p.cyl(u, 0.1, 0.085, 0.028, 0.09, "body", 0.9); p.cyl(u, 0.19, 0.085, 0.032, 0.012, "steel", 1.5); p.disc(u, 0.225, -0.077, 0.02, "steel"); p.box(u - 0.05, 0.19, -0.02, 0.028, 0.04, 0.05, "body", 1.7); }
  }),
  // Where picture and sound are cut: two screens, a board of faders.
  mixing: (p, { size, v }) => {
    const long = size === "one" ? 0.26 : 0.56, n = size === "one" ? 1 : 2, on = Math.floor(v * 9); p.box(0, 0, -0.02, long, 0.075, 0.19, "body", 1.3); p.box(0, 0.075, -0.02, long + 0.012, 0.01, 0.22, "steel", 0.9); p.box(0, 0.085, 0.03, long - 0.03, 0.014, 0.1, "body", 1.9);
    each(across(n * 11, -long / 2 + 0.025, long / 2 - 0.025), (u, i) => { p.box(u, 0.099, 0.03, 0.005, 0.002, 0.08, "dark"); p.box(u, 0.1, 0.06 * twig(v, i), 0.013, 0.007, 0.012, i % 4 ? "paper" : "tape", 1.1); });
    each(across(n, -long / 2, long / 2), (u, i) => { p.box(u, 0.085, -0.075, 0.03, 0.03, 0.014, "steel"); p.box(u, 0.11, -0.085, 0.19, 0.11, 0.014, "dark"); if ((i + on) % 2) { p.lit(u, 0.165, -0.0775, "w", 0.17, 0.09, "screen", 0.5); for (let k = 0; k < 5; k++) p.lit(u - 0.06 + 0.03 * k, 0.14 + 0.02 * twig(v, k), -0.0765, "w", 0.018, 0.02 + 0.04 * twig(v, k), "pale", 0.8); } else { p.lit(u, 0.165, -0.0775, "w", 0.17, 0.09, "skyset", 0.6); p.glyph(u, 0.165, -0.076, 0.08, v, "pale", 0.8); } }); p.pool(0, 0.08, "cool", 0.4, 0.9);
  },
  // Lamps on three legs, off, and a white umbrella that throws the light back.
  floods: (p, { size, v }) => each(size === "one" ? [0] : [-0.15, 0.14], (u, i) => {
    for (const a of [0.4, 2.5, 4.6]) { p.box(u + Math.cos(a) * 0.055, 0, Math.sin(a) * 0.055, 0.016, 0.014, 0.016, "dark"); p.box(u + Math.cos(a) * 0.028, 0.014, Math.sin(a) * 0.028, 0.012, 0.03, 0.012, "steel", 1.3); } p.cyl(u, 0.006, 0, 0.006, 0.19, "steel", 1.5);
    if ((i + Math.floor(v * 7)) % 2) { p.cyl(u, 0.2, 0, 0.1, 0.012, "sheetWhite", 0.95); p.cyl(u, 0.212, 0, 0.074, 0.014, "sheetWhite", 1.08); p.cyl(u, 0.226, 0, 0.042, 0.012, "sheetWhite", 1.2); p.cyl(u, 0.238, 0, 0.008, 0.03, "steel", 1.6); }
    else { p.box(u, 0.185, 0, 0.1, 0.085, 0.07, "body", 1.2); p.box(u, 0.192, 0.036, 0.084, 0.07, 0.006, "sheetWhite", 0.8); for (const s of [-1, 1]) p.box(u + s * 0.06, 0.18, 0.05, 0.012, 0.095, 0.05, "body", 1.7); p.box(u, 0.27, 0.05, 0.1, 0.01, 0.05, "body", 1.7); }
  }),
  // Folding chairs of canvas with a glyph on the back, a horn to shout through.
  director: (p, { size, v }) => each(size === "one" ? [0] : [-0.16, 0, 0.16], (u, i) => { const f = twig(v, i) < 0.5 ? 1 : -1; for (const s of [-1, 1]) { for (const w of [-0.03, 0.03]) p.box(u + s * 0.042, 0, w, 0.009, 0.085, 0.009, "wood", 2); p.box(u + s * 0.042, 0.085, 0, 0.014, 0.009, 0.09, "wood", 2.2); p.box(u + s * 0.042, 0.09, -f * 0.036, 0.009, 0.075, 0.009, "wood", 2); } p.box(u, 0.058, 0, 0.08, 0.006, 0.075, "canvasC", 1.1); p.box(u, 0.118, -f * 0.036, 0.085, 0.045, 0.006, "canvasC"); p.glyph(u, 0.14, -f * 0.036 + 0.005, 0.034, twig(v, i * 3), "pale", 0.7); if (i === 1) { p.cyl(u, 0.064, 0, 0.026, 0.034, "sheetWhite"); p.cyl(u, 0.098, 0, 0.014, 0.018, "tape"); } }),
  // What was carried off the set: a column of plaster, a tree on a cross of wood, a painted moon.
  props: (p, { size }) => {
    if (size === "one") { p.box(0, 0, 0, 0.16, 0.02, 0.16, "sheetWhite", 0.8); p.cyl(0, 0.02, 0, 0.055, 0.2, "sheetWhite", 0.95); for (const y of [0.07, 0.13, 0.19]) p.cyl(0, y, 0, 0.058, 0.004, "sheetWhite", 0.7); p.box(0, 0.22, 0, 0.15, 0.022, 0.15, "sheetWhite"); return; }
    for (const [a, b] of [[0.16, 0.02], [0.02, 0.16]]) p.box(-0.18, 0, 0, a, 0.012, b, "wood", 1.8); p.cyl(-0.18, 0.012, 0, 0.014, 0.12, "wood", 1.4); for (const [y, r] of [[0.11, 0.075], [0.16, 0.06], [0.21, 0.04]]) p.cyl(-0.18, y, 0, r, 0.05, "leaf", 0.9 + y); p.box(0.03, 0, 0, 0.11, 0.05, 0.12, "body", 1.6); p.box(0.03, 0.05, 0, 0.12, 0.008, 0.13, "steel", 1.5); p.disc(0.02, 0.15, -0.02, 0.085, "sheetWhite", 1.05, 0.012); p.disc(0.04, 0.17, -0.012, 0.018, "sheetWhite", 0.8); p.disc(-0.005, 0.13, -0.012, 0.013, "sheetWhite", 0.8);
    p.box(0.2, 0, 0, 0.1, 0.02, 0.1, "sheetWhite", 0.8); p.cyl(0.2, 0.02, 0, 0.034, 0.12, "sheetWhite", 0.95); p.box(0.2, 0.14, 0, 0.09, 0.016, 0.09, "sheetWhite", 1.1); p.cyl(0.2, 0.156, 0, 0.03, 0.045, "canvasC", 1.2);
  },
  // Server hall
  // Cabinets shoulder to shoulder, a door of mesh to each side, small lights that stay as they are.
  serverrow: (p, { size, v }) => each(size === "one" ? [0] : [-0.2, 0, 0.2], (u, i) => {
    p.box(u, 0, 0, 0.18, 0.018, 0.23, "dark"); p.box(u, 0.018, 0, 0.19, 0.25, 0.25, "rackBody", 1 + 0.12 * (i % 2)); p.box(u, 0.268, 0, 0.17, 0.012, 0.22, "rackBody", 1.8); for (const k of [-1, 1]) p.box(u + k * 0.04, 0.28, 0, 0.04, 0.004, 0.17, "dark");
    for (const [way, s] of [["w", 1], ["-w", -1]]) { p.box(u, 0.03, s * 0.1265, 0.17, 0.225, 0.004, "dark"); for (let r = 0; r < 4; r++) { const y = 0.06 + r * 0.052, h = twig(v + i * 0.3 + 1, r + s); if (r % 2) p.box(u, y - 0.014, s * 0.129, 0.155, 0.03, 0.003, "rackBody", 1.7); if (h > 0.18) p.lit(u - 0.06 + 0.016 * Math.floor(h * 3), y, s * 0.1315, way, 0.026, 0.009, h > 0.6 ? "ledA" : "ledB", 1); if (h > 0.45) p.lit(u + 0.03 + 0.02 * ((h * 7) % 1), y, s * 0.1315, way, 0.05 * ((h * 13) % 1) + 0.012, 0.006, "ledA", 0.7); } p.pool(u, s * 0.13, "rack", 0.4, 1.9); }
  }),
  // Drums with cable, standing on edge.
  cabledrum: (p, { size }) => each(size === "one" ? [0] : [-0.15, 0.14], (u, i) => { const r = i ? 0.1 : 0.125, c = i ? "cordB" : "cordA"; for (const s of [-1, 1]) { p.disc(u, r, s * 0.075, r, "drumWood", 1.1, 0.016); p.disc(u, r, s * 0.086, 0.022, "steel", 1.5); for (const a of [-1, 1]) p.box(u + a * r * 0.55, 0, s * 0.075, 0.03, 0.016, 0.03, "dark"); } p.disc(u, r, 0, r * 0.76, c, 1.1, 0.13); for (const w of [-0.03, 0.03]) p.disc(u, r, w, r * 0.775, c, 0.8, 0.005); }),
  // A screen and its keys on a trolley, a chest of batteries beside it.
  crashcart: (p, { size, v }) => {
    const u0 = size === "one" ? 0 : -0.14; if (size !== "one") ISLANDS.battery(p, { v, u0: 0.13 });
    for (const a of [-1, 1]) for (const b of [-1, 1]) { p.wheel(u0 + a * 0.08, 0.013, b * 0.06, 0.013, 0.012, "dark"); p.box(u0 + a * 0.08, 0.02, b * 0.06, 0.01, 0.09, 0.01, "steel", 1.6); } for (const y of [0.03, 0.1]) p.box(u0, y, 0, 0.19, 0.01, 0.15, "steel", 1.7); p.box(u0, 0.04, 0, 0.11, 0.04, 0.1, "rackBody", 1.6); p.box(u0, 0.11, 0.04, 0.12, 0.007, 0.045, "dark"); p.box(u0, 0.11, -0.03, 0.02, 0.05, 0.014, "steel"); p.box(u0, 0.145, -0.03, 0.15, 0.1, 0.012, "dark"); p.lit(u0, 0.195, -0.0235, "w", 0.135, 0.085, "ledB", 0.55); for (let k = 0; k < 4; k++) p.box(u0 - 0.03 + 0.01 * k, 0.222 - k * 0.018, -0.022, 0.05 + 0.03 * twig(v, k), 0.006, 0.002, "dark"); p.pool(u0, 0.08, "rack", 0.4, 1.8);
  },
  // Blowers: a box with a round grille on top.
  coolers: (p, { size }) => each(size === "one" ? [0] : [-0.145, 0.145], (u) => { p.box(u, 0, 0, 0.26, 0.02, 0.24, "dark"); p.box(u, 0.02, 0, 0.27, 0.14, 0.25, "casing"); p.box(u, 0.16, 0, 0.275, 0.01, 0.255, "casing", 1.25); p.cyl(u, 0.17, 0, 0.105, 0.012, "steel", 1.3); p.cyl(u, 0.182, 0, 0.09, 0.002, "dark"); for (let k = 0; k < 3; k++) p.box(u, 0.184, 0, 0.17, 0.004, 0.026, "casing", 1.2, k * 1.047); p.cyl(u, 0.186, 0, 0.022, 0.008, "steel", 1.7); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) p.box(u, 0.035 + k * 0.018, s * 0.1265, 0.21, 0.007, 0.004, "dark"); }),
  battery: (p, { u0 = 0 }) => { for (const s of [-1, 1]) { const u = u0 + s * 0.064; p.box(u, 0, 0, 0.12, 0.19, 0.2, "casing", s > 0 ? 1 : 0.9); p.box(u, 0.19, 0, 0.1, 0.01, 0.18, "casing", 1.35); for (const y of [0.035, 0.075]) p.box(u, y, 0.102, 0.08, 0.022, 0.004, "dark"); p.lit(u, 0.155, 0.1025, "w", 0.05, 0.022, "ledB", 0.7); } },
  // Control room
  // Desks in a bow, their tops full of small lamps and keys.
  consoles: (p, { size, v }) => {
    const n = size === "one" ? 1 : 3;
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * 0.19, w = -0.045 + 0.035 * Math.abs(i - (n - 1) / 2); p.box(u, 0, w, 0.186, 0.07, 0.13, "deskSide"); p.box(u, 0.07, w + 0.03, 0.19, 0.012, 0.1, "deskTop", 1.15); p.box(u, 0.07, w - 0.035, 0.19, 0.04, 0.05, "deskSide", 1.35); p.box(u, 0.11, w - 0.06, 0.18, 0.085, 0.02, "dark");
      p.lit(u, 0.155, w - 0.0485, "w", 0.165, 0.07, "panelA", twig(v, i) > 0.45 ? 0.5 : 0.25); for (let k = 0; k < 4; k++) p.lit(u - 0.055 + k * 0.036, 0.142 + 0.02 * twig(v, i * 4 + k), w - 0.0475, "w", 0.022, 0.012 + 0.03 * twig(v, k + i), "pale", 0.65);
      for (let k = 0; k < 6; k++) { p.lit(u - 0.07 + k * 0.028, 0.091, w - 0.0095, "w", 0.013, 0.013, twig(v + 0.2, i * 6 + k) > 0.4 ? "panelA" : "panelB", 0.9); p.box(u - 0.07 + k * 0.028, 0.082, w + 0.045, 0.018, 0.006, 0.03, k % 3 ? "deskSide" : "paper", 1.7); } chair(p, u, w + 0.125, -1, "cloth");
    }
    p.pool(0, 0.09, "panelGlow", 0.45, 1.5);
  },
  // A round table whose top is a lit map.
  plottable: (p, { size, v }) => {
    if (size === "one") { ISLANDS.switchboard(p, { size, v }); return; }
    p.cyl(0, 0, 0, 0.09, 0.07, "deskSide"); p.cyl(0, 0.07, 0, 0.146, 0.02, "deskTop", 1.1); p.arcLight(0, 0.093, 0, 0.13, "panelB"); for (let k = 0; k < 9; k++) { const a = twig(v, k) * 6.28, r = 0.03 + 0.08 * twig(v, k + 4), u = Math.cos(a) * r, w = Math.sin(a) * r; p.box(u, 0.094, w, k % 2 ? 0.07 : 0.008, 0.004, k % 2 ? 0.006 : 0.05, "deskSide", 1.3); if (k % 3 === 0) p.cyl(u, 0.096, w, 0.011, 0.016, "pale"); }
    for (const s of [-1, 1]) { p.box(s * 0.215, 0, 0, 0.1, 0.08, 0.12, "deskSide", 1.2); p.box(s * 0.215, 0.08, 0, 0.11, 0.01, 0.13, "deskTop"); p.lie(s * 0.215, 0.1, 0.02, 0.09, 0.011, "paper"); p.lie(s * 0.215, 0.1, -0.02, 0.09, 0.011, "paper", 0.85); } p.pool(0, 0.12, "panelGlow", 0.45, 1.8);
  },
  // Telephones, one to each line, and a board of plugs.
  switchboard: (p, { size, v }) => { const long = size === "one" ? 0.25 : 0.54, n = size === "one" ? 2 : 5; p.box(0, 0, 0, long, 0.08, 0.2, "deskSide", 1.1); p.box(0, 0.08, 0, long + 0.01, 0.01, 0.22, "deskTop"); p.box(0, 0.09, -0.075, long, 0.13, 0.04, "deskSide", 1.4); for (let r = 0; r < 3; r++) each(across(n * 3, -long / 2 + 0.01, long / 2 - 0.01), (u, i) => p.lit(u, 0.12 + r * 0.034, -0.0545, "w", 0.011, 0.011, twig(v, i + r * 5) > 0.5 ? "panelA" : "panelB", twig(v, i * 2 + r) > 0.35 ? 0.9 : 0.25)); each(across(n, -long / 2, long / 2), (u, i) => { p.box(u, 0.09, 0.05, 0.06, 0.016, 0.05, "handset", i % 2 ? 1.1 : 0.8); p.box(u, 0.108, 0.05, 0.07, 0.012, 0.018, "handset", i % 2 ? 1.5 : 1.15); }); },
  // Chairs with high backs, turned as they were left.
  highchairs: (p, { size, v }) => each(size === "one" ? [0] : [-0.17, 0, 0.17], (u, i) => { const f = twig(v, i) < 0.5 ? 1 : -1, w = i % 2 ? 0.03 : -0.02; for (const a of [0, 1.05, 2.1]) p.box(u, 0, w, 0.1, 0.008, 0.012, "steel", 1.4, a); p.cyl(u, 0.008, w, 0.008, 0.04, "steel", 1.6); p.box(u, 0.046, w, 0.085, 0.02, 0.08, "cloth", 1.2); p.box(u, 0.062, w - f * 0.04, 0.08, 0.11, 0.016, "cloth"); p.box(u, 0.172, w - f * 0.04, 0.05, 0.03, 0.016, "cloth", 1.3); for (const s of [-1, 1]) p.box(u + s * 0.05, 0.088, w, 0.012, 0.01, 0.06, "dark", 1.5); }),
  // Depot
  // A van up on stands, its bonnet open, a wheel off.
  van: (p, { size, v }) => {
    if (size === "one") { ISLANDS.tyres(p, { size, v }); return; }
    const c = v < 0.5 ? "vanA" : "vanB"; for (const a of [-0.17, 0.15]) for (const b of [-0.07, 0.07]) p.box(a, 0, b, 0.03, 0.035, 0.03, "jackC"); p.box(0, 0.035, 0, 0.5, 0.02, 0.18, "dark"); p.box(-0.06, 0.05, 0, 0.38, 0.055, 0.2, c); p.box(-0.075, 0.105, 0, 0.35, 0.075, 0.19, c, 1.12); p.box(-0.075, 0.18, 0, 0.32, 0.008, 0.17, c, 1.35); p.box(0.13, 0.112, 0, 0.065, 0.05, 0.17, "dark", 1.8); p.box(0.19, 0.05, 0, 0.12, 0.035, 0.19, c, 0.95); p.box(0.19, 0.085, 0, 0.09, 0.016, 0.14, "engineC", 1.2); for (const [a, h] of [[0.155, 0.1], [0.165, 0.12], [0.175, 0.14], [0.185, 0.16]]) p.box(a, h, 0, 0.014, 0.024, 0.18, c, 1.25);
    for (const s of [-1, 1]) { p.box(-0.04, 0.125, s * 0.0965, 0.1, 0.034, 0.003, "dark", 1.8); p.box(-0.1, 0.075, s * 0.101, 0.3, 0.012, 0.003, "stripe"); for (const a of [-0.17, 0.15]) { if (a > 0 && s > 0) p.disc(a, 0.055, 0.1015, 0.02, "steel", 1.5); else { p.wheel(a, 0.045, s * 0.095, 0.036, 0.024, "tyre"); p.disc(a, 0.045, s * 0.1085, 0.02, "steel", 1.5); } } p.box(0.252, 0.068, s * 0.066, 0.004, 0.018, 0.03, "pale", 0.8); }
  },
  // Tyres in stacks.
  tyres: (p, { size, v }) => each(size === "one" ? [[0, 0]] : [[-0.19, 0], [0, 0.02], [0.185, -0.01]], ([u, w], i) => { const n = 2 + Math.floor(twig(v, i) * 3); for (let k = 0; k < n; k++) { const a = u + 0.006 * (k % 2); p.cyl(a, k * 0.044, w, k % 2 ? 0.078 : 0.086, 0.044, "tyre", 1 + 0.25 * (k % 2)); } p.cyl(u, n * 0.044, w, 0.05, 0.003, "dark", 0.7); }),
  // An engine hung in a stand.
  engine: (p, { size, v }) => { if (size === "one") { ISLANDS.toolcart(p, { v }); return; } for (const s of [-1, 1]) { p.box(s * 0.2, 0, 0, 0.022, 0.012, 0.24, "jackC"); p.box(s * 0.2, 0, 0, 0.02, 0.27, 0.02, "jackC", 1.1); } p.box(0, 0.262, 0, 0.42, 0.022, 0.024, "jackC", 1.3); p.box(0, 0.19, 0, 0.008, 0.075, 0.008, "steel", 1.6); p.box(0, 0.045, 0, 0.21, 0.08, 0.12, "engineC"); p.box(0, 0.125, 0, 0.19, 0.03, 0.07, "engineC", 1.35); for (let k = 0; k < 4; k++) { p.cyl(-0.07 + k * 0.047, 0.155, 0, 0.015, 0.022, "steel", 1.6); for (const s of [-1, 1]) p.box(-0.07 + k * 0.047, 0.08, s * 0.07, 0.024, 0.026, 0.026, "copper", 1.1); } for (const s of [-1, 1]) p.lie(0, 0.075, s * 0.085, 0.2, 0.011, "copper", 1.2); p.disc(0, 0.08, 0.0625, 0.03, "steel", 1.4); p.box(0.12, 0.05, 0, 0.03, 0.06, 0.08, "dark"); p.box(0, 0, 0, 0.26, 0.012, 0.16, "steel", 0.8); },
  // A chest of tools on wheels.
  toolcart: (p, { v }) => { for (const a of [-1, 1]) for (const b of [-1, 1]) p.wheel(a * 0.09, 0.014, b * 0.06, 0.014, 0.014, "dark"); p.box(0, 0.024, 0, 0.23, 0.135, 0.15, "chestC"); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { p.box(0, 0.03 + k * 0.032, s * 0.0765, 0.21, 0.027, 0.004, "chestC", 1.35); p.box(0, 0.047 + k * 0.032, s * 0.0795, 0.15, 0.005, 0.004, "steel", 1.8); } p.box(0, 0.159, 0, 0.24, 0.008, 0.16, "dark", 1.5); for (let k = 0; k < 6; k++) p.box(-0.08 + k * 0.032, 0.167, (twig(v, k) - 0.5) * 0.06, 0.011, 0.007, 0.06 + 0.03 * twig(v, k + 2), "steel", 1.8); p.box(0.07, 0.167, -0.03, 0.06, 0.028, 0.05, "vanB"); },
  // Two wheels on an axle, on a piece of rail.
  bogie: (p, { size, v }) => { if (size === "one") { ISLANDS.tyres(p, { size, v }); return; } for (const u of [-0.14, 0.14]) p.box(u, 0, 0, 0.02, 0.02, 0.29, "steel", 1.6); p.lie(0, 0.095, 0, 0.36, 0.018, "steel", 1.2); for (const s of [-1, 1]) for (const [a, r, k] of [[0.14, 0.078, 1.5], [0.155, 0.065, 1.1]]) p.lie(s * a, 0.095, 0, 0.014, r, "steel", k); p.lie(0, 0.095, 0, 0.1, 0.045, "engineC", 1.2); for (const s of [-1, 1]) { p.box(0, 0.06, s * 0.08, 0.24, 0.04, 0.025, "jackC"); for (const u of [-0.08, 0.08]) p.cyl(u, 0.1, s * 0.08, 0.014, 0.05, "copper", 1.1); } },
  // Cold store
  // White boxes of foam in stacks, the topmost open: ice and fish.
  fishboxes: (p, { size, v }) => {
    const spots = size === "one" ? [[0, 0]] : size === "four" ? [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]] : [[-0.15, 0], [0.15, 0]];
    each(spots, ([u, w], i) => {
      const n = 2 + Math.floor(twig(v, i) * 3), y = 0.012 + n * 0.053; p.box(u, 0, w, 0.26, 0.014, 0.22, "slate"); for (let k = 0; k < n; k++) { const a = u + 0.008 * (k % 2); p.box(a, 0.014 + k * 0.053, w, 0.235, 0.047, 0.185, k % 2 ? "foam" : "foamB"); p.box(a, 0.058 + k * 0.053, w, 0.245, 0.007, 0.195, "foam", 1.12); }
      p.box(u, y, w, 0.2, 0.004, 0.15, "ice"); for (let k = 0; k < 5; k++) { p.box(u - 0.075 + k * 0.038, y + 0.004, w + 0.01 * (k % 2), 0.02, 0.012, 0.115, "fish", 0.9 + 0.35 * twig(v, k + i), 0.25); p.box(u - 0.091 + k * 0.038, y + 0.004, w - 0.062, 0.03, 0.008, 0.012, "fish", 0.7); }
    });
  },
  // Tubs on feet, full of ice, one with a lid.
  tubs: (p, { size, v }) => each(size === "one" ? [0] : [-0.15, 0.15], (u, i) => { for (const a of [-1, 1]) p.box(u + a * 0.09, 0, 0, 0.04, 0.022, 0.2, "tub", 0.7); p.box(u, 0.022, 0, 0.25, 0.14, 0.23, "tub"); for (const a of [-0.08, 0, 0.08]) for (const s of [-1, 1]) p.box(u + a, 0.03, s * 0.117, 0.02, 0.11, 0.005, "tub", 1.25); p.box(u, 0.162, 0, 0.27, 0.014, 0.25, "tub", 1.35); if ((i + Math.floor(v * 10)) % 2) { p.box(u, 0.176, 0, 0.23, 0.012, 0.21, "foamB"); p.box(u, 0.188, 0, 0.1, 0.01, 0.03, "tub"); } else { p.box(u, 0.17, 0, 0.23, 0.01, 0.21, "ice", 0.95); for (let k = 0; k < 9; k++) p.box(u - 0.08 + 0.08 * (k % 3), 0.178, -0.07 + 0.07 * Math.floor(k / 3), 0.055, 0.012 + 0.022 * twig(v, k), 0.05, "ice", 1 + 0.25 * twig(v, k + 5), twig(v, k) * 3); } }),
  // Loads on pallets drawn round with film: pale, with folds that shine.
  wrapped: (p, { size, v }) => each(size === "one" ? [0] : [-0.15, 0.15], (u, i) => { const h = 0.17 + 0.09 * twig(v, i); for (const a of [-0.08, 0, 0.08]) p.box(u, 0, a, 0.25, 0.018, 0.04, "wood", 1.3); p.box(u, 0.018, 0, 0.24, h, 0.22, "film", 0.9); for (let k = 0; k < 4; k++) for (const s of [-1, 1]) p.box(u, 0.03 + k * (h / 4.4), s * 0.1115, 0.242, 0.012, 0.004, "film", k % 2 ? 1.35 : 1.15); for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(u + a * 0.118, 0.018, b * 0.108, 0.012, h, 0.012, "film", 1.4); p.box(u, 0.018 + h, 0, 0.2, 0.012, 0.18, "film", 1.3); p.box(u + 0.04, 0.05, 0.1145, 0.06, 0.05, 0.003, "paper"); }),
  // Blocks of clear ice, sawn, on a grid.
  iceblocks: (p, { size, v }) => { const n = size === "one" ? 1 : 2; for (const w of [-0.08, 0.08]) p.box(0, 0, w, 0.28 * n, 0.016, 0.03, "slate"); each(across(n * 2, -0.14 * n, 0.14 * n), (u, i) => { const h = 0.09 + 0.05 * twig(v, i); p.box(u, 0.016, 0, 0.128, h, 0.22, "ice", 0.72); p.box(u, 0.016 + h, 0, 0.118, 0.004, 0.21, "ice", 1.15); for (const s of [-1, 1]) p.box(u - 0.03, 0.03, s * 0.112, 0.018, h - 0.03, 0.003, "ice", 1.2); if (twig(v, i + 3) > 0.45) { p.box(u, 0.02 + h, 0.02, 0.11, 0.07, 0.13, "ice", 0.85); p.box(u, 0.09 + h, 0.02, 0.1, 0.004, 0.12, "ice", 1.25); } }); p.pool(0, 0.1, "moon", 0.42, 1.5); },
  // A steel table to cut on, a scale with a round face.
  scaletable: (p, { size, v }) => { if (size === "one") { ISLANDS.iceblocks(p, { size, v }); return; } p.box(0, 0.082, 0, 0.55, 0.01, 0.22, "steel", 1.8); p.box(0, 0.025, 0, 0.5, 0.008, 0.18, "steel", 1.3); for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(a * 0.25, 0, b * 0.09, 0.012, 0.082, 0.012, "steel", 1.6); p.box(-0.15, 0.092, 0, 0.16, 0.012, 0.15, "foam"); for (let k = 0; k < 3; k++) p.box(-0.2 + k * 0.05, 0.104, 0, 0.026, 0.014, 0.13, "fish", 1 + 0.1 * k, 0.2); p.box(0.14, 0.092, 0, 0.1, 0.04, 0.09, "tub"); p.box(0.14, 0.132, 0.01, 0.13, 0.008, 0.12, "steel", 1.9); p.box(0.14, 0.13, -0.05, 0.022, 0.07, 0.014, "steel", 1.6); p.disc(0.14, 0.225, -0.04, 0.05, "foam", 1.1, 0.02); p.disc(0.14, 0.225, -0.027, 0.04, "paper"); p.box(0.14, 0.222, -0.024, 0.036, 0.005, 0.003, "dark"); for (let k = 0; k < 4; k++) p.box(-0.18 + k * 0.1, 0.033, 0, 0.08, 0.04, 0.14, k % 2 ? "foam" : "tub", 0.9); p.pool(0, 0.1, "moon", 0.42, 1.8); },
};

// ── On open floor, under the knee: 0.5 by 0.5 at most ──
const cable = (p, w) => { for (const [u, z, a, b] of [[-0.12, w, 0.24, 0.012], [0, w - 0.05, 0.012, 0.1], [0.11, w - 0.1, 0.22, 0.012]]) p.flat(u, z, a, b, "dark", 1, 0.004); };
const twig = (v, i) => (v * 31 + i * 0.618) % 1;
export const LOW = {
  cubes: (p, { v }) => { each([[-0.13, -0.1], [0.12, -0.13], [0.02, 0.13]], ([u, w], i) => { p.box(u, 0, w, 0.09, 0.045, 0.09, i === Math.floor(v * 3) ? "cloth" : "stage", 1.25); p.box(u, 0.045, w, 0.084, 0.004, 0.084, i === Math.floor(v * 3) ? "cloth" : "top", 1.3); }); p.cyl(0, 0, 0, 0.05, 0.03, v < 0.5 ? "lampA" : "lampB", 0.9); p.pool(0, 0, v < 0.5 ? "accentA" : "accentB", 0.6, 1.3); },
  confetti: (p, { v }) => { for (let i = 0; i < 26; i++) { const a = (v * 7 + i * 0.618) % 1, b = (v * 13 + i * 0.755) % 1; p.flat((a - 0.5) * 0.56, (b - 0.5) * 0.56, 0.014 + 0.012 * a, 0.012 + 0.01 * b, ["lampA", "lampB", "pale", "trim"][i % 4], 0.8, 0.004); } },
  cables: (p, { v }) => { cable(p, 0.05); cable(p, 0.16); p.box(-0.2, 0, 0.1, 0.12, 0.05, 0.16, "dark", 1.5); for (const s of [-1, 1]) p.box(-0.2, 0.05, 0.1 + s * 0.07, 0.12, 0.004, 0.008, "steel", 1.6); p.box(0.2, 0, -0.06 + v * 0.02, 0.1, 0.03, 0.06, "steel"); },
  rug: (p, { v }) => { p.flat(0, 0, 0.54, 0.38, "rug", 1.1); for (const s of [-1, 1]) { p.flat(0, s * 0.165, 0.5, 0.016, "rugEdge", 1, 0.004); p.flat(s * 0.245, 0, 0.016, 0.34, "rugEdge", 1, 0.004); } p.flat(0, 0, 0.2, 0.12, "rugEdge", 0.8, 0.004); p.flat(0, 0, 0.13, 0.06, "rug", 1.3, 0.006); if (v < 0.35) p.box(0.05, 0.004, 0.02, 0.09, 0.045, 0.07, "carton"); },
  duckmat: (p, { v }) => { p.flat(0, 0, 0.5, 0.36, "dark", 1.5); for (let i = 0; i < 9; i++) p.flat(-0.22 + i * 0.055, 0, 0.02, 0.33, "tileFloor", 0.8 + 0.1 * twig(v, i), 0.0035); },
  bucket: (p) => { if (p.open) return; p.flat(-0.02, 0.02, 0.36, 0.26, "wetPatch", 1, 0.0035); p.cyl(0.12, 0, -0.1, 0.032, 0.05, "steel", 1.5); p.box(0.12, 0.05, -0.1, 0.045, 0.003, 0.045, "water", 0.8); p.box(-0.1, 0, 0.1, 0.07, 0.05, 0.012, "sign_wet"); p.box(-0.1, 0, 0.125, 0.07, 0.05, 0.012, "sign_wet", 0.8); p.box(0.0, 0.006, -0.02, 0.3, 0.008, 0.012, "wood", 1.6); },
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
  // Bank: a rose of brass laid in the floor, a runner, sacks with a seal.
  brassrose: (p) => { p.flat(0, 0, 0.54, 0.54, "marbleDark"); p.flat(0, 0, 0.48, 0.48, "marble", 1.05, 0.0032); for (const [c, d] of [[0.4, 0.05], [0.05, 0.4], [0.2, 0.2]]) p.flat(0, 0, c, d, "brass", 1, 0.0045); for (const a of [-0.13, 0.13]) for (const b of [-0.13, 0.13]) p.flat(a, b, 0.07, 0.07, "brass", 0.85, 0.0045); p.flat(0, 0, 0.12, 0.12, "marbleDark", 1, 0.006); p.flat(0, 0, 0.05, 0.05, "brass", 1.3, 0.0075); },
  runner: (p) => { p.flat(0, 0, 0.56, 0.3, "brass", 0.85); p.flat(0, 0, 0.54, 0.27, "rope", 0.85, 0.0035); p.flat(0, 0, 0.5, 0.2, "rope", 1.15, 0.005); for (let i = 0; i < 5; i++) p.flat(-0.2 + i * 0.1, 0, 0.05, 0.05, "brass", 0.9, 0.0065); },
  sacks: (p, { v }) => { for (const [i, [u, w]] of [[-0.12, -0.05], [0.04, 0.08], [0.14, -0.1]].entries()) { p.box(u, 0, w, 0.13, 0.034, 0.1, "sack", 0.95 + 0.1 * i, 0.4 * i + v); p.box(u, 0.034, w, 0.09, 0.014, 0.07, "sack", 1.2, 0.4 * i + v); p.box(u, 0.046, w, 0.024, 0.008, 0.024, "rope", 1.2); } },
  // Archive: rails, books in piles, a box that somebody was looking through.
  raillow: (p) => { p.flat(0, 0, 0.56, 0.42, "border"); for (const w of [-0.15, 0.15]) { p.flat(0, w, 0.56, 0.05, "dark", 1, 0.0035); p.box(0, 0.002, w, 0.56, 0.01, 0.016, "steel", 1.8); } p.box(0.22, 0.002, 0, 0.05, 0.034, 0.36, "cabinet"); p.box(0.22, 0.036, 0, 0.055, 0.004, 0.36, "cabinet", 1.4); },
  bookpiles: (p, { v }) => { for (const [i, [u, w]] of [[-0.14, -0.08], [0.08, 0.1], [0.14, -0.12]].entries()) for (let k = 0; k < 2 + Math.floor(twig(v, i) * 3); k++) p.box(u, k * 0.0135, w, 0.13 - 0.012 * (k % 2), 0.0125, 0.09, BOOKS[(i + k + Math.floor(v * 4)) % 4], 1.1, 0.25 * k + i); p.flat(-0.08, 0.15, 0.1, 0.07, "paper", 1, 0.004); },
  openbox: (p, { v }) => { p.box(-0.08, 0, 0, 0.17, 0.045, 0.24, "file"); p.box(-0.08, 0.045, 0, 0.15, 0.002, 0.22, "dark"); for (let k = 0; k < 6; k++) p.box(-0.08, 0.044, -0.09 + k * 0.034, 0.13, 0.01, 0.012, k % 3 ? "paper" : "bookB", 0.9 + 0.1 * (k % 2)); p.box(0.13, 0, -0.1, 0.18, 0.02, 0.22, "file", 1.2, 0.3); for (let k = 0; k < 5; k++) p.flat(0.06 + 0.16 * twig(v, k), 0.08 + 0.14 * twig(v, k + 7), 0.09, 0.065, "paper", 0.85 + 0.05 * k, 0.003 + k * 0.0005); },
  // Department store: boxes with a bow, a round rug with a seat, shoes beside their boxes.
  giftboxes: (p, { v }) => { for (const [i, [u, w, a]] of [[-0.13, -0.07, 0.17], [0.09, -0.1, 0.13], [0.03, 0.12, 0.15]].entries()) { const c = DRESS[(i + Math.floor(v * 6)) % DRESS.length]; p.box(u, 0, w, a, 0.044, a, c, 1.1); p.box(u, 0.03, w, a + 0.01, 0.016, a + 0.01, c, 1.35); for (const [x, z] of [[a + 0.012, 0.02], [0.02, a + 0.012]]) p.box(u, 0, w, x, 0.0475, z, "plinth", 1.5); p.box(u, 0.047, w, 0.045, 0.007, 0.045, "plinth", 1.6, 0.78); } },
  hassock: (p, { v }) => { const c = DRESS[Math.floor(v * 6) % DRESS.length]; p.cyl(0, 0, 0, 0.27, 0.004, "rug"); p.cyl(0, 0.004, 0, 0.23, 0.002, "rugEdge"); p.cyl(0, 0.006, 0, 0.21, 0.002, "rug", 1.15); p.cyl(0, 0.006, 0, 0.13, 0.04, c); p.cyl(0, 0.046, 0, 0.12, 0.004, c, 1.3); p.cyl(0, 0.05, 0, 0.018, 0.004, "brass"); },
  shoes: (p, { v }) => { p.flat(0, 0, 0.5, 0.34, "rug", 1.05); for (const [i, u] of [-0.15, 0.02, 0.17].entries()) { p.box(u, 0.002, -0.07, 0.12, 0.04, 0.09, DRESS[(i + Math.floor(v * 6)) % DRESS.length], 0.9); p.box(u, 0.042, -0.07, 0.126, 0.008, 0.096, "plinth", 1.2); for (const s of [-1, 1]) { p.box(u + s * 0.022, 0.002, 0.08, 0.024, 0.014, 0.075, "leather", 1.4); p.box(u + s * 0.022, 0.016, 0.062, 0.022, 0.016, 0.035, "leather", 1.6); } } },
  // Clinic: linen in a bag on wheels, crutches, a scale one steps on.
  linen: (p, { v }) => { p.box(-0.08, 0.006, 0, 0.24, 0.036, 0.2, "curtainB", 0.85); p.box(-0.08, 0.036, 0, 0.25, 0.006, 0.21, "steel", 1.6); for (let k = 0; k < 4; k++) p.box(-0.14 + (k % 2) * 0.11, 0.042, -0.045 + Math.floor(k / 2) * 0.09, 0.1, 0.012, 0.08, "white", 1 + 0.12 * k, 0.5 * twig(v, k)); p.flat(0.16, 0.06, 0.13, 0.17, "white", 1.05, 0.004); p.flat(0.16, 0.06, 0.13, 0.02, "curtainA", 1, 0.0055); },
  crutches: (p) => { for (const w of [-0.05, 0.06]) { p.lie(0, 0.012, w, 0.44, 0.009, "steel", 1.8); p.box(-0.2, 0.004, w, 0.06, 0.028, 0.03, "seatA"); p.box(-0.06, 0.004, w + 0.03, 0.02, 0.018, 0.05, "dark"); p.lie(0.22, 0.013, w, 0.03, 0.013, "dark"); } p.box(0.12, 0, 0.17, 0.1, 0.03, 0.07, "seatB"); },
  scales: (p) => { p.flat(0, 0, 0.44, 0.44, "seatB", 0.8); p.flat(0, 0, 0.4, 0.4, "floor_room", 1.05, 0.0035); p.box(0, 0.002, 0.02, 0.24, 0.026, 0.2, "white"); p.box(0, 0.028, 0.03, 0.2, 0.004, 0.15, "dark", 1.5); p.box(0, 0.028, -0.065, 0.1, 0.014, 0.035, "white", 1.2); p.lit(0, 0.036, -0.047, "w", 0.07, 0.01, "soft", 0.8); },
  // Studio: a cross of tape where somebody is to stand, cable on a reel, the board that is clapped.
  tapemarks: (p, { v }) => { p.flat(0, 0, 0.3, 0.035, "tape"); p.flat(0, 0, 0.035, 0.3, "tape"); for (const a of [-0.24, 0.24]) for (const b of [-0.24, 0.24]) { p.flat(a * 0.86, b, 0.1, 0.022, "sheetWhite", 0.8); p.flat(a, b * 0.86, 0.022, 0.1, "sheetWhite", 0.8); } p.box(0.13, 0, 0.13, 0.05, 0.014, 0.05, v < 0.5 ? "tape" : "canvasC"); },
  cablereel: (p) => { p.cyl(-0.06, 0, 0, 0.13, 0.01, "body", 1.6); p.cyl(-0.06, 0.01, 0, 0.1, 0.03, "tape", 0.8); p.cyl(-0.06, 0.04, 0, 0.13, 0.01, "body", 1.8); p.cyl(-0.06, 0.05, 0, 0.03, 0.004, "steel", 1.7); p.flat(0.13, 0.05, 0.2, 0.014, "tape", 0.8, 0.004); p.flat(0.22, 0.13, 0.014, 0.17, "tape", 0.8, 0.004); p.box(0.2, 0, 0.21, 0.09, 0.024, 0.045, "body", 2); },
  clapper: (p, { v }) => { p.box(-0.02, 0, 0.05, 0.26, 0.016, 0.18, "body", 1.2); p.box(-0.02, 0.016, 0.05, 0.23, 0.002, 0.15, "body", 2.2); for (let k = 0; k < 6; k++) p.box(-0.12 + k * 0.04, 0, -0.065, 0.038, 0.024, 0.034, k % 2 ? "sheetWhite" : "body", 1.1); for (let k = 0; k < 4; k++) p.flat(0.16 + 0.06 * twig(v, k), 0.14 - 0.1 * twig(v, k + 5), 0.09, 0.065, "paper", 0.85 + 0.06 * k, 0.003 + 0.0005 * k); },
  // Server hall: a plate of the floor taken up, cords in a heap, a plate with holes.
  opentile: (p, { v }) => { p.flat(0, 0, 0.46, 0.46, "steel", 1.4); p.flat(0, 0, 0.42, 0.42, "dark", 0.75, 0.0035); for (let k = 0; k < 6; k++) p.box(-0.16 + k * 0.064, 0.003, 0, 0.026, 0.018, 0.42, CORDS[(k + Math.floor(v * 3)) % 3], 1.05); for (const w of [-0.08, 0.1]) p.box(0, 0.02, w, 0.42, 0.012, 0.02, "steel", 1.5); p.box(0.13, 0.034, 0.12, 0.22, 0.02, 0.22, "floor_hall", 1.15, 0.3); p.pool(0, 0, "rack", 0.45, 1.4); },
  patchcords: (p, { v }) => { for (const [i, [u, w, r]] of [[-0.12, -0.08, 0.11], [0.11, 0.07, 0.13]].entries()) { const c = CORDS[(i + Math.floor(v * 3)) % 3]; p.cyl(u, 0, w, r, 0.012, c, 0.9); p.cyl(u, 0.012, w, r * 0.86, 0.01, c, 1.15); p.cyl(u, 0.022, w, r * 0.5, 0.001, "dark"); p.box(u + r, 0, w + r * 0.6, 0.05, 0.014, 0.022, "pale", 0.8); } p.box(0.1, 0, -0.17, 0.2, 0.035, 0.12, "casing"); p.box(0.1, 0.035, -0.17, 0.06, 0.002, 0.12, "paper"); },
  venttile: (p) => { p.flat(0, 0, 0.5, 0.5, "steel", 1.2); p.flat(0, 0, 0.46, 0.46, "casing", 0.75, 0.0035); for (let i = 0; i < 8; i++) for (const s of [-1, 1]) p.flat(-0.1925 + i * 0.055, s * 0.11, 0.028, 0.18, "airA", 1, 0.005); p.pool(0, 0, "rack", 0.55, 2.2); },
  // Control room: a lid over the cables, folders, a chart unrolled.
  cablelid: (p) => { p.flat(0, 0, 0.4, 0.28, "steel", 1.1); p.flat(0, 0, 0.36, 0.24, "deskSide", 1.2, 0.0035); for (const s of [-1, 1]) { p.flat(s * 0.1, 0, 0.05, 0.02, "steel", 1.8, 0.005); p.flat(0, s * 0.2, 0.56, 0.028, "rugEdge", 1, 0.003); } },
  binders: (p, { v }) => { for (let k = 0; k < 5; k++) p.box(-0.17 + k * 0.05, 0, -0.03, 0.042, 0.05, 0.15, ["handset", "cloth", "paper"][(k + Math.floor(v * 3)) % 3], 1 + 0.08 * k); p.box(0.16, 0, 0.06, 0.13, 0.024, 0.17, "handset", 1.2, 0.3); p.box(0.16, 0.024, 0.06, 0.12, 0.012, 0.16, "paper", 0.9, 0.5); },
  chartlow: (p, { v }) => { p.flat(0, 0, 0.5, 0.34, "paper", 0.8); p.flat(0, 0, 0.46, 0.3, "chart", 1, 0.0035); for (let k = 0; k < 6; k++) p.flat((twig(v, k) - 0.5) * 0.36, (twig(v, k + 9) - 0.5) * 0.2, k % 2 ? 0.16 : 0.012, k % 2 ? 0.012 : 0.12, "paper", 0.9, 0.005); for (const s of [-1, 1]) p.box(s * 0.25, 0.002, 0, 0.026, 0.02, 0.35, "paper", 1.1); p.box(0.1, 0.005, 0.08, 0.05, 0.03, 0.05, "handset"); },
  // Depot: oil that ran out, a board to lie on under a van, wedges before a wheel.
  oilpatch: (p, { v }) => { for (const [i, [u, w, a, b]] of [[0, 0, 0.42, 0.3], [0.08, 0.07, 0.36, 0.26], [-0.1, -0.05, 0.26, 0.34], [0.02, 0, 0.24, 0.18]].entries()) p.flat(u, w, a, b, "oil", i === 3 ? 0.75 : 1, 0.0025 + i * 0.0006); p.cyl(-0.12, 0, 0.15, 0.05, 0.045, "jackC"); p.cyl(-0.12, 0.045, 0.15, 0.04, 0.003, "dark"); if (v < 0.6) p.box(0.15, 0.004, -0.12, 0.14, 0.014, 0.1, "vanB", 1.1, 0.5); },
  creeper: (p) => { p.box(0, 0.016, 0, 0.42, 0.014, 0.17, "chestC"); p.box(0.02, 0.03, 0, 0.34, 0.01, 0.14, "dark", 1.5); p.box(-0.18, 0.03, 0, 0.06, 0.02, 0.13, "leather", 1.6); for (const a of [-1, 1]) for (const b of [-1, 1]) p.cyl(a * 0.17, 0, b * 0.09, 0.018, 0.016, "dark"); for (let k = 0; k < 3; k++) p.box(-0.05 + k * 0.08, 0, 0.17, 0.014, 0.01, 0.1, "steel", 1.8); },
  chocks: (p) => { p.flat(0, 0, 0.5, 0.32, "stripe", 0.8); p.flat(0, 0, 0.45, 0.27, "floor_room", 0.9, 0.0035); p.cyl(-0.07, 0.002, 0, 0.11, 0.042, "tyre"); p.cyl(-0.07, 0.044, 0, 0.09, 0.004, "tyre", 1.7); p.cyl(-0.07, 0.048, 0, 0.055, 0.003, "dark", 0.8); for (const s of [-1, 1]) { p.box(0.14, 0.002, s * 0.07, 0.1, 0.02, 0.05, "jackC"); p.box(0.165, 0.022, s * 0.07, 0.05, 0.02, 0.05, "jackC", 1.2); } },
  // Cold store: water that froze, a hose, a crate of ice.
  icepatch: (p, { v }) => { for (const [i, [u, w, a, b]] of [[0, 0, 0.44, 0.28], [0.07, 0.06, 0.34, 0.3], [-0.1, -0.06, 0.26, 0.32], [0.03, 0.01, 0.26, 0.17]].entries()) p.flat(u, w, a, b, "icefloor", i === 3 ? 1.18 : 1, 0.0025 + i * 0.0006); for (let k = 0; k < 5; k++) p.box((twig(v, k) - 0.5) * 0.4, 0, (twig(v, k + 4) - 0.5) * 0.36, 0.034, 0.014 + 0.016 * twig(v, k), 0.03, "ice", 0.95, k); },
  hose: (p) => { p.cyl(-0.06, 0, 0.02, 0.15, 0.018, "hoseC", 0.9); p.cyl(-0.06, 0.018, 0.02, 0.13, 0.016, "hoseC", 1.15); p.cyl(-0.06, 0.034, 0.02, 0.07, 0.001, "dark"); p.box(0.13, 0, 0.13, 0.22, 0.016, 0.018, "hoseC"); p.box(0.24, 0, 0.13, 0.05, 0.026, 0.028, "steel", 1.8); p.flat(0.12, -0.12, 0.26, 0.2, "icefloor", 1, 0.003); },
  crushed: (p, { v }) => { for (const [u, w] of [[-0.13, 0.02], [0.13, -0.05]]) { const ice = u < 0; p.box(u, 0, w, 0.21, 0.036, 0.26, ice ? "tub" : "foamB"); p.box(u, 0.036, w, 0.22, 0.007, 0.27, ice ? "tub" : "foam", 1.3); p.box(u, 0.043, w, 0.18, 0.003, 0.23, "ice"); for (let k = 0; k < 3; k++) if (ice) p.box(u - 0.05 + k * 0.05, 0.045, w - 0.05 + 0.05 * k, 0.05, 0.009, 0.05, "ice", 1.25, k + v); else p.box(u - 0.05 + k * 0.05, 0.045, w, 0.02, 0.009, 0.17, "fish", 1 + 0.1 * k, 0.15); } },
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
    each(across(long, -L / 2, L / 2), (u) => { const W = L / long - 0.06; p.box(u, 0.04, -0.1, W, 0.66, 0.012, "steel", 0.8); for (let i = 0; i < (p.open ? 3 : 16); i++) p.box(u, (p.open ? 0.57 : 0.05) + i * 0.041, -0.092, W, 0.012, 0.012, "steel", 1.35); if (p.open) { p.lit(u, 0.3, -0.0925, "w", W - 0.04, 0.5, "street", 0.55); for (const c of [-W / 4, W / 4]) p.box(u + c, 0.05, -0.088, 0.016, 0.5, 0.01, "wood", 1.3); p.pool(u, 0.1, "moon", 0.7, 1.6); } p.box(u, 0.7, -0.08, W + 0.04, 0.09, 0.08, "wood"); p.lit(u, 0.022, -0.1, "w", W, 0.03, "street", 0.9); for (const s of [-1, 1]) p.box(u + s * (W / 2 + 0.014), 0, -0.08, 0.028, 0.74, 0.07, "wood"); planter(p, u, 0.1, W * 0.7, 0.1, v + u); });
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
    for (const y of [0.25, 0.33, 0.41, 0.49]) p.box(0, y, -0.24, L * 0.94, 0.006, 0.1, "trim"); for (const u of across(long * 7, -L * 0.47, L * 0.47)) { p.box(u, 0.25, -0.24, 0.006, 0.24, 0.1, "trim", 0.8); for (const y of [0.256, 0.336, 0.416]) if ((v * 77 + u * 13 + y * 29 + 9) % 1 > 0.4) p.box(u + 0.06, y, -0.23, 0.08, 0.02 + 0.03 * ((u * 31 + y * 7 + 99) % 1), 0.07, "paper", 0.75 + 0.3 * ((u * 17 + y + 9) % 1)); }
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
  // Restaurant, the kitchen: ovens under their hoods, sinks under a rack of plates; and the door of the cold room in the store.
  ovens: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.5), n = long * 2, W = L / n;
    p.panel(0, 0.42, -D + 0.012, L, 0.84, "tile"); for (const y of [0.12, 0.24, 0.36, 0.48, 0.6, 0.72]) p.panel(0, y, -D + 0.0135, L, 0.005, "tileJoint");
    p.box(0, 0.5, -D + 0.13, L, 0.03, 0.26, "steel", 2.0); p.box(0, 0.53, -D + 0.1, L * 0.94, 0.09, 0.18, "steel", 1.5); each(across(long, -L / 2, L / 2), (u) => p.box(u, 0.62, -D + 0.07, 0.16, 0.44, 0.11, "steel", 1.2)); p.lit(0, 0.495, -D + 0.262, "w", L * 0.9, 0.008, "cool", 0.9);
    each(across(n, -L / 2, L / 2), (u, i) => { const tall = (i + Math.floor(v * 3)) % 3 === 0, high = tall ? 0.38 : 0.1; p.box(u, 0.012, -D + 0.14, W - 0.02, high, 0.22, "steel", tall ? 1.35 : 1.15); for (const y of tall ? [0.06, 0.18, 0.3] : [0.05]) { p.box(u, y - 0.032, -D + 0.2515, W - 0.08, 0.075, 0.004, "dark"); p.box(u, y + 0.05, -D + 0.258, W - 0.08, 0.007, 0.012, "steel", 2.1); } if (!tall) for (const a of [-0.09, 0.09]) { p.cyl(u + a, 0.112, -D + 0.14, 0.055, 0.005, "dark"); if (twig(v, i + a) > 0.4) p.cyl(u + a, 0.117, -D + 0.14, 0.048, 0.075, twig(v, i) > 0.6 ? "copper" : "steel", 1.6); } });
    for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.1, "cool", 0.65, 1.8);
  },
  sinks: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.4);
    p.panel(0, 0.42, -D + 0.012, L, 0.84, "tile"); for (const y of [0.12, 0.24, 0.36, 0.48, 0.6, 0.72]) p.panel(0, y, -D + 0.0135, L, 0.005, "tileJoint");
    p.box(0, 0, -D + 0.13, L, 0.086, 0.2, "steel", 1.1); p.box(0, 0.086, -D + 0.13, L + 0.01, 0.007, 0.22, "steel", 1.9); each(across(long * 2, -L / 2, L / 2), (u, i) => { p.box(u, 0.0935, -D + 0.14, 0.24, 0.002, 0.13, "dark"); p.box(u, 0.095, -D + 0.14, 0.2, 0.002, 0.1, "water", 0.8); p.cyl(u, 0.093, -D + 0.05, 0.009, 0.1, "steel", 2.0); p.box(u, 0.185, -D + 0.08, 0.012, 0.009, 0.07, "steel", 2.0);
      p.box(u, 0.33, -D + 0.07, 0.36, 0.007, 0.1, "steel", 1.8); each(across(8, u - 0.16, u + 0.16), (a, k) => { if (twig(v, i * 8 + k) > 0.25) p.box(a, 0.337, -D + 0.07, 0.008, 0.07, 0.075, "paper", 1.15); }); });
    p.lit(0, 0.6, -D + 0.02, "w", L * 0.8, 0.016, "cool", 0.9); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.1, "cool", 0.6, 1.6);
  },
  coldroom: (p, { long, deep }) => {
    const L = long - 0.14, D = Math.min(deep, 0.3);
    p.box(0, 0, -D + 0.06, L, 0.86, 0.08, "white", 0.85); each(across(long * 4 + 1, -L / 2, L / 2), (u) => p.box(u, 0, -D + 0.102, 0.008, 0.86, 0.004, "steel", 0.9));
    p.box(0, 0.01, -D + 0.12, 0.62, 0.6, 0.05, "white", 1.15); for (const s of [-1, 1]) p.box(s * 0.33, 0, -D + 0.12, 0.03, 0.64, 0.06, "steel", 1.6); p.box(0, 0.61, -D + 0.12, 0.69, 0.03, 0.06, "steel", 1.6); p.box(0.2, 0.3, -D + 0.155, 0.16, 0.025, 0.025, "steel", 2.1); for (const y of [0.14, 0.5]) p.box(-0.27, y, -D + 0.15, 0.1, 0.03, 0.012, "steel", 1.9);
    p.box(0.52, 0.42, -D + 0.11, 0.14, 0.11, 0.02, "dark"); p.lit(0.52, 0.48, -D + 0.1215, "w", 0.1, 0.05, "cool", 0.7); p.lit(0, 0.72, -D + 0.104, "w", 0.6, 0.02, "cool", 0.9); p.pool(0, 0.12, "cool", 0.9, 2.0);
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
    p.panel(0, 0.45, -deep + 0.012, L, 0.9, "band"); if (p.open) p.lit(0, 0.34, -deep + 0.016, "w", L * 0.9, 0.5, "street", 0.5); else for (let k = 0; k < 9; k++) p.box(0, 0.1 + k * 0.06, -deep + 0.03, L * 0.94, 0.02, 0.014, "steel", 1.4); p.lit(0, 0.72, -deep + 0.03, "w", L * 0.8, 0.02, "strip");
    each(across(long * 2, -L / 2, L / 2), (u, i) => { p.box(u, 0, -0.26, 0.13, 0.09, 0.62, "white", 0.9); p.box(u, 0.09, -0.36, 0.1, 0.006, 0.4, "dark"); p.box(u, 0.012, 0.052, 0.12, 0.024, 0.003, "rail"); p.box(u, 0.09, -0.06, 0.08, 0.06, 0.07, "steel", 1.3); p.lit(u, 0.13, -0.0235, "w", 0.06, 0.03, "screen", i % 3 && !p.open ? 0.35 : 0.8); p.box(u + 0.06, 0.09, -0.12, 0.012, 0.24, 0.012, "steel", 1.6); p.box(u + 0.06, 0.32, -0.12, 0.1, 0.09, 0.024, i % 3 && !p.open ? "steel" : "white", 1.2); p.letter(u + 0.06, 0.365, -0.106, 0.08, String(i + 1), i % 3 && !p.open ? "white" : "dark"); if (i % 2) chair(p, u + 0.15, -0.18, 1); });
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
      const n = Math.max(2, Math.round(long1 / 0.3)); each(across(n, -long1 / 2 + 0.03, long1 / 2 - 0.03), (a, i) => { const door = i % 3 === 1; if (door && p.open) { p.lit(u + a, 0.195, mid + W / 2 + 0.0065, "w", 0.18, 0.22, "carLight", 1); for (const s of [-1, 1]) p.box(u + a + s * 0.13, 0.075, mid + W / 2 + 0.005, 0.08, 0.24, 0.01, "steel", 1.5); p.pool(u + a, 0.1, "carGlow", 0.5, 1.6); } else if (door) { p.box(u + a, 0.075, mid + W / 2 + 0.003, 0.22, 0.24, 0.008, "steel", 1.5); for (const s of [-1, 1]) p.lit(u + a + s * 0.05, 0.235, mid + W / 2 + 0.0085, "w", 0.07, 0.1, "carLight", 0.75); p.box(u + a, 0.075, mid + W / 2 + 0.008, 0.006, 0.24, 0.002, "dark"); } else p.lit(u + a, 0.24, mid + W / 2 + 0.0015, "w", 0.24, 0.1, "carLight", 0.85); });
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
    each(across(n, -L / 2, L / 2), (u, i) => { p.box(u, 0, -0.2, 0.09, 0.13, 0.42, "steel", 1.2); p.box(u, 0.13, -0.2, 0.1, 0.014, 0.44, "lineA"); p.box(u, 0.04, 0.012, 0.07, 0.06, 0.004, "dark"); if (i < n - 1 && !p.open) p.box(u + L / n / 2, 0.03, -0.2, L / n - 0.1, 0.09, 0.012, "glassP"); p.lit(u, 0.1, 0.0125, "w", 0.05, 0.03, p.open || i % 4 === 1 ? "pale" : "screen", 0.7); });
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
  // Bank: windows of brass over a long counter, a lamp behind each, a few shut.
  grille: (p, { long, deep, v }) => {
    const L = long - 0.14, n = long * 2, W = L / n;
    p.panel(0, 0.52, -deep + 0.012, L, 1.04, "wood", 0.9); p.box(0, 0, -deep + 0.07, L, 0.22, 0.12, "wood", 1.2); for (const u of across(n * 2, -L / 2, L / 2)) { p.box(u, 0.03, -deep + 0.133, W / 2 - 0.03, 0.16, 0.004, "wood", 1.6); p.box(u, 0.1, -deep + 0.138, 0.016, 0.016, 0.008, "brass"); } p.flat(0, -deep / 2, L, deep, "marbleDark", 1, 0.004);
    p.box(0, 0, -0.02, L, 0.02, 0.2, "marbleDark"); p.box(0, 0.02, -0.02, L, 0.09, 0.16, "marble", 0.85); p.box(0, 0.11, -0.02, L + 0.02, 0.014, 0.21, "marble", 1.15); p.box(0, 0.5, -0.05, L, 0.07, 0.07, "wood", 1.5); p.box(0, 0.57, -0.05, L + 0.02, 0.014, 0.1, "brass"); p.box(0, 0.29, -0.05, L, 0.014, 0.022, "brass", 1.2);
    each(across(n, -L / 2, L / 2), (u, i) => {
      const shut = !p.open && twig(v, i) < 0.3; p.box(u, 0.03, 0.062, W - 0.08, 0.066, 0.004, "marbleDark", 1.15); for (const s of [-1, 1]) p.box(u + (s * W) / 2, 0.124, -0.05, 0.026, 0.38, 0.03, "brass", 0.95);
      if (shut) { p.box(u, 0.13, -0.055, W - 0.03, 0.37, 0.012, "wood", 1.7); for (const y of [0.18, 0.26, 0.34, 0.42]) p.box(u, y, -0.047, W - 0.05, 0.008, 0.008, "wood", 1.1); } else { for (const a of across(8, u - W / 2 + 0.02, u + W / 2 - 0.02)) p.box(a, 0.3, -0.05, 0.007, 0.2, 0.007, "brass", 1.3); p.box(u, 0.124, -0.16, 0.02, 0.05, 0.02, "brass"); p.box(u, 0.17, -0.16, 0.13, 0.024, 0.05, "lampGreen"); p.lit(u, 0.168, -0.134, "w", 0.12, 0.01, "warm"); p.pool(u, -0.16, "warm", 0.4, 2.6); p.halo(u, 0.2, -0.13, "warm", 0.09, 0.05); }
      p.box(u, 0.505, -0.013, 0.09, 0.06, 0.004, "brass", 1.2); p.letter(u, 0.535, -0.009, 0.055, String((i % 9) + 1), "marbleDark", 1); p.box(u + 0.08, 0.124, 0.05, 0.06, 0.004, 0.04, "paper");
    });
    p.lit(0, 0.92, -deep + 0.016, "w", L * 0.9, 0.02, "warm", 0.9); for (const u of across(long, -L / 2, L / 2)) { p.disc(u, 0.76, -deep + 0.02, 0.1, "brass", 0.9, 0.01); p.glyph(u, 0.76, -deep + 0.028, 0.12, (v + u * 0.37 + 5) % 1, "marbleDark", 1); p.pool(u, 0.16, "warm", 0.75, 2.4); }
  },
  // Little doors of brass from floor to ceiling, one of them open.
  deposit: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.4), n = long * 6, W = L / n;
    p.panel(0, 0.5, -D, L, 1, "marbleDark"); p.box(0, 0, -D + 0.05, L, 0.05, 0.1, "marble"); p.box(0, 0.05, -D + 0.04, L, 0.72, 0.08, "brass", 0.55); p.box(0, 0.77, -D + 0.05, L + 0.01, 0.03, 0.11, "marble", 1.1);
    for (let r = 0; r < 8; r++) each(across(n, -L / 2, L / 2), (u, i) => { const h = twig(v + r * 0.37, i); p.box(u, 0.06 + r * 0.088, -D + 0.083, W - 0.014, 0.076, 0.006, "brass", 0.85 + 0.35 * h); p.panel(u + W * 0.22, 0.099 + r * 0.088, -D + 0.088, 0.014, 0.014, "marbleDark"); });
    p.box(-L * 0.2, 0.32, -D + 0.17, W - 0.02, 0.05, 0.17, "steel", 1.3); p.box(-L * 0.2, 0.366, -D + 0.17, W - 0.04, 0.008, 0.15, "paper", 0.8); p.box(L * 0.15, 0.09, 0.1, 0.5, 0.012, 0.18, "leather", 1.5); for (const s of [-1, 1]) p.box(L * 0.15 + s * 0.2, 0, 0.1, 0.03, 0.09, 0.14, "wood"); p.box(L * 0.15, 0.102, 0.1, 0.13, 0.03, 0.08, "steel", 1.4);
    p.lit(0, 0.86, -D + 0.01, "w", L * 0.8, 0.018, "warm"); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.04, "warm", 0.62, 2.2);
  },
  // Columns of marble, a large clock between them that says when they shut.
  pillars: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.5);
    p.panel(0, 0.5, -D, L, 1, "marble", 0.62); p.box(0, 0.78, -D + 0.08, L, 0.14, 0.18, "marble", 0.95); p.box(0, 0.92, -D + 0.09, L + 0.02, 0.03, 0.22, "marble", 1.2); p.box(0, 0, -D + 0.09, L, 0.04, 0.2, "marbleDark");
    for (const u of across(long + 1, -L / 2 - 0.12, L / 2 + 0.12)) { p.box(u, 0.04, -D + 0.1, 0.17, 0.03, 0.17, "marble", 1.1); p.cyl(u, 0.07, -D + 0.1, 0.066, 0.66, "marble", 1.05); p.box(u, 0.73, -D + 0.1, 0.17, 0.05, 0.17, "brass", 1.1); }
    each(across(long, -L / 2, L / 2), (u, i) => { if (i % 2 === 0) { p.disc(u, 0.5, -D + 0.02, 0.17, "brass", 1, 0.02); p.disc(u, 0.5, -D + 0.034, 0.145, "paper", 1.05); p.bar(u, 0.5, u + 0.05, 0.57, -D + 0.04, 0.014, 0.004, "dark"); p.bar(u, 0.5, u - 0.02, 0.61, -D + 0.042, 0.009, 0.004, "dark"); for (let k = 0; k < 12; k++) p.box(u + Math.sin(k * 0.5236) * 0.12, 0.492 + Math.cos(k * 0.5236) * 0.12, -D + 0.04, 0.012, 0.016, 0.003, "dark"); } else { p.box(u, 0.3, -D + 0.012, 0.3, 0.34, 0.012, "brass", 0.8); p.glyph(u, 0.47, -D + 0.02, 0.24, v, "marbleDark", 1); } planter(p, u, 0.06, 0.34, 0.14, v + i); p.pool(u, 0.1, "warm", 0.7, 2.6); p.halo(u, 0.72, -D + 0.05, "warm", 0.1, 0.1, 0.3); });
  },
  // The strong-room: a round door as high as the wall, shut, its bolts and its wheel.
  vault: (p, { long, deep, v }) => {
    const L = long - 0.12, back = -deep + 0.03, y = 0.5;
    p.panel(0, 0.54, -deep + 0.012, L, 1.08, "steel", 0.85); for (const u of across(long * 3, -L / 2, L / 2)) for (const a of [0.12, 0.96]) p.disc(u, a, -deep + 0.018, 0.016, "steel", 1.7);
    p.disc(0, y, back + 0.03, 0.5, "steel", 0.65, 0.08); p.disc(0, y, back + 0.09, 0.45, "steel", 1.7, 0.08); p.disc(0, y, back + 0.15, 0.39, "steel", 1.15, 0.07); p.disc(0, y, back + 0.19, 0.31, "steel", 1.8, 0.03); p.disc(0, y, back + 0.208, 0.26, "steel", 1.25, 0.012);
    for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6; p.disc(Math.cos(a) * 0.35, y + Math.sin(a) * 0.35, back + 0.19, 0.022, "brass", 1.2, 0.03); }
    for (let k = 0; k < 5; k++) { const a = (k * 2 * Math.PI) / 5 + 0.3; p.bar(0, y, Math.cos(a) * 0.2, y + Math.sin(a) * 0.2, back + 0.25, 0.022, 0.02, "brass", 1.2); p.disc(Math.cos(a) * 0.2, y + Math.sin(a) * 0.2, back + 0.25, 0.026, "brass", 1.4, 0.04); } p.disc(0, y, back + 0.25, 0.06, "brass", 1.1, 0.05); p.disc(0, y, back + 0.28, 0.035, "steel", 1.8, 0.02); p.disc(-0.02, 0.86, back + 0.12, 0.05, "brass", 1, 0.02);
    for (const a of [0.24, 0.76]) { p.box(-0.5, a - 0.05, back + 0.12, 0.16, 0.1, 0.12, "steel", 1.5); p.cyl(-0.56, a - 0.08, back + 0.14, 0.035, 0.16, "brass", 0.9); }
    p.box(0, 0, 0.02, 0.9, 0.012, 0.3, "steel", 1.3); for (const s of [-1, 1]) p.box(s * (L / 2 - 0.28), 0, back + 0.13, 0.28, 0.09, 0.16, "leather"); for (const s of [-1, 1]) { p.box(s * (L / 2 - 0.2), 0.62, back + 0.02, 0.06, 0.12, 0.05, "brass"); p.lit(s * (L / 2 - 0.2), 0.62, back + 0.047, "w", 0.04, 0.09, "warm"); p.halo(s * (L / 2 - 0.2), 0.63, back + 0.06, "warm", 0.1); p.pool(s * 0.6, 0.05, "warm", 0.6, 2.4); }
    p.pool(0, -0.1, "white", 0.7, 3.2); for (let k = 0; k < 3; k++) p.box(L / 2 - 0.36 + 0.1 * k, 0, 0.12 - 0.03 * (k % 2), 0.1, 0.07, 0.09, "sack", 0.9 + 0.12 * k, v + k);
  },
  // Archive: a wall of small drawers, a ladder that runs along it on a rail.
  drawers: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.5), n = Math.round(L / 0.125), W = L / n, a = L * (0.3 - 0.6 * v);
    p.panel(0, 0.52, -D, L, 1.04, "wood", 0.7); p.box(0, 0, -D + 0.09, L, 0.06, 0.18, "wood", 0.8); p.box(0, 0.06, -D + 0.07, L, 0.76, 0.14, "wood", 0.95); p.box(0, 0.82, -D + 0.09, L + 0.01, 0.04, 0.2, "wood", 1.7);
    for (let r = 0; r < 9; r++) each(across(n, -L / 2, L / 2), (u, i) => { p.box(u, 0.07 + r * 0.083, -D + 0.143, W - 0.013, 0.07, 0.006, "wood", 1.55 + 0.35 * twig(v + r * 0.29, i)); p.panel(u, 0.113 + r * 0.083, -D + 0.148, W * 0.5, 0.022, "paper", 0.95); });
    for (const [u, y] of [[-L * 0.32, 0.318], [L * 0.12, 0.485], [L * 0.36, 0.236]]) { p.box(u, y, -D + 0.21, W - 0.02, 0.055, 0.14, "wood", 1.5); p.box(u, y + 0.055, -D + 0.21, W - 0.04, 0.006, 0.12, "paper"); }
    each(across(long * 2, -L / 2, L / 2), (u, i) => { p.box(u, 0.86, -D + 0.1, 0.13, 0.12, 0.02, "file"); p.letter(u, 0.92, -D + 0.112, 0.1, String.fromCharCode(65 + ((i + Math.floor(v * 20)) % 26)), "dark", 1); }); p.lie(0, 0.78, -D + 0.17, L, 0.01, "brass"); for (const s of [-1, 1]) p.box(a + s * 0.07, 0, -D + 0.26, 0.014, 0.8, 0.02, "brass", 1.2); for (let k = 0; k < 9; k++) p.box(a, 0.05 + k * 0.083, -D + 0.26, 0.14, 0.012, 0.026, "wood", 2);
    for (const u of across(long, -L / 2, L / 2)) { p.lit(u, 1.0, -D + 0.02, "w", 0.4, 0.018, "warm"); p.pool(u, 0.02, "warm", 0.62, 1.9); }
  },
  // Shelves that go into the wall, end on, each with its number.
  filewall: (p, { long, deep, v }) => {
    const L = long - 0.14, n = long * 3, W = L / n;
    p.panel(0, 0.5, -deep + 0.012, L, 1, "shade"); p.flat(0, -deep / 2, L, deep, "border", 1, 0.004);
    each(across(n, -L / 2, L / 2), (u, i) => { const K = W * 0.56; p.box(u, 0, -deep / 2 + 0.02, K, 0.78, deep - 0.1, "cabinet", 0.9 + 0.12 * (i % 2)); p.box(u, 0.78, -deep / 2 + 0.02, K + 0.02, 0.014, deep - 0.08, "cabinet", 1.4); p.box(u, 0.5, -0.024, K * 0.7, 0.13, 0.006, "paper"); p.letter(u, 0.565, -0.019, 0.1, String((i + Math.floor(v * 9)) % 10), "dark", 1); p.disc(u, 0.26, -0.02, 0.05, "steel", 1.7); p.disc(u, 0.26, -0.016, 0.038, "cabinet", 0.7); p.box(u, 0.254, -0.012, 0.11, 0.011, 0.006, "steel", 1.8); p.box(u, 0.205, -0.012, 0.011, 0.11, 0.006, "steel", 1.8); for (let k = 0; k < 5; k++) p.box(u, 0.794, -0.1 - k * 0.1, K * 0.7, 0.05 + 0.04 * twig(v, k + i), 0.07, k % 2 ? "file" : "carton", 0.9 + 0.2 * twig(v, k * 3 + i)); });
    for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.1, "cool", 0.6, 1.4); p.lit(0, 0.96, -deep + 0.02, "w", L * 0.7, 0.014, "cool", 0.7);
  },
  // Maps in rolls, their round ends in a rack; a table to spread one on.
  rolls: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.42), n = Math.round(L / 0.125);
    p.panel(0, 0.5, -D, L, 1, "wood", 0.7); p.box(0, 0, -D + 0.1, L, 0.16, 0.2, "wood", 1.1); for (const u of across(long * 2, -L / 2, L / 2)) for (const y of [0.02, 0.09]) { p.box(u, y, -D + 0.202, L / (long * 2) - 0.03, 0.06, 0.006, "wood", 1.6); p.box(u, y + 0.024, -D + 0.208, 0.06, 0.01, 0.006, "brass"); }
    for (let r = 0; r <= 6; r++) p.box(0, 0.16 + r * 0.1, -D + 0.09, L, 0.01, 0.18, "wood", 1.6); each(across(long * 2 + 1, -L / 2 - 0.2, L / 2 + 0.2), (u) => p.box(Math.max(-L / 2, Math.min(L / 2, u)), 0.16, -D + 0.09, 0.016, 0.61, 0.18, "wood", 1.4));
    for (let r = 0; r < 6; r++) each(across(n, -L / 2 + 0.02, L / 2 - 0.02), (u, i) => { const h = twig(v + r * 0.31, i); if (h > 0.18) { p.disc(u, 0.212 + r * 0.1, -D + 0.17 + 0.05 * h, 0.044, h > 0.82 ? "bookB" : "paper", 0.75 + 0.35 * h); p.disc(u, 0.212 + r * 0.1, -D + 0.187 + 0.05 * h, 0.014, "dark"); } });
    for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.06, "warm", 0.6, 1.7); p.lit(0, 0.84, -D + 0.02, "w", L * 0.7, 0.014, "warm");
  },
  // What may not be read stands behind bars, under one lamp, with a lock on it.
  cage: (p, { long, deep, v }) => {
    const L = long - 0.12, D = deep, n = Math.round(L / 0.075);
    p.panel(0, 0.5, -D + 0.012, L, 1, "shade"); for (const y of [0.02, 0.17, 0.32, 0.47]) { p.box(0, y, -D + 0.12, L - 0.1, 0.012, 0.18, "steel", 1.2); each(across(long * 7, -L / 2 + 0.08, L / 2 - 0.08), (u, i) => { const h = twig(v + y, i); if (h > 0.2) p.box(u, y + 0.012, -D + 0.13, 0.1, 0.07 + 0.045 * h, 0.13, h > 0.75 ? "bookB" : "file", 0.85 + 0.35 * h); }); }
    for (const u of across(n, -L / 2, L / 2)) p.box(u, 0, -0.06, 0.01, 0.76, 0.01, "steel", 1.7); for (const y of [0, 0.19, 0.38, 0.57, 0.75]) p.box(0, y, -0.06, L, 0.016, 0.016, "steel", 1.5); for (const u of across(Math.round(L / 0.3) + 1, -L / 2, L / 2)) p.box(u, 0.76, -D / 2, 0.012, 0.012, D - 0.1, "steel", 1.6);
    for (const s of [-1, 1]) p.box(s * 0.17, 0, -0.045, 0.026, 0.68, 0.034, "steel", 2); p.box(0, 0.665, -0.045, 0.36, 0.026, 0.034, "steel", 2); p.box(0, 0.33, -0.045, 0.34, 0.03, 0.026, "steel", 2); p.box(0.135, 0.27, -0.022, 0.06, 0.055, 0.03, "brass", 1.2); p.box(0.135, 0.325, -0.022, 0.036, 0.03, 0.012, "steel", 2); p.box(0, 0.5, -0.03, 0.2, 0.1, 0.01, "file"); p.glyph(0, 0.55, -0.024, 0.08, v, "dark", 1);
    p.box(-0.35, 0.075, 0.12, 0.34, 0.012, 0.14, "wood", 1.6); for (const s of [-1, 1]) p.box(-0.35 + s * 0.14, 0, 0.12, 0.02, 0.075, 0.12, "wood"); for (const t of [-1, 1]) p.box(-0.35 + t * 0.03, 0.087, 0.12, 0.055, 0.008, 0.08, "paper"); p.lit(0, 0.68, -D + 0.02, "w", 0.5, 0.02, "warm"); p.pool(0, -D + 0.3, "warm", 0.7, 3.6); p.pool(0, 0.12, "warm", 0.6, 2.0); p.halo(0, 0.68, -D + 0.05, "warm", 0.09, 0.2);
  },
  // Department store: a moving stair that stands still, seen from its side, light under its rail.
  escalator: (p, { long, deep }) => {
    const L = long - 0.14, u0 = -L / 2 + 0.34, u1 = L / 2 - 0.3, y0 = 0.05, y1 = 0.8, n = Math.round((u1 - u0) / 0.085), mid = -deep / 2 - 0.02, D = 0.3, front = mid + D / 2, at = (t) => [u0 + (u1 - u0) * t, y0 + (y1 - y0) * t];
    p.panel(0, 0.54, -deep + 0.012, L, 1.08, "band", 1.15); p.box(0, 0, -deep / 2 + 0.04, L, 0.03, deep + 0.08, "plinth", 0.75);
    for (let i = 0; i < n; i++) { const [u, y] = at((i + 0.5) / n), W = (u1 - u0) / n; p.box(u, 0.03, mid, W, y - 0.05, D - 0.02, "plinth", 0.7 + 0.1 * (i % 2)); p.box(u, y - 0.02, mid, W + 0.004, 0.03, D - 0.05, "stepC"); p.box(u + W / 2 - 0.006, y + 0.01, mid, 0.01, 0.004, D - 0.05, "stripe"); }
    for (const [w, k] of [[front, 1], [mid - D / 2, 0.8]]) { p.bar(u0 - 0.04, y0 - 0.01, u1 + 0.04, y1 + 0.005, w, 0.1, 0.016, "steel", 1.7 * k); p.bar(u0 - 0.02, y0 + 0.11, u1 + 0.02, y1 + 0.11, w, 0.13, 0.008, "glassP", 0.9 * k); p.bar(u0 - 0.06, y0 + 0.175, u1 + 0.06, y1 + 0.195, w, 0.026, 0.034, "railC", 1); for (const [u, y, s] of [[u0, y0, -1], [u1, y1, 1]]) { p.box(u + s * 0.12, y - 0.02, w, 0.22, 0.05, 0.02, "steel", 1.6 * k); p.box(u + s * 0.1, y + 0.03, w, 0.17, 0.14, 0.008, "glassP", 0.9 * k); p.box(u + s * 0.11, y + 0.165, w, 0.21, 0.024, 0.034, "railC"); p.disc(u + s * 0.215, y + 0.1, w, 0.075, "railC", 1, 0.034); } }
    p.box(u1 + 0.2, 0.03, mid, 0.26, y1 - 0.02, D, "plinth", 0.85); p.box(u0 - 0.15, 0.03, mid, 0.24, 0.02, D, "steel", 1.4); for (let k = 1; k < n; k += 2) { const [u, y] = at((k + 0.5) / n); if (y > 0.22) { p.lit(u, y / 2, front + 0.001, "w", 0.05, Math.min(0.3, y - 0.16), "display", 0.35); } p.lit(u, y + 0.045, front + 0.0095, "w", 0.05, 0.012, "display", 0.9); }
    // A stand with a sign before its foot: it does not go.
    p.box(u0 - 0.13, 0, 0.16, 0.12, 0.012, 0.09, "steel", 1.4); p.box(u0 - 0.13, 0.012, 0.16, 0.01, 0.09, 0.01, "steel", 1.7); p.box(u0 - 0.13, 0.09, 0.165, 0.13, 0.1, 0.01, "plinth", 1.3); p.box(u0 - 0.13, 0.13, 0.172, 0.09, 0.02, 0.003, "railC");
    for (const u of across(long, -L / 2, L / 2)) { p.pool(u, 0.1, "white", 0.8, 2.6); p.pool(u, mid, "white", 0.55, 1.8); p.halo(u, 0.6, -0.1, "white", 0.1, 0.3, 0.2); }
  },
  // Screens one beside the other, all but a few off.
  screens: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.36), n = long * 3, W = L / n;
    p.panel(0, 0.5, -D, L, 1, "band"); p.box(0, 0, -D + 0.12, L, 0.13, 0.24, "plinth", 0.8); p.box(0, 0.13, -D + 0.12, L + 0.01, 0.012, 0.26, "plinth", 1.25);
    for (let r = 0; r < 4; r++) each(across(n, -L / 2, L / 2), (u, i) => { const h = twig(v + r * 0.23, i), y = 0.18 + r * 0.2; p.box(u, y, -D + 0.03, W - 0.014, 0.185, 0.04, "dark", 1.2); if (h > 0.62) { p.lit(u, y + 0.093, -D + 0.0515, "w", W - 0.04, 0.16, h > 0.8 ? "screen" : "display", h > 0.8 ? 0.55 : 0.3); p.glyph(u, y + 0.093, -D + 0.053, 0.12, h * 3, "pale", 0.8); p.pool(u, 0.12, "strip", 0.4, 0.9); } else p.box(u, y + 0.01, -D + 0.051, W - 0.04, 0.165, 0.002, "dark", 1.7); });
    each(across(long * 3, -L / 2, L / 2), (u, i) => { if (i % 2) p.box(u, 0.142, -D + 0.14, 0.14, 0.05, 0.1, "dark", 1.7); else p.box(u, 0.142, -D + 0.14, 0.09, 0.025, 0.06, "plinth", 1.4); });
  },
  // One thing to a lit shelf: shoes, bags.
  shoewall: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.34), n = long * 5;
    p.lit(0, 0.5, -D + 0.012, "w", L, 0.8, "display", 0.3); p.box(0, 0, -D + 0.1, L, 0.08, 0.2, "plinth", 0.8); p.box(0, 0.9, -D + 0.08, L, 0.06, 0.16, "plinth", 1.1); for (const u of across(long * 2 + 1, -L / 2 - 0.2, L / 2 + 0.2)) p.box(Math.max(-L / 2, Math.min(L / 2, u)), 0.08, -D + 0.07, 0.018, 0.82, 0.12, "plinth", 1.1);
    for (let r = 0; r < 5; r++) { const y = 0.1 + r * 0.16; p.box(0, y, -D + 0.08, L, 0.012, 0.13, "plinth", 1.3); each(across(n, -L / 2, L / 2), (u, i) => { const h = twig(v + r * 0.31, i), c = DRESS[(Math.floor(i / 3) + r + Math.floor(v * 6)) % DRESS.length]; if (h < 0.15) return; if (r % 2) { p.box(u, y + 0.012, -D + 0.08, 0.075, 0.06, 0.05, c, 0.8 + 0.4 * h); p.box(u, y + 0.072, -D + 0.08, 0.04, 0.026, 0.008, c, 0.7); } else for (const s of [-1, 1]) { p.box(u + s * 0.02, y + 0.012, -D + 0.09, 0.028, 0.018, 0.075, c, 0.8 + 0.4 * h); p.box(u + s * 0.02, y + 0.03, -D + 0.07, 0.026, 0.02, 0.035, c, 1 + 0.4 * h); } }); }
    p.box(0, 0.045, 0.12, L * 0.6, 0.025, 0.12, "cloth", 1.1); p.box(0, 0, 0.12, L * 0.5, 0.045, 0.08, "steel", 1.3); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.1, "white", 0.7, 2.6);
  },
  // Cabins with curtains, a mirror where one stands open.
  fitting: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.6), n = long * 2, W = L / n, c = DRESS[Math.floor(v * 6) % DRESS.length];
    p.panel(0, 0.4, -D, L, 0.8, "plinth", 0.7); for (let i = 0; i <= n; i++) p.box(-L / 2 + i * W, 0, -D / 2, 0.026, 0.62, D - 0.04, "plinth", 0.95); p.box(0, 0.62, -0.05, L, 0.05, 0.06, "plinth", 1.2); p.lie(0, 0.58, -0.05, L, 0.008, "brass");
    each(across(n, -L / 2, L / 2), (u, i) => { const open = twig(v, i) > 0.6, folds = open ? 3 : 8; for (let k = 0; k < folds; k++) p.box(u - W / 2 + 0.03 + ((k + 0.5) * (open ? W * 0.3 : W - 0.06)) / folds, 0.03, -0.05 + 0.014 * (k % 2), 0.04, 0.55, 0.026, c, 0.8 + 0.35 * (k % 2)); if (open) { p.box(u + 0.05, 0.08, -D + 0.02, W * 0.5, 0.46, 0.012, "steel", 1.6); p.lit(u + 0.05, 0.31, -D + 0.0275, "w", W * 0.44, 0.42, "display", 0.4); p.cyl(u + 0.06, 0, -D / 2, 0.05, 0.05, "leather", 1.5); p.pool(u, -0.2, "white", 0.5, 2.4); } p.glyph(u, 0.645, -0.018, 0.045, (v + i * 0.3) % 1, "dark", 1); });
    for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.14, "white", 0.6, 2);
  },
  // Where the goods come up: two leaves of steel, a crack of light, the arrows over them.
  goodslift: (p, { long, deep, v }) => {
    const L = long - 0.12, D = Math.min(deep, 0.6);
    p.panel(0, 0.52, -D, L, 1.04, "band", 0.9); p.box(0, 0, -D + 0.05, 1.16, 0.9, 0.08, "steel", 0.8); p.lit(0, 0.4, -D + 0.093, "w", 0.98, 0.76, "display", 0.75); for (const s of [-1, 1]) { p.box(s * 0.285, 0.02, -D + 0.11, 0.47, 0.77, 0.03, "steel", 1.45); for (const y of [0.12, 0.34, 0.56]) p.box(s * 0.285, y, -D + 0.127, 0.4, 0.16, 0.006, "steel", 1.7); p.box(s * 0.09, 0.3, -D + 0.135, 0.02, 0.2, 0.02, "brass"); p.box(s * 0.56, 0, -D + 0.12, 0.07, 0.86, 0.07, "steel", 1.9); }
    p.box(0, 0.8, -D + 0.12, 1.19, 0.1, 0.07, "steel", 1.6); p.box(0, 0.815, -D + 0.158, 0.4, 0.07, 0.004, "dark"); for (const [u, k] of [[-0.1, 0.9], [0.1, 0.25]]) for (let r = 0; r < 4; r++) p.lit(u, k > 0.5 ? 0.83 + r * 0.013 : 0.869 - r * 0.013, -D + 0.1615, "w", 0.075 - r * 0.02, 0.011, "display", k);
    for (let k = 0; k < 9; k++) p.flat(-0.48 + k * 0.12, -D + 0.24, 0.06, 0.1, "stripe", 1, 0.004); p.box(0.7, 0.2, -D + 0.02, 0.1, 0.16, 0.03, "steel", 1.8); for (const y of [0.24, 0.31]) p.lit(0.7, y, -D + 0.0365, "w", 0.034, 0.034, "display", 0.9);
    const s = L / 2 - 0.28; for (const a of [-1, 1]) p.box(-s + a * 0.13, 0, 0.02, 0.012, 0.2, 0.17, "steel", 1.6); p.box(-s, 0.02, 0.02, 0.28, 0.014, 0.18, "steel", 1.5); for (let k = 0; k < 4; k++) p.box(-s - 0.05 + 0.11 * (k % 2), 0.034 + 0.085 * Math.floor(k / 2), 0.02, 0.1, 0.08, 0.15, k === 2 ? DRESS[1] : "carton", 1 + 0.1 * k); for (let k = 0; k < 3; k++) p.box(s + 0.02, 0.09 * k, 0.03, 0.2 - 0.03 * k, 0.085, 0.16, "carton", 0.85 + 0.15 * k);
    p.pool(0, 0.02, "white", 0.8, 3.6); p.pool(s, 0.1, "white", 0.5, 1.6); p.halo(0, 0.4, -D + 0.12, "white", 0.1, 0.02, 0.4);
  },
  // Clinic: beds side by side, curtains drawn between them.
  beds: (p, { long, deep, v }) => {
    const L = long - 0.14, n = Math.round(L / 0.62), W = L / n;
    p.panel(0, 0.5, -deep + 0.012, L, 1, "white", 0.72); p.panel(0, 0.3, -deep + 0.016, L, 0.05, "seatB"); p.box(0, 0.6, -deep + 0.03, L, 0.06, 0.05, "white", 1.05); p.lit(0, 0.63, -deep + 0.0565, "w", L - 0.04, 0.024, "soft", 0.9); p.flat(0, -deep / 2, L, deep, "tileFloor", 1, 0.004);
    p.lie(0, 0.56, -0.02, L, 0.009, "steel", 1.8);
    each(across(n, -L / 2, L / 2), (u, i) => {
      const h = twig(v, i), c = i % 2 ? "curtainA" : "curtainB", D = deep - 0.1, z = -D / 2 - 0.04;
      p.box(u, 0.055, z, 0.24, 0.016, D - 0.06, "steel", 1.5); for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(u + a * 0.1, 0, z + (b * (D - 0.14)) / 2, 0.014, 0.055, 0.014, "steel", 1.7); p.box(u, 0.071, z, 0.225, 0.032, D - 0.08, "white", 1.08); p.box(u, 0.103, z - D / 2 + 0.11, 0.15, 0.022, 0.09, "white", 1.25); p.box(u, 0.1, z + 0.08, 0.235, 0.008, D * 0.5, c, 1.05); p.box(u, 0.1055, z - D * 0.13, 0.235, 0.012, 0.05, "white", 1.2); p.box(u, 0.02, -deep + 0.06, 0.26, 0.2, 0.02, "white", 0.95); p.box(u, 0.02, z + D / 2 - 0.02, 0.25, 0.12, 0.014, "white", 0.95);
      p.box(u + 0.2, 0, -deep + 0.1, 0.09, 0.09, 0.1, "white", 1); p.cyl(u + 0.2, 0.09, -deep + 0.1, 0.012, 0.03, "glassP", 1.2); p.box(u - 0.14, 0.34, -deep + 0.06, 0.1, 0.08, 0.05, "dark"); p.lit(u - 0.14, 0.38, -deep + 0.0865, "w", 0.085, 0.06, "soft", h > 0.5 ? 0.5 : 0.12);
      // Between it and the next: folds of cloth on a rail that goes into the wall.
      p.box(u + W / 2, 0.555, -deep / 2, 0.01, 0.01, deep - 0.06, "steel", 1.8); const shut = h > 0.35 ? 9 : 4; for (let k = 0; k < shut; k++) p.box(u + W / 2 + 0.012 * (k % 2 ? 1 : -1), 0.07, -deep + 0.09 + k * 0.065, 0.02, 0.485, 0.05, c, 0.95 + 0.25 * (k % 2)); if (h > 0.62) for (let k = 0; k < 5; k++) p.box(u - W / 2 + 0.06 + k * 0.05, 0.07, -0.02 + 0.012 * (k % 2), 0.04, 0.485, 0.018, c, 0.95 + 0.25 * (k % 2));
      p.pool(u, z, "soft", 0.55, 2.8); p.pool(u, 0.12, "soft", 0.6, 1.8);
    });
  },
  // The ring one is pushed through, its table before it, a desk with a screen at the side.
  scanner: (p, { long, deep }) => {
    const L = long - 0.12, y = 0.42, w = -0.36;
    p.panel(0, 0.52, -deep + 0.012, L, 1.04, "white", 0.7); p.panel(0, 0.98, -deep + 0.016, L, 0.06, "seatB"); p.flat(0, -deep / 2, L, deep, "tileFloor", 1, 0.004); p.box(0, 0, w, 0.62, 0.1, 0.24, "white", 0.85);
    p.disc(0, y, w, 0.38, "white", 0.95, 0.26); p.disc(0, y, w + 0.134, 0.345, "white", 1.15, 0.014); p.disc(0, y, w + 0.144, 0.235, "seatB", 1, 0.012); p.disc(0, y, w + 0.153, 0.2, "dark", 1, 0.01); p.disc(0, y, w + 0.16, 0.15, "dark", 0.6, 0.006); for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; p.lit(Math.cos(a) * 0.29, y + Math.sin(a) * 0.29, w + 0.153, "w", 0.05, 0.016, "soft", 0.9); }
    p.box(0, 0.02, 0.12, 0.13, 0.2, 0.26, "white", 0.85); p.box(0, 0.29, -0.02, 0.2, 0.03, 0.56, "white", 1.15); p.box(0, 0.32, 0, 0.15, 0.014, 0.5, "seatA"); p.box(0, 0.334, 0.18, 0.1, 0.02, 0.07, "white", 1.25);
    const s = L / 2 - 0.2; p.box(s, 0, -0.3, 0.26, 0.09, 0.26, "white", 0.9); p.box(s, 0.09, -0.3, 0.3, 0.01, 0.28, "seatB"); p.box(s, 0.12, -0.38, 0.2, 0.13, 0.012, "dark"); p.lit(s, 0.185, -0.373, "w", 0.18, 0.11, "soft", 0.5); chair(p, s, -0.08, -1, "seatA");
    p.box(-s, 0, -0.42, 0.26, 0.42, 0.2, "white", 0.95); p.lit(-s, 0.33, -0.319, "w", 0.16, 0.05, "soft", 0.6); for (const a of [0.06, 0.16]) p.box(-s, a, -0.319, 0.22, 0.08, 0.004, "white", 1.2);
    p.pool(0, 0.08, "soft", 0.8, 3.0); for (const a of [-s, s]) p.pool(a, 0.0, "soft", 0.6, 1.9); p.halo(0, y, w + 0.18, "soft", 0.16, 0, 0.35);
  },
  // Pictures of bones on lit glass, a counter with basins.
  xray: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.4), n = long * 3, W = L / n;
    p.panel(0, 0.5, -D, L, 1, "white", 0.72); p.box(0, 0, -D + 0.12, L, 0.09, 0.22, "white", 0.95); p.box(0, 0.09, -D + 0.12, L + 0.01, 0.012, 0.25, "seatB"); for (const u of across(long, -L / 2, L / 2)) { p.box(u, 0.102, -D + 0.12, 0.2, 0.002, 0.15, "steel", 1.8); p.box(u, 0.104, -D + 0.12, 0.16, 0.001, 0.11, "dark"); p.box(u, 0.102, -D + 0.035, 0.014, 0.08, 0.014, "steel", 1.9); p.box(u, 0.17, -D + 0.07, 0.012, 0.012, 0.07, "steel", 1.9); p.box(u + 0.2, 0.102, -D + 0.08, 0.04, 0.06, 0.04, "curtainB"); }
    each(across(n, -L / 2, L / 2), (u, i) => { const on = twig(v, i) > 0.3, y = 0.52, b = on ? "dark" : "white"; p.box(u, y - 0.18, -D + 0.02, W - 0.03, 0.36, 0.03, "steel", 1.4); if (on) p.lit(u, y, -D + 0.036, "w", W - 0.06, 0.32, "soft", 0.6); else p.box(u, y - 0.16, -D + 0.036, W - 0.06, 0.32, 0.002, "white", 0.8); if (!on) return; p.box(u, y - 0.12, -D + 0.038, 0.018, 0.24, 0.003, b, 1.6); if (i % 2) for (let k = 0; k < 6; k++) p.box(u, y - 0.08 + k * 0.032, -D + 0.038, 0.13 - 0.012 * Math.abs(k - 2), 0.01, 0.003, b, 1.8); else for (let k = -2; k < 3; k++) p.bar(u, y - 0.03, u + k * 0.034, y + 0.12 - 0.012 * Math.abs(k), -D + 0.039, 0.012, 0.003, b, 1.8); });
    p.box(0, 0.74, -D + 0.05, L, 0.05, 0.1, "white", 1.1); for (const u of across(long, -L / 2, L / 2)) { p.pool(u, 0.04, "soft", 0.65, 2.4); p.halo(u, 0.52, -D + 0.08, "soft", 0.1, 0.25, 0.3); }
  },
  // Every patient a folder with a coloured tab, rows of them; a desk to write at.
  records: (p, { long, deep, v }) => {
    const L = long - 0.1, D = Math.min(deep, 0.44), n = Math.round(L / 0.034), TABS = ["curtainA", "seatA", "seatB", "curtainB", "bookB"];
    p.panel(0, 0.45, -D, L, 0.9, "white", 0.7); for (const y of [0.0, 0.14, 0.28, 0.42, 0.56, 0.7]) p.box(0, y, -D + 0.08, L, 0.014, 0.15, "white", 1); for (const u of across(long * 2 + 1, -L / 2 - 0.2, L / 2 + 0.2)) p.box(Math.max(-L / 2, Math.min(L / 2, u)), 0, -D + 0.08, 0.018, 0.71, 0.15, "white", 0.9);
    for (let r = 0; r < 5; r++) each(across(n, -L / 2 + 0.02, L / 2 - 0.02), (u, i) => { const h = twig(v + r * 0.27, i); if (h < 0.1 || (r < 2 && Math.abs(u) < 0.36)) return; const c = TABS[Math.floor(i / 5 + r) % 5]; p.box(u, 0.014 + r * 0.14, -D + 0.09, 0.026, 0.085 + 0.02 * h, 0.12, "paper", 0.8 + 0.25 * h); p.box(u, 0.05 + r * 0.14, -D + 0.152, 0.026, 0.028, 0.004, c, 1.15); });
    p.box(0, 0.075, -D + 0.17, 0.66, 0.012, 0.22, "seatB"); for (const s of [-1, 1]) p.box(s * 0.26, 0, -D + 0.17, 0.12, 0.075, 0.2, "white", 0.95); p.box(-0.08, 0.087, -D + 0.12, 0.03, 0.03, 0.014, "steel"); p.box(-0.08, 0.11, -D + 0.12, 0.17, 0.1, 0.012, "dark"); p.lit(-0.08, 0.16, -D + 0.1275, "w", 0.15, 0.08, "soft", 0.55); p.box(0.14, 0.087, -D + 0.18, 0.11, 0.02, 0.08, "paper"); chair(p, 0, -D + 0.33, -1, "seatA");
    p.lit(0, 0.84, -D + 0.012, "w", L * 0.7, 0.024, "soft"); p.pool(0, -D + 0.3, "soft", 0.75, 3.2); for (const s of [-1, 1]) p.pool(s * L * 0.34, 0.05, "soft", 0.6, 1.8); p.box(L / 2 - 0.2, 0, 0.05, 0.16, 0.13, 0.14, "white", 0.95); for (const a of [0.02, 0.075]) p.box(L / 2 - 0.2, a, 0.121, 0.14, 0.045, 0.004, "white", 1.25);
  },
  // Studio: a street that is painted: sky, moon and houses on flats, held up by laths; one lamp on it.
  filmset: (p, { long, deep, v }) => {
    const L = long - 0.14, S = L - 0.3;
    p.panel(0, 0.54, -deep + 0.012, L, 1.08, "backdrop", 1.6); p.box(0, 0, -deep / 2 + 0.06, L, 0.03, deep + 0.1, "wood", 1.3); p.flat(0, -deep / 2 + 0.06, S, deep + 0.06, "setfloor", 1, 0.033); for (const u of across(Math.round(S / 0.16), -S / 2, S / 2)) p.flat(u, 0.0, 0.1, 0.03, "sheetWhite", 0.85, 0.035);
    p.lit(0, 0.56, -deep + 0.05, "w", S, 0.94, "skyset", 0.55); const m = S * (0.28 - 0.5 * v); p.disc(m, 0.82, -deep + 0.06, 0.12, "sheetWhite", 1.15, 0.01); p.disc(m + 0.03, 0.85, -deep + 0.067, 0.025, "sheetWhite", 0.9); p.disc(m - 0.04, 0.79, -deep + 0.067, 0.018, "sheetWhite", 0.9);
    // Two rows of houses, each before the other, windows painted on.
    for (const [r, [w, low, more, wide]] of [[-deep + 0.09, 0.4, 0.34, 0.24], [-deep + 0.2, 0.26, 0.28, 0.3]].entries()) each(across(Math.round(S / wide), -S / 2, S / 2), (u, i) => { const h = twig(v + r * 0.41, i), high = low + more * h, W = wide * (0.72 + 0.2 * h); p.box(u, 0.03, w, W, high, 0.014, r ? "flatB" : "flatA", 0.85 + 0.35 * twig(v, i * 3 + r)); if (h > 0.5) p.box(u, 0.03 + high, w, W * 0.4, 0.07, 0.014, r ? "flatB" : "flatA", 0.8); for (let y = 0.1; y < high - 0.04; y += 0.085) for (const c of [-0.3, 0, 0.3]) p.box(u + c * W, y, w + 0.008, W * 0.17, 0.045, 0.003, twig(v + y * 3, i * 3 + c * 7 + 3) > 0.45 ? "paintedLight" : "backdrop", 1.1); });
    const d = -S * 0.2; p.box(d, 0.03, -0.3, 0.5, 0.36, 0.02, "canvasC", 0.9); p.box(d, 0.39, -0.3, 0.54, 0.03, 0.04, "sheetWhite", 0.9); p.box(d - 0.12, 0.03, -0.285, 0.13, 0.22, 0.01, "wood", 1.8); p.box(d + 0.1, 0.12, -0.285, 0.18, 0.15, 0.008, "paintedLight"); for (let k = 0; k < 5; k++) p.box(d - 0.18 + k * 0.09, 0.27, -0.25, 0.085, 0.02, 0.1, k % 2 ? "sheetWhite" : "tape", 1.1);
    const l = S * 0.3; p.cyl(l, 0.03, -0.18, 0.034, 0.016, "body", 1.4); p.cyl(l, 0.046, -0.18, 0.011, 0.4, "body", 1.6); p.box(l, 0.44, -0.18, 0.06, 0.07, 0.06, "sheetWhite", 1.1); p.box(l, 0.51, -0.18, 0.08, 0.018, 0.08, "body", 1.5); p.box(l - 0.2, 0.03, -0.16, 0.2, 0.012, 0.07, "wood", 1.9); p.box(l - 0.2, 0.06, -0.16, 0.2, 0.012, 0.06, "wood", 2.1);
    // One sees how it is made: laths at both ends, lamps on a bar, all off but one.
    for (const s of [-1, 1]) { p.box(s * (S / 2 + 0.05), 0.03, -deep + 0.1, 0.026, 0.98, 0.03, "wood", 2); p.bar(s * (S / 2 + 0.07), 0.62, s * (S / 2 + 0.13), 0.03, -0.3, 0.022, 0.022, "wood", 2.1); p.box(s * (S / 2 + 0.1), 0.03, -0.3, 0.08, 0.05, 0.12, "sack", 0.9); } p.lie(0, 1.0, -0.08, L, 0.012, "steel", 1.5); each(across(long * 2, -S / 2, S / 2), (u, i) => { p.box(u, 0.9, -0.08, 0.1, 0.08, 0.1, "body", 1.4); p.box(u, 0.9, -0.025, 0.08, 0.06, 0.006, i === long ? "sheetWhite" : "dark", 1.3); for (const s of [-1, 1]) p.box(u + s * 0.055, 0.89, -0.01, 0.01, 0.09, 0.05, "body", 2); });
    p.pool(0, -0.1, "spot", 1.15, 4.2); p.pool(d, 0.05, "spot", 0.75, 2.2); p.pool(l, 0.05, "spot", 0.75, 2.2); p.halo(0, 0.93, -0.02, "spot", 0.12);
  },
  // A sweep of one colour from the wall to the floor, before which anything can be put later.
  sweep: (p, { long, deep }) => {
    const L = long - 0.2;
    p.panel(0, 0.52, -deep + 0.012, L + 0.06, 1.04, "backdrop", 1.5); p.box(0, 0.16, -deep + 0.05, L, 0.8, 0.012, "chroma"); for (const [y, w, a] of [[0.1, 0.075, 0.075], [0.055, 0.12, 0.06], [0.022, 0.175, 0.05]]) p.box(0, y, -deep + w, L, 0.075, 0.045, "chroma", 1 + a); p.box(0, 0, -deep / 2 + 0.16, L, 0.022, deep - 0.05, "chroma", 1.15); p.lie(0, 0.97, -deep + 0.06, L + 0.08, 0.018, "steel", 1.6);
    for (const s of [-1, 1]) { p.box(s * (L / 2 + 0.03), 0, -deep + 0.08, 0.02, 1, 0.02, "steel", 1.5); p.box(s * (L / 2 + 0.02), 0, -0.05, 0.05, 0.06, 0.05, "sack"); p.box(s * (L / 2 - 0.12), 0.0, 0.17, 0.14, 0.05, 0.08, "body", 1.4); } for (const [a, b] of [[0.18, 0.02], [0.02, 0.18]]) p.flat(0, -0.1, a, b, "sheetWhite", 1, 0.026); for (const u of [-L * 0.32, 0, L * 0.32]) for (const y of [0.35, 0.7]) p.box(u, y, -deep + 0.058, 0.04, 0.008, 0.003, "sheetWhite");
    p.pool(0, 0, "spot", 0.8, 1.6);
  },
  // Painted flats that lean one against the other, some with their backs to us.
  flats: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.6), n = long * 3;
    p.panel(0, 0.52, -D, L, 1.04, "backdrop", 1.5);
    each(across(n, -L / 2 + 0.1, L / 2 - 0.1), (u, i) => { const h = twig(v, i), high = 0.5 + 0.38 * h, W = 0.28 + 0.14 * twig(v, i * 2 + 1), w = -D + 0.06 + 0.1 * (i % 4), a = Math.max(-L / 2 + W / 2, Math.min(L / 2 - W / 2, u)); if (i % 3 === 1) { p.box(a, 0, w, W, high, 0.008, "sheetWhite", 0.6); for (const s of [-1, 0, 1]) p.box(a + s * (W / 2 - 0.012), 0, w + 0.012, 0.024, high, 0.016, "wood", 2.1); for (const y of [0.01, high * 0.5, high - 0.03]) p.box(a, y, w + 0.012, W, 0.024, 0.016, "wood", 1.9); p.bar(a - W / 2 + 0.02, 0.03, a + W / 2 - 0.02, high * 0.5, w + 0.012, 0.016, 0.012, "wood", 1.8); } else { p.box(a, 0, w, W, high, 0.014, ["flatA", "flatB", "canvasC"][i % 3], 1.1); p.box(a, high * 0.2, w + 0.009, W * 0.8, high * 0.22, 0.003, ["canvasC", "tape", "flatA"][(i + 1) % 3], 0.95); p.glyph(a, high * 0.68, w + 0.011, W * 0.5, h * 3, "sheetWhite", 0.8); } });
    for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.05, "cool", 0.6, 1.1); p.box(L * 0.25, 0, 0.13, 0.2, 0.05, 0.14, "wood", 1.6); for (let k = 0; k < 3; k++) p.cyl(L * 0.25 - 0.06 + k * 0.06, 0.05, 0.13, 0.024, 0.045, ["canvasC", "sheetWhite", "chroma"][k]);
  },
  // Wedges of foam on the wall, a window to where the sound is mixed.
  mixwall: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.4), n = Math.round(L / 0.1), W = L / n, half = L * 0.3;
    p.panel(0, 0.5, -D, L, 1, "wedge", 0.7); for (let r = 0; r < 9; r++) each(across(n, -L / 2, L / 2), (u, i) => { const y = 0.05 + r * 0.1; if (Math.abs(u) < half && y > 0.14 && y < 0.64) return; const up = (r + i) % 2; p.panel(u, y + 0.047, -D + 0.032, W - 0.006, 0.094, "wedge", up ? 1 : 0.8); p.box(u, y + (up ? 0.03 : 0), -D + 0.045, up ? W - 0.01 : 0.03, up ? 0.03 : 0.094, 0.03, "wedge", 1.35); });
    p.box(0, 0.15, -D + 0.03, half * 2, 0.5, 0.05, "body", 1.5); p.lit(0, 0.41, -D + 0.0565, "w", half * 2 - 0.08, 0.36, "cool", 0.3); for (const u of across(3, -half, half)) p.box(u + half / 3, 0.23, -D + 0.06, 0.012, 0.36, 0.01, "body", 1.7); p.box(0, 0.23, -D + 0.058, half * 1.6, 0.07, 0.004, "dark"); each(across(14, -half * 0.75, half * 0.75), (u, i) => p.lit(u, 0.262, -D + 0.0605, "w", 0.014, 0.014 + 0.03 * twig(v, i), "pale", 0.7)); p.box(0, 0.68, -D + 0.05, 0.22, 0.07, 0.06, "sheetWhite", 0.7); p.glyph(0, 0.715, -D + 0.082, 0.055, v, "body", 1);
    for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.02, "cool", 0.6, 1.3);
  },
  // Reels in their tins from floor to ceiling, two machines that would play them.
  taperoom: (p, { long, deep, v }) => {
    const L = long - 0.1, D = Math.min(deep, 0.46), n = Math.round(L / 0.115);
    p.panel(0, 0.48, -D, L, 0.96, "wood", 0.9); for (let r = 0; r <= 7; r++) p.box(0, 0.02 + r * 0.118, -D + 0.08, L, 0.012, 0.15, "wood", 1.7); for (const u of across(long * 2 + 1, -L / 2 - 0.2, L / 2 + 0.2)) p.box(Math.max(-L / 2, Math.min(L / 2, u)), 0, -D + 0.08, 0.016, 0.86, 0.15, "wood", 1.5);
    for (let r = 0; r < 7; r++) each(across(n, -L / 2 + 0.02, L / 2 - 0.02), (u, i) => { const h = twig(v + r * 0.31, i), y = 0.083 + r * 0.118; if (h < 0.12 || (Math.abs(u) < 0.42 && r < 4)) return; p.disc(u, y, -D + 0.12, 0.05, h > 0.8 ? "tape" : h > 0.6 ? "canvasC" : "steel", 1.1 + 0.4 * h, 0.05); p.disc(u, y, -D + 0.147, 0.03, "paper", 0.9); p.disc(u, y, -D + 0.151, 0.01, "dark"); });
    for (const u of [-0.2, 0.2]) { p.box(u, 0, -D + 0.17, 0.36, 0.1, 0.24, "body", 1.4); p.box(u, 0.1, -D + 0.13, 0.36, 0.34, 0.14, "body", 1.8); for (const s of [-1, 1]) { p.disc(u + s * 0.085, 0.34, -D + 0.206, 0.078, "sheetWhite", 0.9, 0.012); p.disc(u + s * 0.085, 0.34, -D + 0.215, 0.058, "tapeBrown", 1); for (let k = 0; k < 3; k++) p.bar(u + s * 0.085, 0.34, u + s * 0.085 + Math.cos(k * 2.09 + v * 3) * 0.055, 0.34 + Math.sin(k * 2.09 + v * 3) * 0.055, -D + 0.219, 0.012, 0.004, "sheetWhite"); p.disc(u + s * 0.085, 0.34, -D + 0.222, 0.017, "steel", 1.8); } p.box(u, 0.17, -D + 0.203, 0.3, 0.07, 0.006, "steel", 1.5); p.lit(u - 0.07, 0.205, -D + 0.2075, "w", 0.08, 0.04, "cool", 0.7); for (let k = 0; k < 4; k++) p.box(u + 0.02 + k * 0.034, 0.19, -D + 0.21, 0.022, 0.028, 0.012, k ? "body" : "tape", 1.6); }
    p.pool(0, -D + 0.4, "white", 0.7, 2.8); p.lit(0, 0.93, -D + 0.012, "w", L * 0.5, 0.02, "cool"); for (const s of [-1, 1]) p.pool(s * L * 0.36, 0.05, "cool", 0.55, 1.4); p.halo(0, 0.93, -D + 0.04, "cool", 0.06, 0.2);
  },
  // Server hall: cabinets as high as the room, hundreds of small lights.
  racks: (p, { long, deep, v }) => {
    const L = long - 0.12, n = Math.round(L / 0.27), W = L / n, front = -0.12;
    p.panel(0, 0.54, -deep + 0.012, L, 1.08, "shade"); p.box(0, 0, -deep / 2 - 0.04, L, 0.03, deep - 0.1, "dark"); p.flat(0, -0.02, L, 0.18, "airA", 0.9, 0.004); p.box(0, 0.93, -0.3, L, 0.02, 0.24, "steel", 1.4); each(across(5, -0.38, -0.2), (w, i) => p.box(0, 0.95, w, L, 0.024, 0.026, CORDS[i % 3]));
    each(across(n, -L / 2, L / 2), (u, i) => {
      p.box(u, 0.03, front - 0.2, W - 0.016, 0.82, 0.4, "rackBody", 1 + 0.14 * (i % 2)); p.box(u, 0.85, front - 0.2, W - 0.03, 0.014, 0.37, "rackBody", 1.9); p.box(u, 0.05, front + 0.002, W - 0.05, 0.77, 0.004, "dark", 0.8); p.box(u + W / 2 - 0.035, 0.36, front + 0.008, 0.01, 0.12, 0.012, "steel", 1.8);
      for (let r = 0; r < 13; r++) { const y = 0.075 + r * 0.058, h = twig(v + i * 0.37, r); if (h < 0.12) continue; p.panel(u, y, front + 0.005, W - 0.07, 0.04, "rackBody", 1.5 + 0.5 * h); if (h > 0.25) p.lit(u - W * 0.28 + 0.02 * Math.floor(h * 4), y, front + 0.0075, "w", 0.02, 0.012, h > 0.68 ? "ledA" : "ledB", 1); if (h > 0.5) p.lit(u + W * 0.12, y, front + 0.0075, "w", W * 0.28 * ((h * 11) % 1) + 0.01, 0.009, "ledA", 0.8); }
      p.lit(u, 0.838, front + 0.003, "w", W - 0.05, 0.012, "ledA", 0.9);
    });
    for (const u of across(long, -L / 2, L / 2)) { p.pool(u, 0.1, "rack", 0.85, 3.4); p.halo(u, 0.45, front + 0.06, "rack", 0.1, 0.32, 0.32); }
  },
  // Fans as high as a man, behind a grid.
  fanwall: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.5), n = long * 2, W = L / n;
    p.panel(0, 0.52, -D, L, 1.04, "casing", 0.55); p.box(0, 0, -D + 0.06, L, 0.05, 0.14, "dark"); p.box(0, 0.86, -D + 0.12, L, 0.16, 0.26, "casing", 1.05); for (const u of across(long * 2, -L / 2, L / 2)) p.box(u, 0.855, -D + 0.12, 0.02, 0.17, 0.27, "casing", 1.35);
    each(across(n, -L / 2, L / 2), (u, i) => { for (const y of [0.25, 0.65]) { const r = Math.min(0.19, W * 0.44), h = twig(v + y, i); p.box(u, y - r - 0.012, -D + 0.03, 2 * r + 0.024, 2 * r + 0.024, 0.05, "casing", 1); p.disc(u, y, -D + 0.06, r, "steel", 1.5, 0.014); p.disc(u, y, -D + 0.069, r * 0.9, "dark"); for (let k = 0; k < 5; k++) { const a = h * 3 + k * 1.2566; p.bar(u + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2, u + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82, -D + 0.08, r * 0.3, 0.008, "casing", 1.3); } p.disc(u, y, -D + 0.09, r * 0.24, "steel", 1.8); p.box(u, y - 0.003, -D + 0.1, 2 * r, 0.006, 0.006, "steel", 1.7); p.box(u, y - r, -D + 0.1, 0.006, 2 * r, 0.006, "steel", 1.7); } });
    for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.05, "rack", 0.62, 2.0); p.lit(0, 0.835, -D + 0.05, "w", L * 0.9, 0.012, "ledB", 0.8);
  },
  // Where every cord ends: rows of sockets, cords in three colours that hang from one to the other.
  patchwall: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.32), n = Math.round(L / 0.05);
    p.panel(0, 0.5, -D, L, 1, "shade"); for (const u of across(long * 2 + 1, -L / 2 - 0.2, L / 2 + 0.2)) p.box(Math.max(-L / 2, Math.min(L / 2, u)), 0, -D + 0.05, 0.03, 0.9, 0.08, "steel", 1.1);
    for (let r = 0; r < 6; r++) { const y = 0.12 + r * 0.13; p.box(0, y, -D + 0.04, L, 0.06, 0.05, "rackBody", 1.7); each(across(n, -L / 2 + 0.02, L / 2 - 0.02), (u, i) => { const h = twig(v + r * 0.23, i); p.panel(u, y + 0.03, -D + 0.066, 0.026, 0.024, "dark"); if (h > 0.72) p.lit(u, y + 0.052, -D + 0.0665, "w", 0.012, 0.007, h > 0.86 ? "ledA" : "ledB", 1); }); }
    for (let k = 0; k < long * 9; k++) { const u0 = (twig(v, k) - 0.5) * (L - 0.1), u1 = Math.max(-L / 2 + 0.04, Math.min(L / 2 - 0.04, u0 + (twig(v, k * 3 + 1) - 0.5) * 0.7)), y0 = 0.15 + 0.13 * Math.floor(twig(v, k * 5) * 6), y1 = 0.15 + 0.13 * Math.floor(twig(v, k * 7 + 2) * 6), low = Math.max(0.02, Math.min(y0, y1) - 0.05 - 0.1 * twig(v, k + 4)), a = u0 + (u1 - u0) * 0.3, b = u0 + (u1 - u0) * 0.7, w = -D + 0.075 + 0.02 * (k % 4), c = CORDS[k % 3]; p.bar(u0, y0, a, low + 0.02, w, 0.013, 0.013, c, 1.15); p.bar(a, low + 0.02, b, low + 0.02, w, 0.013, 0.013, c); p.bar(b, low + 0.02, u1, y1, w, 0.013, 0.013, c, 1.15); }
    for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.05, "rack", 0.6, 2.2); p.lit(0, 0.94, -D + 0.02, "w", L * 0.8, 0.014, "ledB", 0.9);
  },
  // The machine for which the hall was built, alone in a cage, lines of light down its edges.
  corecage: (p, { long, deep, v }) => {
    const L = long - 0.12, D = deep, n = Math.round(L / 0.11), w = -D + 0.24;
    p.panel(0, 0.54, -D + 0.012, L, 1.08, "shade"); p.flat(0, -D / 2, L, D, "airA", 0.8, 0.004); p.box(0, 0, w, 0.8, 0.05, 0.36, "casing", 0.9); p.lit(0, 0.03, w + 0.1815, "w", 0.76, 0.018, "ledA");
    for (const [u, high] of [[-0.24, 0.6], [0, 0.78], [0.24, 0.6]]) { p.box(u, 0.05, w, 0.2, high, 0.26, "rackBody", 1.1); p.box(u, 0.05 + high, w, 0.18, 0.014, 0.24, "rackBody", 2); for (const s of [-1, 1]) p.lit(u + s * 0.088, 0.05 + high / 2, w + 0.1315, "w", 0.012, high - 0.05, "ledA", 1); for (let r = 0; r < Math.floor(high / 0.055); r++) { const h = twig(v + u, r + 3); p.lit(u, 0.09 + r * 0.055, w + 0.1315, "w", 0.03 + 0.08 * h, 0.012, h > 0.5 ? "ledB" : "ledA", 0.45 + 0.5 * h); } }
    for (const s of [-1, 1]) for (const [k, y] of [0.7, 0.76, 0.82].entries()) p.bar(s * 0.3, y - 0.12, s * (L / 2), y, w - 0.05 + 0.04 * k, 0.026, 0.026, CORDS[k], 1.1);
    for (const u of across(n, -L / 2, L / 2)) if (Math.abs(u) > 0.2) p.box(u, 0, -0.04, 0.009, 0.72, 0.009, "steel", 1.9); for (const y of [0, 0.24, 0.48, 0.71]) p.box(0, y, -0.04, L, 0.014, 0.014, "steel", y === 0.24 || y === 0.48 ? 1.4 : 1.8); for (const s of [-1, 1]) p.box(s * 0.21, 0, -0.03, 0.028, 0.74, 0.03, "steel", 2.1); p.box(0.29, 0.28, -0.02, 0.07, 0.1, 0.024, "casing", 1.3); p.lit(0.29, 0.345, -0.0075, "w", 0.045, 0.024, "ledB");
    p.pool(0, w + 0.2, "rack", 0.9, 4.0); p.pool(0, 0.14, "rack", 0.8, 2.4); p.halo(0, 0.45, w + 0.16, "rack", 0.2, 0.2, 0.45);
  },
  // Control room: the town on one wall, lines and signs of light; before it a low desk.
  bigscreen: (p, { long, deep, v }) => {
    const L = long - 0.14, D = deep, M = L * 0.7, y = 0.62, high = 0.72, w = -D + 0.05, side = (L - M) / 2;
    p.panel(0, 0.54, -D + 0.012, L, 1.08, "band"); p.box(0, y - high / 2 - 0.02, w - 0.01, L, high + 0.04, 0.04, "dark"); p.lit(0, y, w + 0.0115, "w", M - 0.02, high, "panelA", 0.2);
    // Its streets, a river, squares that shine; own signs, never words.
    for (let k = 0; k < Math.round(M / 0.17); k++) p.lit(-M / 2 + 0.06 + k * 0.17 + 0.05 * twig(v, k), y, w + 0.013, "w", 0.006, high * (0.4 + 0.55 * twig(v, k + 3)), "panelA", 0.75); for (let k = 0; k < 5; k++) p.lit((twig(v, k * 3) - 0.5) * M * 0.2, y - high / 2 + 0.08 + k * 0.14, w + 0.013, "w", M * (0.45 + 0.3 * twig(v, k + 1)), 0.006, "panelA", 0.75);
    for (let k = 0; k < Math.round(M / 0.1); k++) p.lit(-M / 2 + 0.05 + k * 0.1, y - 0.05 + 0.13 * Math.sin(k * 0.55 + v * 6), w + 0.0135, "w", 0.105, 0.05, "panelB", 0.4); for (let k = 0; k < M * 9; k++) { const a = (twig(v, k * 5) - 0.5) * (M - 0.16), b = y + (twig(v, k * 7 + 2) - 0.5) * (high - 0.14); if (k % 4 === 0) p.glyph(a, b, w + 0.016, 0.1, twig(v, k), "pale", 0.9); else p.lit(a, b, w + 0.014, "w", 0.05 + 0.05 * twig(v, k + 8), 0.04 + 0.03 * twig(v, k), k % 3 ? "panelA" : "panelB", 0.55); }
    for (const s of [-1, 1]) for (let r = 0; r < 3; r++) for (const a of across(Math.max(1, Math.round(side / 0.24)), M / 2 + 0.02, L / 2)) { const b = y - high / 2 + 0.12 + r * 0.24, h = twig(v + r * 0.3, a * 9 + s); p.lit(s * a, b, w + 0.0115, "w", 0.21, 0.21, h > 0.5 ? "panelB" : "panelA", 0.22); if (h > 0.35) for (let k = 0; k < 6; k++) p.lit(s * a - 0.075 + k * 0.03, b - 0.07 + 0.05 * twig(v, k + r * 6 + s), w + 0.013, "w", 0.018, 0.03 + 0.09 * twig(v, k + r), "pale", 0.6); else p.glyph(s * a, b, w + 0.014, 0.14, h * 2, "pale", 0.85); }
    p.box(0, 0, -D + 0.3, L * 0.86, 0.09, 0.2, "deskSide"); p.box(0, 0.09, -D + 0.33, L * 0.88, 0.012, 0.18, "deskTop"); each(across(Math.round(L * 8), -L * 0.42, L * 0.42), (u, i) => { p.box(u, 0.102, -D + 0.35, 0.05, 0.008, 0.04, i % 3 ? "deskSide" : "paper", 1.5); p.lit(u, 0.07, -D + 0.4015, "w", 0.02, 0.012, i % 4 ? "panelA" : "panelB", 0.8); }); each(across(long * 2, -L * 0.4, L * 0.4), (u) => chair(p, u, -D + 0.5, -1, "cloth"));
    for (const u of across(long, -L / 2, L / 2)) { p.pool(u, 0.06, "panelGlow", 0.9, 3.0); p.halo(u, y, w + 0.08, "panelGlow", 0.16, 0.34, 0.34); }
  },
  // What hour it is in other towns: clocks that all say something else.
  clocks: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.34), n = Math.round(L / 0.36);
    p.panel(0, 0.52, -D, L, 1.04, "band", 1.25); p.box(0, 0.4, -D + 0.015, L, 0.42, 0.02, "deskSide", 1.2);
    each(across(n, -L / 2, L / 2), (u, i) => { const h = twig(v, i) * 6.28, m = twig(v, i + 7) * 6.28, y = 0.65; p.disc(u, y, -D + 0.04, 0.135, "steel", 1.7, 0.03); p.disc(u, y, -D + 0.058, 0.118, "paper", 1.1, 0.006); for (let k = 0; k < 12; k++) p.panel(u + Math.sin(k * 0.5236) * 0.1, y + Math.cos(k * 0.5236) * 0.1, -D + 0.063, 0.01, 0.012, "dark"); p.bar(u, y, u + Math.sin(h) * 0.055, y + Math.cos(h) * 0.055, -D + 0.066, 0.013, 0.004, "dark"); p.bar(u, y, u + Math.sin(m) * 0.088, y + Math.cos(m) * 0.088, -D + 0.07, 0.008, 0.004, "dark"); p.box(u, 0.42, -D + 0.028, 0.2, 0.07, 0.006, "dark"); for (const s of [-1, 0, 1]) p.glyph(u + s * 0.055, 0.455, -D + 0.033, 0.05, twig(v, i * 3 + s), "pale", 0.8); });
    p.box(0, 0, -D + 0.12, L, 0.16, 0.2, "deskSide"); p.box(0, 0.16, -D + 0.12, L + 0.01, 0.012, 0.22, "deskTop"); each(across(long * 7, -L / 2, L / 2), (u, i) => { if (twig(v, i) > 0.25) p.box(u, 0.172, -D + 0.1, 0.03, 0.09 + 0.03 * twig(v, i + 2), 0.12, ["handset", "cloth", "paper"][i % 3], 0.9 + 0.3 * twig(v, i + 5)); }); p.lit(0, 0.9, -D + 0.02, "w", L * 0.85, 0.02, "panelB", 0.9); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.05, "panelBlue", 0.65, 2.2);
  },
  // Sets to hear and speak with: round dials, loudspeakers, a microphone on an arm.
  radiowall: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.42), n = Math.round(L / 0.3), W = L / n;
    p.panel(0, 0.5, -D, L, 1, "band"); p.box(0, 0.075, -D + 0.15, L, 0.014, 0.28, "deskTop"); for (const u of across(n + 1, -L / 2 - W / 2, L / 2 + W / 2)) p.box(Math.max(-L / 2 + 0.02, Math.min(L / 2 - 0.02, u)), 0, -D + 0.14, 0.03, 0.075, 0.24, "deskSide");
    each(across(n, -L / 2, L / 2), (u, i) => { for (let r = 0; r < 3; r++) { const y = 0.092 + r * 0.24, h = twig(v + r * 0.33, i); p.box(u, y, -D + 0.09, W - 0.016, 0.225, 0.17, "deskSide", 1.25 + 0.2 * ((i + r) % 2)); if (h > 0.66) { p.disc(u, y + 0.115, -D + 0.18, 0.085, "steel", 1.2, 0.01); p.disc(u, y + 0.115, -D + 0.187, 0.068, "dark"); p.disc(u, y + 0.115, -D + 0.19, 0.022, "steel", 1.5); } else { for (const s of [-1, 1]) { p.disc(u + s * W * 0.22, y + 0.145, -D + 0.18, 0.05, "steel", 1.7, 0.004); p.lit(u + s * W * 0.22, y + 0.15, -D + 0.1885, "w", 0.055, 0.045, s > 0 ? "panelA" : "panelB", 0.7); p.bar(u + s * W * 0.22, y + 0.13, u + s * W * 0.22 + 0.03 * (twig(v, i + r + s) - 0.5), y + 0.17, -D + 0.191, 0.005, 0.003, "dark"); } for (let k = 0; k < 4; k++) p.box(u - W * 0.3 + k * W * 0.2, y + 0.03, -D + 0.182, 0.022, 0.026, 0.014, k % 2 ? "pale" : "steel", 1.4); } } if (i % 2 === 0) { p.cyl(u, 0.089, -D + 0.25, 0.022, 0.008, "dark", 1.5); p.bar(u, 0.095, u + 0.03, 0.17, -D + 0.25, 0.007, 0.007, "steel", 1.8); p.box(u + 0.03, 0.165, -D + 0.25, 0.024, 0.036, 0.024, "steel", 1.3); } else p.box(u, 0.089, -D + 0.25, 0.1, 0.004, 0.07, "paper"); chair(p, u, 0.12, -1, "cloth"); });
    for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.06, "panelGlow", 0.6, 2.0); p.lit(0, 0.88, -D + 0.012, "w", L * 0.7, 0.016, "panelB", 0.8);
  },
  // A room of glass, blinds half down, one desk in it: whoever leads sits here.
  glassbox: (p, { long, deep, v }) => {
    const L = long - 0.16, D = deep, front = 0.12, B = L * 0.82;
    p.panel(0, 0.54, -D + 0.012, L + 0.04, 1.08, "band"); p.flat(0, (front - D) / 2, B, D + front, "rug", 1, 0.004); p.box(0, 0.24, -D + 0.02, 0.6, 0.34, 0.02, "dark"); p.lit(0, 0.41, -D + 0.032, "w", 0.56, 0.3, "panelB", 0.3); for (let k = 0; k < 5; k++) p.glyph(-0.2 + k * 0.1, 0.35 + 0.12 * (k % 2), -D + 0.034, 0.08, twig(v, k), "pale", 0.8);
    p.box(0, 0.075, -0.28, 0.6, 0.014, 0.18, "deskTop", 1.2); p.box(0, 0, -0.24, 0.54, 0.075, 0.012, "deskSide"); p.box(-0.16, 0.089, -0.27, 0.07, 0.02, 0.05, "handset", 1.4); p.box(-0.16, 0.112, -0.27, 0.08, 0.012, 0.02, "handset", 1.8); p.box(0.05, 0.089, -0.26, 0.1, 0.004, 0.07, "paper"); p.box(0.22, 0.089, -0.3, 0.012, 0.07, 0.012, "steel", 1.7); p.box(0.2, 0.155, -0.29, 0.09, 0.014, 0.04, "steel", 1.6); p.lit(0.2, 0.154, -0.268, "w", 0.08, 0.007, "white"); chair(p, 0, -0.42, 1, "leather"); p.box(0, 0.08, -0.46, 0.08, 0.13, 0.014, "leather", 1.1);
    for (const u of across(7, -B / 2 - B / 12, B / 2 + B / 12)) p.box(u, 0, front, 0.014, 0.6, 0.016, "steel", 1.9); for (const s of [-1, 1]) for (const w of [front, -0.2]) p.box((s * B) / 2, 0, w, 0.02, 0.62, 0.02, "steel", 2); for (const y of [0, 0.3, 0.6]) { p.box(0, y, front, B, 0.014, 0.018, "steel", 1.9); for (const s of [-1, 1]) p.box((s * B) / 2, y, (front - D) / 2, 0.016, 0.014, D + front, "steel", 1.8); }
    for (const u of across(6, -B / 2, B / 2)) { const down = 2 + Math.floor(5 * twig(v, u * 5 + 3)); for (let k = 0; k < down; k++) p.box(u, 0.58 - k * 0.026, front - 0.012, B / 6 - 0.03, 0.012, 0.014, "blind"); p.box(u, 0.1, front, B / 6 - 0.02, 0.02, 0.004, "glassP"); p.box(u, 0.21, front, 0.09, 0.012, 0.003, "glassP", 1.1); }
    p.pool(0, -0.2, "white", 0.7, 3.4); p.pool(0, front + 0.1, "panelGlow", 0.9, 2.0); p.halo(0.2, 0.15, -0.24, "white", 0.06);
  },
  // Depot: a tram over its pit, up on jacks, a hatch in its side open.
  tram: (p, { long, deep, v }) => {
    const L = long - 0.14, T = L - 0.34, w = -0.36, W = 0.4, f = w + W / 2, y = 0.13;
    p.panel(0, 0.54, -deep + 0.012, L, 1.08, "shade", 1.4); p.box(0, 0.96, -deep + 0.06, L, 0.05, 0.08, "jackC", 0.7); p.flat(0, -deep / 2, L, deep, "dark", 0.7, 0.003); p.lit(0, 0.03, -deep + 0.2, "w", T * 0.9, 0.03, "warm", 0.8); for (const a of [w - 0.12, w + 0.12]) p.box(0, 0.002, a, L, 0.012, 0.018, "steel", 1.7); p.box(0, 0, f + 0.08, L, 0.014, 0.05, "stripe"); for (const u of across(Math.round(L / 0.2), -L / 2, L / 2)) p.flat(u, f + 0.08, 0.1, 0.05, "dark", 1.2, 0.016);
    for (const s of [-1, 1]) for (const b of [w - 0.15, w + 0.16]) { p.box(s * T * 0.36, 0, b, 0.08, 0.03, 0.08, "jackC"); p.cyl(s * T * 0.36, 0.03, b, 0.02, y - 0.02, "steel", 1.7); } p.box(0, y - 0.02, w, T - 0.2, 0.05, W - 0.08, "dark", 1.3); for (const a of [-T * 0.24, T * 0.24]) for (const b of [-0.08, 0.08]) { p.wheel(a + b, y - 0.01, f - 0.05, 0.055, 0.03, "steel"); p.disc(a + b, y - 0.01, f - 0.033, 0.022, "copper"); }
    p.box(0, y + 0.03, w, T, 0.15, W, "tramA"); p.box(0, y + 0.18, w, T, 0.022, W + 0.012, "tramB", 1.1); p.box(0, y + 0.2, w, T - 0.02, 0.17, W - 0.02, "dark", 1.4); p.box(0, y + 0.37, w, T, 0.05, W, "tramB"); p.box(0, y + 0.42, w, T - 0.06, 0.03, W - 0.08, "tramB", 1.15); p.box(0, y + 0.45, w, T * 0.6, 0.025, W * 0.5, "tramB", 0.85); p.box(0, y + 0.075, f + 0.002, T - 0.04, 0.012, 0.004, "stripe");
    for (const s of [-1, 1]) { const u = s * (T / 2 + 0.02); p.box(u, y + 0.03, w, 0.05, 0.15, W - 0.09, "tramA", 1.1); p.box(u, y + 0.18, w, 0.03, 0.19, W - 0.12, "dark", 1.7); p.box(u, y + 0.37, w, 0.05, 0.06, W - 0.1, "tramB"); p.lie(s * (T / 2 + 0.048), y + 0.11, w, 0.014, 0.045, "paper"); p.box(s * (T / 2 + 0.05), y - 0.0, w, 0.04, 0.03, W - 0.14, "steel", 1.2); }
    const n = Math.max(4, Math.round(T / 0.22)); each(across(n + 1, -T / 2 - T / n / 2 + 0.02, T / 2 + T / n / 2 - 0.02), (u) => p.box(u, y + 0.2, f - 0.006, 0.026, 0.17, 0.014, "tramB")); each(across(n, -T / 2, T / 2), (u, i) => { if (i === 1 || i === n - 2) { p.box(u, y + 0.03, f + 0.003, T / n - 0.04, 0.33, 0.008, "tramB", 0.9); p.box(u, y + 0.19, f + 0.008, T / n - 0.08, 0.15, 0.004, "dark", 1.9); p.box(u, y + 0.03, f + 0.009, 0.008, 0.33, 0.004, "dark"); } });
    // What they work at: copper and dark coils in the open side, a lamp on a hook, a stool.
    p.box(0, y + 0.04, f + 0.004, 0.3, 0.12, 0.006, "dark", 0.7); for (let k = 0; k < 4; k++) p.disc(-0.1 + k * 0.066, y + 0.1, f + 0.012, 0.026, "copper", 1.2, 0.012); p.box(0, y - 0.09, f + 0.05, 0.3, 0.12, 0.01, "tramA", 0.8); p.box(0.02, y + 0.385, f + 0.004, 0.34, 0.03, 0.006, "dark"); for (const s of [-1, 0, 1]) p.glyph(0.02 + s * 0.09, y + 0.4, f + 0.009, 0.04, twig(v, s + 2), "pale", 0.8); for (const [a, b, c, d] of [[-0.2, 0.47, 0, 0.6], [0, 0.6, 0.18, 0.72], [0, 0.6, -0.18, 0.72]]) p.bar(a, y + b - 0.02, c, y + d - 0.02, w, 0.014, 0.05, "steel", 1.6); p.box(0, y + 0.7, w, 0.42, 0.014, 0.06, "steel", 1.8);
    for (const u of across(long, -L / 2, L / 2)) { p.pool(u, 0.1, "warm", 0.85, 2.8); p.pool(u, w, "warm", 0.5, 1.6); } p.box(0.27, y + 0.02, f + 0.05, 0.034, 0.05, 0.034, "jackC"); p.lit(0.27, y + 0.045, f + 0.0685, "w", 0.026, 0.036, "warm"); p.halo(0.27, y + 0.05, f + 0.08, "warm", 0.1);
  },
  // Every tool has its place, drawn round in paint; a bench with a vice.
  toolwall: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.38);
    p.panel(0, 0.5, -D, L, 1, "band"); p.box(0, 0.24, -D + 0.014, L * 0.96, 0.54, 0.014, "pegboard"); each(across(long * 9, -L * 0.47, L * 0.47), (u, i) => { for (let r = 0; r < 3; r++) { const h = twig(v + r * 0.29, i), y = 0.27 + r * 0.17, high = 0.07 + 0.07 * h; p.panel(u, y + high / 2, -D + 0.0225, 0.036, high + 0.012, "stripe", 0.8); if (h < 0.18) continue; p.box(u, y + 0.006, -D + 0.028, 0.011, high, 0.01, h > 0.6 ? "steel" : "wood", 1.9); if (h > 0.6) p.disc(u, y + high, -D + 0.03, 0.016, "steel", 1.8); else if (h > 0.38) p.box(u, y + high - 0.012, -D + 0.03, 0.036, 0.02, 0.014, "steel", 1.5); else p.box(u, y, -D + 0.03, 0.02, 0.034, 0.016, "chestC", 1.4); } });
    p.box(0, 0.085, -D + 0.14, L, 0.02, 0.26, "wood", 1.7); for (const u of across(long * 2 + 1, -L / 2 - 0.2, L / 2 + 0.2)) p.box(Math.max(-L / 2 + 0.03, Math.min(L / 2 - 0.03, u)), 0, -D + 0.14, 0.04, 0.085, 0.22, "steel"); p.box(0, 0.025, -D + 0.14, L - 0.1, 0.01, 0.2, "wood"); each(across(long * 3, -L / 2, L / 2), (u, i) => { p.box(u, 0.035, -D + 0.14, 0.14, 0.04, 0.12, ["chestC", "vanB", "carton"][i % 3]); const h = twig(v, i + 5); if (h > 0.7) { p.box(u, 0.105, -D + 0.2, 0.05, 0.03, 0.08, "chestC"); for (const s of [-1, 1]) p.box(u + s * 0.02, 0.135, -D + 0.2, 0.012, 0.03, 0.07, "steel", 1.7); p.lie(u, 0.135, -D + 0.26, 0.07, 0.006, "steel", 1.9); } else if (h > 0.35) p.box(u, 0.105, -D + 0.14, 0.08, 0.04, 0.06, "engineC"); else p.cyl(u, 0.105, -D + 0.14, 0.024, 0.05, "vanA"); });
    p.box(0, 0.86, -D + 0.1, L * 0.8, 0.03, 0.08, "steel", 1.3); p.lit(0, 0.858, -D + 0.1415, "w", L * 0.76, 0.02, "warm"); for (const u of across(long, -L / 2, L / 2)) { p.pool(u, 0.05, "warm", 0.7, 2.8); p.halo(u, 0.86, -D + 0.16, "warm", 0.08, 0.28, 0.35); }
  },
  // Tyres on racks to the ceiling, seen on their flat side.
  tyrewall: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.42), n = Math.round(L / 0.285);
    p.panel(0, 0.5, -D, L, 1, "shade", 1.3); for (let r = 0; r < 3; r++) { const y = 0.03 + r * 0.31; p.box(0, y, -D + 0.14, L, 0.018, 0.02, "jackC"); p.box(0, y, -D + 0.05, L, 0.018, 0.02, "jackC", 0.8); each(across(n, -L / 2, L / 2), (u, i) => { const h = twig(v + r * 0.31, i); if (h < 0.1) return; p.disc(u, y + 0.15, -D + 0.12, 0.13, "tyre", 1.05 + 0.25 * h, 0.12); p.disc(u, y + 0.15, -D + 0.184, 0.078, h > 0.45 ? "steel" : "dark", h > 0.45 ? 1.5 : 0.7); if (h > 0.45) p.disc(u, y + 0.15, -D + 0.188, 0.028, "dark"); }); }
    for (const u of across(long + 1, -L / 2 - 0.4, L / 2 + 0.4)) p.box(Math.max(-L / 2 + 0.01, Math.min(L / 2 - 0.01, u)), 0, -D + 0.16, 0.026, 0.98, 0.026, "jackC", 1.1); for (const u of across(long, -L / 2, L / 2)) p.pool(u, 0.05, "warm", 0.62, 2.1);
  },
  // Where the cars are washed: brushes as high as the gate, water on the floor.
  brushes: (p, { long, deep }) => {
    const L = long - 0.14, D = deep;
    p.panel(0, 0.54, -D + 0.012, L, 1.08, "tile"); for (let k = 0; k < 7; k++) p.panel(0, 0.12 + k * 0.14, -D + 0.0135, L, 0.006, "tileJoint"); p.flat(0, -D / 2, L, D, "wetPatch", 1, 0.004); p.flat(0, -D / 2, L * 0.7, 0.07, "dark", 1, 0.0055); for (const u of across(Math.round(L * 9), -L * 0.35, L * 0.35)) p.flat(u, -D / 2, 0.02, 0.07, "steel", 1.6, 0.007);
    for (const u of across(long, -L / 2, L / 2)) for (const s of [-1, 1]) { const a = u + s * 0.27; p.cyl(a, 0, -0.34, 0.03, 0.96, "steel", 1.5); for (let r = 0; r < 8; r++) p.cyl(a, 0.05 + r * 0.105, -0.34, 0.135 - 0.008 * (r % 2), 0.095, r % 2 ? "brushA" : "brushB", 1); } p.box(0, 0.95, -0.34, L, 0.08, 0.14, "jackC", 1.1); for (const u of across(long * 5, -L / 2, L / 2)) p.box(u, 0.925, -0.28, 0.02, 0.03, 0.02, "steel", 1.8); for (const u of across(long, -L / 2, L / 2)) { p.box(u, 0.12, -D + 0.05, 0.14, 0.5, 0.06, "vanB"); p.pool(u, -0.1, "warm", 0.75, 2.4); }
  },
  // Who drives what and when: hooks with keys, a sheet of hours, a radio and a chair.
  dispatch: (p, { long, deep, v }) => {
    const L = long - 0.1, D = Math.min(deep, 0.48);
    p.panel(0, 0.45, -D, L, 0.9, "pegboard", 0.8); p.box(-0.3, 0.24, -D + 0.012, 0.62, 0.44, 0.014, "wood", 1.5); for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) { const u = -0.56 + c * 0.065, y = 0.6 - r * 0.085; p.box(u, y + 0.03, -D + 0.024, 0.008, 0.008, 0.014, "steel", 1.9); if (twig(v, r * 9 + c) > 0.3) { p.box(u, y - 0.01, -D + 0.026, 0.012, 0.04, 0.004, "copper", 1.4); p.box(u, y - 0.028, -D + 0.027, 0.034, 0.026, 0.006, ["vanA", "vanB", "stripe"][(r + c) % 3], 1.2); } }
    p.box(0.42, 0.26, -D + 0.012, 0.66, 0.42, 0.012, "paper", 0.85); for (let r = 0; r < 7; r++) for (let c = 0; c < 8; c++) if (twig(v + 0.3, r * 8 + c) > 0.32) p.box(0.15 + c * 0.077, 0.285 + r * 0.055, -D + 0.0195, 0.058, 0.03, 0.003, ["vanB", "tramA", "copper", "dark"][Math.floor(twig(v, r + c * 2) * 4)], 1.1);
    p.box(0.05, 0.075, -D + 0.15, 0.86, 0.014, 0.24, "wood", 1.8); for (const s of [-1, 1]) p.box(0.05 + s * 0.36, 0, -D + 0.15, 0.1, 0.075, 0.2, "steel", 1.1); p.box(-0.22, 0.089, -D + 0.1, 0.17, 0.09, 0.1, "engineC"); p.lit(-0.25, 0.145, -D + 0.1515, "w", 0.07, 0.034, "warm", 0.8); p.disc(-0.17, 0.135, -D + 0.153, 0.024, "steel", 1.6); p.box(0.1, 0.089, -D + 0.18, 0.1, 0.012, 0.08, "paper"); p.cyl(0.32, 0.089, -D + 0.14, 0.018, 0.035, "vanB"); chair(p, 0.08, -D + 0.33, -1, "leather");
    const s = L / 2 - 0.2; for (let k = 0; k < 3; k++) { p.box(s, 0, 0.0 - k * 0.09, 0.2, 0.3, 0.084, "chestC", 1 + 0.1 * k); } p.box(s, 0.3, -0.09, 0.14, 0.05, 0.1, "carton"); p.cyl(-s, 0, 0.05, 0.075, 0.045, "tyre"); p.cyl(-s, 0.045, 0.05, 0.075, 0.045, "tyre", 1.3); p.cyl(-s, 0.09, 0.05, 0.045, 0.002, "dark");
    p.box(0, 0.8, -D + 0.1, 0.34, 0.026, 0.07, "steel", 1.3); p.lit(0, 0.8, -D + 0.1365, "w", 0.31, 0.014, "warm"); p.pool(0, -D + 0.34, "warm", 0.75, 3.4); p.halo(0, 0.8, -D + 0.15, "warm", 0.08, 0.08); for (const a of [-1, 1]) p.pool(a * L * 0.35, 0.08, "warm", 0.55, 1.6);
  },
  // Cold store: sides in white cloth on hooks, two rows of them on their rails.
  hanging: (p, { long, deep, v }) => {
    const L = long - 0.14;
    p.panel(0, 0.54, -deep + 0.012, L, 1.08, "foamB", 0.75); for (let k = 0; k < 6; k++) p.panel(0, 0.1 + k * 0.17, -deep + 0.0135, L, 0.006, "slate"); p.flat(0, -deep / 2, L, deep, "icefloor", 0.9, 0.004); p.box(0, 0, -deep / 2 + 0.06, L, 0.012, 0.09, "slate"); p.box(0, 0.012, -deep / 2 + 0.06, L, 0.002, 0.05, "dark");
    for (const [r, w] of [-deep + 0.2, -0.14].entries()) { p.box(0, 0.92, w, L, 0.03, 0.034, "steel", 1.6); for (const u of across(long * 2, -L / 2, L / 2)) p.box(u, 0.95, w, 0.04, 0.05, 0.05, "steel", 1.2); each(across(Math.round(L / 0.205), -L / 2 + 0.02, L / 2 - 0.02), (u, i) => { const h = twig(v + r * 0.43, i), s = 0.92 + 0.16 * h, top = 0.84; if (h < 0.12) { p.box(u, 0.82, w, 0.012, 0.1, 0.012, "steel", 1.8); return; } p.box(u, top, w, 0.01, 0.085, 0.01, "steel", 1.9); const end = top - 0.6 - 0.05 * h; p.cyl(u, top - 0.08, w, 0.026, 0.08, "muslin", 0.85 * s); p.cyl(u, top - 0.2, w, 0.056, 0.12, "muslin", s); p.cyl(u, end + 0.09, w, 0.076, 0.31 + 0.05 * h, "muslin", 1.06 * s); p.cyl(u, end, w, 0.05, 0.09, "muslin", 0.9 * s); p.cyl(u, top - 0.36, w, 0.079, 0.012, "slate", 1.3); p.box(u, top - 0.33, w + 0.077, 0.035, 0.05, 0.003, i % 4 ? "paper" : "tub"); }); }
    for (const u of across(long, -L / 2, L / 2)) { p.lit(u, 1.03, -deep + 0.018, "w", 0.5, 0.02, "iceLit", 0.9); p.pool(u, 0.08, "moon", 0.85, 2.8); p.pool(u, -deep / 2, "cool", 0.6, 1.6); p.halo(u, 0.95, -0.05, "moon", 0.1, 0.3, 0.25); }
  },
  // Doors as thick as an arm, frost round their edges.
  icedoors: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.44), n = long, W = L / n;
    p.panel(0, 0.54, -D, L, 1.08, "foamB", 0.8);
    each(across(n, -L / 2, L / 2), (u, i) => { p.box(u, 0, -D + 0.05, W - 0.1, 0.92, 0.1, "steel", 1.3); p.box(u, 0.03, -D + 0.14, W - 0.2, 0.84, 0.1, "foam", 0.95); p.box(u, 0.09, -D + 0.193, W - 0.34, 0.72, 0.012, "foam", 1.12); for (const y of [0.16, 0.7]) { p.box(u - W / 2 + 0.16, y, -D + 0.2, 0.2, 0.06, 0.02, "steel", 1.7); p.cyl(u - W / 2 + 0.07, y - 0.02, -D + 0.19, 0.022, 0.1, "steel", 1.4); } p.box(u + W / 2 - 0.2, 0.36, -D + 0.215, 0.06, 0.1, 0.03, "steel", 1.6); p.box(u + W / 2 - 0.26, 0.4, -D + 0.24, 0.22, 0.026, 0.026, "tub", 1.3); p.letter(u, 0.64, -D + 0.2005, 0.17, String(1 + ((i + Math.floor(v * 9)) % 9)), "tub", 1);
      for (let k = 0; k < 11; k++) { const a = u - W / 2 + 0.12 + (k * (W - 0.24)) / 10, h = twig(v, k + i * 4); p.box(a, 0.0, -D + 0.2, 0.07, 0.03 + 0.07 * h, 0.05, "ice", 0.95 + 0.25 * h); p.box(a, 0.86 - 0.05 * h, -D + 0.19, 0.035, 0.05 + 0.05 * h, 0.03, "ice", 1.1); } p.box(u, 0.96, -D + 0.06, 0.2, 0.05, 0.06, "steel"); p.lit(u, 0.985, -D + 0.0915, "w", 0.17, 0.028, "iceLit"); p.halo(u, 0.98, -D + 0.12, "moon", 0.12); p.pool(u, 0.06, "moon", 0.75, 2.8); });
  },
  // What makes the cold: fans under the ceiling, ice hanging from them, tubs below.
  evaporator: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.56), n = Math.round(L / 0.34), W = L / n;
    p.panel(0, 0.54, -D, L, 1.08, "foamB", 0.75); p.box(0, 0.6, -D + 0.15, L - 0.06, 0.36, 0.28, "foam", 0.95); p.box(0, 0.96, -D + 0.15, L - 0.04, 0.02, 0.3, "steel", 1.4); p.box(0, 0.57, -D + 0.15, L - 0.04, 0.03, 0.3, "steel", 1.2); each(across(n, -L / 2 + 0.03, L / 2 - 0.03), (u, i) => { p.disc(u, 0.78, -D + 0.295, 0.14, "steel", 1.6, 0.016); p.disc(u, 0.78, -D + 0.305, 0.122, "dark"); for (let k = 0; k < 4; k++) { const a = twig(v, i) * 3 + k * 1.571; p.bar(u, 0.78, u + Math.cos(a) * 0.105, 0.78 + Math.sin(a) * 0.105, -D + 0.312, 0.045, 0.006, "steel", 1.2); } p.disc(u, 0.78, -D + 0.32, 0.028, "tub", 1.3, 0.016); });
    each(across(long * 12, -L / 2 + 0.05, L / 2 - 0.05), (u, i) => { const h = twig(v, i); p.box(u, 0.57 - 0.05 - 0.13 * h * h, -D + 0.16 + 0.1 * twig(v, i + 9), 0.024, 0.05 + 0.13 * h * h, 0.024, "ice", 1.1); if (h > 0.6) p.box(u, 0.57 - 0.2 * h, -D + 0.2, 0.012, 0.2 * h, 0.012, "ice", 1.25); }); for (const [y, a] of [[0.42, 0.4], [0.34, 0.44]]) p.lie(L * 0.02, y - 0.2, -D + 0.05, L * 2 * a, 0.02, "ice", 0.9);
    each(across(long, -L / 2, L / 2), (u, i) => { p.box(u, 0.0, -D + 0.24, 0.5, 0.1, 0.26, "tub"); p.box(u, 0.1, -D + 0.24, 0.52, 0.014, 0.28, "tub", 1.35); p.box(u, 0.108, -D + 0.24, 0.47, 0.008, 0.23, "ice"); for (let k = 0; k < 6; k++) p.box(u - 0.19 + k * 0.076, 0.114, -D + 0.24 + 0.05 * (twig(v, k + i) - 0.5), 0.06, 0.014 + 0.03 * twig(v, k), 0.1, "ice", 1.15, twig(v, k) * 2); p.pool(u, 0.1, "moon", 0.65, 2.2); });
  },
  // Ice in blocks from floor to ceiling, light in it.
  icewall: (p, { long, deep, v }) => {
    const L = long - 0.14, D = Math.min(deep, 0.5), W = L / (long * 3);
    p.lit(0, 0.46, -D + 0.02, "w", L, 0.9, "iceLit", 0.5); for (let r = 0; r < 6; r++) for (let i = 0; i <= long * 3; i++) { const a = -L / 2 + (i + (r % 2 ? 0.5 : 0)) * W, u0 = Math.max(-L / 2, a - W / 2 + 0.006), u1 = Math.min(L / 2, a + W / 2 - 0.006), h = twig(v + r * 0.37, i); if (u1 - u0 < 0.04 || (r === 5 && h < 0.4)) continue; p.box((u0 + u1) / 2, r * 0.15, -D + 0.13 + 0.03 * h, u1 - u0, 0.142, 0.2, "ice", 0.62 + 0.28 * h); p.box((u0 + u1) / 2, r * 0.15 + 0.02, -D + 0.232 + 0.03 * h, 0.016, 0.1, 0.003, "ice", 1.2); }
    p.box(L * 0.2, 0, 0.02, 0.36, 0.015, 0.2, "slate"); p.box(L * 0.2, 0.015, 0.02, 0.26, 0.12, 0.16, "ice", 0.8); for (const [a, b] of [[-0.05, 0.25], [0.02, 0.3]]) p.box(-L * 0.2 + a, 0, -0.1, 0.012, b, 0.012, "wood", 2); for (const u of across(long, -L / 2, L / 2)) { p.pool(u, 0.05, "moon", 0.72, 2.8); p.halo(u, 0.5, -0.1, "moon", 0.14, 0.3, 0.3); }
  },
  // The coldest of the cells, its thick door swung open: blue ice, a chest on a block of it.
  icecell: (p, { long, deep, v }) => {
    const L = long - 0.12, D = deep, M = 1.0;
    p.panel(0, 0.54, -D + 0.012, L, 1.08, "foamB", 0.8); p.lit(0, 0.42, -D + 0.02, "w", M, 0.82, "iceLit", 0.7); p.flat(0, -D / 2, M, D, "icefloor", 1.15, 0.004); for (let r = 0; r < 5; r++) for (const s of [-1, 1]) for (let k = 0; k < 2 - (r > 2 ? 1 : 0); k++) p.box(s * (M / 2 - 0.09 - k * 0.15), r * 0.13, -D + 0.12 + 0.03 * twig(v, r + k), 0.14, 0.124, 0.18, "ice", 0.7 + 0.3 * twig(v, r * 2 + k + s));
    p.box(0, 0, -D + 0.24, 0.34, 0.16, 0.24, "ice", 0.85); p.box(0, 0.16, -D + 0.24, 0.32, 0.004, 0.22, "ice", 1.3); p.box(0, 0.164, -D + 0.24, 0.2, 0.09, 0.12, "steel", 1.6); p.box(0, 0.254, -D + 0.24, 0.21, 0.012, 0.13, "steel", 2); for (const s of [-1, 1]) p.box(s * 0.05, 0.2, -D + 0.303, 0.02, 0.03, 0.006, "tub", 1.3); for (let k = 0; k < 12; k++) p.box(-M / 2 + 0.05 + (k * (M - 0.1)) / 11, 0.76 - 0.1 * twig(v, k), -0.06, 0.03, 0.06 + 0.1 * twig(v, k), 0.03, "ice", 1.15);
    for (const s of [-1, 1]) { p.box(s * (M / 2 + 0.05), 0, -0.05, 0.1, 0.9, 0.12, "steel", 1.4); for (let k = 0; k < 6; k++) p.box(s * (M / 2 + 0.02), 0.04 + k * 0.13, 0.014, 0.05, 0.05 + 0.04 * twig(v, k), 0.02, "ice", 1.1); } p.box(0, 0.86, -0.05, M + 0.2, 0.1, 0.12, "steel", 1.5);
    // The door, flat against the wall beside its cell.
    const u = M / 2 + 0.1 + (L / 2 - M / 2 - 0.1) / 2 , B = L / 2 - M / 2 - 0.12; p.box(u, 0.02, 0.06, B, 0.84, 0.12, "foam", 1); p.box(u, 0.08, 0.124, B - 0.1, 0.72, 0.012, "foam", 1.15); p.box(u, 0.4, 0.14, B * 0.6, 0.03, 0.03, "tub", 1.3); p.box(-u, 0, -0.1, B, 0.2, 0.24, "foamB"); p.box(-u, 0.2, -0.1, B + 0.01, 0.014, 0.25, "foam", 1.15); p.box(-u, 0.214, -0.1, B * 0.7, 0.12, 0.2, "tub");
    p.pool(0, -0.2, "moon", 0.95, 4.2); p.pool(0, 0.14, "moon", 0.8, 2.6); p.halo(0, 0.45, -0.1, "moon", 0.22, 0.25, 0.4);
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
  // Bank: a field of marble with a star of brass in its middle.
  rosette(o, { flat }) {
    const [cx, cz, sx, sz] = middle(o, 0.25), r = Math.min(sx, sz) / 2 - 0.22;
    flat(cx, cz, sx, sz, "marbleDark"); flat(cx, cz, sx - 0.12, sz - 0.12, "zoneA", 1, 0.003); frame(flat, cx, cz, sx - 0.2, sz - 0.2, 0.03, "brass", 0.9, 0.004); for (const x of sx > 3.4 ? [-sx / 2 + 0.7, sx / 2 - 0.7] : []) { flat(cx + x, cz, 0.5, 0.5, "marbleDark", 1, 0.004); flat(cx + x, cz, 0.36, 0.36, "brass", 0.85, 0.005); flat(cx + x, cz, 0.2, 0.2, "zoneA", 1.05, 0.006); }
    // A lozenge out of strips, a cross in it.
    for (let k = -8; k <= 8; k++) { const half = r * (1 - Math.abs(k) / 9); flat(cx, cz + (k * r) / 8.5, 2 * half, r / 8.5 + 0.002, "marbleDark", 1, 0.004); if (half > 0.1) flat(cx, cz + (k * r) / 8.5, 2 * half - 0.14, r / 8.5 + 0.002, "marble", 0.95, 0.005); if (Math.abs(k) < 5) flat(cx, cz + (k * r) / 8.5, 2 * r * (0.5 - Math.abs(k) / 10), r / 8.5 + 0.002, "brass", 0.9, 0.006); } flat(cx, cz, r * 0.3, r * 0.3, "marbleDark", 1, 0.007);
  },
  // Archive: the rails that shelves ran on, a number at the end of each pair.
  railfield(o, { flat, letter, hash }) {
    const [cx, cz, sx, sz] = middle(o, 0.25), n = Math.floor(sz / 0.6);
    flat(cx, cz, sx, sz, "border", 1.1); for (let i = 0; i < n; i++) { const z = cz + (i - (n - 1) / 2) * (sz / n); flat(cx, z, sx - 0.2, 0.3, "zoneA", 1, 0.003); for (const s of [-0.1, 0.1]) { flat(cx, z + s, sx - 0.2, 0.05, "dark", 1, 0.004); flat(cx, z + s, sx - 0.2, 0.018, "steel", 1.7, 0.005); } for (const s of [-1, 1]) { flat(cx + s * (sx / 2 - 0.3), z, 0.3, 0.3, "border", 0.9, 0.0055); letter(cx + s * (sx / 2 - 0.3), z, 0.24, String(1 + ((i + Math.floor(hash(o.x0, o.y0) * 9)) % 9)), "paper"); } }
  },
  // Department store: a pale runner between dark edges, lozenges down its middle.
  catwalk(o, { flat }) {
    const [cx, cz, sx, sz] = middle(o, 0.25), alongX = sx > sz, long = Math.max(sx, sz), wide = Math.min(sx, sz), put = (a, b, la, lb, name, k = 1, y = 0.003) => (alongX ? flat(cx + a, cz + b, la, lb, name, k, y) : flat(cx + b, cz + a, lb, la, name, k, y));
    put(0, 0, long, wide, "rugEdge", 1, 0.002); put(0, 0, long - 0.1, wide - 0.1, "rug"); for (const s of [-1, 1]) put(0, s * (wide / 2 - 0.14), long - 0.2, 0.025, "brass", 1, 0.004); for (let i = 0; i < Math.floor(long / 0.7); i++) { const a = (i + 0.5 - Math.floor(long / 0.7) / 2) * 0.7; for (let k = -3; k <= 3; k++) put(a + k * 0.06, 0, 0.062, 0.5 - Math.abs(k) * 0.13, "rugEdge", 1, 0.004); put(a, 0, 0.12, 0.12, "brass", 1.05, 0.005); }
  },
  // Clinic: three lines in the floor that lead to three doors, each with its colour.
  guideline(o, { flat, letter }) {
    const [cx, cz, sx, sz] = middle(o, 0.25), alongX = sx > sz, long = Math.max(sx, sz), wide = Math.min(sx, sz), put = (a, b, la, lb, name, k = 1, y = 0.003) => (alongX ? flat(cx + a, cz + b, la, lb, name, k, y) : flat(cx + b, cz + a, lb, la, name, k, y));
    for (const [i, c] of ["lineRose", "lineBlue", "lineSand"].entries()) { const b = (i - 1) * 0.17, end = long / 2 - 0.3 - i * 0.35, s = i === 1 ? 1 : -1, far = i === 1 ? wide / 2 - 0.3 : (i ? 1 : -1) * (wide / 2 - 0.3); put(0, b, 2 * end + 0.075, 0.075, c); for (const t of [-1, 1]) { put(t * end, (b + far * t * s) / 2, 0.075, Math.abs(far * t * s - b) + 0.075, c); put(t * end, far * t * s, 0.36, 0.36, c, 1, 0.0045); letter(alongX ? cx + t * end : cx + far * t * s, alongX ? cz + far * t * s : cz + t * end, 0.28, "ABC"[i], "white"); } for (let a = -end + 0.4; a < end - 0.2; a += 0.8) for (const [d, w] of [[0, 0.075], [0.045, 0.045], [-0.03, 0.11]]) put(a + d, b, 0.045, w, "white", 0.9, 0.0045); }
  },
  // Studio: where the set of tomorrow will stand, in tape: corners, a grid of crosses, letters.
  tapegrid(o, { flat, letter }) {
    const [cx, cz, sx, sz] = middle(o, 0.3);
    flat(cx, cz, sx, sz, "setfloor", 0.95); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { flat(cx + a * (sx / 2 - 0.3), cz + b * (sz / 2 - 0.06), 0.5, 0.05, "tape", 1, 0.004); flat(cx + a * (sx / 2 - 0.06), cz + b * (sz / 2 - 0.3), 0.05, 0.5, "tape", 1, 0.004); }
    for (let x = 0.5; x < sx - 0.3; x += 0.5) for (const s of [-1, 1]) flat(cx - sx / 2 + x, cz + s * (sz / 2 - 0.06), 0.2, 0.03, "sheetWhite", 0.9, 0.0035); for (let z = 0.5; z < sz - 0.3; z += 0.5) for (const s of [-1, 1]) flat(cx + s * (sx / 2 - 0.06), cz - sz / 2 + z, 0.03, 0.2, "sheetWhite", 0.9, 0.0035);
    const n = Math.floor(sx - 0.4), m = Math.floor(sz - 0.4); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const x = cx + i - (n - 1) / 2, z = cz + j - (m - 1) / 2; if ((i + j) % 3 === 1) letter(x, z, 0.36, "ABCDEFGH"[(i * 2 + j) % 8], "sheetWhite"); else { flat(x, z, 0.24, 0.03, "tape", 1, 0.004); flat(x, z, 0.03, 0.24, "tape", 1, 0.004); } }
  },
  // Server hall: plates with slots, cold air and blue light out of them.
  coldaisle(o, { flat, pool }) {
    const [cx, cz, sx, sz] = middle(o, 0.25), step = 0.5, n = Math.floor(sx / step), m = Math.floor(sz / step);
    flat(cx, cz, n * step + 0.08, m * step + 0.08, "steel", 1.2); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const x = cx + (i - (n - 1) / 2) * step, z = cz + (j - (m - 1) / 2) * step; flat(x, z, 0.47, 0.47, (i + j) % 2 ? "zoneA" : "zoneB", 1, 0.003); if ((i + j) % 2) for (let k = 0; k < 6; k++) flat(x - 0.175 + k * 0.07, z, 0.034, 0.38, "airA", 1, 0.0045); } for (let x = -sx / 2 + 0.6; x < sx / 2; x += 1.1) pool(cx + x, cz, "rack", 0.85, 1.7);
  },
  // Control room: frames in the carpet, one in the other, a sign woven into the middle.
  sector(o, { flat }) {
    const [cx, cz, sx, sz] = middle(o, 0.2), n = Math.floor(Math.min(sx, sz) / 0.44);
    for (let i = 0; i < n; i++) flat(cx, cz, sx - i * 0.42, sz - i * 0.42, i % 2 ? "zoneB" : "zoneA", 1, 0.002 + i * 0.0008, "carpet"); const y = 0.003 + n * 0.0008, long = Math.max(0.3, sx - (n - 1) * 0.42), wide = Math.max(0.3, sz - (n - 1) * 0.42); frame(flat, cx, cz, long, wide, 0.04, "rugEdge", 1, y); for (const s of [-1, 1]) { flat(cx + s * (sx / 2 - 0.08), cz, 0.03, sz - 0.1, "rugEdge", 0.9, 0.0025); flat(cx, cz + s * (sz / 2 - 0.08), sx - 0.1, 0.03, "rugEdge", 0.9, 0.0025); }
  },
  // Depot: rails in setts, oil between them.
  tramrails(o, { flat, letter, hash }) {
    const [cx, cz, sx, sz] = middle(o, 0.2), alongX = sx > sz, long = Math.max(sx, sz), wide = Math.min(sx, sz), put = (a, b, la, lb, name, k = 1, y = 0.003) => (alongX ? flat(cx + a, cz + b, la, lb, name, k, y) : flat(cx + b, cz + a, lb, la, name, k, y)), rows = wide > 1.9 ? [-wide / 4, wide / 4] : [0];
    for (const r of rows) { put(0, r, long, 0.86, "sett", 1, 0.002); for (let i = 0; i < long / 0.2; i++) for (let j = 0; j < 4; j++) if ((i * 7 + j * 3) % 5 < 3) put(-long / 2 + 0.1 + i * 0.2, r - 0.315 + j * 0.21, 0.18, 0.19, "sett", 1.08 + 0.12 * hash(i, j + r), 0.003); for (const s of [-1, 1]) { put(0, r + s * 0.25, long, 0.09, "dark", 1, 0.004); put(0, r + s * 0.25, long, 0.045, "steel", 1.9, 0.005); } for (let i = 0; i < long / 1.3; i++) { const a = -long / 2 + 0.6 + i * 1.3 + 0.4 * hash(i, r), h = hash(i, r + 3); put(a, r, 0.3 + 0.2 * h, 0.2, "oil", 1, 0.0045); put(a + 0.05, r + 0.04, 0.2, 0.26, "oil", 1, 0.0047); } letter(alongX ? cx - long / 2 + 0.35 : cx + r, alongX ? cz + r : cz + long / 2 - 0.35, 0.36, String(1 + Math.floor(hash(o.x0, r) * 9)), "stripe"); }
  },
  // Cold store: a gutter with a grid, pale tiles to both sides, lines where the tubs go.
  drainline(o, { flat, hash }) {
    const [cx, cz, sx, sz] = middle(o, 0.25), alongX = sx > sz, long = Math.max(sx, sz), wide = Math.min(sx, sz), put = (a, b, la, lb, name, k = 1, y = 0.003) => (alongX ? flat(cx + a, cz + b, la, lb, name, k, y) : flat(cx + b, cz + a, lb, la, name, k, y));
    for (const s of [-1, 1]) { put(0, s * (wide / 2 - 0.04), long, 0.06, "tub"); for (let i = 0; i < Math.floor(long / 0.3); i++) if (i % 2) put(-long / 2 + 0.15 + i * 0.3, s * (wide / 2 - 0.16), 0.16, 0.05, "tub", 0.9); } put(0, 0, long, 0.5, "icefloor", 0.95); for (let i = 0; i < long / 0.25; i++) for (const b of [-0.19, 0.19]) if (hash(i, b * 10) > 0.35) put(-long / 2 + 0.125 + i * 0.25, b, 0.235, 0.11, "icefloor", 1.15, 0.004);
    put(0, 0, long, 0.2, "slate", 1, 0.0045); for (let i = 0; i < long / 0.09; i++) put(-long / 2 + 0.045 + i * 0.09, 0, 0.04, 0.15, "dark", 1, 0.0055);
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
  bronze(p, s) { p.box(s * 0.4, 0, 0, 0.2, 0.62, 0.2, "marble", 0.95); p.box(s * 0.4, 0.62, 0, 0.23, 0.05, 0.24, "marble", 1.2); p.box(s * 0.272, 0, 0.17, 0.02, 0.3, 0.24, "brass", 0.8); for (const y of [0.03, 0.12, 0.21]) for (const w of [0.115, 0.225]) p.box(s * 0.26, y, w, 0.004, 0.07, 0.08, "brass", 1.2); for (const w of [-0.101, 0.101]) { p.box(s * 0.4, 0.3, w, 0.08, 0.14, 0.02, "brass"); p.lit(s * 0.4, 0.37, w + Math.sign(w) * 0.0115, w > 0 ? "w" : "-w", 0.05, 0.1, "warm"); p.pool(s * 0.2, w * 3, "warm", 0.6, 1.9); } },
  // Pale stone, a glass pane in brass, a lamp over it.
  portal(p, s) { p.box(s * 0.42, 0, 0, 0.16, 0.7, 0.18, "plinth", 0.95); p.box(s * 0.42, 0.7, 0, 0.19, 0.04, 0.22, "plinth", 1.25); p.box(s * 0.27, 0, 0.2, 0.014, 0.42, 0.014, "brass"); p.box(s * 0.27, 0, 0.09, 0.014, 0.42, 0.014, "brass"); for (const y of [0.0, 0.12, 0.41]) p.box(s * 0.27, y, 0.145, 0.014, 0.014, 0.12, "brass", 1.1); p.box(s * 0.27, 0.2, 0.145, 0.004, 0.05, 0.1, "glassP"); for (const [w, way] of [[0.0915, "w"], [-0.0915, "-w"]]) { p.lit(s * 0.42, 0.42, w, way, 0.08, 0.36, "display", 0.45); p.pool(s * 0.2, w * 3, "white", 0.55, 1.8); } },
  // Two leaves with a round window each, kicked at the foot.
  porthole(p, s) { p.box(s * 0.46, 0, 0, 0.08, 0.54, 0.14, "white", 0.9); p.box(s * 0.272, 0, 0.17, 0.014, 0.3, 0.22, "white", 1.05); p.box(s * 0.263, 0, 0.17, 0.004, 0.08, 0.21, "steel", 1.8); p.lie(s * 0.263, 0.21, 0.17, 0.005, 0.045, "steel", 1.7); p.lie(s * 0.2615, 0.21, 0.17, 0.005, 0.034, "seatB"); p.box(s * 0.36, 0, 0, 0.12, 0.54, 0.03, "seatB", 0.9); p.pool(s * 0.2, 0, "soft", 0.6, 1.8); },
  // A wall within the wall, wedges on it, so that nothing is heard.
  soundlock(p, s) { p.box(s * 0.39, 0, 0, 0.22, 0.6, 0.24, "wedge", 0.8); for (const w of [-0.122, 0.122]) for (let r = 0; r < 5; r++) for (const c of [-0.05, 0.05]) p.box(s * 0.39 + c, 0.04 + r * 0.108, w, (r + (c > 0 ? 1 : 0)) % 2 ? 0.09 : 0.03, (r + (c > 0 ? 1 : 0)) % 2 ? 0.03 : 0.09, 0.016, "wedge", 1.4); p.box(s * 0.273, 0, 0.2, 0.03, 0.34, 0.15, "body", 1.7); p.box(s * 0.255, 0.15, 0.2, 0.008, 0.05, 0.1, "steel", 1.8); p.pool(s * 0.2, 0.25, "cool", 0.45, 1.1); },
  // Leaves that slide into the wall, a line of light down the edge of each.
  airlock(p, s) { p.box(s * 0.41, 0, 0, 0.18, 0.66, 0.2, "casing", 0.95); p.box(s * 0.41, 0.66, 0, 0.2, 0.05, 0.22, "casing", 1.3); p.box(s * 0.3, 0, 0, 0.06, 0.62, 0.04, "steel", 1.7); for (const y of [0.1, 0.3, 0.5]) p.box(s * 0.3, y, 0, 0.064, 0.02, 0.05, "dark"); for (const [w, way] of [[0.1015, "w"], [-0.1015, "-w"]]) { p.lit(s * 0.34, 0.33, w, way, 0.014, 0.52, "edgeLight", 0.9); p.lit(s * 0.44, 0.28, w, way, 0.05, 0.07, "edgeLight", 0.5); } p.pool(s * 0.2, 0, "cool", 0.65, 2.0); },
  // A gate that rolls up, its rail in paint, a post before it.
  roller(p, s) { p.box(s * 0.43, 0, 0, 0.14, 0.9, 0.2, "jackC", 0.8); p.box(s * 0.35, 0, 0, 0.03, 0.9, 0.1, "steel", 1.4); for (let r = 0; r < 5; r++) p.box(s * 0.43, 0.06 + r * 0.12, 0, 0.144, 0.05, 0.206, "stripe"); p.box(s * 0.39, 0.86, 0, 0.22, 0.14, 0.16, "steel", 1.1); p.cyl(s * 0.31, 0, 0.27, 0.026, 0.13, "stripe"); p.cyl(s * 0.31, 0.05, 0.27, 0.028, 0.03, "dark"); p.pool(s * 0.2, 0, "warm", 0.6, 2.0); },
  // Thick and white, strips of film in it, ice at its foot.
  icedoor(p, s) { p.box(s * 0.42, 0, 0, 0.16, 0.8, 0.26, "foam", 0.9); p.box(s * 0.42, 0.8, 0, 0.18, 0.05, 0.28, "steel", 1.4); for (let k = 0; k < 3; k++) p.box(s * (0.335 - k * 0.028), 0.03, 0.02 * (k % 2), 0.026, 0.7, 0.008, "film", 1.1 + 0.15 * k); for (const w of [-0.14, 0.14]) { p.box(s * 0.4, 0, w, 0.13, 0.05, 0.05, "ice"); p.box(s * 0.44, 0, w, 0.06, 0.11, 0.04, "ice", 1.15); p.box(s * 0.42, 0.2, w * 0.94, 0.06, 0.3, 0.012, "tub"); } p.pool(s * 0.2, 0, "moon", 0.6, 2.2); },
};
