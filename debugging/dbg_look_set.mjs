// debugging/dbg_look_set.mjs — the pinned look, as pictures (D75/Q56, S15).
//
//   node debugging/dbg_look_set.mjs          # compare with debugging/look/, change nothing
//   PIN=1 node debugging/dbg_look_set.mjs    # replace debugging/look/ — a decision, not a fix
//
// One street in each of the six districts, by night and by day, and one of them
// in all four views; and one corner with two large signs. Same page and same scene as dbg_feel.mjs. Exit 1 when a
// picture differs from its pinned one by more than LIMIT steps of 255 on average.
// Drawn on the CPU unless SM_GPU=1, so that every machine draws the same set.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { launchBrowser, rendererName } from "../tools/browser.mjs";
import { makeWorld, placeAgent } from "../test/helpers.js";
import { buildView } from "../engine/view.js";
import { TRAIT_STYLES } from "../client/js/terrain3d.js";
import { CLASSES, TILE_CLASS, pickSpots, seededRandom } from "./feel_lib.mjs";
import { endsWithUs, tempFolder } from "../tools/scratch.mjs";

const PORT = Number(process.env.PROBE_PORT ?? 8996), PIN = process.env.PIN === "1", LIMIT = 1.5, SIZE = 64;
const ROOT = new URL("../", import.meta.url).pathname, SET = join(ROOT, "debugging/look");
// A corner where two large signs of two colours stand whole in the picture (dressing.js, grand.js).
const LARGE_SIGNS = { seed: 4711, name: "large-signs-night", spot: { x: 27.5, y: 24.1 }, quarter: 0 };
// Chosen and not pinned yet: named, and no failure while there is no file. The next PIN=1 pins them.
const WAITING = [];
// Which city shows which district.
const PLACES = [[1000, ["residential", "commercial", "government", "research", "port"]], [4711, ["industrial"]]];

function viewAt(state, { x, y }, night) {
  const a = placeAgent(state, { cellX: Math.floor(x), cellY: Math.floor(y) });
  a.x = Math.round(x * 256); a.y = Math.round(y * 256); a.targetX = a.x; a.targetY = a.y;
  return { ...buildView(state, 0, state.rules.detection), night };
}

const { chromium } = await import("playwright");
mkdirSync(SET, { recursive: true });
const server = endsWithUs(spawn(process.execPath, ["server/index.js"], {
  cwd: ROOT, stdio: "ignore",
  env: { ...process.env, PORT: String(PORT), TICK_MS: "1000", LEDGER_PATH: join(tempFolder("look"), "ledger.json") },
}));
let browser = null, changed = 0;
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch { /* not up yet */ }
    await sleep(200);
  }
  browser = await launchBrowser(chromium);
  const page = await browser.newPage({ viewport: { width: 700, height: 420 } });
  let failure = null;
  page.on("pageerror", (e) => { failure ??= e.message; });
  await page.route("**/__feel.html", (route) => route.fulfill({
    contentType: "text/html", body: readFileSync(new URL("./feel_page.html", import.meta.url), "utf8"),
  }));
  await page.goto(`http://127.0.0.1:${PORT}/__feel.html`);
  await page.waitForFunction(() => window.ready, null, { timeout: 30000 });
  console.log(`renderer: ${await rendererName(page)}`);

  const keep = async (name, png) => {
    const file = join(SET, `${name}.png`);
    const old = existsSync(file) ? `data:image/png;base64,${readFileSync(file).toString("base64")}` : null;
    const apart = old && await page.evaluate(async ([a, b]) => {
      const read = async (src) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        const c = document.createElement("canvas");
        c.width = image.width; c.height = image.height;
        const g = c.getContext("2d");
        g.drawImage(image, 0, 0);
        return g.getImageData(0, 0, c.width, c.height).data;
      };
      const [p, q] = [await read(a), await read(b)];
      return p.length === q.length ? p.reduce((sum, v, i) => sum + Math.abs(v - q[i]), 0) / (p.length * 0.75) : 255;
    }, [old, png]);
    const same = apart !== null && apart <= LIMIT;
    if (!same && (old || !WAITING.includes(name))) changed++;
    console.log(`${same ? "same   " : old ? "CHANGED" : "new    "} ${name}${apart === null ? "" : `  ${apart.toFixed(2)}`}`);
    if (PIN) writeFileSync(file, Buffer.from(png.split(",")[1], "base64"));
  };

  for (const [seed, wanted] of PLACES) {
    const state = makeWorld({ seed, size: SIZE }), tiles = Array.from(state.map.cells);
    const districts = { owner: Array.from(state.districtOwner), traits: state.districts.map((d) => d.trait) };
    await page.evaluate((o) => window.setup(o), { tiles, size: SIZE, seed, districts, sites: state.sites, classes: CLASSES, tileClass: TILE_CLASS });
    const spots = pickSpots(tiles, SIZE, 400, seededRandom(2025));
    const styleOf = (x, y) => TRAIT_STYLES[districts.traits[districts.owner[y * SIZE + x]]];
    const shoot = async (name, spot, night, quarter) => {
      const view = viewAt(state, spot, night);
      await page.evaluate((v) => window.settleLight(v), view);
      await keep(name, (await page.evaluate((o) => window.shot(o), { view, quarter, png: true })).png);
    };
    for (const style of wanted) {
      // Well inside its district, so that the picture shows one and not two.
      const spot = spots.find(({ x, y }) => [-3, 0, 3].every((dx) => [-3, 0, 3].every((dy) =>
        styleOf(Math.floor(x) + dx, Math.floor(y) + dy) === style)));
      if (!spot) throw new Error(`no street inside a ${style} district of ${seed}`);
      await shoot(`${style}-night`, spot, true, 0);
      await shoot(`${style}-day`, spot, false, 0);
      if (style === "commercial") for (const q of [1, 2, 3]) await shoot(`${style}-night-view${q}`, spot, true, q);
    }
    if (seed === LARGE_SIGNS.seed) await shoot(LARGE_SIGNS.name, LARGE_SIGNS.spot, true, LARGE_SIGNS.quarter);
  }
  if (failure) throw new Error(`the page reported: ${failure}`);
  console.log(PIN ? "\npinned: debugging/look/" : `\n${changed} of the pinned pictures changed`);
} finally {
  await browser?.close();
  server.kill();
}
if (changed && !PIN) process.exit(1);
