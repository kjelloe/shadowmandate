// debugging/dbg_six_views.mjs — the six places of the designer's painting, again and always the
// same, with the numbers of specs/11, section 1.
//
//   node debugging/dbg_six_views.mjs
//   CLIENT_DIR=/other/checkout NAME=before …                  # any client folder
//   PLACES=1,2r,6 LEVEL=medium …                              # some of them, on a lower level of quality
//   OUT=/somewhere …                                          # <place>-<name>.png
//
// Places: 1 the ship, 2 shops at night (as the painting's own original was), 2r the same in rain, 3 the board
// and 4 the standoff on the whole page (3n, 4n: at night; 3d, 4d: at full day; else as late in the morning as it is there), 5 the shot, 6 the compound; port, research: a street
// in each at night, which is on no painting.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { openStage, serve, sixPlaces, numbersOf, row, fromFolder, ROOT, NIGHT, DAY } from "./six_lib.mjs";
import { launchBrowser } from "../tools/browser.mjs";
import { walkThrough, wireOf, withoutPictures } from "../tools/layout.mjs";
import { QUIET } from "../tools/stage.mjs";

const env = process.env, PORT = Number(env.PROBE_PORT ?? 9600), OUT = env.OUT ?? join(homedir(), ".cache/shadowmandate/nv0/raw"), dir = env.CLIENT_DIR ?? ROOT;
const name = env.NAME ?? "now", level = env.LEVEL ?? "high", places = (env.PLACES ?? "1,2,2r,3,3n,4,4n,5,6,port,research").split(",");
mkdirSync(OUT, { recursive: true });
const { chromium } = await import("playwright");
const done = (place, png) => { const file = join(OUT, `${place}-${name}.png`); writeFileSync(file, png); row(`${place} ${name}`, numbersOf(file)); };

const six = sixPlaces(), drawn = places.filter((p) => six[p]);
if (drawn.length) {
  const stage = await openStage(chromium, PORT, { dir, more: "window.level = (l) => client.setQuality(l);" });
  try {
    for (const p of drawn) {
      await stage.page.evaluate((o) => window.setup(o), six[p].setup);
      const r = await stage.page.evaluate(([o, level]) => { window.fresh(); window.level(level); return window.photo(o); }, [{ w: 1280, h: 720, ...six[p].photo }, level]);
      if (stage.state.failure) throw new Error(stage.state.failure);
      done(p, Buffer.from(r.png.split(",")[1], "base64"));
    }
  } finally { await stage.close(); }
}

const paged = places.filter((p) => /^[34]/.test(p));
if (paged.length) {
  const server = await serve(PORT + 1, { args: ["--import", "./tools/stage_door.mjs"], stdio: ["ignore", "ignore", "inherit", "ipc"],
    env: { SEED: "4711", TICK_MS: "250", SEAT_SECRET: QUIET, IDENTITIES_PER_ADDRESS: "0" } });
  const browser = await launchBrowser(chromium);
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: "en-GB" });
    await withoutPictures(context);
    const page = await context.newPage();
    page.setDefaultTimeout(180000);
    page.on("pageerror", (e) => console.error("the page reported:", e.message));
    page.on("console", (m) => { if (m.type() === "error") console.error("console:", m.text().slice(0, 900)); });
    await fromFolder(page, dir);
    // The page keeps its renderer to itself; the probe has to set the hour and the look.
    await page.route("**/js/main.js", (route) => route.fulfill({ contentType: "text/javascript",
      body: readFileSync(join(dir, "client/js/main.js"), "utf8").replace('renderer = createScene($("#view"));', `renderer = createScene($("#view")); renderer.setQuality("${level}"); window.__probe = renderer;`) }));
    const last = paged.some((p) => p[0] === "4") ? "standoff" : "city-0";
    const wire = await wireOf(page);
    await walkThrough(page, server, `http://127.0.0.1:${PORT + 1}/`, async (state) => {
      const place = { "city-0": "3", standoff: "4" }[state], wanted = paged.filter((p) => p[0] === place);
      if (wanted.length) {
        const quiet = await page.addStyleTag({ content: "#offline { display: none !important } .offline #view, .offline #minimap { filter: none !important }" });   // the page takes the silence for a lost line
        server.kill("SIGSTOP");                               // the city holds its breath, so that nothing moves while it is painted
        for (const p of wanted) {
          await page.evaluate(async (hour) => {
            window.__smFreeze(false);
            window.__probe.stage({ hour, rain: 0 });
            for (let i = 0; i < 90; i++) await new Promise((r) => requestAnimationFrame(r));       // nothing is painted: the hour, the zoom and the figures arrive
            window.__smPaint = 1;
            const from = performance.now();
            for (let i = 0; i < 4 || performance.now() - from < 1500; i++) await new Promise((r) => requestAnimationFrame(r));
            window.__smFreeze(true);
          }, { n: NIGHT, d: DAY }[p[1]] ?? null);
          done(p, await page.screenshot({ timeout: 180000 }));
          await page.evaluate(() => { window.__smPaint = 0; });
        }
        await page.evaluate(() => { window.__probe.stage({}); window.__smFreeze(false); });
        await quiet.evaluate((el) => el.remove());
        server.kill("SIGCONT");
      }
      if (state === last) throw new Error("seen enough");
    }, { wire }).catch((e) => { if (e.message !== "seen enough") throw e; });
  } finally { server.kill("SIGCONT"); await browser.close(); server.kill(); }
}
