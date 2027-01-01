// debugging/dbg_interior_marks.mjs — dbg_marks.mjs for the floors of compounds (specs/13): every mark, and a man against his ground, in the real picture.
//   node debugging/dbg_interior_marks.mjs        # every place by night; KITS=club,shop  DAY=1  OPEN=1 (with guests in it)  PIXEL=1  LEVEL=low  LEAST=0.1  JSON=file
import { readFileSync, writeFileSync } from "node:fs";
import { openStage, NIGHT, DAY, ROOT } from "./six_lib.mjs";
import { areaShot, interiorStage, KIT_NAMES, PLAN_OF, siteOf } from "./interior_lib.mjs";
import { buildAreaGrid } from "../engine/areas.js";
import { COVER, interiorPlan, KITS, SIDES, WALL } from "../client/js/interior.js";
const src = readFileSync(new URL("./dbg_marks.mjs", import.meta.url), "utf8"), MORE = src.slice(src.indexOf("const MORE = `") + 14, src.indexOf("`;\n\n// Where he stands"));
const env = process.env, LEAST = Number(env.LEAST ?? 0.1), EDGE = 0.2, hour = env.DAY ? DAY : NIGHT, { marks: m } = JSON.parse(readFileSync(`${ROOT}client/assets/metadata/style_tokens.json`, "utf8")), { chromium } = await import("playwright");
const { state, setup } = interiorStage(), cfg = state.rules.areas, W = cfg.width, H = cfg.height, rows = {}, stage = await openStage(chromium, Number(env.PROBE_PORT ?? 11300), { more: `${MORE} window.pixels = (on) => client.setPixelLook(on);` });
let id = 500;
try {
  await stage.page.evaluate(([o, l, p]) => { window.setup(o); window.level(l); window.pixels(p); }, [setup, env.LEVEL ?? "high", !!env.PIXEL]);
  for (const kit of (env.KITS?.split(",") ?? KIT_NAMES)) {
    const template = PLAN_OF[kit], site = siteOf(kit), g = buildAreaGrid(4711, 3, cfg, template), tiles = Array.from(g.tiles), at = (x, y) => tiles[y * W + x], areaId = id++;
    const plan = interiorPlan({ tiles, width: W, height: H, siteId: site.id, objective: g.objective }, KITS[kit]), lies = (x, y) => plan.opens.some((o) => x >= o.x0 && x < o.x1 && y >= o.y0 && y < o.y1);
    const hall = [...Array(W * H).keys()].map((i) => [i % W, Math.floor(i / W)]).filter(([x, y]) => plan.zones[y * W + x] === "hall" && at(x, y) !== COVER && !lies(x, y) && x > 1 && x < W - 3 && y > 1 && y < H - 3);
    const every = KITS[kit].ceiling.every, under = ([x, y]) => x % every === 1 && y % every === 1, wall = plan.niches.find((n) => n.zone === "hall" && n.side === 0), [open, next] = plan.opens;
    const spots = { floor: hall.find((p) => !under(p) && p[0] % every === 3 % every) ?? hall[5], "under a lamp": hall.find(under) ?? hall[0], "on cover": plan.blocks.map((b) => [Math.floor(b.x), Math.floor(b.z)]).find(([x, y]) => at(x, y) === COVER), "objective's room": [g.objective.x + 1, g.objective.y],
      "what lies on the floor": [open.x0 + 1, open.y0 + 1], "its other half": [open.x1 - 1, open.y1 - 1], ...(next && { "the next": [next.x0 + 1, next.y0 + 1] }), "before a thing in the wall": [wall.x + 1, wall.y + 1] };
    const base = (at, more = {}, cast = {}) => { const v = areaShot(state, { kit, id: areaId, at, stance: 1, cast, open: env.OPEN ? 1 : 0, ...more }); return v; };
    const near = ([x, y]) => SIDES.map(([a, b]) => [x + a, y + b]).find(([a, b]) => at(a, b) !== WALL) ?? [x, y];
    for (const [spot, p] of Object.entries(spots)) {
      const MARKS = { "own ring": [m.agentUnseen, base(p)], noticed: [m.agentNoticed, base(p, { detection: 1 })], burned: [m.agentBurned, base(p, { detection: 2 })],
        guard: [m.guard, base(near(p), {}, { guards: [[...p, 1]] })], "guard alarmed": [m.guardAlert, base(near(p), {}, { guards: [[...p, 1, 1]] })],
        rival: [m.rival, base(near(p), {}, { rivals: [p] })], ...(env.OPEN && { "a guest who runs": [m.guestRuns, base(near(p), {}, { guests: [[...p, 1, 1]] })] }), objective: [m.objective, base(near(p), { objective: { x: p[0], y: p[1] } })] };
      await stage.page.evaluate((o) => window.against(o), { view: base(p), hour, rain: 0, zoom: 3.5, want: { hex: m.agentUnseen } });
      for (const [mark, [hex, view]] of Object.entries(MARKS)) rows[`${kit} | ${spot} | ${mark}`] = await stage.page.evaluate((o) => window.against(o), { view, hour, rain: 0, want: { hex, place: mark === "objective" } });
      rows[`${kit} | ${spot} | HIMSELF`] = await stage.page.evaluate((o) => window.against(o), { view: base(p), hour, rain: 0, want: { hex: "#000000", person: true } });
    }
    if (stage.state.failure) throw new Error(stage.state.failure);
  }
} finally { await stage.close(); }
let lost = 0, least = [999, ""];
for (const [name, r] of Object.entries(rows)) {
  if (r.coat !== undefined) { const d = r.ground - r.coat; if (d < least[0]) least = [d, name]; console.log(`${name.padEnd(60)} coat ${r.coat.toFixed(0)} ground ${r.ground.toFixed(0)}: ${d.toFixed(0)}`); continue; }
  const verdict = r.apart === undefined ? `NOT FOUND ${r.n}` : r.worst >= LEAST ? "" : r.rim >= EDGE ? "by its edge" : "LOST"; if (verdict === "LOST" || r.apart === undefined) lost++;
  console.log(`${name.padEnd(60)} ${(r.apart ?? 0).toFixed(3)} worst ${(r.worst ?? 0).toFixed(3)} edge ${(r.rim ?? 0).toFixed(2)} ${verdict}`);
}
console.log(`${Object.keys(rows).length} measured, ${lost} lost; a man stands out least, by ${least[0].toFixed(0)}, at ${least[1]}`); if (env.JSON) writeFileSync(env.JSON, JSON.stringify(rows));
