// debugging/dbg_rooms.mjs — the rooms behind the menus (IN-5, S15), photographed on the shipped page with the menu open.
//
//   OUT=dir node debugging/dbg_rooms.mjs             # KINDS=0,1,2,3  HOURS=night,day  SCREENS=window,tall  LOCALE=nb-NO  PROBE_PORT=…
//   CLIENT=/old/checkout OUT=dir node …              # the same with the client of another one: before / after
//   CALM=1 …                                         # reduced motion    WITH=alertOutside: something is going on at the door    TURN=2: quarter turns
//
// It says what each picture cost, how wide the room is in it, and whether all of it is clear of what stands on the page.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join, normalize } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { launchBrowser } from "../tools/browser.mjs";
import { claimPort } from "../tools/port.mjs";
import { askFor, QUIET } from "../tools/stage.mjs";
import { endsWithUs, tempFolder } from "../tools/scratch.mjs";

const env = process.env, ROOT = new URL("../", import.meta.url).pathname, OUT = env.OUT ?? join(ROOT, "reports/rooms"), PORT = Number(env.PROBE_PORT ?? 8996);
const SIZES = { window: [1280, 720], large: [1920, 1080], tall: [390, 844], small: [360, 640], sideways: [844, 390], flat: [640, 360], low: [740, 360] }, NAMES = ["informant", "market", "coverShop", "cubby"];
const KINDS = (env.KINDS ?? "0,1,2,3").split(","), HOURS = (env.HOURS ?? "night").split(","), SCREENS = (env.SCREENS ?? "window,tall").split(",");
const { chromium } = await import("playwright");
mkdirSync(OUT, { recursive: true });

async function menus(browser) {
  await claimPort(PORT, "PROBE_PORT");
  const server = endsWithUs(spawn(process.execPath, ["--import", "./tools/stage_door.mjs", "server/index.js"], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit", "ipc"],
    env: { ...env, PORT: String(PORT), TICK_MS: "250", SEAT_SECRET: QUIET, LEDGER_PATH: join(tempFolder("rooms"), "ledger.json") } }));
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch { /* not up yet */ } await sleep(200); }
    for (const screen of SCREENS) {
      const [width, height] = SIZES[screen], phone = width < 1000;
      const context = await browser.newContext({ viewport: { width, height }, locale: env.LOCALE ?? "en-GB", hasTouch: phone, isMobile: phone, reducedMotion: env.CALM ? "reduce" : "no-preference" }), page = await context.newPage();
      page.on("pageerror", (e) => { console.error("the page reported:", e.message); process.exitCode = 1; });
      page.on("console", (m) => { if (m.type() === "error") { console.error(m.text().slice(0, 800)); process.exitCode = 1; } });
      if (env.CLIENT) await page.route("**/*", (route) => { const { pathname } = new URL(route.request().url()), file = normalize(join(env.CLIENT, "client", pathname)); return pathname !== "/" && existsSync(file) ? route.fulfill({ path: file }) : route.continue(); });
      await page.goto(`http://127.0.0.1:${PORT}/`);
      await page.waitForFunction(() => !document.getElementById("recovery").hidden, null, { timeout: 60000 });
      await page.evaluate(() => document.querySelector("#drop-in").click());
      await page.waitForSelector("#zone-districts li");
      await page.evaluate(() => document.querySelector("#zone-districts .recommended, #zone-districts li").click());
      await page.waitForFunction(() => !document.getElementById("world").hidden && window.__smDebug?.agent, null, { timeout: 60000 });
      await sleep(6500);                                     // the ship has gone
      const firm = await page.evaluate(() => window.__smDebug.firmId);
      for (const hour of HOURS) for (const kind of KINDS) {
        await askFor(server, hour, firm);
        await askFor(server, `house${kind}`, firm);
        if (env.WITH) await askFor(server, env.WITH, firm);
        await page.waitForFunction((k) => window.__smView.inside?.kind === k && !document.getElementById("building").hidden, Number(kind), { timeout: 30000 });
        for (let i = 0; i < Number(env.TURN ?? 0); i++) await page.evaluate(() => document.getElementById("rot-right").click());
        await sleep(3000);
        const name = `${NAMES[kind]}-${screen}-${hour}`, cost = await page.evaluate(() => { const at = window.__smRoom?.(); return { calls: window.__smCamera?.().calls, ...(at && { wide: Math.round(2 * at.scale * Math.max(...at.outline.map(([x]) => x))), whole: at.whole }) }; });
        await page.evaluate(() => window.__smFreeze?.(true));
        await page.screenshot({ path: join(OUT, `${name}.png`), timeout: 90000 });
        await page.evaluate(() => window.__smFreeze?.(false));
        console.log(JSON.stringify({ name, ...cost }));
      }
      await context.close();
    }
  } finally { server.kill(); }
}

const browser = await launchBrowser(chromium);
try {
  await menus(browser);
} finally { await browser.close(); }
