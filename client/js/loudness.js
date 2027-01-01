// client/js/loudness.js — how much strong colour a view may hold (S15 "Signage"; D85/Q142).
//
// The plan's limits are for the average of a district; a single view stops at 5% (D97) of the
// picture. So the signs of the whole city are weighed in every picture an operative can stand
// in: each place on a street and its kerbs, all four views, at the usual zoom. Where a view
// holds too much, a whole piece goes (a tower, or all the tubes of one house, or a corner
// house's sign in both its streets; under a large board there is what its wall had without it),
// and roofs that are seen from quiet places only may write instead. Nothing in it but the static city, so everybody sees the same signs.
//
// It estimates: the area a sign shows to the camera, where no building stands before it,
// times a weight for its kind and its colour (tokens.dressing.loudness, fitted to pictures counted by
// debugging/dbg_feel.mjs).

import { massBefore } from "./cutaway.js";

const PITCH = Math.PI / 4, FLAT = Math.SQRT1_2, VIEWS = [1, 3, 5, 7].map((k) => (k * Math.PI) / 4), KERB = 0.4;
const ACROSS = [-1 / 3, 0, 1 / 3];

// What the camera at `azimuth` sees of a sign: how wide and high it is, along which way it
// runs, and the area it shows in the picture. Null for the back of something on a wall.
function faceOf(s, dx, dz) {
  const facing = s.nx * dx + s.nz * dz > 0;
  switch (s.kind) {
    // Seen from above, wherever it runs; its front counts on this side of the house only.
    case "tube": return facing || s.roof ? { ax: s.nz, az: -s.nx, wide: s.long, high: 0, area: s.long * 0.017 } : null;
    case "blade": return { ax: s.nx, az: s.nz, wide: s.cell, high: s.count * s.cell, area: (s.count * s.cell * s.cell) / 2 };
    case "pylon": return { ax: dz, az: -dx, wide: s.cell, high: s.count * s.cell, area: s.count * s.cell * s.cell };
    case "banner": case "screen": case "grand": if (!facing) return null; // falls through
    case "crown": case "billboard": {
      const wide = s.wide ?? s.count * s.cell, high = s.high ?? s.cell;
      return { ax: s.nz, az: -s.nx, wide, high, area: (wide * high) / 2 };
    }
    default: return null;
  }
}

// Every picture there is, and what is in it: `held` in percent, by view.
export function createLoudness({ road, size, index }, cfg) {
  const halfU = cfg.across / 2, halfV = halfU / cfg.aspect, picture = 4 * halfU * halfV, held = [], where = [], bins = VIEWS.map(() => new Map());
  VIEWS.forEach((azimuth, view) => {
    const dx = Math.sin(azimuth), dz = Math.cos(azimuth);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (!road(x, y)) continue;
      const kerbs = [[0, 0], ...(road(x, y - 1) && road(x, y + 1) ? [[-KERB, 0], [KERB, 0]] : []), ...(road(x - 1, y) && road(x + 1, y) ? [[0, -KERB], [0, KERB]] : [])];
      for (const [kx, kz] of kerbs) {
        const px = x + 0.5 + kx, pz = y + 0.5 + kz, u = px * dz - pz * dx, v = -(px * dx + pz * dz) * FLAT, key = `${Math.floor(u)},${Math.floor(v)}`;
        if (!bins[view].has(key)) bins[view].set(key, []);
        bins[view].get(key).push([held.length, u, v]);
        held.push(0); where.push({ x: px, z: pz, view });
      }
    }
  });
  // What these signs add, picture by picture: Map(picture -> percent).
  function weigh(signs) {
    const out = new Map();
    for (const s of signs) {
      const weight = cfg.weights[s.kind] * (cfg.hues[s.hex] ?? 1);
      if (!weight) continue;
      VIEWS.forEach((azimuth, view) => {
        const dx = Math.sin(azimuth), dz = Math.cos(azimuth), face = faceOf(s, dx, dz);
        if (!face) return;
        const ups = face.high ? ACROSS : [0], part = (100 * weight * face.area) / (picture * ACROSS.length * ups.length);
        for (const a of ACROSS) for (const h of ups) {
          const x = s.x + face.ax * face.wide * a, z = s.z + face.az * face.wide * a, y = s.y + face.high * h;
          if (massBefore(index, x + dx * 0.03, y, z + dz * 0.03, azimuth, PITCH)) continue;
          const u = x * dz - z * dx, v = (y - (x * dx + z * dz)) * FLAT;
          for (let bu = Math.floor(u - halfU); bu <= Math.floor(u + halfU); bu++) for (let bv = Math.floor(v - halfV); bv <= Math.floor(v + halfV); bv++) {
            for (const [id, cu, cv] of bins[view].get(`${bu},${bv}`) ?? []) {
              if (Math.abs(cu - u) <= halfU && Math.abs(cv - v) <= halfV) out.set(id, (out.get(id) ?? 0) + part);
            }
          }
        }
      });
    }
    return out;
  }
  const add = (load, sign = 1) => { for (const [id, share] of load) held[id] += sign * share; };
  return { held, where, weigh, add };
}

