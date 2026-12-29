// debugging/dbg_sound_live.mjs — the sound in the real page (CF-5): is there silence before
// the first click, does anything complain, how many nodes live, what does a frame cost.
//
//   PROBE_PORT=9172 node debugging/dbg_sound_live.mjs
//
// Real server, real page, on the CPU. A slow renderer hides the cost in the frame time, so
// the share of the main thread spent in client/js/sound*.js is read from the profiler too.

import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { launchBrowser } from "../tools/browser.mjs";
import { claimPort } from "../tools/port.mjs";

const { chromium } = await import("playwright");
const PORT = Number(process.env.PROBE_PORT ?? 9172), ROOT = new URL("../", import.meta.url).pathname;
await claimPort(PORT, "PROBE_PORT");
const server = spawn(process.execPath, ["server/index.js"], { cwd: ROOT, stdio: "ignore",
  env: { ...process.env, PORT: String(PORT), SEED: "4711", LEDGER_PATH: join(mkdtempSync(join(tmpdir(), "sm-sound-")), "ledger.json") } });
const faults = [];
const must = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) faults.push(what); };
let browser;
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch { /* not up */ } await sleep(250); }
  browser = await launchBrowser(chromium, { headless: true });
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } }), said = [];
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !m.text().includes("GL Driver Message")) said.push(`${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => said.push(e.message));
  const stats = () => page.evaluate(() => window.__smSound());
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: "networkidle" });
  const cdp = await page.context().newCDPSession(page);
  // Playwright's own evaluate() counts as a gesture, so this goes before the first of them.
  await cdp.send("Runtime.evaluate", { expression: 'document.querySelector("#splash-city").click()', userGesture: false });
  must((await stats()).state === "none", "no audio context after loading, nor after a click made by a script");
  await page.evaluate(() => { document.querySelector("#cityinfo").hidden = true; });
  await page.click("#drop-in");
  await sleep(500);
  must((await stats()).state === "running", "it runs after the first real click");
  await page.waitForSelector("#zone-districts li");
  await page.click("#zone-districts li");
  await page.waitForFunction(() => window.__smDebug?.screen === "world", null, { timeout: 60000 });
  await sleep(2500);
  console.log("landing:", JSON.stringify(await stats()));
  await page.evaluate(() => document.querySelector("#steps-on[aria-pressed=true]")?.click());
  await cdp.send("Profiler.enable");
  const walk = () => page.evaluate(() => { const a = window.__smDebug.agent, n = window.__walks = (window.__walks | 0) + 1;
    window.__smSend({ type: 20, agentId: a.id, cellX: (a.x >> 8) + (n % 2 ? 6 : -6), cellY: a.y >> 8 }); });
  const run = async (label) => {
    await walk();
    await cdp.send("Profiler.start");
    const ms = await page.evaluate(() => new Promise((done) => {
      const all = []; let last = performance.now(); const until = last + 12000;
      const step = (t) => { all.push(t - last); last = t; if (t < until) requestAnimationFrame(step); else done(all.sort((a, b) => a - b)); };
      requestAnimationFrame(step);
    }));
    const { profile } = await cdp.send("Profiler.stop"), url = new Map(profile.nodes.map((n) => [n.id, n.callFrame.url]));
    let mine = 0, all = 0;
    profile.samples.forEach((id, i) => { const d = profile.timeDeltas[i]; all += d; if (/\/js\/sound/.test(url.get(id))) mine += d; });
    console.log(`${label}: ${ms.length} frames, median ${ms[ms.length >> 1].toFixed(1)} ms, p95 ${ms[Math.floor(ms.length * 0.95)].toFixed(1)} ms; in sound*.js ${(mine / 1000 / ms.length).toFixed(3)} ms a frame, ${(100 * mine / all).toFixed(2)}%`);
  };
  const flip = async () => { await page.click("#city-btn"); await page.evaluate(() => document.querySelector('#sound-settings [data-sound="on"]').click()); await page.evaluate(() => { document.querySelector("#cityinfo").hidden = true; }); await sleep(300); };
  await run("sound on ");
  const on = await stats();
  console.log("walking:", JSON.stringify(on));
  must(on.played > 5 && on.loops.length >= 3 && !on.broken, "steps and a city are heard");
  await flip();
  must((await stats()).state === "suspended", "switched off it is suspended");
  await run("sound off");
  for (let i = 0; i < 2; i++) { await flip(); await run("sound on "); await flip(); await run("sound off"); }
  await flip();
  must((await stats()).state === "running", "switched on again it runs");
  await run("sound on ");
  must(!said.length, `the console is silent ${said.join(" | ").slice(0, 600)}`);
} finally { await browser?.close(); server.kill(); }
process.exit(faults.length ? 1 : 0);
