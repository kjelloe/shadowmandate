// tools/ui_acceptance.mjs — the buttons must DO things (S12 gate, 7h).
//
// client_smoke.mjs proves the page loads and the world ticks. This proves the
// controls are wired: that a real click reaches a real handler and changes
// observable state. Playtest 5 shipped a contract button that could never be
// clicked — the list rebuilt at 10Hz and destroyed its own button between
// mousedown and mouseup, so nothing happened and nothing errored. A green suite
// cannot see that. This can.
//
//   node tools/ui_acceptance.mjs           # needs playwright
//   HEADED=1 node tools/ui_acceptance.mjs  # watch it
//   WORKERS=1 node tools/ui_acceptance.mjs # one walk after the other (else up to four at once)
//   ONLY=keys node tools/ui_acceptance.mjs # the walks with that in their name, for work on one
//   DRAW=1 node tools/ui_acceptance.mjs    # with real pictures; `smoke` always draws
//
// Exit 0 = all pass · 1 = failures listed · 2 = playwright missing.
import { launchBrowser } from "./browser.mjs";
import { claimPort } from "./port.mjs";
import { watchErrors } from "./caught.mjs";
import { crew, pick, reportOf, serve, verdict } from "./crew.mjs";
import { askFor, QUIET } from "./stage.mjs";
import { wireOf, readLayout, roundTheArrow, standsStill, withoutPictures, FAULTS } from "./layout.mjs";
import { setTimeout as sleep } from "node:timers/promises";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join as joinPath } from "node:path";

const HEADED = process.env.HEADED === "1";
const PORT = Number(process.env.UI_PORT ?? 9010);
const DISRUPTOR = 1, SIDEARM = 2;

let chromium;
try { ({ chromium } = await import("playwright")); }
catch { console.error("playwright not installed: npm i -D playwright"); process.exit(2); }

// A page on a server of its own, and what the walks read from it and press on it. `steps`: with
// the advice for new players, which has a walk of its own and is off in the others.
async function playerOn({ check, fail, atEnd, index }, { steps = false } = {}) {
  const server = await serve({ port: PORT + index, fail, env: { SEAT_SECRET: QUIET, TICK_MS: process.env.TICK_MS ?? "150" } });
  atEnd(() => server.stop());
  const { url } = server, browser = await launchBrowser(chromium, { headless: !HEADED });
  atEnd(() => browser.close());
  const newContext = async (more = {}) => {
    const context = await browser.newContext({ viewport: { width: 640, height: 360 }, ...more });
    await watchErrors(context, fail);
    if (!HEADED && process.env.DRAW !== "1") await withoutPictures(context);
    return context;
  };
  const context = await newContext();
  if (!steps) await context.addInitScript(() => localStorage.setItem("sm_steps", "off"));
  const page = await context.newPage();
  page.setDefaultTimeout(15000);

  // Every page.evaluate gets a deadline. Without one, a control that wedges
  // the page hangs the whole gate with no output at all — which is strictly
  // worse than a failing gate, because a hang looks like an infrastructure
  // problem rather than the bug it is.
  const evalT = async (fn, arg, label = "evaluate", ms = 20000) => {
    let timer;
    try {
      return await Promise.race([
        page.evaluate(fn, arg),
        new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`TIMED OUT after ${ms}ms: ${label}`)), ms); }),
      ]);
    } finally { clearTimeout(timer); }
  };

  // HIT TEST and DISPATCH are deliberately separate. Playwright's .click()
  // couples them, so a starved click queue looks identical to a buried
  // button. Separated, the layout question is a pure query that cannot time
  // out, and the handler question is answered by firing it directly.
  const hitTest = (id) => page.evaluate((elId) => {
    const el = document.getElementById(elId);
    if (!el) return { ok: false, why: "missing" };
    if (el.hidden || el.offsetParent === null) return { ok: false, why: "hidden" };
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return { ok: false, why: "zero-size" };
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    const covered = !(hit === el || el.contains(hit) || hit?.contains(el));
    return covered ? { ok: false, why: `covered by ${hit?.id || hit?.tagName}` } : { ok: true };
  }, id);
  // Twice the time that a quiet machine needs; a check that holds waits no longer than it must.
  const until = async (read, ok, tries = 30) => {
    let last = await read();
    for (let i = 0; i < tries * 2 && !ok(last); i++) { await sleep(150); last = await read(); }
    return last;
  };
  const hand = (slot) => evalT((i) => {
    const b = document.querySelector(`#hand [data-item="${i}"]`);
    const a = window.__smView.agents.find((x) => x.state === 1);
    return { shown: !!b && !document.getElementById("hand").hidden, pressed: b?.getAttribute("aria-pressed"),
      text: b?.textContent, spoken: b?.getAttribute("aria-label"), drawn: a?.drawn, waits: a?.itemReadyIn, protectedTicks: a?.protectedTicks,
      shield: document.getElementById("protection").hidden ? "" : document.getElementById("protection").textContent };
  }, slot, "read the hand");
  const pressHand = (slot) => evalT((i) => document.querySelector(`#hand [data-item="${i}"]`).click(), slot, "press the hand");
  const toasts = () => evalT(() => [...document.querySelectorAll(".toast")].map((el) => el.textContent), undefined, "read toasts");
  const radarWidth = () => evalT(() => document.getElementById("minimap").getBoundingClientRect().width, undefined, "measure the radar");
  const labels = () => evalT(() => ({
    aims: window.__smAims(), over: [...document.querySelectorAll("#over-view span")].filter((el) => !el.hidden).map((el) => el.textContent),
  }), undefined, "read the marks");
  const shown = (tab) => tab.evaluate(() => ({
    screen: [...document.querySelectorAll(".screen")].filter((s) => !s.hidden).map((s) => s.id).join(),
    firm: window.__smDebug?.firmId ?? null, tick: window.__smDebug?.tick ?? 0,
    text: document.getElementById("elsewhere").innerText, waits: document.getElementById("take-over").disabled,
  }));
  const ticksOn = async (tab) => {
    const { tick } = await shown(tab);
    return (await until(() => shown(tab), (x) => x.tick > tick + 3, 100)).tick > tick + 3;
  };
  const lying = () => evalT(() => {
    const v = window.__smView;
    return { capture: !document.getElementById("capture-btn").hidden, rescue: !document.getElementById("rescue-btn").hidden,
      shield: v.agents.find((a) => a.state === 1)?.protectedTicks ?? 0,
      rivals: v.rivals.map((r) => r.state), own: v.agents.map((a) => a.state),
      banner: document.getElementById("mission-banner").hidden ? "" : document.getElementById("mission-banner").textContent.trim(),
      toasts: [...document.querySelectorAll(".toast")].map((el) => el.textContent) };
  }, undefined, "read the street");
  // A few readings of how far he is while it goes on: they must grow.
  const howFar = async (word) => {
    const seen = [];
    await until(async () => {
      const { banner } = await lying(), at = Number(banner.match(new RegExp(`${word}\\s*(\\d+)%`, "i"))?.[1] ?? -1);
      if (at > (seen.at(-1) ?? -1)) seen.push(at);
      return seen;
    }, (x) => x.length >= 4, 40);
    return seen;
  };
  const talk = () => evalT(() => ({
    open: !document.getElementById("standoff").hidden, who: document.getElementById("standoff-who").textContent,
    answer: document.getElementById("standoff-answer").hidden ? "" : document.getElementById("standoff-answer").textContent,
    off: [...document.querySelectorAll("#standoff [data-choice]")].map((b) => b.disabled),
    protectedTicks: window.__smView.agents.find((a) => a.state === 1)?.protectedTicks,
  }), undefined, "read the standoff");

  // He lands in the district that is advised, the shortest way there is.
  const land = async () => {
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForFunction(() => !document.getElementById("recovery").hidden);
    const code = codeOn(await page.textContent("#recovery"));
    await page.click("#drop-in");
    await page.waitForSelector("#zone-districts .recommended");
    await page.evaluate(() => document.querySelector("#zone-districts .recommended").click());
    await page.waitForFunction(() => window.__smDebug?.screen === "world" && window.__smView.agents.some((a) => a.state === 1) && window.__smDebug.dropship === null, null, { timeout: 40000 });
    return { code, firm: await page.evaluate(() => window.__smDebug.firmId) };
  };
  // Drawing ends the protection of whoever has just landed; the first press only warns.
  const endProtection = async () => {
    for (let i = 0; i < 6 && !(await hand(SIDEARM)).drawn; i++) { await pressHand(SIDEARM); await until(() => hand(SIDEARM), (x) => x.drawn, 5); }
    await until(() => hand(SIDEARM), (x) => x.drawn && !(x.waits > 0) && !x.protectedTicks);
    await pressHand(SIDEARM);
    await until(() => hand(SIDEARM), (x) => x.drawn === 0);
  };
  return { check, fail, server, url, newContext, context, page, evalT, hitTest, until, hand, pressHand, toasts, radarWidth, labels, shown, ticksOn, lying, howFar, talk, land, endProtection };
}
const codeOn = (text) => text.match(/[a-z]+(?:-[a-z]+){3,}/)?.[0];

// A second player with no page: a seat of its own on the same server. It lands as
// near as it is let, walks to `where()`, and does what the check asks.
async function joinAsRival(port, where) {
  const { default: WebSocket } = await import("ws");
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  let view = null, firmId = null, zones = null, refused = 0, goal = "";
  const send = (msg) => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify(msg));
  const command = (c) => send({ type: "command", command: c });
  socket.on("message", (raw) => {
    const msg = JSON.parse(raw);
    if (msg.type === "welcome") { ({ firmId, view } = msg); }
    if (msg.type === "dropZones") zones = msg.zones;
    if (msg.type === "view") { view = msg.view; refused += (msg.events ?? []).filter((e) => e.type === "rejected").length; }
  });
  socket.on("open", () => send({ type: "hello", token: null }));
  const me = () => view?.agents?.find((a) => a.state === 1 || a.state === 2) ?? null;
  const waitFor = async (ok, what) => {
    for (let i = 0; i < 100 && !ok(); i++) await sleep(100);
    if (!ok()) throw new Error(`the second seat: ${what}`);
  };
  await waitFor(() => view, "no welcome");
  send({ type: "dropZones" });
  await waitFor(() => zones, "no drop zones");
  const at = await where();
  const far = (z) => Math.abs(z.cellX - at.x) + Math.abs(z.cellY - at.y);
  for (const zone of [...zones].sort((a, b) => far(a) - far(b)).filter((_, i) => i % 6 === 0)) {
    const before = refused;
    command({ type: 10, firmId, cellX: zone.cellX, cellY: zone.cellY });
    await waitFor(() => me() || refused > before, "no answer to the drop");
    if (me()) break;
  }
  if (!me()) throw new Error("the second seat found nowhere to land");
  const walk = setInterval(async () => {
    const to = await where().catch(() => null), a = me();
    if (!to || !a || a.drawn) return;
    const close = Math.abs(Math.floor(a.x / 256) - to.x) + Math.abs(Math.floor(a.y / 256) - to.y) <= 2;
    const next = close ? "here" : `${to.x},${to.y}`;
    if (next === goal) return;
    goal = next;
    command({ type: 21, agentId: a.id, stance: 2 });
    command(close ? { type: 20, agentId: a.id, cellX: Math.floor(a.x / 256), cellY: Math.floor(a.y / 256) } : { type: 20, agentId: a.id, cellX: to.x, cellY: to.y });
  }, 400);
  return {
    draw: (slot) => command({ type: 38, agentId: me().id, slot }),
    condition: () => me()?.condition ?? null,
    leave() { clearInterval(walk); socket.close(); },
  };
}

