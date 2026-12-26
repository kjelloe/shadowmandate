// client/js/traffic.js — vehicles on every street (CF-4, specs/10 3.5). Pure: tiles,
// seed and tick in, places out. SCENERY: nothing here comes from the engine or from a
// view, no rule knows of it, and every client works out the same cars at the same tick.
//
// HOW IT NEVER JAMS AND NEVER CRASHES, without looking at any other car:
//   1. At every junction the arms are paired, so that each lane leads into exactly one
//      other. The lanes of the city fall into closed rounds and no two rounds share one.
//   2. All signals have one cycle. Each arm of a junction has its own green, long
//      enough to clear the junction, so two cars are never in one together.
//   3. A round's timetable is played once, waiting at every red. It ends where it began,
//      a whole number of cycles later. Cars of a round are whole cycles apart (at least
//      two), so each meets the same lights as the first and drives the same timetable.

import { hash2 } from "./terrain3d.js";

export const LANE = 0.125;               // cells to the right of the middle of the road
export const PHASE = 26, CYCLE = PHASE * 4;          // ticks
const TICK = 0.1, OPEN = 7;              // ticks a green may be entered
const STOP = 0.92;                       // cells from the middle of a junction: before the crossing
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];     // east, south, west, north

const rightOf = ([dx, dy]) => [-dy, dx];
const opposite = (d) => (d + 2) % 4;

// The ways to pair four (or three) arms so that nobody is sent back where he came from.
function pairings(arms) {
  const out = [];
  const place = (i, used) => {
    if (i === arms.length) { out.push([...used]); return; }
    for (const a of arms) if (a !== arms[i] && !used.includes(a)) place(i + 1, [...used, a]);
  };
  place(0, []);
  return out;
}

// Lanes -> closed rounds. Each round: its line as points, with stops and bends on it.
export function trafficRounds(tiles, size, seed) {
  const road = (x, y) => x >= 0 && y >= 0 && x < size && y < size && (tiles[y * size + x] === 1 || tiles[y * size + x] === 6);
  const armsAt = (x, y) => [0, 1, 2, 3].filter((d) => road(x + DIRS[d][0], y + DIRS[d][1]));
  const node = (x, y) => {
    const arms = armsAt(x, y);
    return arms.length === 2 && arms[1] - arms[0] === 2 ? null : arms;
  };
  const leaves = new Map();              // "x,y,heading" -> heading on the way out
  const turnOf = (x, y, heading, arms) => {
    const key = `${x},${y}`;
    if (!leaves.has(key)) {
      const ways = pairings(arms);
      leaves.set(key, ways.length ? { arms, out: ways[Math.floor(hash2(seed ^ 0x7ac1, x, y) * ways.length) % ways.length] } : { arms, out: arms });
    }
    const { out } = leaves.get(key);
    return out[arms.indexOf(opposite(heading))];
  };
  const seen = new Set(), rounds = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!road(x, y)) continue;
      const arms = node(x, y);
      if (!arms || !arms.length) continue;
      for (const first of arms) {
        if (seen.has(`${x},${y},${first}`)) continue;
        const nodes = [];
        let cx = x, cy = y, heading = first;
        while (!seen.has(`${cx},${cy},${heading}`)) {
          seen.add(`${cx},${cy},${heading}`);
          let nx = cx + DIRS[heading][0], ny = cy + DIRS[heading][1], next = node(nx, ny);
          while (!next) { nx += DIRS[heading][0]; ny += DIRS[heading][1]; next = node(nx, ny); }
          const out = next.length === 1 ? opposite(heading) : turnOf(nx, ny, heading, next);
          nodes.push({ x: nx, y: ny, into: heading, out, arms: next.length });
          cx = nx; cy = ny; heading = out;
        }
        rounds.push(drawRound(nodes, seed));
      }
    }
  }
  return rounds.map(timetable).filter(Boolean);
}

