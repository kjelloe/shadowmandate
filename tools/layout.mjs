// tools/layout.mjs — what lies over what on the page (S12, CF-8): measured in the
// browser, for the mobile gate and for debugging/dbg_layout.mjs.
//
// A CONTROL is anything that can be pressed, a PANE an overlay, a SIGN whatever is only
// read. Two of them may never share a place, unless one is part of the other. What is
// `inert` lies behind something modal and does not count; what a scrolling list has cut
// off is not there.

import { askFor } from "./stage.mjs";
import { setTimeout as sleep } from "node:timers/promises";

export const SCREENS = [
  { name: "phone-390x844", width: 390, height: 844 },
  { name: "small-360x640", width: 360, height: 640 },
  { name: "sideways-844x390", width: 844, height: 390 },
  { name: "sideways-640x360", width: 640, height: 360 },
];

// A target in every place at full range, one at a time: is it under the radar, or under
// the messages, which move out of its way? A weapon has to be in his hand, or the picture
// is the closer one, and a message has to be up.
export const overTargets = (page, range = 2) => page.evaluate((range) => {
  const him = window.__smFigure(), tall = him.bottom - him.top, half = tall * 0.4, places = [], out = [], used = new Set();
  for (let dx = -range; dx <= range; dx++) for (const dy of new Set([range - Math.abs(dx), Math.abs(dx) - range])) places.push([dx, dy]);
  for (const along of [range, -range]) for (const kerb of [0.4, -0.4]) places.push([along, kerb], [kerb, along]);
  // He may stand on either pavement, and then everybody stands that much further off.
  for (const kerb of [0, 0.4, -0.4]) for (const [x, y] of places) {
    const dx = x + kerb, dy = y + kerb, { sx, sy } = window.__smNear(dx, dy), box = { left: sx - half, right: sx + half, top: sy - tall, bottom: sy };
    window.__smPlaceToasts([box]);
    used.add(document.getElementById("dock").dataset.toasts);
    const t = document.getElementById("toasts").getBoundingClientRect();
    for (const el of document.querySelectorAll("#hud button, #hud .pill, #mission-banner")) {
      const r = el.getBoundingClientRect();
      if (r.width && r.right > t.left && r.left < t.right && r.bottom > t.top && r.top < t.bottom) out.push(`${el.id || el.textContent} under toasts (${dx},${dy})`);
    }
    for (const id of kerb ? ["toasts"] : ["toasts", "minimap"]) {
      const r = document.getElementById(id).getBoundingClientRect();
      for (const [who, b] of [["a target", box], ["the operative", him]]) {
        if (b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom) out.push(`${who} at ${Math.round(b.left)},${Math.round(b.top)} under ${id} (${dx},${dy})`);
      }
    }
  }
  return { places: places.length, used: [...used], out, messages: document.querySelectorAll(".toast").length };
}, range);

// The arrow to the objective in every direction there is: what of it lies over what. With a job
// running and the objective off the picture. `shown`: in how many of them it had a place.
export const roundTheArrow = (page, steps = 48) => page.evaluate((steps) => {
  const others = [...document.querySelectorAll("#hud button, .pill, #mission-banner, #minimap, .toast, #evac, #offline, #standoff, #down, #guest-tip, #guest-label, #step:not(.nowhere), .overlay")].filter((el) => el.checkVisibility()).map((el) => [el.id || el.textContent, el.getBoundingClientRect()]);
  const him = window.__smFigure(), out = new Set();
  if (him) others.push(["the operative", him]);
  let shown = 0;
  for (let i = 0; i < steps; i++) {
    if (!window.__smPointAt((i / steps) * 2 * Math.PI)) continue;
    shown++;
    const parts = ["objective-tip", "objective-distance"].map((id) => [id, document.getElementById(id).getBoundingClientRect()]);
    for (const [part, a] of parts) for (const [name, b] of [...others, ...parts.filter(([id]) => id !== part)]) {
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.add(`${part} / ${name} at ${Math.round((i * 360) / steps)} degrees`);
    }
  }
  return { shown, steps, out: [...out] };
}, steps);

