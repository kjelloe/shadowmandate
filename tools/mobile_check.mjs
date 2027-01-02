// tools/mobile_check.mjs — the touch model, measured (S12, slices 7b and CF-8).
//
// S12 pins a mobile contract: the same client gated on (pointer: coarse), tap targets
// >= 44px, pinch zoom, a persistent stance selector. This measures it on two phones, each
// upright and held sideways, with touch emulation on: in every state a player gets to
// (tools/layout.mjs) no control, pane, pill or radar lies over another one or over the
// operative, nothing is outside the screen, cut off, too small for a thumb, or written in
// letters under 11px.
//
//   node tools/mobile_check.mjs           # needs playwright
//   HEADED=1 node tools/mobile_check.mjs
//   WORKERS=1 node tools/mobile_check.mjs  # one screen after the other (else up to four at once)
//   DRAW=1 node tools/mobile_check.mjs     # with real pictures; only where things are is asked here
//   SCREEN=sideways-640x360 node tools/mobile_check.mjs   # the walks with that in their name
//
// Exit 0 = all pass · 1 = failures listed · 2 = playwright missing.

import { launchBrowser } from "./browser.mjs";
import { claimPort } from "./port.mjs";
import { watchErrors } from "./caught.mjs";
import { crew, pick, reportOf, serve, verdict } from "./crew.mjs";
import { askFor, QUIET } from "./stage.mjs";
import { SCREENS, FAULTS, LEAST_TEXT, readLayout, overTargets, roundTheArrow, setNotch, standsStill, walkThrough, wireOf, withoutPictures } from "./layout.mjs";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const HEADED = process.env.HEADED === "1";
const PORT = Number(process.env.MOBILE_PORT ?? 9020);
const TAP_MIN = 44;          // S12: >= 44px on coarse pointers

// The two smallest once more in Norwegian, whose words are longer.
const runs = [...SCREENS.map((s) => ({ ...s, locale: "en-GB" })), ...SCREENS.filter((s) => Math.min(s.width, s.height) === 360).map((s) => ({ ...s, name: `${s.name}, Norwegian`, locale: "nb-NO" }))];
const longest = Object.values(JSON.parse(readFileSync("client/i18n/no.json", "utf8"))).filter((x) => /beskyttet i \{0\}/.test(x)).sort((a, b) => b.length - a.length)[0].replace("{0}", "58");
const NOTCHED = ["hud", "city-0", "news", "standoff", "evac-city", "evac-city-said", "room-ship", "room-ship-said", "room-ship-city", "room-stopped", "room-stopped-said", "room-city", "room-offline"];     // looked at again with a notch and a home bar
// How often a walk looks. One less, and something is no longer asked: say here why.
const LOOKS = { "en-GB": 89, "nb-NO": 87 };

let chromium;
try { ({ chromium } = await import("playwright")); }
catch { console.error("playwright not installed: npm i -D playwright"); process.exit(2); }

// A server and a browser of its own for one walk, and phones to open in it.
// A new version is announced on all of them (Q185), so that the splash is as full as it can be.
const TOMORROW = `${new Date(Date.now() + 86400000).toISOString().slice(0, 10)}T19:00Z`;
async function phones({ fail, atEnd, index }, people = 0) {
  const server = await serve({ port: PORT + index, fail, env: { SEAT_SECRET: QUIET, IDENTITIES_PER_ADDRESS: String(people), NEW_ERA_AT: TOMORROW, TICK_MS: process.env.TICK_MS ?? "150" } });
  atEnd(server.stop);
  const browser = await launchBrowser(chromium, { headless: !HEADED });
  atEnd(() => browser.close());
  const newPhone = async ({ width, height }, more = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, ...more });
    await watchErrors(ctx, fail);
    if (!HEADED && process.env.DRAW !== "1") await withoutPictures(ctx);
    const page = await ctx.newPage();
    page.setDefaultTimeout(30000);
    return { ctx, page };
  };
  return { server, url: server.url, newPhone };
}

