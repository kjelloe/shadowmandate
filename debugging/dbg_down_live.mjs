// debugging/dbg_down_live.mjs — a man who goes down, through the page and against the real engine
// (CF-11, D92): two people on one server, shot down by the other, hands on him, the two minutes to
// their end, taken prisoner, and a post in deadlock to its end. Only where people stand is staged.
//
//   node debugging/dbg_down_live.mjs          # about 6 minutes, 20 ticks a second; exit 1 = something was not said

import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import WebSocket from "ws";
import { launchBrowser } from "../tools/browser.mjs";
import { claimPort } from "../tools/port.mjs";
import { askFor, QUIET } from "../tools/stage.mjs";

const PORT = Number(process.env.PROBE_PORT ?? 8996), ROOT = new URL("../", import.meta.url).pathname;
const { chromium } = await import("playwright");
await claimPort(PORT, "PROBE_PORT");
const server = spawn(process.execPath, ["--import", "./tools/stage.mjs", "server/index.js"], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit", "ipc"],
  env: { ...process.env, PORT: String(PORT), TICK_MS: "50", SEED: "4711", SEAT_SECRET: QUIET, LEDGER_PATH: join(mkdtempSync(join(tmpdir(), "sm-down-")), "ledger.json") } });
let browser, wrong = 0;
const check = (what, ok, got) => { if (!ok) wrong++; console.log(`${ok ? "ok  " : "FAIL"} ${what}: ${got}`); };
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch { /* not up yet */ } await sleep(200); }
  browser = await launchBrowser(chromium);
  const page = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  page.on("pageerror", (e) => check("the page reports no error", false, e.message));
  // Everything that is said, from the first moment on: a message is gone in four seconds.
  await page.addInitScript(() => { window.__said = []; addEventListener("DOMContentLoaded", () => new MutationObserver((all) => { for (const m of all) for (const n of m.addedNodes) if (n.classList?.contains("toast")) window.__said.push(n.textContent); }).observe(document.getElementById("toasts"), { childList: true })); });
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.waitForFunction(() => window.__smDebug?.firmId !== undefined);
  await page.evaluate(() => { localStorage.setItem("sm_steps", "off"); document.getElementById("steps-on").click(); document.querySelector("#steps-on[aria-pressed=true]")?.click(); document.getElementById("drop-in").click(); });
  await page.waitForSelector("#zone-districts li");
  await page.evaluate(() => document.querySelector("#zone-districts li").click());
  await page.waitForFunction(() => window.__smDebug.screen === "world", null, { timeout: 60000 });
  const firm = await page.evaluate(() => window.__smDebug.firmId);

  const socket = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  let view = null, theirFirm = null, zones = null;
  const heard = [], order = (command) => socket.send(JSON.stringify({ type: "command", command }));
  socket.on("message", (raw) => { const m = JSON.parse(raw); if (m.type === "welcome") ({ view, firmId: theirFirm } = m); if (m.type === "dropZones") zones = m.zones; if (m.type === "view") { view = m.view; heard.push(...(m.events ?? [])); } });
  await new Promise((go) => socket.on("open", go));
  socket.send(JSON.stringify({ type: "hello", token: null }));
  const until = async (ok, what, seconds = 30) => { for (let i = 0; i < seconds * 10; i++) { const x = await ok(); if (x) return x; await sleep(100); } check(what, false, "never came"); return null; };
  await until(() => view, "the other seat is welcome");
  socket.send(JSON.stringify({ type: "dropZones" }));
  await until(() => zones, "the other seat gets zones");
  for (const z of zones.filter((_, i) => i % 9 === 4)) { if (view.agents.length) break; order({ type: 10, firmId: theirFirm, cellX: z.cellX, cellY: z.cellY }); await sleep(400); }
  const them = () => view.agents.find((a) => a.state === 1), him = () => view.rivals.find((r) => r.firmId === firm);

  const read = () => page.evaluate(() => { const text = (id) => { const el = document.getElementById(id); return el.checkVisibility() ? el.innerText.replace(/\s+/g, " ") : ""; };
    return { down: text("down-left"), pill: text("detection"), custody: text("captured"), stage: text("mission-stage"), said: window.__said.splice(0), lying: window.__smView.agents[0]?.lying ?? null, log: null }; });
  // Shot down by the other, with his own weapon.
  const shootDown = async () => {
    await askFor(server, "meet", firm);
    await sleep(300);
    for (let i = 0; i < 40 && him()?.state !== 2; i++) {
      const me = them();
      if (me.drawn !== 3) order({ type: 38, agentId: me.id, slot: 2 });
      else if (!me.itemReadyIn && him()) order({ type: 30, agentId: me.id, slot: 2, targetAgentId: him().id });
      await sleep(300);
    }
  };
  await shootDown();
  let now = await until(async () => { const x = await read(); return x.down && x; }, "shot down by a person, the panel comes");
  check("shot down by a person, the panel comes with two minutes", now?.pill === "DOWN" && /in (2:00|1:5\d)$/.test(now.down), JSON.stringify(now));
  // Hands on him: the clock stands. Then the other thinks better of it.
  order({ type: 39, agentId: them().id });
  await sleep(700);
  order({ type: 32, agentId: them().id, targetAgentId: him().id });
  now = await until(async () => { const x = await read(); return /clock stands/i.test(x.down) && x; }, "with hands on him the page says that the clock stands", 5);
  if (now) check("with hands on him the page says that the clock stands", true, now.down);
  order({ type: 20, agentId: them().id, cellX: (them().x >> 8) + 6, cellY: them().y >> 8 });
  const loose = [];
  const from = await until(async () => { const x = await read(); loose.push(...x.said); return /police in/i.test(x.down) && loose.some((s) => /let go of your man/i.test(s)) && { ...x, said: loose }; }, "let go of, the clock goes on");
  if (from) check("let go of, the clock goes on where it was", /1:\d\d$/.test(from.down) && from.said.some((s) => /let go of your man/i.test(s)), JSON.stringify(from));
  await page.waitForFunction(() => document.getElementById("captured").checkVisibility(), null, { timeout: 120000 }).catch(() => {});
  now = await read();
  check("after two minutes he is in custody, and the page says that nobody came", !!now.custody && now.pill === "HELD" && now.said.some((s) => /nobody came/i.test(s)), JSON.stringify(now));
  await page.evaluate(() => document.querySelector("#captured-options button:not(:disabled)").click());
  await until(async () => !(await read()).custody, "bail");
  // Again, and this time the other takes him.
  await shootDown();
  order({ type: 39, agentId: them().id });
  await sleep(700);
  if (him()) order({ type: 32, agentId: them().id, targetAgentId: him().id });
  now = await until(async () => { const x = await read(); return x.custody && x; }, "taken prisoner", 20);
  now &&= { ...now, said: [...now.said, ...(await sleep(1500), await read()).said] };
  check("taken by a person, the page says that a rival did it", now?.said.some((s) => /rival took/i.test(s)), JSON.stringify(now));
  await page.evaluate(() => document.querySelector("#captured-options button:not(:disabled)").click());
  await until(async () => !(await read()).custody, "bail again");

  // A post that neither side leaves: three minutes to their end.
  await askFor(server, "alone", firm);
  await askFor(server, "post", firm);
  now = await until(async () => { const x = await read(); return /over without pay in/i.test(x.stage) && x; }, "a contested post counts down");
  if (now) check("a contested post counts down in the line at the top", /in (3:00|2:5\d)/.test(now.stage), now.stage);
  const said = [];
  await until(async () => { said.push(...(await read()).said); return said.some((s) => /neither side gave way/i.test(s)); }, "the post is over without pay, and the page says so", 130);
  check("the post is over without pay, and the page says so", said.some((s) => /neither side gave way/i.test(s)), JSON.stringify(said));
  await page.evaluate(() => { document.getElementById("city-btn").click(); document.querySelectorAll("#city-tabs button")[1].click(); });
  const log = await page.evaluate(() => document.getElementById("city-pane-rows").innerText.replace(/\s+/g, " "));
  check("the log has all of it", ["nobody came", "rival took", "neither side gave way", "Operative down"].every((s) => log.includes(s)), log);
  socket.close();
} finally { await browser?.close(); server.kill(); }
process.exit(wrong ? 1 : 0);
