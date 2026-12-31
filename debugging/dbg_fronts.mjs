// debugging/dbg_fronts.mjs — the house beside a site, one picture for each place (S15): is it known by day and by night?
//
//   KINDS=club,studio OUT=dir node debugging/dbg_fronts.mjs          # DAY and NIGHT, close and at play zoom; CLIENT=/old/checkout; NTH=1 for another site; PROBE_PORT=…

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openStage, world, NIGHT, DAY, ROOT, SIZE } from "./six_lib.mjs";
import { placeAgent } from "../test/helpers.js";
import { buildView } from "../engine/view.js";
import { dressingPlan, FRONT_OF } from "../client/js/dressing.js";
import { blockMassing, createSurface, roadFeatures, setTerrainTokens, surfaceHeightAt } from "../client/js/terrain3d.js";

const env = process.env, OUT = env.OUT ?? "reports/fronts", { chromium } = await import("playwright"), wanted = env.KINDS?.split(",") ?? Object.keys(FRONT_OF);
const tokens = JSON.parse(readFileSync(join(ROOT, "client/assets/metadata/style_tokens.json"), "utf8")), { terrain, look } = tokens;
setTerrainTokens(terrain); mkdirSync(OUT, { recursive: true });
const cfg = { ...tokens.dressing, relief: terrain.relief, door: terrain.facade.door, styles: terrain.districtStyles, walls: terrain.walls, beacon: terrain.roofDecor.beacon, lampWarm: look.lamps.warm.glow, lampCool: look.lamps.cool.glow, storey: terrain.facade.storey, paints: tokens.traffic.paints };
// The NTH front of each that the first view shows, with open ground before it.
const found = {}, NTH = Number(env.NTH ?? 0);
for (const seed of [4711, 1000, 90210, 7, 1002, 2024]) {
  const w = world(seed), { tiles, districts } = w, surface = createSurface(tiles, SIZE, seed, districts);
  const { fronts } = dressingPlan({ tiles, size: SIZE, seed, districts, sites: w.state.sites, blocks: blockMassing(tiles, SIZE, seed, districts), roads: roadFeatures(tiles, SIZE, seed, terrain.road), groundAt: (x, z) => surfaceHeightAt(surface, x, z) }, cfg);
  for (const f of fronts) if (f.nx + f.nz > 0 && f.x > 6 && f.z > 6 && f.x < SIZE - 6 && f.z < SIZE - 6) (found[f.kind] ??= []).push({ w, f });
}
const stage = await openStage(chromium, Number(env.PROBE_PORT ?? 11300), { dir: env.CLIENT ?? ROOT });
try {
  for (const kind of wanted) {
    const { w, f } = found[kind]?.[NTH] ?? {};
    if (!w) { console.log(`${kind}: none`); continue; }
    await stage.page.evaluate((o) => window.setup(o), w.setup);
    const a = placeAgent(w.state, { cellX: Math.floor(f.x + f.nx * 0.3), cellY: Math.floor(f.z + f.nz * 0.3) });
    a.x = a.targetX = Math.round((f.x + f.nx * 0.12 + (f.nz ? 0.42 : 0)) * 256); a.y = a.targetY = Math.round((f.z + f.nz * 0.12 + (f.nx ? 0.42 : 0)) * 256);
    const view = { ...buildView(w.state, 0, w.state.rules.detection), tick: 4000, patrols: [], civilians: [], rivals: [] };
    for (const [zoom, how] of [[2, "close"], [3.5, "play"]]) for (const [hour, when] of [[NIGHT, "night"], [DAY, "day"]]) {
      const r = await stage.page.evaluate((o) => window.photo(o), { view, hour, zoom, w: zoom < 3 ? 1920 : 960, h: zoom < 3 ? 1080 : 540 });
      if (stage.state.failure) throw new Error(stage.state.failure);
      writeFileSync(join(OUT, `${kind}-${how}-${when}.png`), Buffer.from(r.png.split(",")[1], "base64"));
      console.log(JSON.stringify({ kind, how, when, calls: r.calls, triangles: r.triangles }));
    }
  }
} finally { await stage.close(); }