async function oneScreen(vp, tools) {
  const { check, note } = tools, { server: { proc }, url, newPhone } = await phones(tools);
  const inEnglish = vp.locale === "en-GB";
  const { ctx, page } = await newPhone(vp, { locale: vp.locale }), cdp = await ctx.newCDPSession(page);
  const wire = await wireOf(page);
  const visited = new Set(), total = { text: Infinity, states: 0, controls: 0, overlaps: 0, smallest: Infinity };
  const clear = (what, got) => {
    const wrong = FAULTS.filter((k) => got[k].length).map((k) => `${k}: ${got[k].join("; ")}`);
    if (got.sideways) wrong.push("the page scrolls sideways");
    total.states++; total.controls += got.controls; total.overlaps += got.overlaps.length; total.smallest = Math.min(total.smallest, got.smallest ?? Infinity); total.text = Math.min(total.text, got.text);
    check(`${what}: ${got.controls} controls, everything in its own place`, got.controls > 0 && !wrong.length, wrong.join(" | "));
  };
  // What else has to be so in a state, beside its layout.
  const also = {
    // A first visit is the tallest splash there is: it carries the recovery code, which
    // is shown once. The code's words differ in length, so the longest are put in, or
    // this would pass on one run and fail on the next.
    async splash() {
      const longest = await page.evaluate(() => {
        const el = document.getElementById("recovery");
        el.textContent = el.textContent.replace(/[a-z]+(-[a-z]+){3,}/, (code) => code.replace(/[a-z]+/g, "obsidian"));
        return el.textContent.includes("obsidian");
      });
      check("the longest recovery code there can be is put in", longest);
      clear("splash with it", await readLayout(page, { tap: TAP_MIN }));
      const news = await page.evaluate(() => { const el = document.getElementById("new-era"); return el?.checkVisibility() ? el.textContent : ""; });
      check("a new version is announced on it, with its hour", /\d\d:\d\d/.test(news), news);
      const note = await page.evaluate(async () => {
        const el = document.getElementById("sound-note"), said = el.textContent, there = el.checkVisibility();
        const no = await (await fetch("i18n/no.json")).json();
        el.textContent = no["splash.soundOn"].replace("{0}", no["city.title"]).replace("{1}", no["city.tab.settings"]);
        return { said, there };
      });
      check("a first visit is told that sound is on, and where to turn it off", note.there && /^Sound is on\..*CITY INFO, SETTINGS$/.test(note.said), JSON.stringify(note));
      clear("splash with that line in Norwegian", await readLayout(page, { tap: TAP_MIN }));
    },
    async claim() {
      const claim = await page.evaluate(() => ({ said: document.getElementById("claim-error").textContent,
        field: parseFloat(getComputedStyle(document.getElementById("claim-code")).fontSize) }));
      check("a refused code is answered in words, in a field no phone zooms into", /not a recovery code/i.test(claim.said) && claim.field >= 16, JSON.stringify(claim));
    },
    async hud() {
      const mini = await page.evaluate(() => { const r = document.getElementById("minimap").getBoundingClientRect(); return (r.width * r.height) / (innerWidth * innerHeight); });
      check("the radar takes less than a quarter of the screen", mini > 0 && mini < 0.25, `${Math.round(mini * 100)}%`);
      await fingers();
    },
    async "city-12"() {
      const page_ = await page.evaluate(() => { const el = document.getElementById("city-body"); return { inside: el.scrollHeight, room: el.clientHeight, controls: el.querySelectorAll("button, input").length }; });
      check("the settings need no scroll", page_.inside <= page_.room + 1 && page_.controls >= 10, JSON.stringify(page_));
    },
    async drawn() {
      // Real messages: he asks for HURRY, which a drawn weapon refuses, and the longest
      // text there is stands in the place of the refusal.
      await page.tap("#stance button:nth-child(3)");
      await page.waitForSelector(".toast");
      await advice();
      await page.evaluate((text) => { document.querySelector(".toast").textContent = text; }, longest);
      const { places, used, out, messages } = await overTargets(page);
      note(`messages stand ${used.join(", ")}`);
      check("neither the longest message nor the radar covers a target at full range, or him", places === 16 && messages > 0 && !out.length, out.join("; "));
    },
    async "city-running"() {
      const at = await page.evaluate(() => {
        const body = document.getElementById("city-body"), top = body.getBoundingClientRect().top, title = document.getElementById("active-title").getBoundingClientRect();
        return { scrolled: body.scrollTop, title: Math.round(title.top - top), rows: [...document.querySelectorAll("#active-list li")].map((li) => {
          const width = li.getBoundingClientRect().width, text = li.querySelector("span").getBoundingClientRect().width;
          return Math.round((100 * text) / width);
        }) };
      });
      check("what he has just taken is in sight under its heading, though he had scrolled down to it", at.title >= 0, JSON.stringify(at));
      check("and what a running job is has at least three fifths of the row", at.rows.length === 2 && at.rows.every((share) => share >= 60), JSON.stringify(at));
    },
    async mission() { await arrow("with a job running"); await banner(); },
    async down() {
      const said = await page.evaluate(() => ({ pill: document.getElementById("detection").textContent, panel: document.getElementById("down").innerText, idle: ["stance", "hand", "evac-btn", "enter-btn"].filter((id) => document.getElementById(id).checkVisibility()) }));
      check("he lies there: the pill says DOWN, the panel counts, and nothing is offered that does nothing", said.pill === "DOWN" && /police in [12]:\d\d/i.test(said.panel) && /operative|man of yours/i.test(said.panel) && !said.idle.length, JSON.stringify(said));
      await arrowGone();
    },
    async guests() {
      const cut = await page.evaluate(() => [...document.querySelectorAll("#over-view .aim")].filter((el) => el.checkVisibility()).map((el) => [el.textContent, el.getBoundingClientRect()])
        .filter(([, r]) => r.left < 0 || r.right > innerWidth || [...document.querySelectorAll("#hud button")].some((b) => { const q = b.getBoundingClientRect(); return b.checkVisibility() && Math.min(q.right, r.right) - Math.max(q.left, r.left) > 1 && Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 1; })).map(([text]) => text));
      check("what is written at a mark is whole and under no button", !cut.length, cut.join(", "));
    },
    async "guest-runs"() {
      await arrow("in a compound with a guest who runs", 0.6);
      check("and his own figure is known in there, or nothing could keep clear of him", await page.evaluate(() => !!window.__smFigure() && !!window.__smRing()));
    },
    async standoff() { await arrow("in a standoff", 0.5); },
    async news() { await arrow("with every notice up"); },
    async offline() {
      const said = await page.evaluate(() => ({ said: document.getElementById("offline").innerText, toast: document.querySelector(".toast")?.textContent, blocked: document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.id }));
      check("a lost connection is said, with what it means for him, and nothing is blocked", /connection lost.*reconnecting/i.test(said.said) && /2 minutes/.test(said.said) && /not sent/i.test(said.toast) && said.blocked === "view", JSON.stringify(said));
    },
    async "city-0"() {
      await enlarge();
      const free = await page.evaluate(() => {
        const him = window.__smFigure(), pane = document.getElementById("cityinfo").getBoundingClientRect();
        return Math.round(Math.max(pane.left - him.right, pane.top - him.bottom));
      });
      check("he stands well clear of City Info, not at its edge", free >= 40, `${free}px`);
      const strip = await page.evaluate(() => {
        const el = document.getElementById("city-tabs"), tabs = [...el.children];
        const tops = new Set(tabs.map((b) => Math.round(b.getBoundingClientRect().top)));
        return { rows: tops.size, high: el.getBoundingClientRect().height, tabs: tabs.length, first: tabs[0].getAttribute("aria-selected") };
      });
      check("the tabs of City Info are one row, and it opens on the first", strip.rows === 1 && strip.high < 60 && strip.first === "true" && strip.tabs === 13, JSON.stringify(strip));
    },
  };
  // On a phone held sideways the menu has the right half, and what is of use in there stands round the room; the end of the list and the way out are both in reach.
  const beside = async () => {
    const at = await page.evaluate(() => {
      const q = (id) => document.querySelector(id), menu = q("#building").getBoundingClientRect(), list = q("#building-options"), room = window.__smRoom();
      const press = (el) => { const r = el.getBoundingClientRect(), hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return el === hit || el.contains(hit); };
      list.scrollTop = 1e6;
      const last = [...list.querySelectorAll("button")].at(-1);
      const out = { menu: Math.round(menu.left), middle: innerWidth / 2, room: Math.round(room.x + room.scale * Math.max(...room.outline.map(([x]) => x))), radar: q("#minimap").checkVisibility(), evac: q("#evac-btn").checkVisibility(),
        pressed: ["#stance button", "#city-btn", "#zoom-in", "#zoom-out", "#rot-left", "#rot-right", "#building .close"].filter((id) => !press(q(id))), last: press(last) };
      list.scrollTop = 0;
      return out;
    }), low = vp.height < vp.width;
    check(low ? "the menu of a house has the right half and its room the left one, with all he needs in there" : "the menu of a house comes from below", (low ? at.menu > at.middle && at.room <= at.menu : at.menu < 20) && !at.radar && !at.evac && !at.pressed.length && at.last, JSON.stringify(at));
  };
  also["room-1"] = beside;
  const inNorwegian = { mission: () => banner(), drawn: () => advice(), "room-1": beside };
  // With the longest message up from before the look until after it: one lasts four seconds, and a busy machine is slower than that.
  const withMessage = async () => {
    let got, up = false;
    for (let i = 0; i < 8 && !up; i++) {
      await page.evaluate((text) => { window.__smHush(); window.__smSay(text); }, longest);
      await standsStill(page, { forMs: 200 });
      got = await readLayout(page, { tap: TAP_MIN });
      up = await page.evaluate(() => !!document.querySelector(".toast")?.checkVisibility());
    }
    check("a message was up all the while", up);
    return got;
  };
  // The longest line there can be at the top: every kind of job at every stage, at every place in every district, in this language.
  const banner = async () => {
    const wrong = await page.evaluate(async (no) => {
      const t = await (await fetch(`i18n/${no ? "no" : "en"}.json`)).json(), q = (id) => document.getElementById(id), was = ["mission-kind", "mission-stage", "objective"].map((id) => [id, q(id).textContent, q(id).hidden]), out = [];
      const all = (start) => Object.keys(t).filter((k) => k.startsWith(start)).map((k) => t[k]), wide = (list) => [...list].sort((a, b) => b.length - a.length)[0], fill = (s, ...args) => s.replace(/\{(\d)\}/g, (_, i) => args[i]);
      const kinds = all("contract."), fetched = t["contract.recovery"], stages = [...["travel", "work", "return", "handsFull", "deadlock"].map((k) => t[`stage.${k}`]), ...["goBegin", "pressBegin", "fetch", "getOut", "hold"].map((k) => t[`banner.${k}`])].map((s) => `${fill(s, "2:59")} (+1)`);
      const names = all("site.").flatMap((site) => all("in.").map((at) => `${site} ${at}`)), home = all("trait.").flatMap((name) => [fill(t["place.at"], name, fill(t["time.minutes"], "1\u00bd")), fill(t["place.here"], name)]);
      const look = (kind, stage, place) => {
        q("mission-kind").textContent = kind; q("mission-stage").textContent = stage; q("objective").textContent = place; q("objective").hidden = false;
        const r = q("mission-banner").getBoundingClientRect(), next = Math.min(q("stance").getBoundingClientRect().top, q("camera").getBoundingClientRect().top);
        const beside = [q("hud-state"), q("hud-money")].some((x) => { const b = x.getBoundingClientRect(); return b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom; });
        const cut = [...q("mission-banner").children].some((el) => { const b = el.getBoundingClientRect(); return b.left < r.left || b.right > r.right || b.bottom > r.bottom + 1 || el.scrollWidth > el.clientWidth + 1; });
        if (r.bottom > next || beside || cut || r.left < 0 || r.right > innerWidth) out.push(`${kind} | ${stage} | ${place}${r.bottom > next ? ", too high" : ""}${beside ? ", over its neighbours" : ""}${cut ? ", cut" : ""}`);
      };
      // A man who is owed is at no site; whoever goes home with the goods is told the district of his HQ.
      for (const name of names) look(wide(kinds.filter((k) => k !== fetched)), wide(stages), name);
      for (const kind of kinds) for (const stage of stages) for (const place of kind === fetched ? home : [wide(names), wide(home)]) look(kind, stage, place);
      // Inside: which place it is and whether it is open, in the words of a small window.
      for (const kind of [t["banner.noJob"], t["contract.surveillance"], t["contract.extraction"]]) for (const hint of ["fetch", "hold", "getOut"]) for (const site of all("site.")) look(kind, `${t[`banner.${hint}`]} 99%`, fill(t["board.isShut"], site));
      for (const [id, text, hidden] of was) { q(id).textContent = text; q(id).hidden = hidden; }
      return { asked: names.length, out };
    }, !inEnglish);
    check("the line at the top has room for every job at every stage, at each of the seventeen places in each district", wrong.asked === 17 * 6 && !wrong.out.length, `${wrong.asked} names; ${wrong.out.length}: ${wrong.out.slice(0, 6).join("; ")}`);
  };
  const arrowGone = async () => check("and no arrow sends him anywhere", await page.evaluate(() => !document.getElementById("objective-arrow").checkVisibility() && !document.getElementById("objective").checkVisibility()));
  // With a target in every place he may stand in: the advice lies on none, or waits.
  const advice = async () => {
    const got = await page.evaluate(() => {
      window.__smAdvise("weapon");
      const him = window.__smFigure(), tall = him.bottom - him.top, half = tall * 0.4, out = [], used = {};
      for (const [dx, dy] of [[2, 0], [1, 1], [0, 2], [-1, 1], [-2, 0], [-1, -1], [0, -2], [1, -1]]) {
        const { sx, sy } = window.__smNear(dx, dy), box = { left: sx - half, right: sx + half, top: sy - tall, bottom: sy }, at = window.__smPlaceStep([box]);
        used[at] = (used[at] ?? 0) + 1;
        if (!at) continue;
        const r = document.getElementById("step").getBoundingClientRect();
        for (const b of [box, him]) if (b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom) out.push(`${dx},${dy} ${at}`);
      }
      document.getElementById("step-ok").click(); window.__smAdvise(null);
      return { out, used };
    });
    note(`the advice stands ${JSON.stringify(got.used)}`);
    check("advice lies on no target at full range and not on him", !got.out.length && (got.used.null ?? 0) < 8, JSON.stringify(got));
  };
  // Whichever way the objective lies, neither the arrow to it nor its words are over anything.
  // `least`: in what share of the directions it has a place. Under him in a low window stands
  // the standoff, and there is none beside it.
  const arrow = async (when, least = 0.75) => {
    const { shown, steps, out } = await roundTheArrow(page);
    note(`the arrow has a place in ${shown} of ${steps} directions`);
    check(`the arrow and its words lie on nothing ${when}, whichever way it points`, shown >= steps * least && !out.length, `${shown} of ${steps}; ${out.join("; ")}`);
  };
  // Whichever tab is chosen, it is in sight, and so is a piece of what comes next.
  const chosenTab = () => page.evaluate(() => {
    const strip = document.getElementById("city-tabs").getBoundingClientRect(), r = document.querySelector("#city-tabs [aria-selected=true]").getBoundingClientRect();
    return { inside: r.left >= strip.left - 1 && r.right <= strip.right + 1, r: [r.left, r.right], strip: [strip.left, strip.right] };
  });
  // Two fingers: the picture follows them, ends on a step, and nobody is sent walking.
  const fingers = async () => {
    const look = async () => ({ ...await page.evaluate(() => window.__smCamera()), walks: wire.orders });
    const steps = JSON.parse(readFileSync("client/assets/metadata/style_tokens.json", "utf8")).camera.steps;
    const at = { x: vp.width / 2, y: vp.height / 2 }, both = (d) => [{ x: at.x - d, y: at.y, id: 1 }, { x: at.x + d, y: at.y, id: 2 }];
    const touch = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    const before = await look();
    await touch("touchStart", both(20).slice(0, 1));
    await touch("touchStart", both(20));
    for (const d of [24, 28, 32, 36]) await touch("touchMove", both(d));
    const during = await look();
    await touch("touchEnd", []);
    await standsStill(page);
    const after = await look();
    check("two fingers zoom, the picture ends on a step, and he does not walk off",
      during.cells < before.cells && steps.includes(after.cells) && after.cells < before.cells && after.walks === before.walks, JSON.stringify({ before, during, after }));
    await page.tap("#zoom-out");
    const back = await look();
    check("the zoom button goes one step the other way", back.cells === steps[steps.indexOf(after.cells) + 1], JSON.stringify(back));
    if (back.cells < before.cells) await page.tap("#zoom-out");
    await touch("touchStart", both(0).slice(0, 1));
    await touch("touchEnd", []);
    for (let i = 0; i < 40 && wire.orders === after.walks; i++) await sleep(50);
    check("one finger is an order to walk, when it is lifted", wire.orders === after.walks + 1, `${after.walks} -> ${wire.orders}`);
  };
  // Two fingers on something to read enlarge the page; then the picture lets them get back.
  const enlarge = async () => {
    const scale = () => page.evaluate(() => visualViewport.scale);
    const send = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    // Two real fingers at a place of the screen that shows `selector`, moved apart or together. Where the enlarged page lies is up to the browser
    // and to how busy the machine is: it may show nothing but the pane. Then he does what anybody does, and pulls it along with one finger.
    const room = (selector, from) => page.evaluate(([q, from]) => {
      const v = visualViewport, el = document.querySelector(q), free = (x, y) => el.contains(document.elementFromPoint(v.offsetLeft + x / v.scale, v.offsetTop + y / v.scale));
      for (let y = 40; y < innerHeight - 20; y += 12) for (let x = from + 2; x < innerWidth - from; x += 12) if ([-from, from].every((d) => free(x + d, y))) return { x, y };
      return null;
    }, [selector, from]);
    const pull = async (dx, dy) => {
      const from = { x: vp.width / 2 - dx / 2, y: vp.height / 2 - dy / 2, id: 1 };
      await send("touchStart", [from]);
      for (let i = 1; i <= 12; i++) await send("touchMove", [{ ...from, x: from.x + (dx * i) / 12, y: from.y + (dy * i) / 12 }]);
      await send("touchEnd", []);
      await standsStill(page, { forMs: 120 });
    };
    const pinch = async (selector, from, to) => {
      let at = await room(selector, from);
      for (let i = 0; i < 16 && !at && await scale() > 1.01; i++) { await pull(...[[vp.width * 0.8, 0], [0, vp.height * 0.7]][i % 4 === 3 ? 1 : 0]); at = await room(selector, from); }
      if (!at) return null;
      const both = (d) => [{ x: at.x - d, y: at.y, id: 1 }, { x: at.x + d, y: at.y, id: 2 }];
      await send("touchStart", both(from));
      for (let i = 1; i <= 12; i++) await send("touchMove", both(from + ((to - from) * i) / 12));
      await send("touchEnd", []);
      await standsStill(page, { forMs: 120 });
      return scale();
    };
    const before = await scale(), near = await pinch("#city-body", 45, 130), touch = await page.evaluate(() => getComputedStyle(document.getElementById("view")).touchAction);
    let back = near;
    for (let i = 0; i < 4 && back !== null && back > 1.01; i++) back = await pinch("#view", 100, 20);
    check("the page can be enlarged with two fingers, and made small again, from the picture too", before === 1 && near > 1.3 && /pinch-zoom|manipulation/.test(touch) && back !== null && Math.abs(back - 1) < 0.02
      && await page.evaluate(() => getComputedStyle(document.getElementById("view")).touchAction) === "none", JSON.stringify({ before, near, touch, back }));
    // Whatever came of it, the rest of the walk is on a page of its own size.
    if (await scale() > 1.01) await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
  };
  const done = await walkThrough(page, proc, url, async (name, { show, tab, said } = {}) => {
    visited.add(name);
    if (name.startsWith("step-")) check(`${name} has a place`, await page.evaluate(() => document.querySelector("#step:not(.nowhere)")?.checkVisibility() ?? false));
    clear(tab ? `${name} (${tab})` : name, said ? await withMessage() : await readLayout(page, { show, tap: TAP_MIN }));
    if (tab) { const at = await chosenTab(); if (!at.inside) check(`the tab ${tab} is in sight when it is chosen`, false, JSON.stringify(at)); }
    if (inEnglish) await also[name]?.(); else await inNorwegian[name]?.();
    if (!NOTCHED.includes(name)) return;
    await setNotch(cdp, vp);
    // The least room there is: a pane in the dock, a home bar and the longest message, his weapon away.
    if (name === "standoff") await page.evaluate((text) => { window.__smHush(); window.__smSay(text); }, longest);
    await standsStill(page);
    const set = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--safe-b"));
    check("the browser says there is a notch", parseFloat(set) > 0, set);
    if (name === "room-ship") {
      const at = await page.evaluate(async () => {
        const t = await (await fetch(`i18n/${document.documentElement.lang === "nb" ? "no" : "en"}.json`)).json(), stage = document.getElementById("mission-stage"), was = stage.textContent;
        stage.textContent = Object.keys(t).filter((k) => /^(stage|banner)\./.test(k)).map((k) => `${t[k].replace("{0}", "2:59")} (+1)`).sort((a, b) => b.length - a.length)[0];
        const out = { said: stage.textContent, to: Math.round(document.getElementById("mission-banner").getBoundingClientRect().bottom), from: document.getElementById("city-btn").getBoundingClientRect().top };
        stage.textContent = was;
        return out;
      });
      check("beside a notch the longest line at the top ends above CITY INFO", at.said.length > 20 && at.to <= at.from, JSON.stringify(at));
    }
    clear(`${name}, with a notch`, said ? await withMessage() : await readLayout(page, { tap: TAP_MIN }));
    await setNotch(cdp, vp, false);
    await standsStill(page);
  }, { tap: true, wire });
  // A state that has another name now would take what is asked in it along, and nobody would hear of it.
  const never = [...new Set([...Object.keys(also), ...Object.keys(inNorwegian), ...NOTCHED])].filter((name) => !visited.has(name));
  check("every state was reached", done !== undefined && total.states === LOOKS[vp.locale] && !never.length, `${total.states} looks, not ${LOOKS[vp.locale]}; never there: ${never.join(", ") || "none"}`);
  note(`${vp.name}: ${total.states} looks, ${total.controls} controls, ${total.overlaps} overlaps, smallest target ${total.smallest}px, smallest letters ${total.text}px`);
  check(`no letter is under ${LEAST_TEXT}px`, total.text >= LEAST_TEXT, `${total.text}`);

  // The other-tab screen (Q100), by tap.
  const second = await ctx.newPage();
  await second.goto(url);
  await page.waitForFunction(() => !document.getElementById("elsewhere").hidden, null, { timeout: 30000 }).catch(() => {});
  const away = await page.evaluate(() => !document.getElementById("elsewhere").hidden && document.getElementById("cityinfo").hidden);
  check("another tab takes the seat, and this one says so", away);
  clear("the other-tab screen", await readLayout(page, { tap: TAP_MIN }));
  await page.tap("#take-over");
  const back = await page.waitForFunction(() => !document.getElementById("world").hidden, null, { timeout: 30000 }).catch(() => null);
  check("a tap takes the seat back", !!back);
}

