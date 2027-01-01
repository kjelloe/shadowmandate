// debugging/dbg_area_gaps.mjs — can one get in, hold and get out again unseen, in every floor plan? (S17)
//   node debugging/dbg_area_gaps.mjs 12        # sites for each plan
import { compoundOf, openings } from "./area_gaps_lib.mjs";
const n = Number(process.argv[2] ?? 8), PLANS = {
  warehouse: { place: "warehouse", type: 5, trait: 0 }, office: { place: "clinic", type: 2, trait: 2 }, industrial: { place: "power", type: 3, trait: 0 }, transit: { place: "depot", type: 4, trait: 0 },
  "open office": { place: "office", type: 1, trait: 0 }, club: { place: "club", type: 3, trait: 2 }, restaurant: { place: "restaurant", type: 1, trait: 1 },
  shop: { place: "shop", type: 0, trait: 2 }, bank: { place: "bank", type: 1, trait: 3 }, metro: { place: "metro", type: 4, trait: 2 }, "server hall": { place: "serverhall", type: 3, trait: 4 } };
const mid = (list) => [...list].sort((a, b) => a - b)[Math.trunc(list.length / 2)];
let shut = 0;
for (const [name, at] of Object.entries(PLANS)) {
  const all = [];
  for (let k = 0; k < n; k++) { const o = openings(compoundOf(at, 1000 + 37 * k, k % 14)); all.push(o); shut += o.ways.filter((w) => w.t2 < 0).length + (Math.min(...o.watched) > 0); }
  const ways = all.flatMap((o) => o.ways), ok = ways.filter((w) => w.t2 >= 0);
  console.log(`${name.padEnd(15)} in and out unseen ${ok.length} of ${ways.length}, half of them within ${mid(ok.map((w) => w.t2 - w.t0))} ticks   straight in, burned ${(100 * all.reduce((s, o) => s + o.blind, 0) / n).toFixed(0)}%   a place to watch from that no round sees ${all.filter((o) => Math.min(...o.watched) === 0).length} of ${n}, the worst seen ${(100 * Math.max(...all.flatMap((o) => o.watched))).toFixed(0)}% of the time   longest a guard stood ${Math.max(...all.map((o) => o.stood))}   way in ${mid(all.map((o) => o.line.length))}`);
}
process.exitCode = shut ? 1 : 0;