// The keys are printed where the words have room for them, and nothing is cut off or moved
// by them; in a low window they are in the list only (CF-10).
const printed = (page) => page.evaluate(() => ({ on: document.documentElement.classList.contains("keys"),
  sneak: getComputedStyle(document.querySelector("#stance button"), "::after").content, list: document.querySelectorAll("#key-list li").length,
  lines: [...document.querySelectorAll("#stance button")].map((b) => { const r = document.createRange(); r.selectNodeContents(b); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; }) }));
async function inWindows(page, language, check) {
  const wrong = [], rows = [];
  for (const [width, height, room] of [[1280, 720, true], [1024, 600, true], [844, 390, false], [640, 360, false]]) {
    await page.setViewportSize({ width, height });
    await standsStill(page);
    const keys = await printed(page), got = await readLayout(page, { tap: 36 }), faults = FAULTS.flatMap((k) => got[k].map((x) => `${k}: ${x}`));
    rows.push(`${width}x${height} ${keys.sneak}`);
    if (!keys.on || (keys.sneak === '"1"') !== room || keys.list < 15 || keys.lines.some((n) => n !== 1) || faults.length) wrong.push(JSON.stringify({ width, height, keys, faults }));
  }
  check(`the keys are on the buttons where there is room, and else in the list only, ${language}`, !wrong.length, `${rows.join(", ")}: ${wrong.join(" ")}`);
}

async function firstLanding(tools) {
  const { check, url, page, evalT, hitTest } = await playerOn(tools, { steps: true });
  await page.goto(url, { waitUntil: "networkidle" });

  // --- the recovery code, shown once: kept for the end of this gate --------
  await page.waitForFunction(() => !document.getElementById("recovery").hidden);
  const code = codeOn(await page.textContent("#recovery"));
  check("a first visit shows a recovery code", !!code);
  const pixels = await page.getAttribute("#pixel-look", "aria-pressed");
  check("the pixel look is off until somebody asks for it (Q56)", pixels === "false", String(pixels));

  // Sound is on for a first visit, the splash says so, and M is the way out (D85/Q136).
  const sound = () => page.evaluate(() => ({ on: window.__smSound().settings.on, told: document.getElementById("sound-note").checkVisibility(), kept: JSON.parse(localStorage.getItem("sm_sound"))?.on ?? null }));
  const heard = [await sound()];
  await page.keyboard.press("m"); heard.push(await sound());
  await page.keyboard.press("m"); heard.push(await sound());
  check("sound is on for a first visit, the splash says so, and M turns it off and on again",
    JSON.stringify(heard) === JSON.stringify([{ on: true, told: true, kept: null }, { on: false, told: false, kept: false }, { on: true, told: true, kept: true }]), JSON.stringify(heard));

  // --- drop in -----------------------------------------------------------
  const dropHit = await hitTest("drop-in");
  check("drop-in button is clickable (not buried)", dropHit.ok, dropHit.why);
  await page.click("#drop-in");
  let deployed = false;
  for (let i = 0; i < 200 && !deployed; i++) {
    await sleep(150);
    deployed = await page.evaluate(() => window.__smDebug?.screen === "world");
  }
  check("drop-in reaches the world screen", deployed);
  if (!deployed) throw new Error("cannot test HUD controls without deploying");

  // --- advice for whoever has never played (CF-11) ------------------------
  // A fresh browser context IS a first deployment: the first piece comes by itself, blocks
  // nothing, goes with one press, and is not there again.
  const advice = () => evalT(() => ({ step: window.__smDebug.step, text: document.getElementById("step").checkVisibility() ? document.getElementById("step-text").textContent : "", kept: localStorage.getItem("sm_steps") }), undefined, "read the advice");
  const untilAdvice = async (ok) => { let x = await advice(); for (let n = 0; n < 60 && !ok(x); n++) { await sleep(150); x = await advice(); } return x; };
  let advised = await untilAdvice((x) => x.step === "walk" && x.text);
  const under = await page.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.id);
  check("a first landing says how to walk, and blocks nothing", /tap a street/i.test(advised.text) && under === "view", JSON.stringify({ advised, under }));
  const okHit = await hitTest("step-ok");
  check("and its button is not buried", okHit.ok, okHit.why);
  await evalT(() => document.getElementById("step-ok").click(), undefined, "close the advice");
  advised = await untilAdvice((x) => x.step === "board" && x.text);
  check("one press closes it for good, and the next one says where the jobs are", /CITY INFO/.test(advised.text) && /walk/.test(advised.kept), JSON.stringify(advised));
  const flip = () => evalT(() => document.getElementById("steps-on").click(), undefined, "switch the advice");
  await flip();
  const off = await advice();
  await flip();
  const anew = await untilAdvice((x) => x.step === "walk" && x.text);
  check("the switch in SETTINGS turns it off, and on again from the beginning", !off.text && off.kept === "off" && /tap a street/i.test(anew.text), JSON.stringify({ off, anew }));
  await flip();                                 // what follows has its own business with the page

  // --- enter and LEAVE the HQ building (playtest 5) ----------------------
  // The drop lands on the HQ safehouse door, so GO INSIDE is live at spawn —
  // and the overlay's Leave button must actually EXIT the building. Before
  // this check, the close button only hid the panel while the agent stayed
  // inside engine-side, and a market (no dialogue rows) was a building you
  // could never leave. No unit test can see that; only this flow can.
  const enterVisible = await page.evaluate(() => !document.getElementById("enter-btn").hidden);
  check("GO INSIDE is offered on the HQ door at spawn", enterVisible);

  // S17: the four indoor controls exist and stay HIDDEN on the street with
  // no workable contract — a BEGIN button that shows at spawn would be a
  // dead control, and a missing one would be the whole indoor game
  // unreachable. (The full enter/exit flow runs in dbg_area_look.mjs; this
  // is the DOM contract.)
  const areaButtons = await page.evaluate(() =>
    ["begin-btn", "exit-area-btn", "takedown-btn", "hack-btn"].map((id) => {
      const el = document.getElementById(id);
      return { id, exists: !!el, hidden: el ? el.hidden : null };
    }));
  check("the four mission-area buttons exist and are hidden at spawn",
    areaButtons.every((b) => b.exists && b.hidden), JSON.stringify(areaButtons));
  if (enterVisible) {
    await evalT(() => document.getElementById("enter-btn").click(), undefined, "click enter");
    let inside = false;
    for (let i = 0; i < 80 && !inside; i++) {
      await sleep(100);
      inside = await page.evaluate(() => !document.getElementById("building").hidden);
    }
    check("entering opens the building overlay", inside);
    if (inside) {
      // BUY something through the real socket (playtest 6): the unit tests
      // passed `bank` on the command by hand, so the server's injection —
      // keyed on a field the client never sends — was broken while every
      // test was green. Only this path exercises the truth. Row 2 is heat
      // intel (30), which always succeeds; row 1 (reveal rival) can
      // legitimately fail with nobody deployed.
      const bankBefore = await page.evaluate(() =>
        Number(document.getElementById("bank").textContent.replace(/\D+/g, "")));
      await evalT(() => document.querySelector(
        "#building-options li:nth-child(2) button").click(), undefined, "click buy");
      let bankAfter = bankBefore;
      for (let i = 0; i < 80 && bankAfter === bankBefore; i++) {
        await sleep(100);
        bankAfter = await page.evaluate(() =>
          Number(document.getElementById("bank").textContent.replace(/\D+/g, "")));
      }
      check("buying heat intel actually debits the visible bank", bankAfter < bankBefore,
        `bank stayed at ${bankBefore} — the purchase was refused or free`);
      await evalT(() => document.querySelector("#building .close").click(), undefined, "click leave");
      let out = false;
      for (let i = 0; i < 80 && !out; i++) {
        await sleep(100);
        out = await page.evaluate(() => document.getElementById("building").hidden);
      }
      check("the overlay's Leave actually exits the building", out,
        "the panel stayed up — the agent is still inside engine-side");
    }
  }

  // --- the evac beacon goes up, and can be called off ----------------------
  // He stands at his HQ. Until PL-0b nothing on the page could take EVAC back.
  const evac = () => evalT(() => ({
    panel: !document.getElementById("evac").hidden, cancel: !document.getElementById("evac-cancel").hidden,
    offered: !document.getElementById("evac-btn").hidden, active: window.__smView.hq?.evacActive ?? null,
    toasts: [...document.querySelectorAll(".toast")].map((el) => el.textContent),
  }), undefined, "read the evac panel");
  const evacUntil = async (ok) => {
    let last = await evac();
    for (let i = 0; i < 80 && !ok(last); i++) { await sleep(150); last = await evac(); }
    return last;
  };
  const ready = await evacUntil((x) => x.offered);
  check("EVAC is offered at the HQ", ready.offered && !ready.panel, JSON.stringify(ready));
  await evalT(() => document.getElementById("evac-btn").click(), undefined, "press EVAC");
  const up = await evacUntil((x) => x.panel);
  check("the beacon's panel has a way to call it off, and EVAC is not offered twice",
    up.active === 1 && up.panel && up.cancel && !up.offered, JSON.stringify(up));
  const cancelHit = await hitTest("evac-cancel");
  check("and it is not buried", cancelHit.ok, cancelHit.why);
  await evalT(() => document.getElementById("evac-cancel").click(), undefined, "call it off");
  const down = await evacUntil((x) => !x.panel && x.toasts.some((s) => /called off/i.test(s)));
  check("calling it off stops the beacon, and the page says so",
    down.active === 0 && !down.panel && down.offered && down.toasts.some((s) => /called off/i.test(s)), JSON.stringify(down));

  // --- stance ------------------------------------------------------------
  // The stance buttons must change the stance the SERVER agrees we have, not
  // merely the button's own styling.
  const stanceBefore = await page.evaluate(() => window.__smDebug.agent?.stance);
  const stanceBtns = await page.evaluate(() =>
    [...document.querySelectorAll("#stance button")].map((b) => b.dataset.stance ?? b.textContent.trim()));
  check("stance selector has buttons", stanceBtns.length >= 2, JSON.stringify(stanceBtns));
  const changed = await (async () => {
    for (const idx of [0, 1, 2]) {
      const clicked = await page.evaluate((i) => {
        const b = document.querySelectorAll("#stance button")[i];
        if (!b) return false;
        b.click();
        return true;
      }, idx);
      if (!clicked) continue;
      for (let i = 0; i < 80; i++) {
        await sleep(150);
        const now = await page.evaluate(() => window.__smDebug.agent?.stance);
        if (now !== stanceBefore) return true;
      }
    }
    return false;
  })();
  check("a stance button changes the agent's stance server-side", changed,
    `stance stayed ${stanceBefore}`);

  // --- the keyboard (CF-8) ------------------------------------------------
  // A key presses the button it is printed on, and nothing where there is no button.
  const stance = () => page.evaluate(() => window.__smView.agents.find((a) => a.state === 1)?.stance);
  const cells = () => page.evaluate(() => window.__smCamera().cells);
  const settle = async (read, ok) => { let x = await read(); for (let i = 0; i < 80 && !ok(x); i++) { await sleep(150); x = await read(); } return x; };
  await inWindows(page, "in English", check);
  await page.keyboard.press("3");
  const hurried = await settle(stance, (x) => x === 2);
  await page.keyboard.press("1");
  check("1 and 3 sneak and hurry, server-side", hurried === 2 && await settle(stance, (x) => x === 0) === 0);
  await page.keyboard.press("2");
  const wide = await cells();
  await page.keyboard.press("-");
  const wider = await cells();
  await page.keyboard.press("+");
  check("+ and - go from one zoom step to the next and back", wide === 3.5 && wider === 5 && await cells() === 3.5, JSON.stringify([wide, wider]));
  const evacUp = () => page.evaluate(() => window.__smView.hq?.evacActive ?? 0);
  await page.keyboard.press("c");
  await page.keyboard.press("v");
  const upNow = await settle(evacUp, (x) => x === 1);
  await page.keyboard.press("c");
  check("V raises the beacon and C calls it off", upNow === 1 && await settle(evacUp, (x) => x === 0) === 0);
  const focus = () => page.evaluate(() => ({ open: !document.getElementById("cityinfo").hidden, at: document.activeElement?.id || document.activeElement?.textContent,
    ring: document.activeElement?.matches(":focus-visible") && getComputedStyle(document.activeElement).outlineStyle }));
  await page.focus("#city-btn");
  await page.keyboard.press("i");
  const opened = await focus();
  await page.keyboard.press("ArrowRight");
  const moved = await focus();
  await page.keyboard.press("Escape");
  const closed = await focus();
  check("I opens City Info with the focus on its tab, the arrows change tabs, Esc closes and gives the focus back",
    opened.open && opened.at === "BOARD" && opened.ring === "solid" && moved.at === "LOG" && !closed.open && closed.at === "city-btn", JSON.stringify({ opened, moved, closed }));
  await page.keyboard.press("?");
  const list = await evalT(() => { const r = document.getElementById("key-list").getBoundingClientRect(); return { rows: document.querySelectorAll("#key-list li").length, high: r.height }; }, undefined, "read the list of keys");
  check("? shows the list of keys", list.rows > 15 && list.high > 100, JSON.stringify(list));
  await evalT(() => { document.querySelector("#city-tabs button").click(); document.querySelector("#cityinfo .close").click(); }, undefined, "close City Info");
  // Tab goes through what he does, then the camera, then City Info: the order they are read in.
  await page.focus("#stance button");
  const order = [];
  for (let i = 0; i < 8; i++) { order.push(await page.evaluate(() => document.activeElement.closest("#stance, #hand, #camera")?.id || document.activeElement.id)); await page.keyboard.press("Tab"); }
  check("the Tab key goes left stack, camera, in that order", order.join() === "stance,stance,stance,hand,hand,camera,camera,camera", order.join());

  // fatal() must put errors ON THE PAGE. An error bar that only exists in the
  // console is the "silent client" this project has already paid for.
  check("client exposes its state for inspection", await page.evaluate(() => typeof window.__smDebug === "object"));
}

