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
//   SCREEN=sideways-640x360 node tools/mobile_check.mjs   # one of the four, for work on it
//
// Exit 0 = all pass · 1 = failures listed · 2 = playwright missing.

import { spawn } from "node:child_process";
import { launchBrowser } from "./browser.mjs";
import { claimPort } from "./port.mjs";
import { askFor, QUIET } from "./stage.mjs";
import { SCREENS, FAULTS, LEAST_TEXT, readLayout, overTargets, roundTheArrow, setNotch, walkThrough, wireOf } from "./layout.mjs";
import { setTimeout as sleep } from "node:timers/promises";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";

const HEADED = process.env.HEADED === "1";
const PORT = Number(process.env.MOBILE_PORT ?? 8981);
const TAP_MIN = 44;          // S12: >= 44px on coarse pointers

// One player for each screen, and one who has not dropped in.
const screens = SCREENS.filter((s) => !process.env.SCREEN || s.name === process.env.SCREEN);
// The two smallest once more in Norwegian, whose words are longer.
const runs = [...screens.map((s) => ({ ...s, locale: "en-GB" })), ...screens.filter((s) => Math.min(s.width, s.height) === 360).map((s) => ({ ...s, name: `${s.name}, Norwegian`, locale: "nb-NO" }))];
const PEOPLE = runs.length + 1;
const NOTCHED = ["hud", "city-0", "news", "standoff"];     // looked at again with a notch and a home bar

function startServer() {
  const proc = spawn(process.execPath, ["--import", "./tools/stage.mjs", "server/index.js"], {
    env: { ...process.env, PORT: String(PORT), SEED: "4711", SIZE: "64", SEAT_SECRET: QUIET,
      LEDGER_PATH: joinPath(mkdtempSync(joinPath(tmpdir(), "sm-mobile-")), "ledger.json"),
      // So that the one after them is turned away.
      IDENTITIES_PER_ADDRESS: String(PEOPLE),
      TICK_MS: process.env.TICK_MS ?? "250" },
    stdio: ["ignore", "pipe", "pipe", "ipc"],
  });
  const log = [];
  proc.stdout.on("data", (d) => log.push(String(d)));
  proc.stderr.on("data", (d) => log.push(String(d)));
  return { proc, log };
}

async function waitForHealth(timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) return true; } catch { /* not up */ }
    await sleep(200);
  }
  return false;
}

