// debugging/dbg_keyboard.mjs — the keyboard's mark photographed: in the four views, far out,
// on a target; and the page without a connection (CF-9, S12).
//
//   node debugging/dbg_keyboard.mjs                       # ~/.cache/shadowmandate/keyboard/*.png
//   WIDTH=844 HEIGHT=390 LOCALE=nb-NO LABEL=no node debugging/dbg_keyboard.mjs
//   ONLY=mark node debugging/dbg_keyboard.mjs             # the mark in four views at three zooms, measured (CF-10)
//   ONLY=door node debugging/dbg_keyboard.mjs             # going inside, in the four views
//   ROOT=/another/checkout LABEL=before ONLY=mark node debugging/dbg_keyboard.mjs
//
// The shipped server, page and socket, played with keys. On the CPU.

import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { launchBrowser } from "../tools/browser.mjs";
import { claimPort } from "../tools/port.mjs";
import { wireOf } from "../tools/layout.mjs";
import { askFor, QUIET } from "../tools/stage.mjs";
import { endsWithUs, tempFolder } from "../tools/scratch.mjs";

const PORT = Number(process.env.PROBE_PORT ?? 8996), LABEL = process.env.LABEL ?? "key", ROOT = process.env.ROOT ?? new URL("../", import.meta.url).pathname, ONLY = process.env.ONLY;
const OUT = process.env.OUT ?? join(homedir(), ".cache/shadowmandate/keyboard");
const viewport = { width: Number(process.env.WIDTH ?? 640), height: Number(process.env.HEIGHT ?? 360) };

const { chromium } = await import("playwright");
mkdirSync(OUT, { recursive: true });
await claimPort(PORT, "PROBE_PORT");
const server = endsWithUs(spawn(process.execPath, ["--import", "./tools/stage.mjs", "server/index.js"], {
  cwd: ROOT, stdio: ["ignore", "ignore", "inherit", "ipc"],
  env: { ...process.env, PORT: String(PORT), SEED: "4711", TICK_MS: "250", SEAT_SECRET: QUIET, IDENTITIES_PER_ADDRESS: "0",
    LEDGER_PATH: join(tempFolder("keyboard"), "ledger.json") },
}));
let browser = null;
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch { /* not up yet */ }
    await sleep(200);
  }
  browser = await launchBrowser(chromium);
  const page = await (await browser.newContext({ viewport, locale: process.env.LOCALE ?? "en-GB" })).newPage();
  page.setDefaultTimeout(30000);
  page.on("pageerror", (e) => { console.error("the page reported:", e.message); process.exitCode = 1; });
  const wire = await wireOf(page), keys = async (...list) => { for (const k of list) await page.keyboard.press(k); };
  const seen = (selector) => page.waitForSelector(selector, { state: "visible" });
  const photo = async (name) => {
    await sleep(900);
    await page.evaluate(() => window.__smFreeze?.(true));
    await page.screenshot({ path: join(OUT, `${LABEL}-${name}.png`), timeout: 90000 });
    await page.evaluate(() => window.__smFreeze?.(false));
    console.log(name, JSON.stringify(await page.evaluate(() => window.__smMark?.() ?? null)));
  };
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: "networkidle" });
  await seen("#recovery");
  if (ONLY) {
    await keys("Enter");
    await seen("#zone-districts li");
    await keys("Enter");
    await seen("#world");
    await page.evaluate(() => document.querySelector("#steps-on[aria-pressed=true]")?.click());
    await sleep(6500);
    for (let turn = 0; turn < 4; turn++) {
      if (ONLY === "mark") {
        for (const zoom of [3.5, 8, 24]) {
          for (let i = 0; i < 9; i++) await keys("+");
          while (await page.evaluate((z) => window.__smCamera().cells < z, zoom)) await keys("-");
          await sleep(500);
          await keys(...Array(4).fill("ArrowUp"));
          await photo(`view${turn}-zoom${zoom}`);
          console.log("   ", JSON.stringify(await page.evaluate(() => {
            const mark = window.__smMark(), him = window.__smFigure(), cell = Math.abs(window.__smNear(1, 0).sx - window.__smNear(0, 0).sx) / Math.SQRT1_2;
            const inside = him.left >= 0 && him.right <= innerWidth && him.top >= 0 && him.bottom <= innerHeight;
            return { cells: +(innerWidth / cell).toFixed(1), markShare: +((mark.across ?? 0.976 * cell * Math.SQRT2) / innerWidth).toFixed(3), himInPicture: inside, tall: Math.round(him.bottom - him.top) };
          })));
          await keys("Escape");
        }
      } else {
        for (const ms of [150, 400, 700]) {
          await keys("e");
          await page.evaluate((ms) => new Promise((done) => {
            let since = 0;
            const look = (now) => { if (window.__smView.inside) since ||= now; if (since && now - since >= ms) { window.__smFreeze(true); done(); } else requestAnimationFrame(look); };
            requestAnimationFrame(look);
          }), ms);
          await page.screenshot({ path: join(OUT, `${LABEL}-door-view${turn}-${ms}.png`), timeout: 90000 });
          await page.evaluate(() => window.__smFreeze(false));
          await seen("#building");
          await keys("Escape");
          await page.waitForSelector("#building", { state: "hidden" });
          await sleep(1200);
        }
      }
      await keys(".");
      await sleep(900);
    }
  } else {
  wire.drop();
  await seen("#refused");
  await photo("splash-offline");
  wire.mend();
  await page.waitForSelector("#refused", { state: "hidden" });
  await keys("Enter");
  await seen("#zone-districts li");
  await photo("dropzone");
  await keys("ArrowDown", "Enter");
  await seen("#world");
    await page.evaluate(() => document.querySelector("#steps-on[aria-pressed=true]")?.click());
  await sleep(6500);
  // Half way through the door.
  await keys("e");
  await page.waitForFunction(() => window.__smView.inside);
  await sleep(120);
  await page.evaluate(() => window.__smFreeze(true));
  await page.screenshot({ path: join(OUT, `${LABEL}-door.png`), timeout: 90000 });
  await page.evaluate(() => window.__smFreeze(false));
  await seen("#building");
  await keys("Escape");
  await page.waitForSelector("#building", { state: "hidden" });
  for (let turn = 0; turn < 4; turn++) {
    await keys("ArrowUp", "ArrowUp");
    await photo(`view${turn}-up`);
    await keys("Escape", ".");
    await sleep(900);
  }
  await keys("ArrowRight", "ArrowRight", "ArrowRight", "-", "-", "-");
  await photo("far");
  await keys("+", "+", "+", "Enter");
  await photo("sent");
  await askFor(server, "target", await page.evaluate(() => window.__smDebug.firmId));
  for (let i = 0; i < 4 && !await page.evaluate(() => window.__smView.agents.some((a) => a.drawn)); i++) { await keys("5"); await sleep(900); }
  await page.waitForFunction(() => window.__smAims().length > 0);
  await keys("Tab");
  await photo("target");
  await keys("Escape", "?");
  await photo("list");
  }
} finally {
  await browser?.close();
  server.kill();
}