async function inNorwegian(tools) {
  const { check, url, newContext } = await playerOn(tools);
  const other = await (await newContext({ viewport: { width: 1280, height: 720 }, locale: "nb-NO" })).newPage();
  await other.goto(url, { waitUntil: "networkidle" });
  await other.click("#drop-in");
  await other.click("#zone-districts li");
  await other.waitForSelector("#step", { state: "visible" });
  await other.evaluate(() => document.getElementById("steps-on").click());
  await other.waitForFunction(() => window.__smDebug.dropship === null, null, { timeout: 40000 });
  await inWindows(other, "in Norwegian", check);
}

async function aWeapon(tools) {
  const { check, server, url, evalT, hitTest, until, hand, pressHand, toasts, radarWidth, labels, land } = await playerOn(tools);
  await land();
  // It worked, he saw it coming, or one of the refusals a fair press can get.
  const SUPPRESSED = /^(SILENCED|SAW YOU COMING|Hands busy: wait a moment|Nobody is there|Too far away|Protected: cannot be attacked now)$/;
  const WARN = /protected for \d+ s/i;
  let h = await until(() => hand(DISRUPTOR), (x) => x.shown);
  check("the hand shows a button per item, by name and state", h.shown && /^disruptor\s*\d\/\d$/i.test(h.text ?? "") && /^disruptor, holstered/i.test(h.spoken ?? ""), JSON.stringify(h));
  check("landing protection is on screen and counts in seconds", /\d+ s/i.test(h.shield) && h.protectedTicks > 0, JSON.stringify(h));

  const radarFull = await radarWidth();
  await pressHand(DISRUPTOR);
  const warned = await until(toasts, (x) => x.some((s) => WARN.test(s)));
  h = await hand(DISRUPTOR);
  const asking = await evalT(() => document.querySelector('#hand [data-item="1"]').classList.contains("asking"), undefined, "read the button");
  check("and the button itself asks", asking);
  check("under protection the first press only warns", warned.some((s) => WARN.test(s)) && h.drawn === 0, JSON.stringify({ warned, h }));
  await pressHand(DISRUPTOR);
  h = await until(() => hand(DISRUPTOR), (x) => x.drawn === DISRUPTOR + 1);
  check("the second press draws, and the server agrees", h.drawn === DISRUPTOR + 1 && h.pressed === "true", JSON.stringify(h));
  const radarDrawn = await radarWidth();
  check("the radar makes room while a weapon is drawn", radarDrawn > 0 && radarDrawn < radarFull * 0.7, `${radarFull} -> ${radarDrawn}`);
  const ended = await until(toasts, (x) => x.some((s) => /protection ended/i.test(s)));
  h = await until(() => hand(DISRUPTOR), (x) => !x.shield);
  check("drawing ended the protection, and the page says so", ended.some((s) => /protection ended/i.test(s)) && !h.shield, JSON.stringify({ ended, h }));

  await evalT(() => document.querySelectorAll("#stance button")[2].click(), undefined, "press HURRY");
  const saysNo = await until(() => evalT(() => document.querySelectorAll("#stance button")[2].classList.contains("refused"), undefined, "read the refused button"), Boolean);
  check("the button that was refused shows it", saysNo);
  const refused = await until(toasts, (x) => x.some((s) => /holster your weapon/i.test(s)));
  check("a refusal is a sentence, not the engine's word for it",
    refused.some((s) => /holster your weapon/i.test(s)) && !refused.some((s) => /[a-z]_[a-z]/.test(s)), JSON.stringify(refused));

  await pressHand(DISRUPTOR);
  h = await until(() => hand(DISRUPTOR), (x) => x.drawn === 0);
  const marksLeft = await until(() => evalT(() => window.__smAims().length, undefined, "marks"), (n) => n === 0);
  const radarAgain = await radarWidth();
  check("holstering puts it away, takes the marks off the picture and brings the radar back",
    h.drawn === 0 && h.pressed === "false" && marksLeft === 0 && radarAgain === radarFull, JSON.stringify({ h, marksLeft, radarAgain }));

  // --- the disruptor runs out (D95) ---------------------------------------
  const charge = () => evalT(() => ({ text: document.querySelector('#hand [data-item="1"]').innerText.replace(/\s+/g, " "), spoken: document.querySelector('#hand [data-item="1"]').getAttribute("aria-label"), over: [...document.querySelectorAll("#over-view .aim")].filter((e) => !e.hidden).map((e) => e.textContent) }), undefined, "read the charges");
  const tapPatrol = () => evalT(() => {
    const t = window.__smAims()[0], r = document.getElementById("view").getBoundingClientRect(), at = { clientX: r.left + t?.sx, clientY: r.top + t?.sy };
    if (t) document.getElementById("view").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1, pointerType: "mouse", ...at }));
  }, undefined, "tap the patrol");
  const full = await charge();
  check("a disruptor says what it holds", / (\d+)\/\1$/.test(full.text) && /holstered (\d+)\/\1$/i.test(full.spoken), JSON.stringify(full));
  await askFor(server.proc, "lastCharge", await evalT(() => window.__smDebug.firmId, undefined, "his Firm"));
  await pressHand(DISRUPTOR);
  const last = await until(charge, (x) => / 1\/\d/.test(x.text) && x.over.includes("STUN"));
  check("and after a shot what is left, and when the next one is back", / 1\/\d, \d+ s$/i.test(last.text) && last.over.includes("STUN"), JSON.stringify(last));
  await tapPatrol();
  const out = await until(charge, (x) => /empty/i.test(x.spoken) && x.over.includes("EMPTY"));
  check("with the last one gone the button and the mark say that it is empty, and for how long", / 0\/\d, \d+ s$/.test(out.text) && /empty, \d+ s$/i.test(out.spoken) && out.over.includes("EMPTY"), JSON.stringify(out));
  await sleep(2500 * (Number(process.env.TICK_MS ?? 150) / 100));      // its own two seconds, which would be refused as busy hands
  await tapPatrol();
  const none = await until(toasts, (x) => x.some((s) => /disruptor is empty/i.test(s)));
  check("and a shot all the same is refused in a sentence", none.some((s) => /disruptor is empty/i.test(s)), JSON.stringify(none));
  await askFor(server.proc, "doorClear");
  await pressHand(DISRUPTOR);
  await until(() => hand(DISRUPTOR), (x) => x.drawn === 0);

  // --- forty people about him (CF-14) -------------------------------------
  const CALLS = 120;                     // specs/10, 7.3
  const street = () => evalT(() => ({ people: window.__smView.civilians.length, calls: window.__smCamera().calls, frames: window.__smFrames }), undefined, "count what is drawn");
  const quiet = await street();
  await askFor(server.proc, "crowd", await evalT(() => window.__smDebug.firmId, undefined, "his Firm"));
  const arrived = await until(street, (x) => x.people >= 30), crowded = await until(street, (x) => x.frames > arrived.frames + 2);
  check("forty people in the street cost at most fourteen draw calls more, and the picture stays under its limit",
    crowded.people >= 30 && crowded.calls > 0 && crowded.calls <= quiet.calls + 14 && crowded.calls <= CALLS, JSON.stringify({ quiet, crowded }));

  // Off he goes, for the shot at the end of this gate: a rival who comes to his
  // HQ is attacking it, and that ends the rival's own protection.
  const HQ_AWAY = 7;
  await evalT((away) => {
    const { hq, size, agents } = window.__smView, a = agents.find((x) => x.state === 1);
    const from = (i) => Math.abs((i % size) - hq.cellX) + Math.abs(Math.floor(i / size) - hq.cellY);
    const streets = window.__smTiles.map((t, i) => (t === 1 && from(i) >= away ? i : -1)).filter((i) => i >= 0);
    const to = streets.reduce((best, i) => (from(i) < from(best) ? i : best));
    window.__smSend({ type: 21, agentId: a.id, stance: 2 });
    window.__smSend({ type: 20, agentId: a.id, cellX: to % size, cellY: Math.floor(to / size) });
  }, HQ_AWAY, "walk away from the HQ");
  // --- a shot at a legal target (WH-1, Q63) -------------------------------
  // A second Firm joins over a socket of its own and walks up to him. Just
  // landed, it may not be attacked, and the mark must say so; then it draws,
  // which ends that, and he may fire. Last, because a shot burns whoever fires.
  await evalT(() => { document.getElementById("cityinfo").hidden = true; });
  await until(() => evalT(() => {
    const { hq, agents } = window.__smView, a = agents.find((x) => x.state === 1);
    return Math.abs(Math.floor(a.x / 256) - hq.cellX) + Math.abs(Math.floor(a.y / 256) - hq.cellY);
  }, undefined, "how far he has got"), (d) => d >= HQ_AWAY, 400);
  await pressHand(SIDEARM);
  await until(() => hand(SIDEARM), (x) => x.drawn === SIDEARM + 1 && x.waits === 0);
  const rival = await joinAsRival(Number(new URL(url).port), () => evalT(() => {
    const a = window.__smView.agents.find((x) => x.state === 1);
    return a ? { x: Math.floor(a.x / 256), y: Math.floor(a.y / 256) } : null;
  }, undefined, "where he stands"));
  try {
    const near = await until(labels, (x) => x.aims.some((a) => a.blocked === "target_protected"), 800);
    check("somebody who has just landed is marked as protected, in words",
      near.aims.some((a) => a.blocked === "target_protected") && near.over.includes("PROTECTED"), JSON.stringify(near));
    rival.draw(SIDEARM);
    const clear = await until(labels, (x) => x.aims.some((a) => !a.blocked), 100);
    check("once it draws, the line is clear and says FIRE", clear.aims.some((a) => !a.blocked) && clear.over.includes("FIRE"), JSON.stringify(clear));
    const before = rival.condition();
    // Tapped where it is drawn, on whatever element is really there.
    const under = await evalT(() => {
      const t = window.__smAims().find((a) => !a.blocked), r = document.getElementById("view").getBoundingClientRect();
      if (!t) return "no target";
      const at = { clientX: r.left + t.sx, clientY: r.top + t.sy }, el = document.elementFromPoint(at.clientX, at.clientY);
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1, pointerType: "mouse", ...at }));
      return el.id || el.tagName;
    }, undefined, "tap the target");
    check("the marked target is what a finger touches", under === "view", under);
    const seen = await until(async () => ({ ...await labels(), condition: rival.condition(), waits: (await hand(SIDEARM)).waits }),
      (x) => x.over.some((w) => w === "HIT") && x.condition < before, 40);
    check("the shot landed: the page says HIT, and the other seat lost condition",
      seen.over.includes("HIT") && seen.condition < before, `${before} -> ${seen.condition}, ${JSON.stringify(seen.over)}`);
    await pressHand(SIDEARM);
    h = await until(() => hand(SIDEARM), (x) => x.drawn === 0);
    check("and he holsters again", h.drawn === 0, JSON.stringify(h));

    // --- the suppressor (Q92) ----------------------------------------------
    // The other one stands there with his weapon out, so no standoff opens. Two
    // cells away there is no button; beside him there is, and pressing it has an
    // answer on the page, whichever it is.
    const suppressor = () => evalT(() => {
      const a = window.__smView.agents.find((x) => x.state === 1), r = window.__smView.rivals[0];
      const away = a && r ? Math.abs((a.x >> 8) - (r.x >> 8)) + Math.abs((a.y >> 8) - (r.y >> 8)) : null;
      return { away, shown: !document.getElementById("suppress-btn").hidden };
    }, undefined, "read the suppressor's button");
    // On a busy machine the other one stops a cell late, beside him: then he goes home
    // until there are two cells between them.
    if ((await suppressor()).away <= 1) {
      await evalT(() => {
        const { agents, hq } = window.__smView, a = agents.find((x) => x.state === 1);
        window.__smSend({ type: 20, agentId: a.id, cellX: hq.cellX, cellY: hq.cellY });
      }, undefined, "step back from him");
    }
    const apart = await until(suppressor, (x) => x.away > 1 && !x.shown, 200);
    check("no suppressor button while he is out of its reach", apart.away > 1 && !apart.shown, JSON.stringify(apart));
    await evalT(() => {
      const { agents, rivals } = window.__smView, a = agents.find((x) => x.state === 1);
      window.__smSend({ type: 20, agentId: a.id, cellX: rivals[0].x >> 8, cellY: rivals[0].y >> 8 });
    }, undefined, "walk up to him");
    const beside = await until(suppressor, (x) => x.shown, 200);
    check("beside him the suppressor's button appears", beside.shown && beside.away <= 1, JSON.stringify(beside));
    const reach = await hitTest("suppress-btn");
    check("and it is not buried", reach.ok, reach.why);
    await evalT(() => document.getElementById("suppress-btn").click(), undefined, "press the suppressor");
    const answer = await until(async () => [...(await labels()).over, ...await toasts()],
      (x) => x.some((s) => SUPPRESSED.test(s)), 40);
    check("the suppressor works, or says why not", answer.some((s) => SUPPRESSED.test(s)), JSON.stringify(answer));
  } finally { rival.leave(); }
}

