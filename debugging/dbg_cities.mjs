// debugging/dbg_cities.mjs — is one city told from the next, and water from asphalt? (CV-1, CV-4; specs/14)
//
//   node debugging/dbg_cities.mjs                        # KIND=commercial in the cities of SEEDS, by night and day
//   SEEDS=1000,2025 KIND=all …                           # all six kinds, each laid over the whole city: no city has them all
//   KIND=all KINDS=commercial,government …              # only these of the six
//   WATER=1 SEEDS=1000 …                                 # beside water with a lamp by it, day, dusk, night, rain
//   LEVEL=low PIXEL=1 QUARTER=1 ZOOM=6 W=390 H=844 …     # a level, the pixel look, another view, zoom, screen
//   CLIENT_DIR=/other/checkout …                         # another client
//   AT=12,30 …                                           # the operative on this cell, in every city; with KIND=all, or it is whatever kind lies there
//   OUT=reports/cities/x …                               # x-<seed>-<kind>-<hour>.png
//   NAMES=40 …                                           # no pictures: so many seeds with name, sets, height, lamps and houses

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { openStage, world, placeIn, NIGHT, DAY, ROOT, SIZE } from "./six_lib.mjs";
import { roadFeatures, lampReach } from "../client/js/terrain3d.js";
import { cityOf } from "../client/js/citylook.js";
import { azimuthFor } from "../client/js/scene.js";

const { env } = process, tokens = JSON.parse(readFileSync(join(ROOT, "client/assets/metadata/style_tokens.json"), "utf8"));
const HOURS = { day: [DAY, 0], dusk: [{ dark: 0.5, dusk: 1 }, 0], night: [NIGHT, 0], rain: [NIGHT, 1] }, OUT = join(ROOT, env.OUT ?? "reports/cities/city");
const seeds = (env.SEEDS ?? "1000,2025,42,555").split(",").map(Number), quarter = Number(env.QUARTER ?? 0), KINDS = Object.keys(tokens.terrain.districtStyles);
const built = ({ houses }) => Object.entries(houses).map(([kind, i]) => `${kind}: ${tokens.city.houses[kind][i].name}`).join(", ");
const say = (seed) => { const c = cityOf(seed, tokens); return `${String(seed).padStart(8)}  ${c.name.padEnd(12)} sets ${Object.values(c.sets).join("")}  height ${c.rise.toFixed(2)}  warm lamps ${c.warmLamps}  ${built(c)}`; };

// A street beside water where a lamp stands behind it, as this view looks.
function byWater({ tiles }, seed) {
  const [dx, dz] = [Math.sin(azimuthFor(quarter)), Math.cos(azimuthFor(quarter))], wet = (x, z) => tiles[Math.floor(z) * SIZE + Math.floor(x)] === 10;
  let best = [0, null];
  for (const l of roadFeatures(tiles, SIZE, seed, tokens.terrain.road).lamps) {
    const { ax, az } = lampReach(l), x = l.x + 0.5 + l.dx + ax, z = l.y + 0.5 + l.dz + az;
    let n = 0;
    for (let d = 0.3; d < 1.8; d += 0.15) for (const side of [-0.6, 0, 0.6]) if (wet(x + dx * d + dz * side, z + dz * d - dx * side)) n++;
    if (l.state === "lit" && x > 5 && z > 5 && x < SIZE - 5 && z < SIZE - 5 && n > best[0]) best = [n, [l.x + 0.5, l.y + 0.5]];
  }
  return best[1];
}

if (env.NAMES) for (let i = 0; i < Number(env.NAMES); i++) console.log(say(1000 + i));
else {
  mkdirSync(dirname(OUT), { recursive: true });
  const { chromium } = await import("playwright");
  const stage = await openStage(chromium, Number(env.PROBE_PORT ?? 9660), { dir: env.CLIENT_DIR ?? ROOT, more: "window.level = (l) => client.setQuality(l);" });
  try {
    for (const seed of seeds) {
      const w = world(seed), all = env.KIND === "all" && !env.WATER;
      console.log(say(seed));
      const build = () => stage.page.evaluate(([o, level]) => { window.setup(o); window.level(level); }, [w.setup, env.LEVEL ?? "high"]);
      if (!all) await build();
      for (const kind of env.WATER ? ["water"] : all ? env.KINDS?.split(",") ?? KINDS : [env.KIND ?? "commercial"]) {
        if (all) { w.districts.traits.fill(KINDS.indexOf(kind)); await build(); }
        const at = env.AT ? env.AT.split(",").map((v) => Number(v) + 0.5) : kind === "water" ? byWater(w, seed) : null;
        let view = null;
        try { ({ view } = placeIn(w, kind === "water" ? "port" : kind, Number(env.NTH ?? 0))); } catch { console.log(`          no ${kind}`); continue; }
        if (at) for (const a of view.agents) { a.x = a.targetX = Math.round(at[0] * 256); a.y = a.targetY = Math.round(at[1] * 256); }
        for (const name of (env.HOURS ?? (kind === "water" ? "day,dusk,night,rain" : "night,day")).split(",")) {
          const [hour, rain] = HOURS[name], r = await stage.page.evaluate((o) => window.photo(o), { view, hour, rain, quarter, zoom: Number(env.ZOOM ?? 4), w: Number(env.W ?? 560), h: Number(env.H ?? 400), pixelLook: env.PIXEL === "1" });
          writeFileSync(`${OUT}-${seed}-${kind}-${name}.png`, Buffer.from(r.png.split(",")[1], "base64"));
          if (stage.state.failure) throw new Error(stage.state.failure);
        }
      }
    }
  } finally { await stage.close(); }
}