// Another visit has no code to show; with every district hot it says so. Then the
// season ends, which is the longest text the debrief has. On all four screens.
async function laterVisit(tools) {
  const { check } = tools, { server: { proc }, url, newPhone } = await phones(tools), { page } = await newPhone(SCREENS.at(-1));
  const everywhere = async (what, there) => {
    for (const { name, width, height } of SCREENS) {
      await page.setViewportSize({ width, height });
      await standsStill(page, { forMs: 120 });
      const got = await readLayout(page, { tap: TAP_MIN }), shown = await page.evaluate(there);
      const wrong = FAULTS.flatMap((k) => got[k].map((x) => `${k}: ${x}`));
      check(`${what} fits ${name}`, shown && !wrong.length && !got.sideways, JSON.stringify({ shown, wrong }));
    }
  };
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForFunction(() => !document.getElementById("recovery").hidden);
  await askFor(proc, "hot");
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => /HOT DISTRICTS/.test(document.getElementById("splash-terminal").textContent)).catch(() => {});
  await everywhere("a splash with hot districts", () => /HOT DISTRICTS/.test(document.getElementById("splash-terminal").textContent) && document.getElementById("recovery").hidden);
  // As if his Firm had gone to somebody else while he was away for a week.
  await page.evaluate(() => { const was = JSON.parse(localStorage.getItem("sm.firm")); localStorage.setItem("sm.firm", JSON.stringify({ ...was, firmId: was.firmId + 1 })); });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => /AWAY FOR A LONG TIME/.test(document.getElementById("splash-terminal").textContent)).catch(() => {});
  await everywhere("a splash that says that his Firm is another one now", () => /Yours is \S.* now/.test(document.getElementById("splash-terminal").textContent));
  await askFor(proc, "seasonEnd");
  await page.waitForFunction(() => !document.getElementById("debrief").hidden, null, { timeout: 30000 }).catch(() => {});
  await everywhere("the end of a season", () => /HAS ENDED/.test(document.getElementById("debrief-terminal").textContent) && !document.getElementById("debrief").hidden);
}