async function jobsAndTabs(tools) {
  const { check, fail, url, context, page, evalT, hitTest, until, shown, ticksOn, land } = await playerOn(tools);
  await land();
  // --- mission board -----------------------------------------------------
  // The board folded into City Info as its DEFAULT tab (owner-ruled
  // 2026-08-29), so reaching it is one press of CITY INFO rather than of a
  // board button. The checks below are unchanged in substance: the pane must
  // open, offer contracts, survive fifteen ticks under the cursor, and accept
  // one. That third check is the playtest-5 defect, and folding a live button
  // list into a tabbed panel is exactly the kind of change that could bring
  // it back — the pane is shown and hidden rather than rebuilt for that
  // reason, and this is what proves it.
  const boardHit = await hitTest("city-btn");
  check("city info button is clickable", boardHit.ok, boardHit.why);
  let boardOpen = false, boardRows = 0;
  try {
    await evalT(() => document.getElementById("city-btn").click(), undefined, "click #city-btn");
    await page.waitForSelector("#board-list button").catch(() => {});
    boardOpen = await evalT(() => !document.getElementById("cityinfo").hidden
      && !document.getElementById("city-pane-board").hidden,
    undefined, "read the board pane");
    boardRows = await evalT(() => document.querySelectorAll("#board-list button").length,
      undefined, "count board rows");
  } catch (e) {
    fail(`board interaction: ${e.message}`);
  }
  check("city info opens on the board tab", boardOpen);
  check("board offers contracts (D18: five)", boardRows > 0, `${boardRows} rows`);

  // THE PLAYTEST-5 REGRESSION. A contract row must survive long enough to be
  // clicked: hit-test it, wait several 10Hz ticks, then confirm the SAME
  // element is still in the document. A list rebuilt every tick fails here.
  if (boardRows > 0) {
    const firstTick = await evalT(() => window.__smDebug.tick, undefined, "tick before survival");
    const rowHandle = await evalT(() => {
      const first = document.querySelector("#board-list button");
      if (!first) return false;
      window.__smRowUnderTest = first;   // hold a reference across ticks
      return true;
    }, undefined, "capture row");
    let ticksSeen = 0;
    while (ticksSeen < 15) {
      await sleep(150);
      ticksSeen = (await evalT(() => window.__smDebug.tick, undefined, "tick poll")) - firstTick;
    }
    const survives = await evalT(() => ({
      ok: !!window.__smRowUnderTest && document.contains(window.__smRowUnderTest),
      why: "the row was replaced mid-interaction — the list is rebuilding per tick",
    }), undefined, "row survival");
    if (!rowHandle) survives.ok = false;
    check("a contract row outlives 15 world ticks (playtest-5 defect)", survives.ok, survives.why);

    const activeBefore = await evalT(() => window.__smDebug.activeCount, undefined, "read activeCount");
    await evalT(() => document.querySelector("#board-list button")?.click(), undefined, "click contract row");
    let accepted = false;
    for (let i = 0; i < 100 && !accepted; i++) {
      await sleep(150);
      accepted = await page.evaluate((b) => window.__smDebug.activeCount > b, activeBefore);
    }
    check("clicking a contract actually accepts it", accepted,
      `active count stayed at ${activeBefore}`);
  }

  // --- a contract given up -------------------------------------------------
  // Two presses. Every running job has the button (Q115). Take two, so that one is left
  // for the checks below.
  const jobs = () => evalT(() => ({
    count: window.__smView.active.length, drops: document.querySelectorAll("#active-list button.abandon").length,
    label: document.querySelector("#active-list button.abandon")?.textContent ?? "",
    toasts: [...document.querySelectorAll(".toast")].map((el) => el.textContent),
  }), undefined, "read the running contracts");
  const jobsUntil = async (ok, tries = 40) => {
    let last = await jobs();
    for (let i = 0; i < tries && !ok(last); i++) { await sleep(200); last = await jobs(); }
    return last;
  };
  const takeAnother = async () => {
    const { count } = await jobs();
    await evalT(() => [...document.querySelectorAll("#board-list li")].find((li) => li.querySelector("button") && !li.querySelector(".tag"))
      ?.querySelector("button").click(), undefined, "take another contract");
    return jobsUntil((x) => x.count > count);
  };
  let held = await jobsUntil((x) => x.count > 0);
  if (held.count < 2) held = await takeAnother();
  check("every running contract has a button to give it up", held.drops > 0 && held.drops === held.count, JSON.stringify(held));
  const press = () => evalT(() => document.querySelector("#active-list button.abandon")?.click(), undefined, "press GIVE UP");
  await press();
  await jobsUntil((x) => /sure/i.test(x.label), 10);
  const asked = await jobs();
  check("the first press only asks", asked.count === held.count && /sure/i.test(asked.label), JSON.stringify(asked));
  await press();
  const gone = await jobsUntil((x) => x.count < held.count);
  check("the second gives it up, and the page says so",
    gone.count === held.count - 1 && gone.toasts.some((s) => /given up/i.test(s)), JSON.stringify(gone));
  if (!gone.count) await takeAnother();

  // --- objective ---------------------------------------------------------
  const objective = await evalT(() => {
    const el = document.getElementById("objective");
    return { hidden: el.hidden, text: el.textContent.trim() };
  });
  check("accepting a contract reveals the objective", !objective.hidden && objective.text.length > 0,
    JSON.stringify(objective));

  await evalT(() => { document.querySelector("#cityinfo .close").click(); }, undefined, "close City Info");
  // In a window as small as this one the line has room for the place only: the time to walk is on the arrow, if the place is out of sight.
  const told = await until(() => evalT(() => { const arrow = document.getElementById("objective-arrow"); return { line: document.getElementById("objective").textContent.trim(), arrow: arrow.hidden ? null : document.getElementById("objective-distance").textContent.trim() }; }), (x) => x.arrow);
  check("the line at the top says which place the job is at", /^([a-zA-Z][\w ]+ in (the )?)?[A-Z]\w+(, .+)?$/.test(told.line), JSON.stringify(told));
  check("how far it is, is said as a time to walk", /\d+½? (s|min)/.test(told.arrow ?? told.line), JSON.stringify(told));
  const round = await roundTheArrow(page);
  check("the arrow to it lies on nothing, whichever way it points", round.shown >= 36 && !round.out.length, JSON.stringify(round));

  // --- may anybody be attacked in this street? ---------------------------
  const street = await evalT(async () => {
    if (document.getElementById("cityinfo").hidden) document.getElementById("city-btn").click();
    [...document.querySelectorAll("#city-tabs button")].find((b) => b.textContent.trim() === "CITY").click();
    await new Promise((r) => setTimeout(r, 250));
    return [...document.querySelectorAll("#city-pane-rows li")].map((li) => li.textContent).find((s) => /street attacks/i.test(s)) ?? null;
  }, undefined, "read the CITY tab");
  check("City Info says whether street attacks are allowed", /allowed/i.test(street ?? ""), String(street));
  const named = await evalT(() => {
    const row = document.querySelector("#city-pane-rows li"), glyph = row.querySelector(".city-glyph path");
    return { row: row.textContent.trim(), glyph: glyph?.getAttribute("d") ?? null, splash: document.getElementById("splash-terminal").textContent.match(/^CITY\.+ (\S+)/m)?.[1] ?? null, there: document.querySelector("#splash-terminal .city-glyph path")?.getAttribute("d") ?? null };
  }, undefined, "read the city's name");
  check("the city has one name and one glyph, on the splash and in City Info", /^[A-Z][a-z]{5,}$/.test(named.splash ?? "") && named.row.endsWith(named.splash) && !!named.glyph && named.glyph === named.there, JSON.stringify(named));

  // --- the same Firm in a second tab (Q100) -------------------------------
  // The new tab plays, the old one says so and stays away until it is asked.
  // The new tab's connection runs through the gate, so that it can be cut.
  const wires = [];
  const second = await context.newPage();
  await second.routeWebSocket(/\/ws$/, (ws) => { ws.connectToServer(); wires.push(ws); });
  const firm = (await shown(page)).firm;
  await second.goto(url);
  const playing = await until(() => shown(second), (x) => x.screen === "world", 200);
  check("a second tab plays the same Firm, where it is", playing.screen === "world" && playing.firm === firm, JSON.stringify(playing));
  const parked = await until(() => shown(page), (x) => x.screen === "elsewhere", 100);
  check("the first tab says it is played in another tab, and shows nothing else",
    parked.screen === "elsewhere" && /another tab/i.test(parked.text) && /play here instead/i.test(parked.text), JSON.stringify(parked));

  wires[0].close();
  const backAgain = await until(async () => ({ ...await shown(second), wires: wires.length }), (x) => x.wires === 2, 100);
  check("a tab whose connection drops comes back by itself", backAgain.wires === 2 && await ticksOn(second), JSON.stringify(backAgain));
  await sleep(3000);
  check("the first tab has not gone back for the seat by itself",
    (await shown(page)).screen === "elsewhere" && (await shown(second)).screen === "world" && await ticksOn(second));

  const takeHit = await hitTest("take-over");
  check("the take-over button is clickable", takeHit.ok, takeHit.why);
  await page.click("#take-over");
  const again = await until(() => shown(page), (x) => x.screen === "world", 100);
  check("pressing it brings the city back", again.screen === "world" && again.firm === firm && await ticksOn(page), JSON.stringify(again));
  const away = await until(() => shown(second), (x) => x.screen === "elsewhere", 100);
  check("and now the second tab is the one that waits, with a button that works", away.screen === "elsewhere" && !away.waits, JSON.stringify(away));
  await second.close();

  // The mission banner (playtest 7): with a contract just accepted, the
  // top-centre banner must say WHAT the mission is. A player should never
  // have to open the board to remember what they are doing.
  const banner = await page.evaluate(() => ({
    hidden: document.getElementById("mission-banner").hidden,
    kind: document.getElementById("mission-kind").textContent,
    stage: document.getElementById("mission-stage").textContent,
  }));
  check("the mission banner names the accepted mission", !banner.hidden && banner.kind.length > 0,
    JSON.stringify(banner));
  // --- City Info renders TEXT, not placeholders -------------------------
  // `t()` fills a missing arg with an EMPTY STRING, so a dropped
  // interpolation leaves a HOLE rather than a visible "{0}" — the season
  // splash shipped exactly that as "DAY  OF ....... 0 / 28" with every unit
  // test on the data passing, because the data was right.
  //
  // Checked on the FIRM tab's rank row specifically, rather than by scanning
  // every row for double spaces. That scan was tried and was useless twice
  // over: it false-positived on a legitimately double-spaced board label, and
  // it read the wrong pane. A guard aimed at the one row that actually
  // interpolates is worth more than a broad one that cries wolf.
  const rankRow = await evalT(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    // ENSURE open, never toggle: the board check above leaves City Info
    // open, so a blind click closed it — and `renderCityInfo` early-returns
    // on a hidden panel, leaving the previous pane's contents in place. The
    // symptom was "visible but empty", which reads like a render bug.
    const panel = document.getElementById("cityinfo");
    if (panel.hidden) document.getElementById("city-btn").click();
    await wait(120);
    const tabs = [...document.querySelectorAll("#city-tabs button")];
    const firmTab = tabs.find((b) => /FIRM|FIRMA/i.test(b.textContent.trim()));
    if (!firmTab) return { error: "no FIRM tab" };
    firmTab.click();
    await wait(200);
    const host = document.getElementById("city-pane-rows");
    const rows = [...host.querySelectorAll("li")].map((li) => li.textContent);
    document.getElementById("city-btn").click();     // leave it as we found it
    return { hidden: host.hidden, rows };
  }, undefined, "read the FIRM tab", 30000);

  check("the FIRM tab renders rows", !rankRow.error && !rankRow.hidden
    && (rankRow.rows ?? []).length >= 5, JSON.stringify(rankRow).slice(0, 160));
  if (rankRow.rows?.length) {
    // "3 of 5 Firms deployed" — both numbers, or the interpolation was lost.
    const rank = rankRow.rows[rankRow.rows.length - 1];
    check("the standing row keeps its interpolated numbers",
      /\d+/.test(rank) && !/\{\d+\}/.test(rank) && !/\s{2,}/.test(rank.trim()), rank);
  }
}

