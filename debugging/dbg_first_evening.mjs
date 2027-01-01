// debugging/dbg_first_evening.mjs — somebody who has never played, from the splash to a banked
// sortie, going only by what the page says (CF-11, S12).
//
//   node debugging/dbg_first_evening.mjs              # LOCALE=nb-NO  WIDTH=390 HEIGHT=844  SEED=4711
//
// It reads what is written (advice, the line at the top, the arrow, the board, buttons, messages)
// and presses what is offered. The city is asked for one thing only: which way the streets go, as
// eyes would see it. Every change of what is written is printed with the time, and a picture taken
// of each new piece of advice. Exit 0: it is in the bank. Shipped page, server and rules, at 10Hz.

import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { launchBrowser } from "../tools/browser.mjs";
import { claimPort } from "../tools/port.mjs";
import { QUIET } from "../tools/stage.mjs";
import { endsWithUs, tempFolder } from "../tools/scratch.mjs";

const PORT = Number(process.env.PROBE_PORT ?? 8996), W = Number(process.env.WIDTH ?? 1024), H = Number(process.env.HEIGHT ?? 600), LOCALE = process.env.LOCALE ?? "en-GB";
const ROOT = new URL("../", import.meta.url).pathname, OUT = process.env.OUT ?? join(homedir(), ".cache/shadowmandate/first"), MINUTES = Number(process.env.MINUTES ?? 12);
const { chromium } = await import("playwright");
mkdirSync(OUT, { recursive: true });
await claimPort(PORT, "PROBE_PORT");
const server = endsWithUs(spawn(process.execPath, ["server/index.js"], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"],
  env: { ...process.env, PORT: String(PORT), TICK_MS: process.env.TICK_MS ?? "100", SEED: process.env.SEED ?? "4711", ...(process.env.RIVALS ? {} : { SEAT_SECRET: QUIET }), LEDGER_PATH: join(tempFolder("first"), "ledger.json") } }));