// The line a round drives, as points about 0.05 cell apart, with what is on it.
function drawRound(nodes, seed) {
  // It begins at the stop line of its first signalled junction, if it has one.
  const start = Math.max(0, nodes.findIndex((n) => n.arms > 2));
  const list = [...nodes.slice(start), ...nodes.slice(0, start)];
  const points = [], marks = [];
  const add = (px, pz) => {
    const last = points.at(-1);
    const d = last ? Math.hypot(px - last.x, pz - last.z) : 0;
    if (last && d < 1e-6) return;
    points.push({ x: px, z: pz, at: last ? last.at + d : 0 });
  };
  const line = (ax, az, bx, bz) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1));
    for (let i = 0; i <= n; i++) add(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n);
  };
  const lane = (n, d, along) => {
    const [dx, dy] = DIRS[d], [rx, ry] = rightOf(DIRS[d]);
    return [n.x + 0.5 + dx * along + rx * LANE, n.y + 0.5 + dy * along + ry * LANE];
  };
  const stopAt = (n) => (n.arms > 2 ? -STOP : -0.5);
  add(...lane(list[0], list[0].into, stopAt(list[0])));
  list.forEach((n, i) => {
    const next = list[(i + 1) % list.length];
    marks.push({ at: points.at(-1).at, node: n, signal: n.arms > 2,
      offset: Math.floor(hash2(seed ^ 0x51f4, n.x, n.y) * CYCLE), phase: n.into });
    if (n.arms === 1) {
      // The end of the road: round to the other lane.
      const [ax, az] = lane(n, n.into, 0.12), [bx, bz] = lane(n, n.out, -0.12), [dx, dy] = DIRS[n.into];
      line(...pointOf(points), ax, az);
      const bend = points.at(-1).at;
      for (let k = 1; k < 8; k++) {
        const a = (Math.PI * k) / 8, share = (1 - Math.cos(a)) / 2;
        add(ax + (bx - ax) * share + dx * Math.sin(a) * LANE, az + (bz - az) * share + dy * Math.sin(a) * LANE);
      }
      add(bx, bz);
      marks.push({ at: bend, slowTo: points.at(-1).at });
    } else {
      const turn = n.out !== n.into;
      const [ax, az] = lane(n, n.into, -0.42), [bx, bz] = lane(n, n.out, 0.42);
      line(...pointOf(points), ax, az);
      if (turn) {
        const [rx, ry] = rightOf(DIRS[n.into]), [sx, sy] = rightOf(DIRS[n.out]);
        const mx = n.x + 0.5 + (rx + sx) * LANE, mz = n.y + 0.5 + (ry + sy) * LANE, bend = points.at(-1).at;
        for (let k = 1; k <= 10; k++) {
          const t = k / 10, u = 1 - t;
          add(u * u * ax + 2 * u * t * mx + t * t * bx, u * u * az + 2 * u * t * mz + t * t * bz);
        }
        marks.push({ at: bend, slowTo: points.at(-1).at });
      } else line(ax, az, bx, bz);
    }
    line(...pointOf(points), ...lane(next, next.into, stopAt(next)));
  });
  return { points, marks: marks.sort((a, b) => a.at - b.at), length: points.at(-1).at };
}
const pointOf = (points) => [points.at(-1).x, points.at(-1).z];

const TOP = 1.0, SLOW = 0.5, GAIN = 1.1;             // cells a second, and per second
// Drives the round once and writes down where the car is at every tick.
function timetable({ points, marks, length }) {
  const stops = marks.filter((m) => m.node && m.signal), bends = marks.filter((m) => m.slowTo !== undefined);
  // When the light of this stop turns green next, counted from tick t.
  const greenIn = (m, t) => {
    const at = (((t - m.offset - m.phase * PHASE) % CYCLE) + CYCLE) % CYCLE;
    return at < OPEN ? 0 : CYCLE - at;
  };
  const begin = stops.length ? ((stops[0].offset + stops[0].phase * PHASE) % CYCLE) : 0;
  const drove = [];
  let s = 0, speed = 0, next = stops.length ? 1 : 0;
  for (let t = begin; ; t++) {
    drove.push(s);
    if (drove.length > 40000) return null;           // cannot happen on a grid; never hang a page
    let may = TOP;
    for (const b of bends) {
      if (s > b.slowTo) continue;
      may = Math.min(may, s >= b.at ? SLOW : Math.sqrt(SLOW ** 2 + 2 * GAIN * (b.at - s)));
      if (b.at - s > 1.4) break;
    }
    // The last stop is the first one again: there he waits for a whole number of cycles.
    const line = next < stops.length ? stops[next].at : length, left = line - s;
    const last = next >= stops.length;
    const open = last ? false : greenIn(stops[next], t) === 0;
    if (left <= 0.012 && last) {
      const wait = (CYCLE - ((t - begin) % CYCLE)) % CYCLE;
      for (let k = 0; k < wait; k++) drove.push(length);
      break;
    }
    if (left <= 0.012 && open) { next++; continue; }
    if (!(open && left < 0.3)) may = Math.min(may, Math.sqrt(Math.max(0, 2 * GAIN * left)));
    speed = Math.min(speed + GAIN * TICK, may);
    const step = Math.max(speed * TICK, left > 0.012 && !open ? Math.min(left, 0.006) : 0);
    s = open && left < 0.3 ? s + step : Math.min(line, s + step);
    if (open && s >= line) next++;
  }
  // `drove` starts at tick `begin`; the table is turned so that its first entry is tick 0.
  const period = Math.round(drove.length / CYCLE) * CYCLE;
  while (drove.length > period) drove.pop();
  while (drove.length < period) drove.push(length);
  const table = new Float32Array(period * 3);
  let k = 0;
  drove.forEach((at, i) => {
    while (k > 0 && points[k].at > at) k--;
    while (k + 2 < points.length && points[k + 1].at <= at) k++;
    const a = points[k], b = points[k + 1], share = Math.min(1, (at - a.at) / (b.at - a.at));
    // Which way it points: from its tail to its nose, so it swings through a bend.
    const tail = along(points, at - 0.1, length), nose = along(points, at + 0.1, length);
    table.set([a.x + (b.x - a.x) * share, a.z + (b.z - a.z) * share, Math.atan2(nose.x - tail.x, nose.z - tail.z)], ((i + begin) % period) * 3);
  });
  return { table, period, length };
}
function along(points, at, length) {
  const s = ((at % length) + length) % length;
  let lo = 0, hi = points.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (points[mid].at <= s) lo = mid; else hi = mid; }
  const a = points[lo], b = points[hi], share = (s - a.at) / (b.at - a.at || 1);
  return { x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share };
}

