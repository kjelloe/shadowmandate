// debugging/dbg_hand.mjs — the weapon in the hand, photographed (WH-1).
//
//   node debugging/dbg_hand.mjs             # reports/feel/hand-*.png
//   WIDTH=390 HEIGHT=844 LABEL=hand-phone node debugging/dbg_hand.mjs
//
// On the CPU: the GPU browser now and then waits for ever for a screenshot.
//
// The page is the shipped one and the engine is the real one; only the socket is
// ours. The page's frames are answered here by an engine running a street that
// has been set up for the picture, because waiting for a rival to stand two
// cells away behind a corner takes a real world all evening. For the way through
// the real server: `npm run ui`.

import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { launchBrowser, rendererName } from "../tools/browser.mjs";
import { makeWorld, placeAgent, RULES } from "../test/helpers.js";
import { apply } from "../engine/reducer.js";
import { buildView } from "../engine/view.js";
import { itemCatalog, reachRefusal } from "../engine/combat.js";
import { CMD_ADVANCE_TICK } from "../engine/commands.js";
import { endsWithUs, tempFolder } from "../tools/scratch.mjs";

const PORT = Number(process.env.PROBE_PORT ?? 8995), SEED = Number(process.env.SEED ?? 4711);
const WIDTH = Number(process.env.WIDTH ?? 960), HEIGHT = Number(process.env.HEIGHT ?? 540);
const LABEL = process.env.LABEL ?? "hand", ROOT = new URL("../", import.meta.url).pathname;
const OUT = join(ROOT, "reports/feel");
const SIDEARM = 2, DISRUPTOR = 1;

// ── The street ─────────────────────────────────────────────────────────────

const world = (state) => ({ tiles: Array.from(state.map.cells), size: state.size });
const passable = (state, x, y) => ![4, 10].includes(state.map.cells[y * state.size + x]);

// A place where a rival two cells off can be hit, and one where he cannot,
// because a building stands in between. Asked of the engine, not worked out.
function pair(state, blocked, steps = [[2, 0], [0, 2], [1, 1], [-1, 1], [1, -1]]) {
  const { size } = state;
  for (let y = 8; y < size - 8; y++) {
    for (let x = 8; x < size - 8; x++) {
      if (state.map.cells[y * size + x] !== 1) continue;
      const fits = (cx, cy) => (blocked ? passable(state, cx, cy) : state.map.cells[cy * size + cx] === 1);
      for (const [dx, dy] of steps) {
        if (!fits(x + dx, y + dy)) continue;
        const actor = placeAgent(state, { cellX: x, cellY: y });
        const why = reachRefusal(state, actor, SIDEARM, { x: x + dx, y: y + dy, victim: null }, RULES.combat);
        if (why === blocked) return [[x, y], [x + dx, y + dy]];
      }
    }
  }
  throw new Error(`no place with ${blocked}`);
}

function stage({ blocked = null, protect = 0, rivalDrawn = 0, patrol = false, beside = false } = {}) {
  const state = makeWorld({ seed: SEED });
  const [me, them] = pair(state, blocked, beside ? [[1, 0], [0, 1]] : undefined);
  placeAgent(state, { cellX: me[0], cellY: me[1] });
  const rival = placeAgent(state, { agentId: 1, firmId: 1, cellX: them[0], cellY: them[1] });
  state.patrols = patrol ? [{ ...state.patrols[0], x: them[0], y: them[1], alertTicks: 0 }] : [];
  if (patrol) { rival.x = 0; rival.y = 0; rival.state = 0; }
  rival.drawn = rivalDrawn;
  if (protect) state.firms[protect.firm].protectedUntil = state.tick + protect.ticks;
  return state;
}

// ── The other end of the socket ────────────────────────────────────────────

function answerer(ws) {
  let state = null;
  const send = (msg) => ws.send(JSON.stringify(msg));
  const view = () => ({ ...buildView(state, 0, RULES.detection), bank: 200, night: true });
  const push = (events) => send({ type: "view", view: view(), events });
  // The page gives up a line on which nothing comes for some seconds (CF-9), and a street that is
  // stopped for a picture is quiet for longer.
  const alive = setInterval(() => { if (state) push([]); }, 1000);
  ws.onClose(() => clearInterval(alive));
  return {
    set(next) {
      state = next;
      send({ type: "welcome", firmId: 0, view: view(), ...world(state),
        districtMap: { owner: Array.from(state.districtOwner), traits: state.districts.map((d) => d.trait) },
        briefing: { worldId: "stage", standing: { season: 1, day: 0, days: 28, streetAttacks: 1 } },
        content: { payloads: RULES.payloads, disguises: RULES.disguises, firms: RULES.firms, items: itemCatalog(RULES.combat) } });
      push([]);
    },
    command(command) { state = apply(state, command); push(state.events); return state.events; },
    tick(n) { for (let i = 0; i < n; i++) { state = apply(state, { type: CMD_ADVANCE_TICK }); push(state.events); } },
  };
}

