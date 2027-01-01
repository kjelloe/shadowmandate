// debugging/dbg_controls.mjs — the controls and notices of PL-0b, photographed.
//
//   node debugging/dbg_controls.mjs                  # reports/feel/controls-*.png
//   WIDTH=360 HEIGHT=640 LABEL=controls-phone LOCALE=nb-NO node debugging/dbg_controls.mjs
//
// The shipped server, page and socket; the scenes come from tools/stage.mjs. On the CPU.
// It also names every control that ends outside the screen or lies under another one.

import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { launchBrowser } from "../tools/browser.mjs";
import { claimPort } from "../tools/port.mjs";
import { askFor, QUIET } from "../tools/stage.mjs";
import { endsWithUs, tempFolder } from "../tools/scratch.mjs";

const PORT = Number(process.env.PROBE_PORT ?? 8996);
const WIDTH = Number(process.env.WIDTH ?? 960), HEIGHT = Number(process.env.HEIGHT ?? 540);
const LABEL = process.env.LABEL ?? "controls", ROOT = new URL("../", import.meta.url).pathname;
const OUT = join(ROOT, "reports/feel");

const { chromium } = await import("playwright");
mkdirSync(OUT, { recursive: true });
await claimPort(PORT, "PROBE_PORT");
const server = endsWithUs(spawn(process.execPath, ["--import", "./tools/stage.mjs", "server/index.js"], {
  cwd: ROOT, stdio: ["ignore", "ignore", "inherit", "ipc"],
  env: { ...process.env, PORT: String(PORT), TICK_MS: "250", SEAT_SECRET: QUIET, LEDGER_PATH: join(tempFolder("controls"), "ledger.json") },
}));
let browser = null;
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch { /* not up yet */ }
    await sleep(200);
  }
  browser = await launchBrowser(chromium);
  const phone = WIDTH < 700;
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, locale: process.env.LOCALE ?? "en-GB", hasTouch: phone, isMobile: phone });
  const page = await context.newPage();
  page.on("pageerror", (e) => { console.error("the page reported:", e.message); process.exitCode = 1; });

  // Everything that can be pressed or read, and is not where a thumb or an eye gets to it.
  const lost = () => page.evaluate(() => [...document.querySelectorAll("button, .pill, #recovery, #standoff p, #evac p, input")]
    .filter((el) => el.offsetParent && !el.closest("#cityinfo #city-body")).map((el) => {
      const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      const out = r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1;
      const under = el.tagName === "BUTTON" && hit && hit !== el && !el.contains(hit) ? hit.closest("[id]")?.id : null;
      return out || under ? `${el.id || el.textContent.trim()}${out ? " is outside" : ` is under ${under}`}` : null;
    }).filter(Boolean));
  const shoot = async (name) => {
    await page.evaluate(() => window.__smFreeze?.(true));
    await page.screenshot({ path: join(OUT, `${LABEL}-${name}.png`), timeout: 90000 });
    await page.evaluate(() => window.__smFreeze?.(false));
    console.log(`reports/feel/${LABEL}-${name}.png`, (await lost()).join("; "));
  };
  const click = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
  const seen = (sel) => page.waitForFunction((s) => { const el = document.querySelector(s); return el && !el.hidden; }, sel, { timeout: 30000 }).catch(async () => { throw new Error(`${sel} never came: ${await page.evaluate(() => JSON.stringify([window.__smDebug, window.__smView?.board]))}`); });

  await page.goto(`http://127.0.0.1:${PORT}/`);
  await seen("#recovery");
  await shoot("first-visit");
  await click("#claim-open");
  await page.fill("#claim-code", "amber anchor atlas");
  await click("#claim-send");
  await seen("#claim-error");
  await shoot("claim");
  await click("#claim-back");
  await page.evaluate(() => localStorage.setItem("sm_steps", "off"));
  await click("#drop-in");
  await page.waitForSelector("#zone-districts li");
  await click("#zone-districts li");
  await seen("#world");
  await sleep(6500);                                     // the ship has gone
  const firm = await page.evaluate(() => window.__smDebug.firmId);
  await shoot("hud");
  await click("#evac-btn");
  await seen("#evac");
  await shoot("evac");
  await click("#evac-cancel");
  await page.waitForFunction(() => document.getElementById("evac").hidden);
  await askFor(server, "contested", firm);
  await click("#city-btn");
  await seen("#board-list .tag");
  await shoot("board");
  for (let n = 1; n <= 2; n++) {
    await page.evaluate(() => [...document.querySelectorAll("#board-list li")].find((li) => li.querySelector("button") && (window.tookTag || !(window.tookTag = li.querySelector(".tag")))).querySelector("button").click());
    await page.waitForFunction((k) => window.__smView.active.length === k, n);
  }
  await seen("#active-list button.abandon");
  await click("#active-list button.abandon");
  await sleep(300);
  await shoot("give-up");
  await click("#cityinfo .close");
  await askFor(server, "prisoner", firm);
  await seen("#capture-btn");
  await sleep(1500);
  await shoot("prisoner");
  await askFor(server, "wounded", firm);
  await seen("#rescue-btn");
  await sleep(1500);
  await shoot("wounded");
  await click("#rescue-btn");
  await sleep(3000);
  await shoot("helping");
  await askFor(server, "two", firm);
  for (let i = 0; i < 3 && !await page.evaluate(() => window.__smAims?.().length); i++) { await click('#hand [data-item="2"]'); await sleep(1500); }
  await shoot("two-marks");
  await click('#hand [data-item="2"]');
  await askFor(server, "market", firm);
  await page.waitForFunction(() => window.__smView.atDoor?.kind === 1);
  await click("#enter-btn");
  await seen("#building-options .opt-note");
  await page.evaluate(() => [...document.querySelectorAll("#building-options li")][1].querySelector("button").click());
  await seen("#building-options .owned");
  await sleep(600);
  await shoot("shop");
  await click("#building .close");
  await askFor(server, "owed", firm);
  await page.waitForFunction(() => window.__smView.board.contracts.some((c) => c.recovery));
  await click("#city-btn");
  await sleep(600);
  await shoot("owed");
  await click("#cityinfo .close");
  await askFor(server, "news", firm);
  await seen("#raid");
  await sleep(1500);
  await shoot("news");
  await askFor(server, "standoff", firm);
  await seen("#standoff");
  for (let i = 0; i < 2; i++) { await click('#hand [data-item="2"]'); await sleep(700); }
  await seen("#standoff-answer");
  await shoot("standoff");
} finally {
  await browser?.close();
  server.kill();
}