// Who drives: `share` of the places two cycles apart, each car with looks of its own.
export function trafficFleet(rounds, seed, { share, shapes, paints }) {
  const cars = [];
  rounds.forEach((round, r) => {
    const places = Math.floor(round.period / (2 * CYCLE));
    for (let k = 0; k < places; k++) {
      const h = (salt) => hash2(seed ^ salt, r, k);
      if (h(0xca51) >= share) continue;
      cars.push({ id: cars.length, round, start: k * 2 * CYCLE,
        shape: Math.floor(h(0xca52) * shapes) % shapes, paint: Math.floor(h(0xca53) * paints) % paints, sway: h(0xca54) });
    }
  });
  return cars;
}

// Where one car is at `tick`, which may lie between two ticks. Writes into `out`.
export function carAt(car, tick, out = {}) {
  const { table, period } = car.round;
  const t = (((tick + car.start) % period) + period) % period, i = Math.floor(t), j = (i + 1) % period, share = t - i;
  const [ax, az, ah] = [table[i * 3], table[i * 3 + 1], table[i * 3 + 2]], [bx, bz, bh] = [table[j * 3], table[j * 3 + 1], table[j * 3 + 2]];
  out.x = ax + (bx - ax) * share;
  out.z = az + (bz - az) * share;
  out.heading = ah + Math.atan2(Math.sin(bh - ah), Math.cos(bh - ah)) * share;
  // Cells a second, now and a moment ahead: what the brake lights and the nose show.
  out.speed = Math.hypot(bx - ax, bz - az) / TICK;
  const m = (i + 4) % period, n = (i + 5) % period;
  out.braking = Math.hypot(table[n * 3] - table[m * 3], table[n * 3 + 1] - table[m * 3 + 1]) / TICK < out.speed - 0.05 || out.speed < 0.05;
  return out;
}

// ── The train over the avenues ─────────────────────────────────────────────
export const TRAIN = { every: 600, speed: 1.5, cars: 5, pitch: 0.62, high: 0.75 };
export function trainAt(tick, lane, index) {
  const since = (((tick + index * 233) % TRAIN.every) + TRAIN.every) % TRAIN.every;
  const nose = since * TICK * TRAIN.speed, back = index % 2 === 1, out = [];
  for (let k = 0; k < TRAIN.cars; k++) {
    const d = nose - k * TRAIN.pitch;
    if (d < 0.2 || d > lane.len - 0.2) continue;
    const at = back ? lane.len - d : d;
    out.push({ x: lane.x + (lane.dx ? at : 0.5), z: lane.y + (lane.dy ? at : 0.5),
      heading: Math.atan2(lane.dx, lane.dy) + (back ? Math.PI : 0), first: k === 0, last: k === TRAIN.cars - 1 });
  }
  return out;
}
