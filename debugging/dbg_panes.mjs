// debugging/dbg_panes.mjs — the premises and the tent close to and at play zoom, by night and by day (IN-5, S15): what is seen behind the glass.
//
//   OUT=dir node debugging/dbg_panes.mjs            # KINDS=informant,market  FACING=0,2 (the way the door looks: +z, +x, -z, -x)  CLIENT=/old/checkout  PROBE_PORT=…
//   SHOTS_FILE=file: a list of { name, kind, facing, nth, zoom, quarter, day, rain, level, pixel, w, h, near } instead

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openStage, world, NIGHT, DAY, ROOT, SIZE } from "./six_lib.mjs";
import { placeAgent } from "../test/helpers.js";
import { buildView } from "../engine/view.js";
import { doorFront, buildingRole } from "../client/js/models.js";

const env = process.env, OUT = env.OUT ?? "reports/panes", { chromium } = await import("playwright"), WAYS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
const { state, tiles, setup } = world(4711), KINDS = env.KINDS?.split(",") ?? ["informant", "market", "coverShop", "cubby", "ownHq"], FACING = (env.FACING ?? "0,1").split(",").map(Number);
const shots = env.SHOTS_FILE ? JSON.parse(readFileSync(env.SHOTS_FILE, "utf8"))
  : KINDS.flatMap((kind) => FACING.flatMap((facing) => [[3.5, 0], [3.5, 1], [1.1, 0], [1.1, 1]].map(([zoom, day]) => ({ name: `${kind}-${facing}-${zoom > 2 ? "play" : "close"}-${day ? "day" : "night"}`, kind, facing, zoom, day }))));
mkdirSync(OUT, { recursive: true });
const inner = (b) => b.cellX > 6 && b.cellY > 6 && b.cellX < SIZE - 7 && b.cellY < SIZE - 7;
const base = (() => { placeAgent(state, { cellX: 20, cellY: 20 }); return buildView(state, 0, state.rules.detection); })();
// Where a tent would stand clear: no house beside it.
const openBy = (c) => [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => tiles[(c.cellY + dy) * SIZE + c.cellX + dx])).filter((t) => t < 4).length;
const places = (kind, facing) => kind === "ownHq" || kind === "rivalHq"
  ? tiles.map((t, i) => ({ cellX: i % SIZE, cellY: Math.floor(i / SIZE), t })).filter((c) => inner(c) && c.t < 4 && c.t !== 1).sort((a, b) => openBy(b) - openBy(a)).map((c) => ({ ...c, front: { dx: 0, dz: 1 } }))
  : base.buildings.filter((b) => buildingRole(b.kind) === kind && inner(b)).map((b) => ({ ...b, front: doorFront(tiles, SIZE, b.cellX, b.cellY) })).filter((b) => b.front && b.front.dx === WAYS[facing][0] && b.front.dz === WAYS[facing][1]);
const stage = await openStage(chromium, Number(env.PROBE_PORT ?? 11300), { dir: env.CLIENT ?? ROOT, more: "window.level = (l) => client.setQuality(l);" });
try {
  await stage.page.evaluate((o) => window.setup(o), setup);
  for (const s of shots) {
    const b = places(s.kind, s.facing ?? 0)[s.nth ?? 0];
    if (!b) { console.log(`${s.name}: no such place`); continue; }
    // Before it, `near` cells from the middle of its cell, and to one side; the page draws whoever is on a door's cell 0.4 further out (walkOffset).
    const { dx, dz } = b.front, far = (s.near ?? -0.15) - (s.kind.endsWith("Hq") ? -0.35 : 0.4), x = b.cellX + 0.5 + dx * far + (dz ? 0.34 : 0), y = b.cellY + 0.5 + dz * far + (dx ? 0.34 : 0), at = Math.round(x * 256), up = Math.round(y * 256);
    const view = { ...base, night: s.day ? 0 : 1, tick: 4000, patrols: [], civilians: [], rivals: [], hq: null, rivalHqs: [] };
    view.agents = [{ ...base.agents[0], x: at, y: up, targetX: at, targetY: up }];
    if (s.kind === "ownHq") view.hq = { cellX: b.cellX, cellY: b.cellY, perimeterRadius: 4 };
    if (s.kind === "rivalHq") view.rivalHqs = [{ cellX: b.cellX, cellY: b.cellY }];
    await stage.page.evaluate((l) => window.level(l), s.level ?? "high");
    const r = await stage.page.evaluate((o) => window.photo(o), { view, w: s.w ?? 960, h: s.h ?? 540, hour: s.day ? DAY : NIGHT, rain: s.rain ?? 0, quarter: s.quarter ?? 0, zoom: s.zoom ?? 3.5, pixelLook: !!s.pixel });
    if (stage.state.failure) throw new Error(stage.state.failure);
    writeFileSync(join(OUT, `${s.name}.png`), Buffer.from(r.png.split(",")[1], "base64"));
    console.log(JSON.stringify({ name: s.name, calls: r.calls, triangles: r.triangles }));
  }
} finally { await stage.close(); }