async function handsAndFights(tools) {
  const { check, server, page, evalT, hitTest, until, hand, pressHand, lying, howFar, talk, land, endProtection } = await playerOn(tools);
  const { firm } = await land();
  await endProtection();
  // --- somebody lying in the street (PL-0b) --------------------------------
  // Set up in the running server (tools/stage.mjs); the buttons, the socket and the
  // rules are the real ones.

  await askFor(server.proc, "prisoner", firm);
  let street2 = await until(lying, (x) => x.capture, 60);
  check("beside a rival who is down there is a button to take him", street2.capture && !street2.rescue, JSON.stringify(street2));
  const captureHit = await hitTest("capture-btn");
  check("and it is not buried", captureHit.ok, captureHit.why);
  await evalT(() => document.getElementById("capture-btn").click(), undefined, "take him prisoner");
  let far = await howFar("taking him prisoner");
  check("it takes time, and the page says how far he is", far.length >= 4, JSON.stringify(far));
  // One step, and he has let go.
  await evalT(() => {
    const { agents, leadId } = window.__smView, a = agents.find((x) => x.id === leadId);
    window.__smSend({ type: 20, agentId: a.id, cellX: (a.x >> 8) + 2, cellY: a.y >> 8 });
  }, undefined, "take a step");
  street2 = await until(lying, (x) => x.toasts.some((s) => /took a step/i.test(s)), 40);
  check("a step breaks it off, and the page says why", street2.toasts.some((s) => /took a step/i.test(s)) && street2.rivals.includes(2), JSON.stringify(street2));
  await askFor(server.proc, "prisoner", firm);
  await until(lying, (x) => x.capture && !x.banner.match(/prisoner/i), 60);
  await evalT(() => document.getElementById("capture-btn").click(), undefined, "take him prisoner again");
  street2 = await until(lying, (x) => !x.capture && x.toasts.some((s) => /prisoner taken/i.test(s)), 60);
  check("he is taken, and the page says so", !street2.capture && !street2.rivals.includes(2)
    && street2.toasts.some((s) => /prisoner taken/i.test(s)), JSON.stringify(street2));

  await askFor(server.proc, "wounded", firm);
  street2 = await until(lying, (x) => x.rescue, 60);
  check("beside your own man who is down there is a button to help him up", street2.rescue && !street2.capture, JSON.stringify(street2));
  const rescueHit = await hitTest("rescue-btn");
  check("and it is not buried", rescueHit.ok, rescueHit.why);
  await evalT(() => document.getElementById("rescue-btn").click(), undefined, "help him up");
  far = await howFar("helping him up");
  check("a rescue shows its progress", far.length >= 4, JSON.stringify(far));
  street2 = await until(lying, (x) => !x.rescue && x.toasts.some((s) => /back on his feet/i.test(s)), 60);
  check("he is up again, and the page says so", street2.own.filter((s) => s === 1).length === 2 && !street2.own.includes(2)
    && street2.toasts.some((s) => /back on his feet/i.test(s)), JSON.stringify(street2));

  // --- what the engine says about him (PL-0b) ------------------------------
  await askFor(server.proc, "news", firm);
  const pill = (id) => evalT((i) => { const el = document.getElementById(i); return el.hidden ? "" : el.textContent; }, id, `read ${id}`);
  const lines = await until(async () => ({ raid: await pill("raid"), pact: await pill("pact"), alarm: await pill("alarm") }),
    (x) => x.raid && x.pact && x.alarm, 60);
  check("raid, pact and site alarm are on screen, with their clocks",
    /raid.*\d:\d\d/i.test(lines.raid) && /pact .*\d:\d\d/i.test(lines.pact) && /lockdown/i.test(lines.alarm), JSON.stringify(lines));

  await askFor(server.proc, "standoff", firm);
  let words = await until(talk, (x) => x.open, 60);
  check("a standoff names the other side and waits for an answer",
    words.open && /\w+ — reputation -?\d+/i.test(words.who) && !words.answer && words.off.every((x) => !x), JSON.stringify(words));
  // Protected or not, two presses at most.
  for (let i = 0; i < 2 && (await hand(SIDEARM)).drawn === 0; i++) { await pressHand(SIDEARM); await until(() => hand(SIDEARM), (x) => x.drawn, 6); }
  words = await until(talk, (x) => x.answer, 40);
  check("drawing answers ENGAGE, the panel says that it did, and no button can answer again",
    /ENGAGE.*weapon/i.test(words.answer) && words.off.every((x) => x), JSON.stringify(words));
  await pressHand(SIDEARM);

  // --- a fight, from ENGAGE to its end (Q85) --------------------------------
  await askFor(server.proc, "standoff", firm);
  await until(talk, (x) => x.open && !x.answer, 60);
  const engaged = async () => ({ ...await talk(), ...await hand(SIDEARM) });
  for (let i = 0; i < 2 && (await hand(SIDEARM)).drawn === 0; i++) {
    await evalT(() => document.querySelector('#standoff [data-choice="0"]').click(), undefined, "press ENGAGE");
    await until(() => hand(SIDEARM), (x) => x.drawn, 6);
  }
  words = await until(engaged, (x) => x.answer && x.drawn === SIDEARM + 1, 40);
  check("ENGAGE puts the weapon in his hand, and the panel says what to do with it", words.drawn === SIDEARM + 1 && /tap them to fire/i.test(words.answer), JSON.stringify(words));
  let shots = 0, over = false, fight = await lying();
  for (; shots < 8 && !fight.rivals.includes(2); shots++) {
    await until(async () => ({ ready: !((await hand(SIDEARM)).waits > 0), aims: await evalT(() => window.__smAims().length, undefined, "count the marks") }), (x) => x.ready && x.aims > 0, 60);
    await evalT(() => {
      const t = window.__smAims().find((a) => !a.blocked), r = document.getElementById("view").getBoundingClientRect();
      if (t) document.getElementById("view").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1, pointerType: "mouse", clientX: r.left + t.sx, clientY: r.top + t.sy }));
    }, undefined, "fire at him");
    over ||= (await until(async () => ({ open: (await talk()).open }), (x) => !x.open, 12)).open === false;
    fight = await until(lying, (x) => x.rivals.includes(2), 6);
  }
  check("the shots decide it: four of them, and the first one ends the talking", over && shots === 4 && fight.rivals.includes(2), JSON.stringify({ over, shots, fight }));
  await pressHand(SIDEARM);
  fight = await until(lying, (x) => x.capture, 40);
  check("and whoever is left standing can take the other", fight.capture, JSON.stringify(fight));

  // --- a place with guests in it (D104) --------------------------------------
  await askFor(server.proc, "alone", firm);
  await askFor(server.proc, "guestHouse", firm);
  await evalT(() => document.getElementById("city-btn").click(), undefined, "open the board");
  const board = await until(() => evalT(() => [...document.querySelectorAll("#board-list li:not(.locked) .job-place")].map((el) => el.textContent), undefined, "read the hours"), (x) => x.some((s) => /OPEN/.test(s)) && x.some((s) => /CLOSED/.test(s)));
  check("the board says of a place with hours whether it is open", board.some((s) => /OPEN/.test(s)) && board.some((s) => /CLOSED/.test(s)) && board.length >= 5, JSON.stringify(board));
  await evalT(() => { [...document.querySelectorAll("#board-list li")].find((li) => /right here.*OPEN/.test(li.querySelector(".job-place")?.textContent)).querySelector("button").click(); document.querySelector("#cityinfo .close").click(); }, undefined, "take the job in the open one");
  const house = () => evalT(() => { const v = window.__smView, a = v.areas?.[0]; return { begin: !document.getElementById("begin-btn").hidden, guests: a?.guests?.map((g) => [g.runs, g.stunned]) ?? null, slots: [...document.querySelectorAll("#hand [data-item]")].filter((b) => !b.hidden).map((b) => b.dataset.item).join(), aims: window.__smAims().filter((x) => !x.blocked).length,
    drawn: v.agents.find((x) => x.state === 1)?.drawn, toasts: [...document.querySelectorAll(".toast")].map((el) => el.textContent) }; }, undefined, "read the house");
  await until(house, (x) => x.begin);
  await evalT(() => document.getElementById("begin-btn").click(), undefined, "go in");
  let inn = await until(house, (x) => x.guests?.length >= 4);
  check("four guests or more are in it, and the disruptor is the one weapon at hand", inn.guests?.length >= 4 && inn.guests.length <= 8 && inn.slots === "1", JSON.stringify(inn));
  await askFor(server.proc, "guestNear", firm);
  await until(house, (x) => x.guests?.length === 1);
  const narrowed = [], was = page.viewportSize();
  for (const [width, height] of [[1024, 768], [900, 700], [700, 700]]) {
    await page.setViewportSize({ width, height });
    await until(() => evalT(() => innerWidth), (x) => x === width);
    await sleep(600);
    narrowed.push(await evalT(() => { const el = document.getElementById("objective"); return { across: innerWidth, said: el.textContent, whole: !!el.textContent && el.scrollWidth <= el.clientWidth + 1 }; }));
  }
  await page.setViewportSize(was);
  check("the line at the top is whole on a narrow window too", narrowed.every((l) => l.whole), JSON.stringify(narrowed));
  await pressHand(DISRUPTOR);
  const frightened = await until(house, (x) => x.toasts.some((s) => /guest saw a weapon/i.test(s)), 60);
  check("a guest who sees it runs, and the page says what he saw", frightened.drawn === DISRUPTOR + 1 && frightened.toasts.some((s) => /guest saw a weapon/i.test(s)), JSON.stringify(frightened));
  await askFor(server.proc, "guestNear", firm);
  inn = await until(house, (x) => x.aims === 1);
  for (let i = 0; i < 20 && !inn.guests?.[0]?.[1]; i++) {
    await evalT(() => {
      const t = window.__smAims().find((a) => !a.blocked), r = document.getElementById("view").getBoundingClientRect();
      if (t) document.getElementById("view").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1, pointerType: "mouse", clientX: r.left + t.sx, clientY: r.top + t.sy }));
    }, undefined, "stop him");
    inn = await until(house, (x) => x.guests?.[0]?.[1], 1);
  }
  check("and a tap on him with the disruptor stops him", !!inn.guests?.[0]?.[1], JSON.stringify(inn));
  await pressHand(DISRUPTOR);
  await askFor(server.proc, "guestsLeft", firm);
}

