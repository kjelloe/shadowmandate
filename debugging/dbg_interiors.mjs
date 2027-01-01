// debugging/dbg_interiors.mjs — pictures of a compound as one place or another (specs/13, S15).
//
//   SHOTS='[{"name":"a","kit":"club","template":2,"at":[5,8],"quarter":0,"zoom":3.5,"w":1280,"h":720}]' OUT=dir node debugging/dbg_interiors.mjs
//   `cast`: { guards: [[x, y, facing, alerted, down]], rivals: [[x, y]], guests: [[x, y, facing, runs, stunned]] }; `open`: 1 open, 0 shut; `level`: low, medium, high; `pixel`: the pixel look; `still`: reduced motion (all of
//   the run). A shot without `kit` belongs to CLIENT=/old/checkout, whose page is shown.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openStage, NIGHT, DAY, ROOT } from "./six_lib.mjs";
import { interiorStage, areaShot } from "./interior_lib.mjs";

const env = process.env, OUT = env.OUT ?? "reports/interiors", shots = JSON.parse(env.SHOTS_FILE ? readFileSync(env.SHOTS_FILE, "utf8") : env.SHOTS), { chromium } = await import("playwright");
mkdirSync(OUT, { recursive: true });
const { state, setup } = interiorStage(), stage = await openStage(chromium, Number(env.PROBE_PORT ?? 11300), { dir: env.CLIENT ?? ROOT, more: "window.level = (l) => client.setQuality(l);" });
try {
  if (env.STILL) await stage.page.emulateMedia({ reducedMotion: "reduce" });
  await stage.page.evaluate((o) => window.setup(o), setup);
  for (const [i, s] of shots.entries()) {
    await stage.page.evaluate((l) => window.level(l), s.level ?? "high");
    const r = await stage.page.evaluate((o) => window.photo(o), { view: areaShot(state, { ...s, id: 100 + i }), w: s.w ?? 1280, h: s.h ?? 720, hour: s.day ? DAY : NIGHT, quarter: s.quarter ?? 0, zoom: s.zoom ?? 3.5, pixelLook: !!s.pixel });
    if (stage.state.failure) throw new Error(stage.state.failure);
    writeFileSync(join(OUT, `${s.name}.png`), Buffer.from(r.png.split(",")[1], "base64"));
    console.log(JSON.stringify({ name: s.name, calls: r.calls, triangles: r.triangles }));
  }
} finally { await stage.close(); }