// What the page audit found (2026-12-30). On a line that stands still the choice of a district does not come: the
// page says so, asks again and has a way back. A phone that is turned keeps its advice off him and his ring, and
// what a weapon has to say fits on its button, in both languages. And every shader is compiled, the glow's of the
// highest level too, where a phone does not begin: a program that the card refuses is on the console (caught.mjs).
const LOW = [{ width: 844, height: 390 }, { width: 800, height: 450 }];
async function turnedAndSlow(tools) {
  const { check } = tools, { server: { proc }, url, newPhone } = await phones(tools);
  for (const locale of ["en-GB", "nb-NO"]) {
    const { page, ctx } = await newPhone({ width: 390, height: 844 }, { locale }), fits = async (what) => {
      const got = await readLayout(page, { tap: TAP_MIN }), wrong = FAULTS.flatMap((k) => got[k].map((x) => `${k}: ${x}`));
      check(`${what} fits (${locale})`, !wrong.length && !got.sideways, JSON.stringify(wrong));
    };
    let held = true, asked = 0;
    await page.routeWebSocket(/\/ws$/, (line) => {
      const server = line.connectToServer();
      line.onMessage((raw) => { if (/"type":"dropZones"/.test(raw)) asked++; server.send(raw); });
      server.onMessage((raw) => { if (!(held && /^\{"type":"dropZones"/.test(raw))) line.send(raw); });
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.__smDebug?.firmId !== undefined);
    await page.tap("#drop-in");
    const hint = () => page.evaluate(() => document.getElementById("zone-hint").textContent), texts = await page.evaluate(async (l) => (await fetch(`i18n/${l}.json`)).json(), locale === "nb-NO" ? "no" : "en");
    check(`he is told that the server has been asked (${locale})`, await hint() === texts["dropzone.asking"], await hint());
    await page.waitForFunction((late) => document.getElementById("zone-hint").textContent === late, texts["dropzone.late"], { timeout: 15000 }).catch(() => {});
    check(`and that there is no answer yet, while it is asked again (${locale})`, await hint() === texts["dropzone.late"] && asked >= 2, `${await hint()}, asked ${asked} times`);
    await fits("the choice that does not come");
    await page.setViewportSize(LOW[0]);
    await standsStill(page);
    await fits("the same on its side");
    await page.tap("#zone-back");
    check(`there is a way back (${locale})`, await page.isVisible("#splash") && !(await page.isVisible("#dropzone")));
    await page.tap("#drop-in");
    held = false;
    await page.waitForSelector("#zone-districts li", { timeout: 15000 });
    await fits("the choice that came late");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.tap("#zone-districts li");
    await page.waitForFunction(() => window.__smDebug.step === "walk", null, { timeout: 60000 });

    const firm = await page.evaluate(() => window.__smDebug.firmId), over = () => page.evaluate(() => {
      const step = document.getElementById("step"), a = step.getBoundingClientRect(), meets = (b) => b && a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
      return { shown: step.checkVisibility({ visibilityProperty: true }), him: meets(window.__smFigure()), ring: meets(window.__smRing()), at: step.dataset.at };
    });
    for (const id of ["walk", "job", "patrol", "compound"]) {
      await page.evaluate((id) => window.__smAdvise(id), id);
      const seen = [];
      for (const size of [...LOW, { width: 844, height: 372 }, { width: 844, height: 366 }, { width: 390, height: 844 }, { width: 640, height: 360 }]) {
        await page.setViewportSize(size);
        await standsStill(page);
        seen.push({ ...size, ...await over() });
      }
      check(`turned this way and that, the advice "${id}" lies neither on him nor on his ring (${locale})`, seen.every((s) => !s.shown || (!s.him && !s.ring)) && seen.some((s) => s.shown), JSON.stringify(seen));
    }
    await page.evaluate(() => window.__smAdvise(null));

    // One line for its name and one for its state, whatever that is.
    const linesOf = () => page.evaluate(() => [...document.querySelectorAll("#hand button")].map((b) => { const r = (el) => { const range = document.createRange(); range.selectNodeContents(el); return new Set([...range.getClientRects()].map((q) => Math.round(q.top))).size; }; return { name: b.querySelector(".name").textContent, state: b.querySelector(".state").textContent, lines: r(b.querySelector(".name")) + r(b.querySelector(".state")) }; }));
    for (const size of LOW) {
      const all = [];
      await page.setViewportSize(size);
      for (const scene of [null, "noCharge", "lastCharge"]) {
        if (scene) await askFor(proc, scene, firm);
        await sleep(700);
        all.push(...await linesOf());
      }
      check(`a weapon says its name and its state in two lines at ${size.width}x${size.height} (${locale})`, all.length === 6 && all.every((b) => b.lines === 2), JSON.stringify(all));
    }
    if (locale === "en-GB") for (const [level, pixels] of [["high", false], ["medium", false], ["low", false], ["high", true]]) await page.evaluate(([l, p]) => window.__smLook(l, p), [level, pixels]);
    await ctx.close();
  }
}

// Turned away at the door (D79/Q105), in a Norwegian browser on the small phone.
async function turnedAway(tools) {
  const { url, newPhone } = await phones(tools, 1), { page: first } = await newPhone(SCREENS[1]);
  await first.goto(url);
  await first.waitForFunction(() => !document.getElementById("recovery").hidden);
  const { page } = await newPhone(SCREENS[1], { locale: "nb-NO" });
  await page.goto(url);
  await page.waitForFunction(() => !document.getElementById("refused").hidden, null, { timeout: 15000 }).catch(() => {});
  const door = await page.evaluate(async () => {
    const el = document.getElementById("refused"), r = el.getBoundingClientRect();
    const texts = await (await fetch("i18n/no.json")).json();
    return { said: el.textContent, ok: el.textContent === texts["reject.too_many_identities"],
      inside: r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth,
      dropIn: document.getElementById("drop-in").disabled, lang: document.documentElement.lang };
  });
  tools.check("a player who is turned away reads why, in Norwegian, on a page that says it is Norwegian", door.ok && door.inside && door.dropIn && door.lang === "nb", JSON.stringify(door));
}

const all = [
  ...runs.map((vp) => ({ name: vp.name, run: (tools) => oneScreen(vp, tools) })),
  { name: "a later visit, on every screen", run: laterVisit },
  { name: "a line that stands still, a phone that is turned", run: turnedAndSlow },
  { name: "turned away", run: turnedAway },
], walks = pick(all, process.env.SCREEN, "SCREEN");
await claimPort(PORT, "MOBILE_PORT", walks.length);
const began = Date.now(), { failures, checks } = reportOf(await crew(walks));
console.log(`\n${checks} checks in ${Math.round((Date.now() - began) / 1000)} s`);
if (failures.length) {
  console.error("\nMOBILE CHECK FAILED:");
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}
console.log(`mobile check OK: ${verdict(all, walks, "on four screens nothing lies over anything else, and every target is thumb-sized")}`);
process.exit(0);