async function downAndBack(tools) {
  const { check, fail, server, url, newContext, page, evalT, hitTest, until, shown, land } = await playerOn(tools);
  const { code, firm } = await land();
  // --- a job has a place (CF-11) ---------------------------------------------
  await evalT(() => document.getElementById("city-btn").click(), undefined, "open the board");
  const where = await until(() => evalT(() => [...document.querySelectorAll("#board-list li:not(.locked)")].map((li) => li.querySelector(".job-place")?.textContent ?? ""), undefined, "read where they are"), (x) => x.length >= 5 && x.every(Boolean));
  check("every offer says its place, the walk and the direction", where.some((s) => / in /.test(s)) && where.length >= 5 && where.every((s) => /^([A-Z][\w ]+ in (the )?[A-Z]\w+|[A-Z]\w+), (\d+½? (s|min) walk (north|south|east|west)|right here)/.test(s)), JSON.stringify(where));
  const offered = await evalT(() => [...document.querySelectorAll("#board-list li:not(.locked)")].map((li) => li.querySelector("span").textContent), undefined, "read the offers");
  check("and no two of them read the same", new Set(offered).size === offered.length, JSON.stringify(offered));
  await evalT(() => document.querySelector("#cityinfo .close").click(), undefined, "close the board");

  // --- he lies in the street himself (Q163) ----------------------------------
  await askFor(server.proc, "alone", firm);
  await askFor(server.proc, "down", firm);
  const floor = () => evalT(() => ({ down: document.getElementById("down").checkVisibility(), left: document.getElementById("down-left").textContent, pill: document.getElementById("detection").textContent,
    button: document.getElementById("surrender-btn").textContent, stance: document.getElementById("stance").checkVisibility(), hand: document.getElementById("hand").checkVisibility(), evac: document.getElementById("evac-btn").checkVisibility(),
    state: window.__smView.agents[0]?.state, custody: document.getElementById("captured").checkVisibility(), toasts: [...document.querySelectorAll(".toast")].map((x) => x.textContent) }), undefined, "read how he lies");
  let fallen = await until(floor, (x) => x.down, 60);
  check("whoever lies there is DOWN, with a clock, and what he cannot do is gone", fallen.down && fallen.pill === "DOWN" && /in [12]:\d\d/.test(fallen.left) && !fallen.stance && !fallen.hand && !fallen.evac, JSON.stringify(fallen));
  const clockWas = fallen.left;
  fallen = await until(floor, (x) => x.left !== clockWas, 60);
  check("the clock runs down", fallen.left !== clockWas, fallen.left);
  const giveUp = await hitTest("surrender-btn");
  check("he can give himself up, and the button is not buried", giveUp.ok, giveUp.why);
  await evalT(() => document.getElementById("surrender-btn").click(), undefined, "give up once");
  fallen = await floor();
  check("the first press only asks", /sure/i.test(fallen.button) && fallen.state === 2, JSON.stringify(fallen));
  await evalT(() => document.getElementById("surrender-btn").click(), undefined, "give up");
  fallen = await until(floor, (x) => x.custody && x.toasts.some((s) => /gave himself up/i.test(s)), 60);
  check("the second does it: he is in custody, and the page says why", !fallen.down && fallen.custody && fallen.toasts.some((s) => /gave himself up/i.test(s)), JSON.stringify(fallen));

  // --- a patrol at his door (Q176) -------------------------------------------
  const door = () => evalT(() => { const b = document.querySelector("#captured-options button"), said = document.getElementById("captured-door"); return { said: said?.textContent ?? "", seen: said?.checkVisibility() ?? false, live: said?.getAttribute("role"),
    beside: !!said && b.closest("li").contains(said), button: b.getAttribute("aria-describedby") === "captured-door", off: b.disabled, same: b === (window.__bail ??= b), top: b.getBoundingClientRect().top }; }, undefined, "read what stands beside PAY BAIL");
  await standsStill(page);                               // the panel has come in
  let atDoor = await door();
  const stoodAt = atDoor.top;
  check("with nobody at his door nothing is said beside PAY BAIL", !atDoor.said && !atDoor.off, JSON.stringify(atDoor));
  await askFor(server.proc, "patrolAtDoor", firm);
  atDoor = await until(door, (x) => x.said, 40);
  check("a patrol at his door is said beside PAY BAIL, to a screen reader too, and he may pay all the same",
    /patrol is near your HQ/i.test(atDoor.said) && atDoor.seen && atDoor.beside && atDoor.live === "status" && atDoor.button && !atDoor.off && atDoor.same, JSON.stringify(atDoor));
  const movedTo = atDoor.top;
  await askFor(server.proc, "doorClear", firm);
  atDoor = await until(door, (x) => !x.said, 40);
  check("it goes away when the door is clear, and no button has moved under his finger", !atDoor.said && atDoor.same && atDoor.top === stoodAt && movedTo === stoodAt, JSON.stringify({ stoodAt, movedTo, ...atDoor }));
  await askFor(server.proc, "hotAtHome", firm);
  atDoor = await until(door, (x) => x.said, 40);
  check("a district that is too hot is said there as well, and he may pay all the same", /too hot/i.test(atDoor.said) && !/patrol is near/i.test(atDoor.said) && !atDoor.off && atDoor.same, JSON.stringify(atDoor));
  await askFor(server.proc, "patrolAtDoor", firm);
  atDoor = await until(door, (x) => /patrol is near/i.test(x.said), 40);
  check("both reasons are said together, and still no button has moved", /too hot/i.test(atDoor.said) && /patrol is near/i.test(atDoor.said) && atDoor.top === stoodAt, JSON.stringify({ stoodAt, ...atDoor }));
  await askFor(server.proc, "coolAtHome", firm);
  atDoor = await until(door, (x) => !/too hot/i.test(x.said), 40);
  check("the heat goes and the patrol is still said", /patrol is near/i.test(atDoor.said) && !/too hot/i.test(atDoor.said), JSON.stringify(atDoor));
  await evalT(() => document.querySelector("#captured-options button:not(:disabled)").click(), undefined, "pay bail");
  fallen = await until(floor, (x) => !x.custody && x.stance, 60);
  await askFor(server.proc, "doorClear", firm);
  check("bail brings him back to where he can walk", !fallen.custody && fallen.stance && fallen.state === 1, JSON.stringify(fallen));

  // --- the beacon indoors (Q166) ---------------------------------------------
  await evalT(() => document.getElementById("evac-btn").click(), undefined, "call the ship");
  const beacon = () => evalT(() => ({ up: document.getElementById("evac").checkVisibility(), note: document.getElementById("evac-note").textContent, eta: document.getElementById("evac-eta").textContent, door: document.getElementById("enter-btn").checkVisibility() }), undefined, "read the beacon");
  let ship = await until(beacon, (x) => x.up && x.door, 40);
  await evalT(() => document.getElementById("enter-btn").click(), undefined, "go inside");
  ship = await until(beacon, (x) => /outside/i.test(x.note), 40);
  const stood = ship.eta;
  await sleep(1500);
  check("indoors the clock of the ship stands, and the page says to step outside", /outside/i.test(ship.note) && (await beacon()).eta === stood, JSON.stringify(ship));
  await evalT(() => document.querySelector("#building .close").click(), undefined, "step outside");
  ship = await until(beacon, (x) => /hold/i.test(x.note), 40);
  check("and outside it goes on", /hold/i.test(ship.note), JSON.stringify(ship));
  await evalT(() => document.getElementById("evac-cancel").click(), undefined, "call it off");
  await until(beacon, (x) => !x.up, 40);

  // --- an upgrade that does something (Q64, Q109) ---------------------------
  await askFor(server.proc, "market", firm);
  await until(() => evalT(() => window.__smView.atDoor?.kind ?? -1, undefined, "read the door"), (x) => x === 1, 60);
  // How long he says a way takes him, with what he carries, standing in the same place.
  const wayOf = () => evalT(async () => {
    const { secondsFor } = await import("/js/places.js"), { art } = await import("/js/assets.js");
    return secondsFor(window.__smView, 40, art().tokens.walk);
  }, undefined, "read a walking time");
  const laden = await wayOf();
  await evalT(() => document.getElementById("enter-btn").click(), undefined, "go into the market");
  const shelf = () => evalT(() => ({ bank: window.__smView.bank, upgrades: window.__smView.firm.upgrades,
    rows: [...document.querySelectorAll("#building-options li")].map((li) => ({ text: li.textContent, owned: !!li.querySelector(".owned"), button: !!li.querySelector("button:not(:disabled)") })) }), undefined, "read the shelf");
  let goods = await until(shelf, (x) => x.rows.some((r) => /harness/i.test(r.text)), 60);
  const harness = goods.rows.findIndex((r) => /harness/i.test(r.text)), had = goods.bank;
  check("the shop says what an upgrade does", /no longer slows/i.test(goods.rows[harness]?.text ?? "") && goods.rows[harness].button, JSON.stringify(goods));
  await evalT((i) => document.querySelectorAll("#building-options li")[i].querySelector("button").click(), harness, "buy the harness");
  goods = await until(shelf, (x) => x.rows[harness]?.owned, 60);
  check("bought, it is paid for and shown as owned, with nothing left to press", goods.rows[harness].owned && !goods.rows[harness].button && goods.bank === had - 90 && goods.upgrades.includes("carry"), JSON.stringify(goods));
  const light = await wayOf();
  check("and with the same load every way is shorter by what the load used to cost", light < laden * 0.85 && light > laden * 0.7, `${laden} -> ${light}`);
  await evalT(() => document.querySelector("#building .close").click(), undefined, "leave the market");

  // --- a browser that has lost everything gets its Firm back (criterion 12) --
  const fresh = await newContext();
  const tab = await fresh.newPage();
  tab.setDefaultTimeout(15000);
  const bankOf = (p) => p.evaluate(() => window.__smView?.bank ?? null);
  const bank = await bankOf(page);
  await tab.goto(url);
  await tab.waitForFunction(() => window.__smDebug?.firmId !== undefined);
  const stranger = await tab.evaluate(() => window.__smDebug.firmId);
  check("a new browser is somebody else at first", stranger !== firm, `${stranger}`);
  await tab.click("#claim-open");
  const tryCode = async (text) => {
    await tab.fill("#claim-code", text);
    await tab.press("#claim-code", "Enter");
    await tab.waitForFunction(() => !document.getElementById("claim-error").hidden);
    return tab.textContent("#claim-error");
  };
  const slip = await tryCode("not a code");
  check("something that is no code is answered in words", /not a recovery code/i.test(slip), slip);
  const wrong = await tryCode(code.replace(/[a-z]+/g, code.startsWith("amber-") ? "zephyr" : "amber"));
  check("a wrong code too", /nobody has/i.test(wrong), wrong);
  const wait = await tryCode(code);
  check("and a try too soon after it", /wait a while/i.test(wait), wait);
  await sleep(1300);
  // As people type it: capitals, spaces, a full stop.
  await tab.fill("#claim-code", `${code.replaceAll("-", " ").toUpperCase()}.`);
  await tab.click("#claim-send");
  await tab.waitForFunction((f) => window.__smDebug?.firmId === f && window.__smDebug.screen === "world", firm).catch(() => {});
  const mine = await tab.evaluate(() => ({ firm: window.__smDebug?.firmId, screen: window.__smDebug?.screen }));
  check("the right one brings the Firm back, in the city where it stands, with its bank",
    mine.firm === firm && mine.screen === "world" && bank !== null && await bankOf(tab) === bank, JSON.stringify({ mine, firm, bank }));
  await fresh.close();
  await until(() => shown(page), (x) => x.screen === "elsewhere", 60);
  await page.click("#take-over");
  await until(() => shown(page), (x) => x.screen === "world", 100);
}

