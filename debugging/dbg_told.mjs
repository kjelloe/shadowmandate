// debugging/dbg_told.mjs — what a tent that is emptied and a raid say on the page, to both sides,
// against the real engine (CF-12): two pages on one server. Only where people stand and what lies
// in the cache is staged; the hands on the tent, the raid and its end are the engine's.
//
//   node debugging/dbg_told.mjs          # about 2 minutes; exit 1 = something was not said

import { spawn } from "node:child_process";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { endsWithUs, tempFolder } from "../tools/scratch.mjs";

const SELF = new URL(import.meta.url).pathname, ROOT = new URL("../", import.meta.url).pathname;
if (process.env.TOLD_STAGE) await stage(); else await tell();

// In the server, before it starts.
async function stage() {
  const { World } = await import("../server/world.js"), { apply } = await import("../engine/reducer.js");
  const { leadAgent } = await import("../engine/hq.js");
  const { cellToWorld } = await import("../shared/fixedmath.js");
  const wanted = [], { tick } = World.prototype;
  let usual = null, again = null;
  const stand = (a, x, y) => Object.assign(a, { x: cellToWorld(x), y: cellToWorld(y), targetX: cellToWorld(x), targetY: cellToWorld(y), route: [], routeIdx: 0, insideBuildingId: -1, insideAreaId: -1 });
  const tentOf = (state, firmId) => state.hqs.find((h) => h.firmId === firmId);
  const bare = (firm) => Object.assign(firm, { protectedUntil: 0, shieldUntil: 0, graceTicks: 0 });
  const scenes = {
    // `me` stands at the door of `them`, in whose cache something lies.
    tent(state, me, them) {
      bare(state.firms[me]); bare(state.firms[them]);
      state.patrols = [];
      const tent = tentOf(state, them), his = leadAgent(state, them);
      tent.cacheResources = 60;
      stand(his, his.x >> 8, his.y >> 8);
      for (let y = 6; y < state.size - 6; y++) for (let x = 6; x < state.size - 6; x++) if (state.map.cells[y * state.size + x] === 1 && Math.abs(x - tent.cellX) + Math.abs(y - tent.cellY) === 20) { stand(his, x, y); }
      stand(leadAgent(state, me), tent.cellX, tent.cellY);
    },
    // An AI Firm is sent to the cache of `me`, who is far from it; with nothing in it, it finds nothing.
    raid(state, me, them, cache) {
      const raiders = state.firms.filter((f) => f.isAi && f.state === 1);
      state.raids = []; state.patrols = [];
      tentOf(state, me).cacheResources = cache;
      // Rolled by the engine itself, in its own place in the tick: whoever else could be the one is
      // shielded, and the dice cannot miss. Only then is it announced to him.
      for (const f of state.firms) f.shieldUntil = f.id === me ? 0 : state.tick + 100;
      bare(state.firms[me]);
      usual ??= state.rules;
      state.rules = { ...usual, security: { ...usual.security, raids: { ...usual.security.raids, everyTicks: 1, chancePct: 100, warningTicks: 2, durationTicks: cache ? 6000 : 200 } } };
      const tent = tentOf(state, me), other = leadAgent(state, them), home = tentOf(state, them);
      stand(other, home.cellX, home.cellY);               // whoever stood at the tent goes home
      // The engine draws the raider, so each of them is ready, between two jobs, or he does those first.
      for (const raider of raiders) {
        raider.protectedUntil = 0;
        leadAgent(state, raider.id).contractIds = [];
        if (cache) stand(leadAgent(state, raider.id), tent.cellX, tent.cellY);
      }
    },
  };
  process.on("message", (m) => wanted.push(m));
  process.on("disconnect", () => process.exit());
  World.prototype.tick = function staged() {
    for (const { scene, me, them, cache } of wanted.splice(0)) {
      if (scene === "raid") again = { scene, me, them, cache };
      if (scene === "raid" && !this.state.firms.some((f) => f.isAi && f.state === 1)) {
        const ai = this.state.firms.find((f) => f.isAi), { x, y } = this.state.dropZones?.[0] ?? { x: 4, y: 4 };
        this.state = apply(this.state, { type: 10, firmId: ai.id, cellX: x, cellY: y });
      }
      scenes[scene](this.state, me, them, cache);
    }
    // A Firm raids between two jobs only, and one that takes a job in the warning lets the raid run out.
    for (const r of this.state.raids) { const a = leadAgent(this.state, r.byFirmId); if (a) a.contractIds = []; }
    const out = tick.call(this);
    if (usual && this.state.raids.length) { this.state.rules = usual; usual = again = null; }
    else if (again) wanted.push(again);                 // whoever was to come went home in that very tick
    return out;
  };
}