// The page without its picture: the scene is built, moved and measured as ever, and what would
// be painted is not, and no more often than it takes to see a thing move. On the CPU a picture
// costs more than everything that is asked of the layout (CF-12). `smoke` draws, so do the probes.
// `paintNow` and `paintNoMore` stand round a photograph.
export const withoutPictures = (context) => context.addInitScript(() => {
  const gl = WebGL2RenderingContext.prototype;
  for (const paint of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced", "drawRangeElements", "clear", "clearBufferfv", "blitFramebuffer", "generateMipmap"]) {
    const really = gl[paint];
    gl[paint] = function (...args) { if (window.__smPaint) { window.__smPaint++; return really.apply(this, args); } };
  }
  const next = window.requestAnimationFrame.bind(window), stop = window.cancelAnimationFrame.bind(window), waiting = new Map();
  let last = 0;
  window.requestAnimationFrame = (then) => {
    const id = ++last;
    waiting.set(id, { timer: setTimeout(() => { waiting.set(id, { frame: next((at) => { waiting.delete(id); then(at); }) }); }, 40) });
    return id;
  };
  window.cancelAnimationFrame = (id) => { const w = waiting.get(id); clearTimeout(w?.timer); if (w?.frame) stop(w.frame); waiting.delete(id); };
});

export const paintNow = (page) => page.evaluate(async () => {
  window.__smPaint = 1;
  // A picture that has only just been begun is painted a while later, on a busy machine a long while.
  const from = performance.now();
  for (let i = 0; i < 4; i += window.__smPaint > 1 || performance.now() - from > 5000 ? 1 : 0) await new Promise((done) => requestAnimationFrame(done));
  window.__smFreeze?.(true);                             // the frame that is there stays
});
export const paintNoMore = (page) => page.evaluate(() => { window.__smFreeze?.(false); window.__smPaint = 0; });

// Until nothing on the page has moved for a while and nothing is fading in: what is measured then
// stays as it is. Bars that run down do so all the time and do not count. The page places its messages, its advice and its arrow anew every 0.3 s.
export const standsStill = (page, { forMs = 380, limitMs = 2500 } = {}) => page.evaluate(async ([forMs, limitMs]) => {
  const round = (r) => [r.left, r.top, r.right, r.bottom].map(Math.round).join();
  // The room behind a menu is no element. It hears of a change a quarter of a second and a view later, and then glides.
  const room = () => window.__smRoom?.(), least = room() ? Math.max(forMs, 700) : forMs;
  const now = () => [...document.querySelectorAll("#app *:not(#over-view *, #standoff-timer *, .busy, .prog *)")].filter((el) => el.checkVisibility()).map((el) => round(el.getBoundingClientRect())).join(";")
    + round(window.__smFigure?.() ?? { left: 0, top: 0, right: 0, bottom: 0 }) + [room()?.x, room()?.y].map(Math.round) + room()?.scale?.toFixed(1);
  const fading = () => document.getAnimations().some((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime));
  const from = performance.now();
  let was = now(), since = from;
  while (performance.now() - since < least && performance.now() - from < limitMs) {
    await new Promise((done) => setTimeout(done, 60));
    const is = now();
    if (is !== was || fading()) { was = is; since = performance.now(); }
  }
}, [forMs, limitMs]);

// What a phone with a notch leaves free.
export async function setNotch(cdp, { width, height }, on = true) {
  const insets = !on ? { left: 0, right: 0, top: 0, bottom: 0 }
    : width > height ? { left: 47, right: 47, bottom: 21, top: 0 } : { top: 47, bottom: 34, left: 0, right: 0 };
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets });
}