async function theServerStops(tools) {
  const { check, server, newContext, page, until, land } = await playerOn(tools);
  const { firm } = await land();
  // --- the server stops and starts under his feet (D80/Q108) --------------
  const { restart } = server;
  const place = () => page.evaluate(() => ({ screen: window.__smDebug?.screen, firm: window.__smDebug?.firmId, tick: window.__smView?.tick ?? 0,
    id: window.__smDebug?.agent?.id, x: window.__smDebug?.agent?.x, y: window.__smDebug?.agent?.y }));
  await askFor(server.proc, "alone", firm);
  const before = await place();
  await restart();
  const after = await until(place, (x) => x.tick > before.tick + 3, 200);
  check("after a restart of the server the page is back in the same city by itself, and he is where he was",
    after.screen === "world" && after.firm === before.firm && after.id === before.id && after.tick > before.tick
    && Math.abs(after.x - before.x) + Math.abs(after.y - before.y) < 1024, JSON.stringify({ before, after }));

  // --- a season ends while he plays: another city, another Firm (D80/Q106) --
  const read = (id) => page.evaluate((x) => document.getElementById(x).textContent, id);
  const nameNow = () => page.evaluate(() => window.__smView?.firm?.nameId ?? null);
  const names = JSON.parse(readFileSync("data/firms.json", "utf8")).firms;
  const tilesOf = () => page.evaluate(() => (window.__smTiles ?? []).join(""));
  const oldCity = await tilesOf();
  await askFor(server.proc, "seasonEnd", before.firm);
  const told = await until(() => read("debrief-terminal"), (x) => /has ended/i.test(x) && /Yours is/.test(x), 100);
  const nameId = await nameNow();
  const name = names.find((n) => n.id === nameId)?.name;
  check("the end of a season says so, and which Firm he has now", /SEASON 1 HAS ENDED/.test(told) && !!name && told.includes(name), told);
  await page.click("#debrief-return");
  const splash = await until(() => read("splash-terminal"), (x) => x.includes(name), 20);
  check("the splash names his Firm", new RegExp(`YOUR FIRM\\.+ ${name}`).test(splash), splash);
  await page.click("#drop-in");
  const landed = await until(place, (x) => x.screen === "world" && x.id !== undefined, 200);
  check("and he can land with it, in the new city", landed.screen === "world" && await tilesOf() !== oldCity, JSON.stringify(landed));

  // --- a city that cannot go on -------------------------------------------
  await restart(() => {
    for (const file of readdirSync(server.dir).filter((f) => f.includes(".world-"))) writeFileSync(joinPath(server.dir, file), "damaged");
  });
  const lost = await until(async () => ({ text: await read("splash-terminal"), ...await place() }), (x) => x.screen === "splash" && /BEGIN AGAIN/.test(x.text), 200);
  check("when the city had to begin again the page says that the sortie is lost, on the splash",
    lost.screen === "splash" && /BEGIN AGAIN/.test(lost.text) && lost.text.includes(name), JSON.stringify(lost));

  // --- a new era is on its way (Q185) -------------------------------------
  const said = (on) => on.evaluate(() => { const el = document.getElementById("new-era"); return el?.checkVisibility() ? el.textContent : ""; });
  check("no new version is announced where the operator has named none", await said(page) === "", await said(page));
  const announce = (at) => restart(() => { server.env.NEW_ERA_AT = at; });
  const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), dayIn = (tongue, day) => new Intl.DateTimeFormat(tongue, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(day));
  const soon = inDays(3);
  await announce(soon);
  const news = await until(() => said(page), (x) => x, 200);
  check("a new version is announced on the splash: when, that sorties end, and what stays",
    news.includes(dayIn("en-GB", soon)) && /sorties/i.test(news) && ["bank", "tier", "upgrades"].every((w) => news.toLowerCase().includes(w)), news);
  const theirs = await (await newContext({ locale: "nb-NO" })).newPage();
  await theirs.goto(server.url);
  const nytt = await until(() => said(theirs), (x) => x, 200);
  check("and in Norwegian", nytt.includes(dayIn("nb-NO", soon)) && /tokt/i.test(nytt) && ["bank", "nivå", "oppgraderinger"].every((w) => nytt.toLowerCase().includes(w)), nytt);
  await theirs.close();
  await announce(`${new Date(Date.now() + 14000).toISOString().slice(0, 19)}Z`);
  const hour = await until(() => said(page), (x) => / at \d\d:\d\d/.test(x), 200);
  const over = await until(() => said(page), (x) => !x, 250);
  check("with an hour it says the hour, and nothing any more when that has come", / at \d\d:\d\d/.test(hour) && over === "", JSON.stringify({ hour, over }));
}