async function tell() {
  const { chromium } = await import("playwright"), { launchBrowser } = await import("../tools/browser.mjs");
  const { claimPort } = await import("../tools/port.mjs"), { withoutPictures } = await import("../tools/layout.mjs");
  const PORT = Number(process.env.PROBE_PORT ?? 8996), url = `http://127.0.0.1:${PORT}/`;
  await claimPort(PORT, "PROBE_PORT");
  const server = endsWithUs(spawn(process.execPath, ["--import", SELF, "server/index.js"], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit", "ipc"],
    env: { ...process.env, TOLD_STAGE: "1", PORT: String(PORT), TICK_MS: "50", SEED: "4711", LEDGER_PATH: join(tempFolder("told"), "ledger.json") } }));
  let browser, wrong = 0;
  try {
    for (let i = 0; i < 100; i++) { try { if ((await fetch(`${url}health`)).ok) break; } catch { /* not up yet */ } await sleep(200); }
    browser = await launchBrowser(chromium);
    const player = async () => {
      const context = await browser.newContext({ viewport: { width: 640, height: 360 } });
      await withoutPictures(context);
      // Everything that is said, from the first moment on: a message is gone in four seconds.
      await context.addInitScript(() => { localStorage.setItem("sm_steps", "off"); window.__said = []; addEventListener("DOMContentLoaded", () => new MutationObserver((all) => { for (const m of all) for (const n of m.addedNodes) if (n.classList?.contains("toast")) window.__said.push(n.textContent); }).observe(document.getElementById("toasts"), { childList: true })); });
      const page = await context.newPage();
      page.setDefaultTimeout(60000);
      await page.goto(url);
      await page.waitForFunction(() => !document.getElementById("recovery").hidden);
      await page.click("#drop-in");
      await page.waitForSelector("#zone-districts li");
      await page.evaluate(() => document.querySelector("#zone-districts li").click());
      await page.waitForFunction(() => window.__smDebug.screen === "world");
      return { page, firm: await page.evaluate(() => window.__smDebug.firmId) };
    };
    const one = await player(), two = await player();
    const says = async (who, { page }, line, seconds = 60) => {
      const heard = await page.waitForFunction((source) => window.__said.find((s) => new RegExp(source, "i").test(s)), line.source, { timeout: seconds * 1000 }).then((x) => x.jsonValue(), () => null);
      const all = await page.evaluate(() => window.__said.splice(0));
      if (!heard) wrong++;
      console.log(`${heard ? "ok  " : "FAIL"} ${who}: ${heard ?? `nothing like ${line}, only ${JSON.stringify(all)}`}`);
    };
    server.send({ scene: "tent", me: one.firm, them: two.firm });
    await says("whoever empties a tent", one, /you emptied their cache: 60/);
    await says("and whose it was", two, /your cache was looted: 60 lost/);
    server.send({ scene: "raid", me: two.firm, them: one.firm, cache: 40 });
    await says("a raid is announced", two, /raid coming/);
    await says("a raid that got what it came for", two, /they got what they came for/, 300);
    server.send({ scene: "raid", me: two.firm, them: one.firm, cache: 0 });
    await says("a raid that found nothing", two, /the raid on your hq is over/);
    const log = await two.page.evaluate(() => { document.getElementById("city-btn").click(); [...document.querySelectorAll("#city-tabs button")].find((b) => b.textContent === "LOG").click(); return [...document.querySelectorAll("#city-pane-rows li")].map((li) => li.lastChild.textContent); });
    const kept = ["looted", "RAID COMING", "got what they came for", "raid on your HQ is over"].every((w) => log.some((l) => l.includes(w)));
    if (!kept) wrong++;
    console.log(`${kept ? "ok  " : "FAIL"} the log keeps all of it: ${JSON.stringify(log)}`);
  } finally {
    await browser?.close();
    server.kill();
  }
  process.exit(wrong ? 1 : 0);
}