const { chromium } = await import("playwright");
mkdirSync(OUT, { recursive: true });
const server = endsWithUs(spawn(process.execPath, ["server/index.js"], {
  cwd: ROOT, stdio: "ignore",
  env: { ...process.env, PORT: String(PORT), TICK_MS: "1000", LEDGER_PATH: join(tempFolder("hand"), "ledger.json") },
}));
let browser = null;
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch { /* not up yet */ }
    await sleep(200);
  }
  browser = await launchBrowser(chromium);
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, hasTouch: WIDTH < 600, isMobile: WIDTH < 600 });
  let failure = null;
  page.on("pageerror", (e) => { failure ??= e.message; });
  let peer = null;
  await page.routeWebSocket(/\/ws$/, (ws) => {
    peer = answerer(ws);
    ws.onMessage((raw) => {
      const msg = JSON.parse(raw);
      if (msg.type === "command") peer.command(msg.command);
    });
  });
  // The clock the diorama reads can be stopped, so a flash of a tenth of a second
  // can be photographed.
  await page.addInitScript(() => {
    localStorage.setItem("sm_steps", "off");
    const real = performance.now.bind(performance);
    let held = null;
    performance.now = () => held ?? real();
    window.holdClock = (on) => { held = on ? real() : null; };
  });

  const shoot = async (name) => {
    await page.evaluate(() => { window.holdClock(true); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
    await page.evaluate(() => window.__smFreeze(true));
    await page.screenshot({ path: join(OUT, `${LABEL}-${name}.png`), timeout: 90000 });
    await page.evaluate(() => { window.__smFreeze(false); window.holdClock(false); });
    console.log(`reports/feel/${LABEL}-${name}.png`);
  };
  const open = async (state) => {
    peer = null;
    await page.goto(`http://127.0.0.1:${PORT}/`);
    while (!peer) await sleep(50);
    await sleep(400);
    peer.set(state);
    await page.waitForFunction(() => window.__smDebug?.screen === "world");
    await sleep(6500);                                   // the ship has gone
  };
  // A busy machine draws the words a while after the tick that brought them.
  const text = async (sel) => {
    const read = () => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => !e.hidden).map((e) => e.textContent), sel);
    let got = await read();
    for (let i = 0; i < 20 && !got.length; i++) { await sleep(100); got = await read(); }
    return got;
  };
  const press = (item) => page.evaluate((i) => document.querySelector(`#hand [data-item="${i}"]`).click(), item);
  const tapTarget = () => page.evaluate(() => {
    const [t] = window.__smAims(), view = document.getElementById("view");
    const r = view.getBoundingClientRect();
    view.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: r.left + t.sx, clientY: r.top + t.sy, button: 0, pointerId: 1, pointerType: "mouse" }));
  });
  const settle = async (n = 4) => { for (let i = 0; i < n; i++) { peer.tick(1); await sleep(110); } };

  // Beside a rival with empty hands (Q92): once refused, once done.
  const suppress = () => page.evaluate(() => document.getElementById("suppress-btn").click());
  await open(stage({ beside: true, protect: { firm: 1, ticks: 400 } }));
  await shoot("suppressor");
  await suppress();
  await sleep(200);
  console.log("suppressor on a protected rival:", await text(".toast"));
  await open(stage({ beside: true }));
  await suppress();
  await sleep(200);
  console.log("suppressor:", await text("#over-view span"), "button left:", await text("#suppress-btn"));
  await shoot("suppressed");

  await open(stage({ rivalDrawn: SIDEARM + 1 }));
  console.log(`renderer: ${await rendererName(page)}`);
  await shoot("holstered");
  await press(SIDEARM);
  await settle();
  console.log("clear line:", await text("#over-view span"), await text("#hand .state"));
  await shoot("clear");
  await tapTarget();
  await sleep(40);
  await shoot("shot");
  await sleep(250);
  await shoot("hit");
  await settle(8);
  for (let i = 0; i < 3; i++) { await tapTarget(); await settle(9); }
  await shoot("down");

  await open(stage({ blocked: "no_line_of_fire" }));
  await press(SIDEARM);
  await settle();
  console.log("blocked line:", await text("#over-view span"));
  await shoot("blocked");
  await tapTarget();
  await sleep(200);
  console.log("refused:", await text(".toast"));

  await open(stage({ protect: { firm: 1, ticks: 400 } }));
  await press(SIDEARM);
  await settle();
  console.log("protected rival:", await text("#over-view span"));
  await shoot("protected-rival");

  await open(stage({ protect: { firm: 0, ticks: 420 } }));
  await press(SIDEARM);
  await sleep(200);
  console.log("protected self:", await text("#protection"), await text(".toast"), await text("#hand .state"));
  await shoot("protected-self");
  await press(SIDEARM);
  await settle(2);
  console.log("and again:", await text("#protection"), await text(".toast"));

  await open(stage({ patrol: true }));
  await press(DISRUPTOR);
  await settle(2);                                       // it walks on meanwhile
  console.log("patrol:", await text("#over-view span"));
  await tapTarget();
  await sleep(250);
  console.log("patrol, after:", await text("#over-view span"));
  await shoot("stunned");
  if (failure) throw new Error(`the page reported: ${failure}`);
} finally {
  await browser?.close();
  server.kill();
}
process.exit(process.exitCode ?? 0);