// `signs` with whatever is too loud taken out and quiet roofs filled. Signs that belong
// together carry the same `piece`; one without a piece always stays. `offers`: [() => signs]
// of houses that have none, in the order they are asked. `free`: may a sign hang there?
export function balanceSigns({ signs, offers, free, road, size, index, keep = 1 }, cfg) {
  const loud = createLoudness({ road, size, index }, cfg), pieces = new Map(), seenIn = new Map(), gone = new Set();
  for (const s of signs) { const key = s.piece ?? ""; if (!pieces.has(key)) pieces.set(key, []); pieces.get(key).push(s); }
  const loads = new Map(), back = [];
  const enter = (key) => {
    const load = loud.weigh(pieces.get(key));
    loads.set(key, load); loud.add(load);
    if (key) for (const id of load.keys()) { if (!seenIn.has(id)) seenIn.set(id, []); seenIn.get(id).push(key); }
  };
  for (const key of pieces.keys()) enter(key);
  // A board has gone: its wall is as it would have been, and may be too loud in its turn.
  const uncover = (s) => {
    const list = s.instead.flat(), keys = new Set(list.map((o) => o.piece ?? `under ${s.piece}`));
    for (const key of keys) pieces.set(key, list.filter((o) => (o.piece ?? `under ${s.piece}`) === key));
    back.push(...list);
    for (const key of keys) enter(key);
  };
  // What the city wins when a piece goes, against what it loses: the first is counted where a
  // view holds too much, the second where it does not, and most where it holds little.
  const worth = (key) => {
    let won = 0, lost = 0.01;
    for (const [id, share] of loads.get(key)) {
      const over = Math.min(share, Math.max(0, loud.held[id] - cfg.most));
      won += over; lost += (share - over) / (0.3 + loud.held[id]);
    }
    // The large ones are few and made to be seen: something else goes first.
    return (won / lost) * (pieces.get(key)[0].hero ? 0.02 : pieces.get(key)[0].kind === "grand" ? keep : 1);
  };
  const worstFirst = () => [...loud.held.keys()].filter((id) => loud.held[id] > cfg.most).sort((a, b) => loud.held[b] - loud.held[a] || a - b);
  // Once more when what came back under a board has made another view too loud.
  for (let before = -1; before !== gone.size;) {
    before = gone.size;
    for (const id of worstFirst()) {
      while (loud.held[id] > cfg.most) {
        const there = (seenIn.get(id) ?? []).filter((key) => !gone.has(key) && loads.get(key).get(id) > 0.05).map((key) => [worth(key), key]);
        if (!there.length) break;
        const [, out] = there.reduce((a, b) => (b[0] > a[0] ? b : a));
        gone.add(out);
        loud.add(loads.get(out), -1);
        for (const s of pieces.get(out)) if (s.instead) uncover(s);
      }
    }
  }
  const kept = signs.concat(back).filter((s) => !gone.has(s.piece));
  const crowded = (s) => kept.some((o) => o.foot !== undefined && !o.roof && Math.abs(Math.floor(o.x) - Math.floor(s.x)) <= 1 && Math.abs(Math.floor(o.z) - Math.floor(s.z)) <= 1);
  for (const offer of offers) {
    const more = offer().filter(free);
    if (more.some((s) => s.foot !== undefined && crowded(s))) continue;
    const load = loud.weigh(more);
    let before = 0, most = 0;
    for (const [id, share] of load) { before += loud.held[id] / load.size; most = Math.max(most, loud.held[id] + share); }
    // Not where nobody would see it, and only where the pictures that show it hold little.
    if (!load.size || before > cfg.quiet || most > cfg.most) continue;
    loud.add(load);
    kept.push(...more);
  }
  return kept;
}