async function main() {
  let chromium;
  try { ({ chromium } = await import("playwright")); }
  catch { console.error("playwright not installed: npm i -D playwright"); process.exit(2); }

  await claimPort(PORT, "MOBILE_PORT");
  const { proc, log } = startServer();
  const failures = [];
  let browser;

  try {
    if (!await waitForHealth()) { console.error("server never healthy:\n" + log.join("")); process.exit(1); }
    const url = `http://127.0.0.1:${PORT}`;
    browser = await launchBrowser(chromium, { headless: !HEADED });

    const checksFor = (name) => (what, ok, detail = "") => {
      if (!ok) failures.push(`[${name}] ${what}${detail ? ` — ${detail}` : ""}`);
      console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail && !ok ? ` — ${detail}` : ""}`);
    };
    const newPhone = async ({ name, width, height }, more = {}) => {
      const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, ...more });
      const page = await ctx.newPage();
      page.on("pageerror", (e) => failures.push(`[${name}] pageerror: ${e.message}`));
      page.setDefaultTimeout(20000);
      return { ctx, page };
    };

    for (const vp of runs) {
      console.log(`\n--- ${vp.name} ---`);
      const inEnglish = vp.locale === "en-GB";
      const check = checksFor(vp.name), { ctx, page } = await newPhone(vp, { locale: vp.locale }), cdp = await ctx.newCDPSession(page);
      const wire = await wireOf(page);
      const total = { text: Infinity, states: 0, controls: 0, overlaps: 0, smallest: Infinity };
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
          const longest = Object.values(JSON.parse(readFileSync("client/i18n/no.json", "utf8"))).filter((x) => /beskyttet i \{0\}/.test(x)).sort((a, b) => b.length - a.length)[0];
          await page.tap("#stance button:nth-child(3)");
          await page.waitForSelector(".toast");
          await advice();
          await page.evaluate((text) => { document.querySelector(".toast").textContent = text; }, longest.replace("{0}", "58"));
          const { places, used, out, messages } = await overTargets(page);
          console.log(`     messages stand ${used.join(", ")}`);
          check("neither the longest message nor the radar covers a target at full range, or him", places === 16 && messages > 0 && !out.length, out.join("; "));
        },
        async mission() { await arrow("with a job running"); await banner(); },
        async down() {
          const said = await page.evaluate(() => ({ pill: document.getElementById("detection").textContent, panel: document.getElementById("down").innerText, idle: ["stance", "hand", "evac-btn", "enter-btn"].filter((id) => document.getElementById(id).checkVisibility()) }));
          check("he lies there: the pill says DOWN, the panel counts, and nothing is offered that does nothing", said.pill === "DOWN" && /police in [12]:\d\d/i.test(said.panel) && /operative|man of yours/i.test(said.panel) && !said.idle.length, JSON.stringify(said));
          await arrowGone();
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
      // The longest line there can be at the top, for every kind of job, in this language.
      const banner = async () => {
        const wrong = await page.evaluate(async (no) => {
          const t = await (await fetch(`i18n/${no ? "no" : "en"}.json`)).json(), q = (id) => document.getElementById(id), was = ["mission-kind", "mission-stage"].map((id) => [id, q(id).textContent]), out = [];
          const kinds = Object.keys(t).filter((k) => k.startsWith("contract.")), stages = [...Object.keys(t).filter((k) => /^stage\.(travel|work|return|handsFull|deadlock)$/.test(k)), "banner.goBegin", "banner.pressBegin", "banner.fetch", "banner.getOut", "banner.hold"];
          for (const k of kinds) for (const s of stages) {
            q("mission-kind").textContent = t[k]; q("mission-stage").textContent = `${t[s].replace("{0}", "2:59")} (+1)`;
            const low = q("mission-banner").getBoundingClientRect().bottom, next = Math.min(q("stance").getBoundingClientRect().top, q("camera").getBoundingClientRect().top), r = q("mission-banner").getBoundingClientRect();
            const beside = [q("hud-state"), q("hud-money")].some((x) => { const b = x.getBoundingClientRect(); return b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom; });
            if (low > next || beside) out.push(`${t[k]} ${t[s]}`);
          }
          for (const [id, text] of was) q(id).textContent = text;
          return out;
        }, !inEnglish);
        check("the line at the top has room for every job at every stage", !wrong.length, wrong.join("; "));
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
        console.log(`     the advice stands ${JSON.stringify(got.used)}`);
        check("advice lies on no target at full range and not on him", !got.out.length && (got.used.null ?? 0) < 8, JSON.stringify(got));
      };
      // Whichever way the objective lies, neither the arrow to it nor its words are over anything.
      // `least`: in what share of the directions it has a place. Under him in a low window stands
      // the standoff, and there is none beside it.
      const arrow = async (when, least = 0.75) => {
        const { shown, steps, out } = await roundTheArrow(page);
        console.log(`     the arrow has a place in ${shown} of ${steps} directions`);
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
        await sleep(600);
        const after = await look();
        check("two fingers zoom, the picture ends on a step, and he does not walk off",
          during.cells < before.cells && steps.includes(after.cells) && after.cells < before.cells && after.walks === before.walks, JSON.stringify({ before, during, after }));
        await page.tap("#zoom-out");
        const back = await look();
        check("the zoom button goes one step the other way", back.cells === steps[steps.indexOf(after.cells) + 1], JSON.stringify(back));
        if (back.cells < before.cells) await page.tap("#zoom-out");
        await touch("touchStart", both(0).slice(0, 1));
        await touch("touchEnd", []);
        await sleep(300);
        check("one finger is an order to walk, when it is lifted", wire.orders === after.walks + 1, `${after.walks} -> ${wire.orders}`);
      };
      // Two fingers on something to read enlarge the page; then the picture lets them get back.
      const enlarge = async () => {
        const scale = () => page.evaluate(() => visualViewport.scale);
        // Two real fingers at a place of the screen that shows `selector`, moved apart or together.
        const pinch = async (selector, from, to) => {
          const at = await page.evaluate(([q, from]) => {
            const v = visualViewport, el = document.querySelector(q), free = (x, y) => el.contains(document.elementFromPoint(v.offsetLeft + x / v.scale, v.offsetTop + y / v.scale));
            for (let y = 40; y < innerHeight - 20; y += 12) for (let x = from + 2; x < innerWidth - from; x += 12) if ([-from, from].every((d) => free(x + d, y))) return { x, y };
            return null;
          }, [selector, from]);
          if (!at) return NaN;
          const both = (d) => [{ x: at.x - d, y: at.y, id: 1 }, { x: at.x + d, y: at.y, id: 2 }], touch = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
          await touch("touchStart", both(from));
          for (let i = 1; i <= 12; i++) await touch("touchMove", both(from + ((to - from) * i) / 12));
          await touch("touchEnd", []);
          await sleep(300);
          return scale();
        };
        const before = await scale(), near = await pinch("#city-body", 45, 130), touch = await page.evaluate(() => getComputedStyle(document.getElementById("view")).touchAction);
        let back = near;
        for (let i = 0; i < 4 && back > 1.01; i++) back = await pinch("#view", 100, 20);
        check("the page can be enlarged with two fingers, and made small again, from the picture too", before === 1 && near > 1.3 && /pinch-zoom|manipulation/.test(touch) && Math.abs(back - 1) < 0.02
          && await page.evaluate(() => getComputedStyle(document.getElementById("view")).touchAction) === "none", JSON.stringify({ before, near, touch, back }));
      };
      const done = await walkThrough(page, proc, url, async (name, { show, tab } = {}) => {
        if (name.startsWith("step-")) check(`${name} has a place`, await page.evaluate(() => document.querySelector("#step:not(.nowhere)")?.checkVisibility() ?? false));
        clear(tab ? `${name} (${tab})` : name, await readLayout(page, { show, tap: TAP_MIN }));
        if (tab) { const at = await chosenTab(); if (!at.inside) check(`the tab ${tab} is in sight when it is chosen`, false, JSON.stringify(at)); }
        if (inEnglish) await also[name]?.(); else if (name === "mission") await banner(); else if (name === "drawn") await advice();
        if (!NOTCHED.includes(name)) return;
        await setNotch(cdp, vp);
        await sleep(300);
        const set = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--safe-b"));
        check("the browser says there is a notch", parseFloat(set) > 0, set);
        clear(`${name}, with a notch`, await readLayout(page, { tap: TAP_MIN }));
        await setNotch(cdp, vp, false);
        await sleep(300);
      }, { tap: true, wire });
      check("every state was reached", done !== undefined && total.states >= 55, `${total.states}`);
      console.log(`${vp.name}: ${total.states} looks, ${total.controls} controls, ${total.overlaps} overlaps, smallest target ${total.smallest}px, smallest letters ${total.text}px`);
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
      await ctx.close();
    }

    // Another visit has no code to show; with every district hot it says so. Then the
    // season ends, which is the longest text the debrief has. On all four screens.
    {
      console.log("\n--- a later visit, on every screen ---");
      const check = checksFor("later visit"), { ctx, page } = await newPhone(SCREENS.at(-1));
      const everywhere = async (what, there) => {
        for (const { name, width, height } of SCREENS) {
          await page.setViewportSize({ width, height });
          await sleep(200);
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
      await ctx.close();
    }

    // Turned away at the door (D79/Q105), in a Norwegian browser on the small phone.
    const { width, height } = SCREENS[1];
    const late = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, locale: "nb-NO" });
    const page = await late.newPage();
    await page.goto(url);
    await page.waitForFunction(() => !document.getElementById("refused").hidden, null, { timeout: 15000 }).catch(() => {});
    const door = await page.evaluate(async () => {
      const el = document.getElementById("refused"), r = el.getBoundingClientRect();
      const texts = await (await fetch("i18n/no.json")).json();
      return { said: el.textContent, ok: el.textContent === texts["reject.too_many_identities"],
        inside: r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth,
        dropIn: document.getElementById("drop-in").disabled, lang: document.documentElement.lang };
    });
    const turned = door.ok && door.inside && door.dropIn && door.lang === "nb";
    console.log(`\n${turned ? "ok  " : "FAIL"} a player who is turned away reads why, in Norwegian, on a page that says it is Norwegian`);
    if (!turned) failures.push(`turned away: ${JSON.stringify(door)}`);
    await late.close();
  } catch (e) {
    failures.push(`harness: ${e.message.split("\n")[0]}`);
  } finally {
    if (browser) await browser.close();
    proc.kill("SIGTERM");
  }

  if (failures.length) {
    console.error("\nMOBILE CHECK FAILED:");
    for (const f of failures) console.error("  - " + f);
    process.exit(1);
  }
  console.log("\nmobile check OK: on four screens nothing lies over anything else, and every target is thumb-sized");
}

main().catch((e) => { console.error(e); process.exit(1); });
