// debugging/dbg_guests.mjs — the board with OPEN and CLOSED, a place with guests in it, one who runs and one who is stunned, on the page itself (D104, IN-8).
//   PROBE_PORT=12860 OUT=reports/guests node debugging/dbg_guests.mjs        # WIDTH, HEIGHT, LOCALE=nb-NO
import { mkdirSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { serve } from "../tools/crew.mjs";
import { claimPort } from "../tools/port.mjs";
import { launchBrowser } from "../tools/browser.mjs";
import { askFor, QUIET } from "../tools/stage.mjs";

const env = process.env, PORT = Number(env.PROBE_PORT ?? 9450), OUT = env.OUT ?? "reports/guests", { chromium } = await import("playwright");
const width = Number(env.WIDTH ?? 1280), height = Number(env.HEIGHT ?? 720), phone = width < 700;
mkdirSync(OUT, { recursive: true });
await claimPort(PORT, "PROBE_PORT");
const server = await serve({ port: PORT, env: { SEAT_SECRET: QUIET, TICK_MS: "150" } }), browser = await launchBrowser(chromium);
try {
  const context = await browser.newContext({ viewport: { width, height }, locale: env.LOCALE ?? "en-GB", hasTouch: phone, isMobile: phone }), page = await context.newPage();
  page.on("pageerror", (e) => { console.error("the page reported:", e.message); process.exitCode = 1; });
  await context.addInitScript(() => localStorage.setItem("sm_steps", "off"));
  const click = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel), when = (fn) => page.waitForFunction(fn, null, { timeout: 60000 });
  const shoot = async (name) => {
    await page.evaluate(() => window.__smFreeze?.(true));
    await page.screenshot({ path: `${OUT}/${name}.png`, timeout: 90000 });
    console.log(name, await page.evaluate(() => { window.__smFreeze?.(false); return JSON.stringify({ guests: window.__smView.areas?.[0]?.guests, toasts: [...document.querySelectorAll(".toast")].map((el) => el.textContent) }); }));
  };
  await page.goto(server.url);
  await when(() => !document.getElementById("recovery").hidden);
  await click("#drop-in");
  await page.waitForSelector("#zone-districts .recommended");
  await click("#zone-districts .recommended");
  await when(() => window.__smDebug?.screen === "world" && window.__smView.agents.some((a) => a.state === 1) && window.__smDebug.dropship === null);
  const firm = await page.evaluate(() => window.__smDebug.firmId);
  await askFor(server.proc, "guestHouse", firm);
  await click("#city-btn");
  await when(() => [...document.querySelectorAll("#board-list .job-place")].some((el) => /(right here|akkurat her).*(OPEN|ÅPENT)/.test(el.textContent)));
  await sleep(1500);
  await shoot("board");
  await page.evaluate(() => [...document.querySelectorAll("#board-list li")].find((li) => /(right here|akkurat her).*(OPEN|ÅPENT)/.test(li.querySelector(".job-place")?.textContent)).querySelector("button").click());
  await click("#cityinfo .close");
  await when(() => !document.getElementById("begin-btn").hidden);
  await click("#begin-btn");
  await when(() => window.__smView.areas?.[0]?.guests?.length >= 4);
  await sleep(4000);
  await shoot("inside");
  await askFor(server.proc, "guestNear", firm);
  await click('#hand [data-item="1"]');
  await when(() => window.__smView.areas[0].guests[0]?.runs);
  await shoot("runs");
  await sleep(500);
  await shoot("runs-on");
} finally { await browser.close(); await server.stop(); }