// The page's socket, through the tool: `drop()` cuts the line and keeps it cut until `mend()`,
// after which the page comes back by itself. `orders`: how many orders to walk have left the
// page. Before the page is opened.
export async function wireOf(page) {
  const lines = new Set(), wire = { cut: false, orders: 0,
    drop() { wire.cut = true; for (const line of lines) { line.close(); lines.delete(line); } }, mend() { wire.cut = false; } };
  await page.routeWebSocket(/\/ws$/, (line) => {
    if (wire.cut) { line.close(); return; }
    const server = line.connectToServer();
    lines.add(line);
    line.onMessage((raw) => { if (/"command":\{"type":20,/.test(raw)) wire.orders++; server.send(raw); });
    line.onClose(() => { lines.delete(line); server.close(); });
  });
  return wire;
}

// What can be wrong with a state, by the name of its list in `readLayout`.
export const FAULTS = ["overlaps", "small", "outside", "cut", "tiny", "unseen", "covered"];
// The least size of a letter, in CSS pixels (S12).
export const LEAST_TEXT = 11;

// `show`: ids to unhide for the measurement only. { controls, smallest, and a list for each of FAULTS }
export const readLayout = (page, { show = [], tap = 44 } = {}) => page.evaluate(({ show, tap, least }) => {
  const forced = show.map((id) => document.getElementById(id)).filter((el) => el?.hidden);
  for (const el of forced) el.hidden = false;
  if (forced.length) { window.__smPlaceToasts?.(); window.__smPointAt?.(); }      // the messages and the arrow give way to what has come
  const CONTROL = "button, input, [role=button], [role=tab], #zone-districts li, #zone-map";
  const PANE = ".overlay, #standoff, #evac, #offline, #down, #step";
  const SIGN = "#objective-tip, #objective-distance, #guest-tip, #guest-label, .pill, #mission-banner, #minimap, .toast, #recovery, #sound-note, #refused, #new-era, #splash-terminal, #debrief-terminal, #zone-hint, #zone-near, #claim-error, .screen > h1, .screen > h2, .screen > p";
  const css = getComputedStyle(document.documentElement);
  const inset = (side) => parseFloat(css.getPropertyValue(`--safe-${side}`)) || 0;
  const safe = { left: inset("l"), top: inset("t"), right: innerWidth - inset("r"), bottom: innerHeight - inset("b") };
  const boxOf = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
  const meet = (a, b) => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
  const real = (b, by = 0) => b.right - b.left > by && b.bottom - b.top > by;
  const seen = (el) => {
    let box = boxOf(el);
    for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
      if (/auto|scroll|hidden|clip/.test(getComputedStyle(up).overflow)) box = meet(box, boxOf(up));
    }
    return box;
  };
  const there = (el) => el.checkVisibility({ visibilityProperty: true }) && !el.closest("[inert]") && real(boxOf(el));
  const nameOf = (el) => el.id || el.dataset.item && `hand${el.dataset.item}` || el.textContent.trim().slice(0, 18) || el.className;
  const all = (selector, kind) => [...document.querySelectorAll(selector)].filter(there)
    .map((el) => ({ el, kind, name: nameOf(el), box: seen(el), pane: (el.matches(PANE) && el.parentElement.closest(PANE)) || el.closest(PANE) })).filter((x) => real(x.box, 1));
  const controls = all(CONTROL, "control"), things = [...controls, ...all(PANE, "pane"), ...all(SIGN, "sign")];

  // Himself: where he is drawn, or the middle of the picture for a client that cannot say.
  const world = document.getElementById("world");
  if (!world.hidden && document.getElementById("captured").hidden) {
    const px = innerWidth / 3.5, mid = { x: innerWidth / 2, y: innerHeight / 2 };
    const box = window.__smFigure ? window.__smFigure() : { left: mid.x - px * 0.07, right: mid.x + px * 0.07, top: mid.y - px * 0.13, bottom: mid.y };
    if (box) things.push({ el: document.createElement("i"), kind: "him", name: "the operative", box, pane: null });
  }
  const overlaps = [];
  things.forEach((a, i) => things.slice(i + 1).forEach((b) => {
    if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) return;
    // What stands in a pane is judged with its neighbours there; the pane speaks for it outside.
    const inA = a.pane && a.pane !== a.el ? a.pane : null, inB = b.pane && b.pane !== b.el ? b.pane : null;
    if (inA !== inB) return;
    if (real(meet(a.box, b.box), 1)) overlaps.push(`${a.name} / ${b.name}`);
  }));
  const size = ({ el }) => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
  const small = controls.filter((c) => Math.min(...size(c)) < tap).map((c) => `${c.name} ${size(c).join("x")}`);
  const whole = (x) => { const b = boxOf(x.el); return x.kind !== "him" && !x.el.closest("#city-body, #city-tabs, .overlay ul") && (b.left < safe.left - 1 || b.top < safe.top - 1 || b.right > safe.right + 1 || b.bottom > safe.bottom + 1); };
  const cutOff = ({ el, kind }) => kind !== "pane" && !/minimap|zone-map/.test(el.id) && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2);
  // Letters, wherever there are some, and the ones the stylesheet adds.
  const tiny = new Set(), letters = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let text = Infinity;
  const sized = (el, style) => { const px = parseFloat(style.fontSize); text = Math.min(text, px); if (px < least) tiny.add(`${nameOf(el)} ${px}px`); };
  while (letters.nextNode()) {
    const el = letters.currentNode.parentElement;
    if (letters.currentNode.data.trim() && !/SCRIPT|STYLE/.test(el.tagName) && there(el)) sized(el, getComputedStyle(el));
  }
  // The keys that are printed on buttons (keyhints.js): how many there are.
  let hints = 0;
  for (const el of document.querySelectorAll("[data-key]")) { const after = getComputedStyle(el, "::after"); if (there(el) && !/^(none|normal)$/.test(after.content)) { sized(el, after); hints++; } }
  // A line that is there for the page and that nobody can see, because its stack is full.
  const unseen = [...document.querySelectorAll("#notices .pill")].filter(there).filter((el) => { const a = boxOf(el), b = seen(el); return !real(b) || (b.right - b.left) * (b.bottom - b.top) < 0.98 * (a.right - a.left) * (a.bottom - a.top); }).map(nameOf);
  // The room behind a menu: nothing on the page may stand over what matters in it, nor over any of it where there is space for the whole.
  const room = window.__smRoom?.(), covered = [];
  if (room && !window.__smView.standoff) {
    const line = (room.whole ? room.outline : room.heart).map(([x, y]) => [room.x + x * room.scale, room.y + y * room.scale]);
    const within = (x, y) => line.every(([a, b], i) => { const [c, d] = line[(i + 1) % line.length]; return (c - a) * (y - b) - (d - b) * (x - a) >= 0; });
    const over = ({ el, box }) => { for (let y = box.top; y <= box.bottom; y += 2) for (let x = box.left; x <= box.right; x += 2) if (within(x, y)) return el.id === "outside" || !el.closest("#notices"); return false; };
    if (line.some(([x, y]) => !(x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight))) covered.push("the room by the edge");
    covered.push(...things.filter((x) => !x.el.matches(".toast") && x.kind !== "him" && over(x)).map((x) => `the room by ${x.name}`));
  }
  const out = {
    text, covered, tiny: [...tiny], unseen, hints,
    controls: controls.length, smallest: controls.length ? Math.min(...controls.flatMap(size)) : null,
    small, overlaps, outside: things.filter(whole).map((x) => x.name), cut: things.filter(cutOff).map((x) => x.name),
    sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  };
  for (const el of forced) el.hidden = true;
  return out;
}, { show, tap, least: LEAST_TEXT });

