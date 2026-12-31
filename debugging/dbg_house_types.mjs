// debugging/dbg_house_types.mjs — do two cities build different houses? (CV-2; specs/14, S15)
//
//   node debugging/dbg_house_types.mjs                    # 40 cities
//   CITIES=12 LIST=1 …                                    # and what each of them builds
//   CLIENT_DIR=/other/checkout …                          # another client: before / after
//
// A type is how a house is laid out together with what is on top of it; a city's mix in a kind of district is the share of its built cells
// that each type has. Printed: how far two cities are apart in the same kind (half the sum of the differences: 0 the same mix, 1 nothing in
// common); how far the two halves of ONE city are apart, which is chance; how often a half finds its other half among all halves of
// all cities; and how much of the street's middle houses hide in the four views; and
// the skyline: heights in cells and the share of blocks with a tower.

import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { azimuthFor } from "../client/js/scene.js";
import { world, ROOT, SIZE } from "./six_lib.mjs";

const { env } = process, dir = resolve(env.CLIENT_DIR ?? ROOT), from = (file) => import(join(dir, "client/js", file));
const [{ blockMassing, setTerrainTokens }, { cityOf, cityTokens }, { roofPlan }, { massIndex, massBefore }] = await Promise.all(["terrain3d.js", "citylook.js", "relief.js", "cutaway.js"].map(from));
const tokens = JSON.parse(readFileSync(join(dir, "client/assets/metadata/style_tokens.json"), "utf8")), KINDS = Object.keys(tokens.terrain.districtStyles);
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

function mixesOf(seed) {
  const { tiles, districts } = world(seed), { terrain } = cityTokens(tokens, cityOf(seed, tokens));
  setTerrainTokens(terrain);
  const { instances, regions } = blockMassing(tiles, SIZE, seed, districts), roofs = roofPlan(instances, SIZE, seed, terrain.relief), laid = new Map(), halves = [{}, {}];
  for (const r of regions) for (const p of r.parcels) for (const [x, y] of p.cells) laid.set(y * SIZE + x, p.template);
  for (const b of instances) if (!b.sub && b.style) { const half = halves[(Math.floor(b.x / 8) + Math.floor(b.y / 8)) % 2], mix = (half[b.style] ??= {}), type = `${laid.get(b.y * SIZE + b.x)}, ${b.cap ? b.cap.shape + (b.cap.hip ? " hipped" : "") : roofs.at(b).kind}`; mix[type] = (mix[type] ?? 0) + 1; }
  const index = massIndex(instances, SIZE);
  let hidden = 0, all = 0;
  for (let y = 2; y < SIZE - 2; y++) for (let x = 2; x < SIZE - 2; x++) if ([1, 6].includes(tiles[y * SIZE + x])) for (let q = 0; q < 4; q++) { all++; if (massBefore(index, x + 0.5, 0.1, y + 0.5, azimuthFor(q), Math.PI / 4)) hidden++; }
  // The skyline: how high each cell goes, and which blocks have a tower: seven storeys and more.
  const high = new Map(), sky = {}, tall = 7 * terrain.facade.storey;
  for (const b of instances) if (b.storeys) for (const [x, y] of cellsUnder(b)) { const key = y * SIZE + x; high.set(key, Math.max(high.get(key) ?? 0, (b.lift ?? 0) + b.h + (b.cap?.rise ?? 0))); }
  for (const r of regions) { const own = (sky[r.style] ??= { cells: [], blocks: 0, towers: 0 }), all = r.cells.map(([x, y]) => high.get(y * SIZE + x)); own.cells.push(...all); own.blocks++; if (all.some((v) => v >= tall)) own.towers++; }
  return { seed, halves, hidden: hidden / all, sky };
}
const shares = (mix) => { const n = Object.values(mix).reduce((s, v) => s + v, 0); return Object.fromEntries(Object.entries(mix).map(([k, v]) => [k, v / n])); };
const apart = (a, b) => { const [p, q] = [shares(a), shares(b)]; return [...new Set([...Object.keys(p), ...Object.keys(q)])].reduce((s, k) => s + Math.abs((p[k] ?? 0) - (q[k] ?? 0)), 0) / 2; };
const cellsOf = (mix) => Object.values(mix ?? {}).reduce((s, v) => s + v, 0), LEAST = 40;

const cellsUnder = (b) => { const out = []; for (let y = Math.floor(b.z0 + 0.05); y <= Math.floor(b.z1 - 0.05); y++) for (let x = Math.floor(b.x0 + 0.05); x <= Math.floor(b.x1 - 0.05); x++) out.push([x, y]); return out; };
const cities = Array.from({ length: Number(env.CITIES ?? 40) }, (_, i) => mixesOf(1000 + i * 37)), whole = ({ halves: [a, b] }, kind) => { const out = { ...a[kind] }; for (const [k, v] of Object.entries(b[kind] ?? {})) out[k] = (out[k] ?? 0) + v; return out; };
console.log("kind          cities apart   halves of one apart   a half finds its other (chance)");
const every = [[], [], [], []];
for (const kind of KINDS) {
  const own = cities.filter((c) => c.halves.every((h) => cellsOf(h[kind]) >= LEAST)), between = [], within = own.map(({ halves: [a, b] }) => apart(a[kind], b[kind])), all = own.flatMap((c) => c.halves.map((h) => ({ c, mix: h[kind] })));
  own.forEach((a, i) => own.slice(i + 1).forEach((b) => between.push(apart(whole(a, kind), whole(b, kind)))));
  const found = all.filter((h) => { const others = all.filter((o) => o !== h).map((o) => [apart(h.mix, o.mix), o]).sort((p, q) => p[0] - q[0]); return others[0][1].c === h.c; }).length / all.length;
  [mean(between), mean(within), found, 1 / (all.length - 1)].forEach((v, i) => every[i].push(v));
  console.log(`${kind.padEnd(14)}${mean(between).toFixed(2).padStart(8)}${mean(within).toFixed(2).padStart(16)}${`${(100 * found).toFixed(0)}% (${(100 / (all.length - 1)).toFixed(0)}%)`.padStart(24)}   ${own.length} cities`);
}
console.log(`${"all kinds".padEnd(14)}${mean(every[0]).toFixed(2).padStart(8)}${mean(every[1]).toFixed(2).padStart(16)}${`${(100 * mean(every[2])).toFixed(0)}% (${(100 * mean(every[3])).toFixed(0)}%)`.padStart(24)}`);
console.log(`middles of streets hidden by houses: ${(100 * mean(cities.map((c) => c.hidden))).toFixed(1)}% on average, ${(100 * Math.max(...cities.map((c) => c.hidden))).toFixed(1)}% in the worst city`);
for (const kind of KINDS) {
  const own = cities.map((c) => c.sky[kind]).filter(Boolean), cells = own.flatMap((o) => o.cells).sort((a, b) => b - a), tenth = cells.slice(0, Math.ceil(cells.length / 10)), sum = (k) => own.reduce((s, o) => s + o[k], 0);
  console.log(`${kind.padEnd(14)}height ${mean(cells).toFixed(2)}, the highest tenth ${mean(tenth).toFixed(2)}, ${((100 * sum("towers")) / sum("blocks")).toFixed(0)}% of ${sum("blocks")} blocks with a tower`);
}
if (env.LIST) for (const c of cities) for (const kind of KINDS) if (cellsOf(whole(c, kind)) >= LEAST) console.log(`${c.seed} ${kind.padEnd(12)} ${Object.entries(shares(whole(c, kind))).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${(100 * v).toFixed(0)}%`).join(" | ")}`);