// A sortie without a pointer (CF-9, D86/Q145): nothing but `page.keyboard` touches the page.
async function keysOnly(tools) {
  const { check, server, url, page } = await playerOn(tools, { steps: true });
  await page.addInitScript(() => { window.__pointers = 0; for (const type of ["pointerdown", "mousedown", "touchstart"]) addEventListener(type, () => { window.__pointers++; }, true); });
  const wire = await wireOf(page), key = (k) => page.keyboard.press(k);
  const read = () => page.evaluate(() => {
    const el = document.activeElement, a = window.__smView?.agents?.find((x) => x.state === 1), style = getComputedStyle(el);
    return { screen: [...document.querySelectorAll(".screen")].find((s) => !s.hidden)?.id, focus: el.id || el.closest("[id]")?.id, tag: el.tagName, row: el.className,
      ring: el.matches(":focus-visible") && style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2,
      cell: a && [a.x >> 8, a.y >> 8], goal: a && [a.targetX >> 8, a.targetY >> 8], drawn: a?.drawn ?? 0, shield: a?.protectedTicks ?? 0,
      step: document.getElementById("step").checkVisibility() ? window.__smDebug?.step : null,
      mark: window.__smMark?.() ?? null, quarter: window.__smCamera?.().quarter, firm: window.__smDebug?.firmId, tick: window.__smView?.tick ?? 0,
      building: !document.getElementById("building").hidden, city: !document.getElementById("cityinfo").hidden, standoff: !document.getElementById("standoff").hidden,
      answer: document.getElementById("standoff-answer").hidden ? "" : document.getElementById("standoff-answer").textContent, offline: !document.getElementById("offline").hidden,
      over: [...document.querySelectorAll("#over-view span")].filter((x) => !x.hidden).map((x) => x.textContent), chosen: document.querySelector("#over-view .chosen:not([hidden])")?.textContent ?? "", said: [...window.__smWordsSaid ?? []],
      toasts: [...document.querySelectorAll(".toast")].map((x) => x.textContent) };
  });
  const until = async (ok, tries = 80) => { let x = await read(); for (let i = 0; i < tries && !ok(x); i++) { await sleep(150); x = await read(); } return x; };
  const say = (x) => JSON.stringify(x);
  await page.goto(url, { waitUntil: "networkidle" });
  check("the page says which language it is in", await page.evaluate(() => document.documentElement.lang) === "en");

  await key("o");
  let x = await until((y) => y.screen === "claim");
  const field = x.focus;
  await key("Escape");
  x = await until((y) => y.screen === "splash");
  check("O opens the field for a recovery code, with the focus in it, and Esc goes back", field === "claim-code" && x.screen === "splash" && x.focus === "drop-in" && x.ring, say(x));
  await key("Enter");
  x = await until((y) => y.screen === "dropzone" && y.tag === "LI");
  check("Enter drops in: the choice of a district begins at the one that is advised", x.tag === "LI" && x.row === "recommended" && x.ring, say(x));
  const row = () => page.evaluate(() => [...document.querySelectorAll("#zone-districts li")].indexOf(document.activeElement));
  const rows = [await row()];
  await key("ArrowDown"); rows.push(await row());
  await key("ArrowUp"); rows.push(await row());
  check("the arrows go from district to district", rows[1] === rows[0] + 1 && rows[2] === rows[0], say(rows));
  // A landing that is refused, as ground is that somebody has taken meanwhile.
  await page.evaluate(() => window.__smSend({ type: 10, firmId: window.__smDebug.firmId, cellX: -1, cellY: -1 }));
  x = await until((y) => y.screen === "splash");
  const why = await page.evaluate(() => { const el = document.getElementById("refused"); return el.checkVisibility() ? el.textContent : ""; });
  await sleep(700);
  const stays = await page.isVisible("#refused");
  check("a landing that is refused goes back to the splash, which says why until he tries again", x.screen === "splash" && /cannot land there/i.test(why) && stays && x.focus === "drop-in", say([x, why, stays]));
  await key("Enter");
  x = await until((y) => y.screen === "dropzone" && y.tag === "LI");
  check("and Enter tries again", x.tag === "LI" && !await page.isVisible("#refused"), say(x));
  await key("Enter");
  x = await until((y) => y.screen === "world" && y.step === "walk");
  await key("Enter");
  x = await until((y) => y.focus === "view" && y.step !== "walk");
  check("he has landed, Enter closes the first advice, and the picture has the focus", x.screen === "world" && x.focus === "view" && x.ring && !!x.cell, say(x));
  x = await until((y) => y.step === "board");
  await key("q");
  x = await until((y) => !y.step);
  check("and Q the next one, without taking the focus", !x.step && x.focus === "view", say(x));
  await page.waitForFunction(() => window.__smDebug.dropship === null, null, { timeout: 40000 });

  await key("e");
  x = await until((y) => y.building);
  const inside = x;
  await until((y) => y.step === "shop");
  await key("q");
  await until((y) => !y.step);
  await page.evaluate(() => document.getElementById("steps-on").click());       // no more of it
  await key("Escape");
  x = await until((y) => !y.building && y.cell);
  check("E goes inside, with the focus on the panel, and Esc comes out again", inside.building && inside.focus === "building" && inside.ring && !x.building && x.focus === "view", say([inside, x]));

  // The mark, in all four views: up is up.
  const ways = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] }, wrong = [];
  for (let turn = 0; turn < 4; turn++) {
    for (const [arrow, [right, down]] of Object.entries(ways)) {
      const { cell } = await read();
      await key(arrow);
      const { mark, focus } = await read();
      const at = mark && await page.evaluate(([[x0, y0], to]) => { const a = window.__smView.agents.find((q) => q.state === 1), n = (p) => window.__smNear(p[0] - (a.x >> 8), p[1] - (a.y >> 8)); const f = n([x0, y0]), t = n([to.x, to.y]); return { dx: t.sx - f.sx, dy: t.sy - f.sy }; }, [cell, mark.cell]);
      if (!at || at.dx * right + at.dy * down < 15 || focus !== "view") wrong.push(say({ turn, arrow, mark, at, focus }));
      await key("Escape");
    }
    await key(".");
    await standsStill(page);
  }
  x = await read();
  check("in each of the four views an arrow moves the mark that way on the screen, and Esc takes it away", !wrong.length && x.mark === null && x.quarter === 0, wrong.join(" "));
  check("and none of it sent him anywhere", wire.orders === 0 && say(x.goal) === say(x.cell), `${wire.orders} orders, ${say(x)}`);
  for (let i = 0; i < 4; i++) await key(i % 2 ? "ArrowRight" : "ArrowDown");
  await standsStill(page);
  const aim = (await read()).mark, over = await page.evaluate(({ sx, sy }) => document.elementFromPoint(sx, sy)?.id, aim);
  check("the mark is in the open part of the picture, under no button", over === "view", say({ aim, over }));
  // Five cells out in each direction he and the mark are both to be seen, and the mark is small. Eight
  // would make dots of them in this window (CF-13): the mark stays, and he is on the radar.
  const astray = [], dots = [];
  for (const arrow of Object.keys(ways)) {
    await key("Escape");
    for (let i = 0; i < 5; i++) await key(arrow);
    await standsStill(page);
    const y = await page.evaluate(() => { const him = window.__smFigure(), mark = window.__smMark(), on = (x, y) => document.elementFromPoint(x, y)?.id === "view"; return { him: on((him.left + him.right) / 2, (him.top + him.bottom) / 2), mark: on(mark.sx, mark.sy), share: mark.across / innerWidth, across: mark.across }; });
    if (!y.him || !y.mark || y.share > 0.12 || y.across < 20) astray.push(say({ arrow, ...y }));
    for (let i = 0; i < 3; i++) await key(arrow);
    await standsStill(page);
    const z = await page.evaluate(() => { const m = window.__smMark(), a = window.__smNear(0, 0), b = window.__smNear(1, -1); return { mark: document.elementFromPoint(m.sx, m.sy)?.id === "view", cell: Math.hypot(b.sx - a.sx, b.sy - a.sy) / Math.SQRT2 }; });
    if (!z.mark || z.cell < 79) dots.push(say({ arrow, ...z }));
  }
  check("he stays in the picture, under nothing, while the mark goes away from him, and the mark is no wider than an eighth of it", !astray.length, astray.join(" "));
  check("further out a cell stays eighty pixels wide, and the mark in the picture under nothing", !dots.length, dots.join(" "));
  await key("Escape");
  for (let i = 0; i < 4; i++) await key(i % 2 ? "ArrowRight" : "ArrowDown");
  await standsStill(page, { forMs: 120 });
  const from = x.cell;
  await key("Enter");
  x = await until((y) => say(y.cell) !== say(from), 160);
  check("Enter sends him there", say(x.cell) !== say(from) && x.mark === null && wire.orders === 1, say(x));

  // Nobody is caught: Tab goes round the page and comes back to the picture.
  const round = new Set();
  for (let i = 0; i < 30; i++) { await key("Tab"); const y = await read(); if (y.tag !== "BODY" && !y.ring) wrong.push(`${y.focus} has the focus and does not show it`); round.add(y.focus); if (y.focus === "view") break; }
  check("Tab goes through every control and back to the picture, and shows where it is", ["stance", "hand", "camera", "city-btn", "view"].every((id) => [...round].some((f) => f === id || (id === "camera" && /zoom|rot/.test(f)))) && !wrong.length, `${[...round].join()} ${wrong.join()}`);

  await askFor(server.proc, "target", x.firm);
  await key("1");
  for (let i = 0; i < 4 && !(await read()).drawn; i++) { await key("5"); await until((y) => y.drawn, 15); }
  x = await until((y) => y.over.includes("FIRE"));
  check("5 draws the sidearm", x.drawn === 3 && x.over.includes("FIRE"), say(x));
  await key("Tab");
  x = await until((y) => y.chosen !== "", 20);
  check("Tab goes to the marked target, and its mark says so", /^rival:/.test(x.mark?.target ?? "") && x.chosen === "FIRE" && x.focus === "view", say(x));
  await key("Tab");
  const past = await read();
  await key("Shift+Tab");
  await key("Shift+Tab");
  x = await read();
  check("past the last target Tab goes on to the buttons, and Shift+Tab comes back", past.mark === null && past.focus !== "view" && !!x.mark?.target, say([past, x]));
  // The word stands there for 1.4 s, and a busy machine may look away for longer: every word is kept.
  await page.evaluate(() => {
    const said = window.__smWordsSaid = new Set(), box = document.getElementById("over-view");
    new MutationObserver(() => { for (const el of box.querySelectorAll("span")) if (!el.hidden) said.add(el.textContent); })
      .observe(box, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
  });
  await key("Enter");
  if (x.shield > 0) { await sleep(500); await key("Enter"); }
  x = await until((y) => y.said.includes("HIT"));
  check("Enter fires at him, and the page says HIT", x.said.includes("HIT"), say(x));
  await until(() => true, 1);
  for (let i = 0; i < 6 && (await read()).drawn; i++) { await key("5"); await until((y) => !y.drawn, 15); }
  x = await until((y) => y.drawn === 0 && y.mark === null, 20);          // the frame goes with the next view
  check("5 again puts it away", x.drawn === 0 && x.mark === null, say(x));

  const steppedBack = () => page.evaluate(() => { const el = document.getElementById("pane-shade"), r = el.getBoundingClientRect(), p = document.getElementById("cityinfo").getBoundingClientRect(), him = window.__smFigure();
    return { shown: el.checkVisibility(), off: [r.left - p.left, r.top - p.top, r.right - p.right, r.bottom - p.bottom].map((d) => Math.round(d * 10) / 10), reach: parseFloat(el.style.getPropertyValue("--reach")), him, left: p.left }; });
  const before_ = await steppedBack();
  await key("i");
  const opened = await read();
  let dark = await steppedBack();
  for (let i = 0; i < 40 && !(dark.left - dark.reach > dark.him?.right && dark.off.every((d) => Math.abs(d) <= 1)); i++) { await sleep(150); dark = await steppedBack(); }      // the pane comes in, the city moves over
  check("the city is darker round City Info, and not as far as where he stands", !before_.shown && dark.shown && dark.off.every((d) => Math.abs(d) <= 1) && dark.reach > 10 && dark.left - dark.reach > dark.him.right, say([before_, dark]));
  await key("ArrowRight");
  const tab = await page.evaluate(() => document.querySelector("#city-tabs [aria-selected=true]").textContent);
  await key("ArrowLeft");
  await key("Tab");
  await key("Tab");                                        // the body, then the first offer
  const offer = await page.evaluate(() => document.activeElement.closest("#board-list, #active-list")?.id ?? document.activeElement.id);
  await key("Enter");
  await page.waitForFunction(() => window.__smView.active.length > 0).catch(() => {});
  await sleep(400);
  const kept = await page.evaluate(() => ({ jobs: window.__smView.active.length, inList: !!document.activeElement.closest("#city-body") }));
  check("I opens City Info on its tab, the arrows change tabs, and Enter takes the offer that has the focus", opened.city && opened.ring && tab === "LOG" && offer === "board-list" && kept.jobs === 1, say({ opened, tab, offer, kept }));
  check("the list is made anew and the focus stays in it", kept.inList, say(kept));
  await key("j");
  await sleep(500);
  await key("j");
  await page.waitForFunction(() => window.__smView.active.length === 0).catch(() => {});
  check("J twice gives the job up", await page.evaluate(() => window.__smView.active.length) === 0);
  await key("Escape");
  x = await read();
  check("Esc closes it and gives the picture the focus back, and its light", !x.city && x.focus === "view" && !(await steppedBack()).shown, say(x));

  await askFor(server.proc, "standoff", x.firm);
  await until((y) => y.standoff);                          // and at once, while it is still shut for a finger
  const answers = await page.evaluate(() => new Set([...document.querySelectorAll("#standoff [data-choice]")].map((b) => Math.round(b.getBoundingClientRect().top))).size);
  await key("w");
  x = await until((y) => /WITHDRAW/.test(y.answer), 30);
  check("a standoff is answered with a key, in time", /WITHDRAW/.test(x.answer), say(x));
  check("and its answers stand in one row in a low window, whatever is printed on them", answers === 1, `${answers} rows`);

  // The line is cut under him.
  wire.drop();
  x = await until((y) => y.offline);
  const before = x.tick;
  await key("2");
  const lost = await until((y) => y.toasts.some((s) => /not sent/i.test(s)), 20);
  check("a lost connection is on the page, and an order that goes nowhere is told", x.offline && lost.toasts.some((s) => /not sent/i.test(s)), say(lost));
  wire.mend();
  x = await until((y) => !y.offline && y.tick > before && y.toasts.some((s) => /connected again/i.test(s)), 120);     // it waits its turn
  check("it comes back by itself and the page says so", !x.offline && x.tick > before && x.toasts.some((s) => /connected again/i.test(s)), say(x));
  check("no pointer was used", await page.evaluate(() => window.__pointers) === 0);
}

const all = [
  { name: "a first landing", run: firstLanding },
  { name: "the buttons in Norwegian", run: inNorwegian },
  { name: "a weapon and a rival", run: aWeapon },
  { name: "jobs, and a second tab", run: jobsAndTabs },
  { name: "hands and fights", run: handsAndFights },
  { name: "down, custody, the beacon, a shop, a lost browser", run: downAndBack },
  { name: "the server stops, a season ends", run: theServerStops },
  { name: "with keys only", run: keysOnly },
], walks = pick(all, process.env.ONLY, "ONLY");
await claimPort(PORT, "UI_PORT", walks.length);
const began = Date.now(), { failures, checks } = reportOf(await crew(walks));
console.log(`\n${checks} checks in ${Math.round((Date.now() - began) / 1000)} s`);
if (failures.length) {
  console.error("\nUI ACCEPTANCE FAILED:");
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}
console.log(`ui acceptance OK: ${verdict(all, walks, "every checked control is reachable and does what it claims")}`);
process.exit(0);