const LONG = 90000;                                      // of a machine that is full; nothing waits longer than it must

// Every state a player gets to, one after the other, in the shipped page on a real server.
// `visit(name, options)` looks at each; options go on to readLayout. `tap`: with a finger,
// which also proves that nothing lies over what is tapped. `wire`: from wireOf, for the
// states without a connection.
export async function walkThrough(page, proc, url, look, { tap = false, wire = null } = {}) {
  const press = (selector) => (tap ? page.tap(selector) : page.evaluate((s) => document.querySelector(s).click(), selector));
  const seen = (selector) => page.waitForSelector(selector, { state: "visible", timeout: LONG });
  const gone = (selector) => page.waitForSelector(selector, { state: "hidden", timeout: LONG });
  // The messages are read. One that comes now is waited for.
  const quiet = async () => {
    await page.evaluate(() => window.__smHush?.());
    await page.waitForFunction(() => !document.querySelector(".toast"), null, { timeout: LONG });
  };
  const settled = (forMs) => standsStill(page, { forMs });
  // Never while something still comes in: it does so from six pixels below its place.
  const visit = async (name, options) => { await settled(60); await look(name, options); };

  await page.goto(url, { waitUntil: "networkidle" });
  await seen("#recovery");
  await visit("splash");
  await press("#claim-open");
  await page.fill("#claim-code", "amber anchor atlas");
  await press("#claim-send");
  await seen("#claim-error");
  await visit("claim");
  await press("#claim-back");
  await press("#splash-city");
  await seen("#cityinfo");
  await visit("splash-city");
  await press("#cityinfo .close");
  await press("#drop-in");
  await seen("#zone-districts li");
  await visit("dropzone");
  await press("#zone-districts li");
  await seen("#world");
  // The advice of a first landing, as it comes; from then on only the pieces that are asked for.
  const adviceUp = (id) => page.waitForFunction((id) => window.__smDebug.step === id, id, { timeout: LONG });
  await adviceUp("walk");
  await settled();
  await visit("step-walk");
  await press("#step-ok");
  await adviceUp("board");
  await settled();
  await visit("step-board");
  await page.evaluate(() => document.querySelector("#steps-on[aria-pressed=true]").click());
  await gone("#step");
  const advised = async (id) => {
    const there = await page.evaluate((id) => window.__smAdvise(id), id);
    // It may have to wait for a message to go.
    await page.waitForFunction(() => document.querySelector("#step:not(.nowhere)")?.checkVisibility(), null, { timeout: 8000 }).catch(() => {});
    await settled();
    await visit(`step-${id}`, { step: there });
    if (await page.isVisible("#step-ok")) await press("#step-ok");
    await page.evaluate(() => window.__smAdvise(null));
  };
  await page.waitForFunction(() => window.__smDebug.dropship === null, null, { timeout: LONG });       // the ship has gone
  await settled();
  const firm = await page.evaluate(() => window.__smDebug.firmId);
  await visit("hud");

  await press("#enter-btn");
  await seen("#building");
  await settled();
  await visit("building");
  await advised("shop");
  await press("#building .close");
  await gone("#building");
  await page.waitForFunction(() => !document.getElementById("evac-btn").hidden);
  await press("#evac-btn");
  await seen("#evac-cancel");
  await settled();
  await visit("evac");
  await advised("evac");
  await press("#city-btn");
  await seen("#board-list button");
  await quiet();
  await settled();
  await visit("evac-city");
  await visit("evac-city-said", { said: true });
  await quiet();
  await press("#cityinfo .close");
  await press("#evac-cancel");
  await gone("#evac-cancel");

  await press("#city-btn");
  await seen("#board-list button");
  await settled();
  const tabs = await page.evaluate(() => [...document.querySelectorAll("#city-tabs button")].map((b) => b.textContent.trim()));
  for (let i = 0; i < tabs.length; i++) {
    await page.evaluate((n) => document.querySelectorAll("#city-tabs button")[n].click(), i);
    await settled(120);
    await visit(`city-${i}`, { tab: tabs[i] });
  }
  await page.evaluate(() => document.querySelector("#city-tabs button").click());
  for (let n = 1; n <= 2; n++) {
    await page.evaluate(() => { document.getElementById("city-body").scrollTop = 40; document.querySelector("#board-list button").click(); });
    await page.waitForFunction((k) => window.__smView.active.length >= k, n);
  }
  await seen("#active-list button.abandon");
  await visit("city-running");
  // The line is cut, once with City Info open and once without. A press then says that it goes nowhere.
  const without = async (name) => {
    if (!wire) return;
    wire.drop();
    await seen("#offline");
    await press("#stance button:nth-child(1)");
    await seen(".toast");
    await settled();
    await visit(name);
    wire.mend();
    await gone("#offline");
  };
  await without("city-offline");
  await press("#cityinfo .close");
  await quiet();
  await visit("mission");
  for (const id of ["job", "patrol", "noticed", "burned", "lockdown", "home", "tent"]) await advised(id);
  await without("offline");
  await quiet();

  await askFor(proc, "news", firm);
  for (const line of ["#raid", "#pact", "#alarm", ".toast"]) await seen(line);
  await settled();
  await visit("news");
  await advised("compound");
  // Everything the street can offer at one time and place.
  await visit("busy", { show: ["enter-btn", "cut-btn", "suppress-btn", "begin-btn", "rescue-btn", "evac-btn", "recentre"] });
  await visit("compound", { show: ["exit-area-btn", "takedown-btn", "hack-btn"] });
  await askFor(proc, "wounded", firm);
  await seen("#rescue-btn");
  await quiet();
  await visit("wounded");
  await press("#rescue-btn");
  await page.waitForFunction(() => document.getElementById("mission-banner").className === "good");
  await settled();
  await visit("hands");
  await gone("#rescue-btn");
  await quiet();
  // A shop with an upgrade that he owns among the others, and a board with all that he owes.
  // Q163: he lies there himself; Q164: he holds a post against somebody.
  await askFor(proc, "down", firm);
  await seen("#down");
  await quiet();
  await visit("down");
  await advised("down");
  await askFor(proc, "news", firm);
  await askFor(proc, "down", firm);
  for (const line of ["#down", "#raid"]) await seen(line);
  await settled();
  await visit("down-news");
  await press("#surrender-btn");
  await settled();
  await visit("down-sure");
  await askFor(proc, "alone", firm);
  await askFor(proc, "post", firm);
  await page.waitForFunction(() => window.__smView.active.some((c) => c.deadlock));
  await settled();
  await visit("deadlock");
  await quiet();
  await askFor(proc, "alone", firm);
  await askFor(proc, "market", firm);
  await page.waitForFunction(() => window.__smView.atDoor?.kind === 1);
  await press("#enter-btn");
  await seen("#building-options .opt-note");
  await page.evaluate(() => [...document.querySelectorAll("#building-options li")][1].querySelector("button").click());
  await seen("#building-options .owned");
  await settled();
  await visit("shop");
  await press("#building .close");
  await gone("#building");
  await askFor(proc, "owed", firm);
  await page.waitForFunction(() => window.__smView.board.contracts.filter((c) => c.recovery).length === 6);
  await press("#city-btn");
  await seen("#board-list button");
  await settled();
  await visit("city-owed");
  await press("#cityinfo .close");
  await quiet();
  // A menu with its room behind it, and the longest line about what goes on at the door meanwhile (IN-5).
  for (const kind of [0, 2, 3, 1]) {
    await askFor(proc, `house${kind}`, firm);
    await page.waitForFunction((k) => window.__smView.inside?.kind === k, kind, { timeout: LONG });
    await seen("#building");
    await settled();
    await page.waitForFunction(() => window.__smRoom()?.scale > 0, null, { timeout: LONG });
    await visit(`room-${kind}`);
  }
  await askFor(proc, "alertOutside", firm);
  await seen("#building");
  await seen("#outside");
  await settled();
  await visit("door");
  await askFor(proc, "doorClear", firm);
  await gone("#outside");
  // The ship is on its way and its clock stands as long as he is in there; a message comes; he reads City Info; another man of
  // his is stopped in the street; he calls the ship off; the line is cut.
  await page.evaluate(() => window.__smSend({ type: 11, firmId: window.__smDebug.firmId }));
  await seen("#evac-cancel");
  await askFor(proc, "alertOutside", firm);
  await seen("#outside");
  await quiet();
  await settled();
  await visit("room-ship");
  await visit("room-ship-said", { said: true });
  await quiet();
  await press("#city-btn");
  await seen("#board-list button");
  await settled();
  await visit("room-ship-city");
  await press("#cityinfo .close");
  await askFor(proc, "manStopped", firm);
  await seen("#standoff");
  await quiet();
  await settled();
  await visit("room-stopped");
  await visit("room-stopped-said", { said: true });
  await quiet();
  await press("#evac-cancel");
  await gone("#evac");
  await askFor(proc, "alone", firm);
  await askFor(proc, "menAway", firm);
  await gone("#standoff");
  await quiet();
  await press("#city-btn");
  await seen("#board-list button");
  await settled();
  await visit("room-city");
  await press("#cityinfo .close");
  if (wire) {
    wire.drop();
    await seen("#offline");
    await quiet();
    await settled();
    await visit("room-offline");
    wire.mend();
    await gone("#offline");
  }
  await press("#building .close");
  await gone("#building");
  await quiet();

  const drawn = () => page.evaluate(() => window.__smView.agents.find((a) => a.state === 1)?.drawn > 0);
  const draw = async () => {
    // The first press may only warn; the one after that draws, and one too many would holster.
    for (let i = 0; i < 6 && !await drawn(); i++) {
      const asked = await page.evaluate(() => !!document.querySelector("#hand .asking"));
      await press('#hand [data-item="2"]');
      await page.waitForFunction((asked) => window.__smView.agents.find((a) => a.state === 1)?.drawn > 0 || (!asked && document.querySelector("#hand .asking")), asked, { timeout: 5000 }).catch(() => {});
    }
  };
  // In a place with guests in it he has his disruptor at hand, and one of them is in reach (D104).
  await askFor(proc, "guestHouse", firm);
  await seen("#city-btn");
  await press("#city-btn");
  await page.waitForFunction(() => [...document.querySelectorAll("#board-list .job-place")].some((el) => /(right here|akkurat her).*(OPEN|ÅPENT)/.test(el.textContent)), null, { timeout: LONG });
  await page.evaluate(() => [...document.querySelectorAll("#board-list li")].find((li) => /(right here|akkurat her).*(OPEN|ÅPENT)/.test(li.querySelector(".job-place")?.textContent)).querySelector("button").click());
  await press("#cityinfo .close");
  await seen("#begin-btn");
  await press("#begin-btn");
  await seen("#exit-area-btn");
  await askFor(proc, "guestNear", firm);
  await press('#hand [data-item="1"]');
  await page.waitForFunction(() => window.__smAims().some((a) => !a.blocked), null, { timeout: LONG });
  await quiet();
  await settled();
  await visit("guests");
  await quiet();
  await advised("guests");
  // The ring and a guest who runs are both out of the picture, and the place is at its loudest (PI-1). On the smallest screen the two
  // lie the same way and under the buttons there is room for one: that is the guest.
  await askFor(proc, "guestRuns", firm);
  for (const arrow of ["#guest-tip", "#alarm"]) await seen(arrow);
  await settled();
  await visit("guest-runs");
  await askFor(proc, "closesNow", firm);
  await page.waitForFunction(() => /CLOSED|STENGT/.test(document.getElementById("objective").textContent), null, { timeout: LONG });
  await settled();
  await visit("closed");
  await askFor(proc, "guestsLeft", firm);
  await gone("#exit-area-btn");
  await quiet();
  await askFor(proc, "noCharge", firm);
  await draw();
  await quiet();
  await settled();                                       // the picture has eased out
  await visit("drawn");
  await advised("weapon");
  await press('#hand [data-item="2"]');
  await askFor(proc, "standoff", firm);
  await seen("#standoff");
  await settled();
  await visit("standoff");
  await advised("standoff");
  // Ten seconds are over soon: another one for the next picture.
  await askFor(proc, "alone", firm);
  await askFor(proc, "standoff", firm);
  await seen("#standoff");
  await settled();
  await visit("standoff-offline", { show: ["offline"] });
  await draw();
  await seen("#standoff-answer");
  await settled();                                       // a message has come, and the arrow makes way
  await visit("standoff-answered");
  await askFor(proc, "alone", firm);
  await askFor(proc, "custody", firm);
  await seen("#captured");
  await askFor(proc, "patrolAtDoor", firm);
  await askFor(proc, "hotAtHome", firm);
  await page.waitForFunction(() => /too hot|for hett/i.test(document.getElementById("captured-door")?.textContent), null, { timeout: LONG });
  await settled();
  await visit("captured");
  await advised("custody");
  return firm;
}