let browser, code = 1;
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch { /* not up yet */ } await sleep(200); }
  browser = await launchBrowser(chromium);
  const phone = W < 700 || H < 480, page = await (await browser.newContext({ viewport: { width: W, height: H }, locale: LOCALE, hasTouch: phone, isMobile: phone })).newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  const read = () => page.evaluate(() => {
    const text = (q) => { const el = document.querySelector(q); return el?.checkVisibility({ visibilityProperty: true }) ? el.innerText.replace(/\s+/g, " ").trim() : ""; };
    const arrow = document.querySelector("#objective-tip"), box = arrow.checkVisibility() ? arrow.getBoundingClientRect() : null;
    return { screen: [...document.querySelectorAll(".screen")].find((s) => !s.hidden)?.id, state: text("#hud-state"), banner: text("#mission-banner"), advice: text("#step-text"), down: text("#down"), evac: text("#evac"), custody: text("#captured"), pane: text("#building-title"), standoff: text("#standoff"),
      money: text("#hud-money"), toasts: [...document.querySelectorAll(".toast")].map((x) => x.innerText), arrow: !!box,
      buttons: [...document.querySelectorAll("#actions button")].filter((b) => b.checkVisibility() && !b.disabled).map((b) => b.id) };
  });
  const t0 = Date.now(), at = () => `${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s`;
  const press = (q) => page.evaluate((q) => { const b = [...document.querySelectorAll(q)].find((x) => x.checkVisibility() && !x.disabled); b?.click(); return !!b; }, q);
  const picture = async (name) => { await page.evaluate(() => window.__smFreeze?.(true)); await page.screenshot({ path: join(OUT, `${LOCALE.slice(0, 2)}-${W}-${name}.png`), timeout: 90000 }).catch(() => {}); await page.evaluate(() => window.__smFreeze?.(false)); };
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.waitForFunction(() => !document.getElementById("recovery").hidden, null, { timeout: 60000 });
  await press("#drop-in");
  await page.waitForSelector("#zone-districts li");
  await press("#zone-districts .recommended, #zone-districts li");

  // Where the arrow leads, or the ring he is told to stand in: as somebody who looks at the picture
  // would tap there. In a compound the ring is on the floor.
  const goThere = (home = false) => page.evaluate((home) => {
    const v = window.__smView, a = v.agents.find((x) => x.id === v.leadId);
    if (!a) return;                      // taken while he made up his mind
    const area = v.areas.find((x) => x.id === a.insideAreaId), job = v.active.find((j) => !j.handsFull) ?? v.active[0];
    const to = area ? (a.carryKind || !job || job.stage !== 2 ? area.doors[0] : area.objective) : home || !job ? { x: v.hq.cellX, y: v.hq.cellY } : { x: job.goalX, y: job.goalY };
    window.__smSend({ type: 20, agentId: a.id, cellX: to.x, cellY: to.y });
  }, home);
  // What the advice says about being seen, done as somebody with eyes would: away from the patrol
  // that is near, or through the nearest door of that kind (a cover shop blinks on the radar).
  const walk = (to) => page.evaluate((to) => {
    const v = window.__smView, a = v.agents.find((x) => x.id === v.leadId);
    if (!a) return;
    const x = a.x >> 8, y = a.y >> 8, far = (p) => Math.abs(p.x - x) + Math.abs(p.y - y);
    if (to === "away") {
      const p = v.patrols.map((q) => ({ x: q.x, y: q.y })).sort((q, r) => far(q) - far(r))[0];
      if (!p) return;
      const open = [];
      for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) if ([1, 2, 3].includes(window.__smTiles[(y + dy) * v.size + x + dx])) open.push({ x: x + dx, y: y + dy });
      const best = open.sort((q, r) => (Math.abs(r.x - p.x) + Math.abs(r.y - p.y)) - (Math.abs(q.x - p.x) + Math.abs(q.y - p.y)))[0];
      if (best) window.__smSend({ type: 20, agentId: a.id, cellX: best.x, cellY: best.y });
      return;
    }
    const door = v.buildings.filter((b) => b.kind === to).sort((p, q) => far({ x: p.cellX, y: p.cellY }) - far({ x: q.cellX, y: q.cellY }))[0];
    window.__smSend({ type: 20, agentId: a.id, cellX: door.cellX, cellY: door.cellY });
  }, to);
  const SAFEHOUSE = 0, COVER_SHOP = 2, BURNED = /BURNED|AVSLØRT/, NOTICED = /NOTICED|OBSERVERT/, LOCKDOWN = /LOCKDOWN|PORTFORBUD/;
  const seen = {}, advised = new Set();
  let taken = false, moved = 0, last = "", waits = 0, dodged = 0;
  while (Date.now() - t0 < MINUTES * 60000) {
    await sleep(250);
    const now = await read();
    for (const [k, v] of Object.entries(now)) {
      const text = Array.isArray(v) ? v.join(" | ") : String(v), said = text.replace(/\d+(½)?/g, "#");
      if (seen[k] === said) continue;
      seen[k] = said;
      if (text) console.log(at(), `${k.padEnd(8)} ${text}`);
    }
    if (now.screen === "debrief") { console.log(at(), "HOME:", await page.evaluate(() => document.getElementById("debrief-terminal").innerText)); await picture("home"); code = 0; break; }
    if (now.screen !== "world") continue;
    if (now.advice && !advised.has(now.advice)) { advised.add(now.advice); await sleep(400); await picture(`advice-${advised.size}`); await sleep(1500);
      if ((await read()).advice !== now.advice) { advised.delete(now.advice); continue; }
      await press("#step-ok"); if (/SNEAK|SNIK/.test(now.advice)) await press("#stance button:nth-child(1)"); continue; }
    if (now.custody) { await press("#captured-options button"); continue; }
    if (now.down) { await press("#surrender-btn"); continue; }
    if (now.standoff) { await press('#standoff [data-choice="1"]'); continue; }
    if (now.evac) continue;
    if (now.pane) {
      if (BURNED.test(now.state)) { await press("#building-options li:last-child button"); await sleep(900); }
      if (!LOCKDOWN.test(now.state) && !BURNED.test((await read()).state)) await press("#building .close");
      continue;
    }
    if (!now.buttons.includes("exit-area-btn") && now.banner !== "" && !/(BEGIN|START|ring|leave|gå ut)/i.test(now.banner)) {
      const danger = BURNED.test(now.state) ? (Number(now.money.match(/\d+/)[0]) >= 150 ? COVER_SHOP : SAFEHOUSE) : LOCKDOWN.test(now.state) ? SAFEHOUSE : NOTICED.test(now.state) && dodged < 3 ? "away" : null;
      if (danger !== null) {
        if (danger !== "away" && now.buttons.includes("enter-btn") && await page.evaluate((k) => window.__smView.atDoor?.kind === k, danger)) { await press("#enter-btn"); await sleep(1500); }
        else if (Date.now() - moved > 2500) { moved = Date.now(); last = ""; if (danger === "away") dodged++; await walk(danger); }
        // He lets it pass before he goes on. After the third time he takes his chance.
        if (danger === "away") waits = Date.now() + 15000;
        continue;
      }
      if (Date.now() < waits) continue;
    }
    if (!taken) {
      if (!advised.size || !await press("#city-btn")) continue;
      await sleep(700);
      // The nearest, as the advice has it: the least time that is written on the board.
      const chose = await page.evaluate(() => { const rows = [...document.querySelectorAll("#board-list li:not(.locked)")].map((li) => { const s = li.querySelector(".job-place").textContent, n = parseFloat(s.match(/(\d+)/)?.[1] ?? 0) * (/ min/.test(s) ? 60 : 1); return { li, s, n }; }).sort((a, b) => a.n - b.n); const row = rows[0]; row.li.querySelector("button").click(); return row.li.innerText.replace(/\s+/g, " "); });
      console.log(at(), "TOOK    ", chose);
      await picture("board");
      await press("#cityinfo .close");
      taken = true;
      continue;
    }
    const busy = now.banner && !/(COMPLETE|FULLFØRT)/i.test(now.banner);
    if (now.buttons.includes("begin-btn")) { await press("#begin-btn"); continue; }
    if (!busy && /(CACHE|LAGER) [1-9]/.test(now.money) && now.buttons.includes("evac-btn")) { await press("#evac-btn"); continue; }
    if (now.buttons.includes("exit-area-btn") && /(deliver|lever|leave by|gå ut)/i.test(now.banner)) { await press("#exit-area-btn"); continue; }
    if (Date.now() - moved > 2500 && now.banner !== last | Date.now() - moved > 9000) { moved = Date.now(); last = now.banner; await goThere(!busy); }
  }
} finally { await browser?.close(); server.kill(); }
console.log(code ? "NOT HOME" : "in the bank");
process.exit(code);
