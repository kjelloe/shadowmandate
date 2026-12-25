// tools/mobile_check.mjs — the touch model, measured (S12, slice 7b).
//
// S12 pins a mobile contract: the same client gated on (pointer: coarse), tap
// targets >= 44px, pinch zoom, a persistent stance selector. None of that was
// ever verified — it was CSS written in good faith and never loaded on a narrow
// viewport. This measures it instead, on two real phone-sized viewports with
// touch emulation on.
//
//   node tools/mobile_check.mjs           # needs playwright
//   HEADED=1 node tools/mobile_check.mjs
//
// Exit 0 = all pass · 1 = failures listed · 2 = playwright missing.

import { spawn } from "node:child_process";
import { launchBrowser } from "./browser.mjs";
import { claimPort } from "./port.mjs";
import { askFor, QUIET } from "./stage.mjs";
import { setTimeout as sleep } from "node:timers/promises";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";

const HEADED = process.env.HEADED === "1";
const PORT = Number(process.env.MOBILE_PORT ?? 8981);
const TAP_MIN = 44;          // S12: >= 44px on coarse pointers

// Two shapes worth caring about: a common modern phone, and a small cheap one.
// The small one is where layout breaks, and it is also the device most likely
// to be compositing in software.
const VIEWPORTS = [
  { name: "phone-390x844", width: 390, height: 844 },
  { name: "small-360x640", width: 360, height: 640 },
];
// The small one held sideways: the splash only. The city has not been laid out for it.
const SIDEWAYS = { name: "sideways-640x360", width: 640, height: 360, splashOnly: true };
const PEOPLE = VIEWPORTS.length + 1;

function startServer() {
  const proc = spawn(process.execPath, ["--import", "./tools/stage.mjs", "server/index.js"], {
    env: { ...process.env, PORT: String(PORT), SEED: "4711", SIZE: "64", SEAT_SECRET: QUIET,
      LEDGER_PATH: joinPath(mkdtempSync(joinPath(tmpdir(), "sm-mobile-")), "ledger.json"),
      // One new player for each viewport, so that the one after them is turned away.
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

    for (const vp of [...VIEWPORTS, SIDEWAYS]) {
      console.log(`\n--- ${vp.name} ---`);
      const check = (name, ok, detail = "") => {
        if (!ok) failures.push(`[${vp.name}] ${name}${detail ? ` — ${detail}` : ""}`);
        console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail && !ok ? ` — ${detail}` : ""}`);
      };

      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: true, isMobile: true, deviceScaleFactor: 2,
      });
      const page = await ctx.newPage();
      page.on("pageerror", (e) => failures.push(`[${vp.name}] pageerror: ${e.message}`));
      page.setDefaultTimeout(15000);
      await page.goto(url, { waitUntil: "networkidle" });

      // A page that scrolls sideways on a phone is broken, full stop.
      const overflowSplash = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
      }));
      check("splash does not scroll horizontally", overflowSplash.scrollW <= overflowSplash.clientW + 1,
        JSON.stringify(overflowSplash));

      // A first visit is the tallest splash there is: it carries the recovery code,
      // which is shown once. The code's words differ in length, so the longest are
      // put in, or this would pass on one run and fail on the next.
      await page.waitForFunction(() => !document.getElementById("recovery").hidden);
      // Whether these are all there and inside the screen, and what is not.
      const outside = (ids) => page.evaluate((names) => names.map((id) => {
        const e = document.getElementById(id), r = e.getBoundingClientRect();
        return { id, box: [r.left, r.top, r.right, r.bottom].map(Math.round), cut: e.scrollWidth > e.clientWidth + 1,
          ok: r.height > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };
      }).filter((p) => !p.ok || p.cut), ids);
      // The title gives way on a screen this low (style.css).
      const SPLASH = [...(vp.height > 480 ? ["wordmark"] : []), "splash-terminal", "drop-in", "splash-city", "claim-open"];
      const longest = await page.evaluate(() => {
        const el = document.getElementById("recovery");
        el.textContent = el.textContent.replace(/[a-z]+(-[a-z]+){3,}/, (code) => code.replace(/[a-z]+/g, "obsidian"));
        return el.textContent.includes("obsidian");
      });
      const missing = await outside([...SPLASH, "recovery"]);
      check("first visit: title, numbers, buttons and recovery code are all inside the screen",
        longest && missing.length === 0, JSON.stringify(missing));

      // Every visible control must be thumb-sized BEFORE we go anywhere.
      const smallOnSplash = await page.evaluate((min) => {
        const out = [];
        for (const el of document.querySelectorAll("button, [role=button], li[data-zone]")) {
          if (el.offsetParent === null) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) continue;
          if (r.height < min || r.width < min) {
            out.push(`${el.id || el.className || el.tagName}=${Math.round(r.width)}x${Math.round(r.height)}`);
          }
        }
        return out;
      }, TAP_MIN);
      check(`splash tap targets >= ${TAP_MIN}px`, smallOnSplash.length === 0, smallOnSplash.join(", "));

      // The way back with a code: by tap, with a refusal on the screen, and back again.
      await page.tap("#claim-open");
      await page.fill("#claim-code", "what was it again");
      await page.tap("#claim-send");
      await page.waitForFunction(() => !document.getElementById("claim-error").hidden);
      const claim = await page.evaluate(() => ({
        said: document.getElementById("claim-error").textContent, field: parseFloat(getComputedStyle(document.getElementById("claim-code")).fontSize),
        low: ["claim-code", "claim-send", "claim-back"].filter((id) => document.getElementById(id).getBoundingClientRect().height < 44),
        scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }));
      const lost = await outside(["claim-code", "claim-error", "claim-send", "claim-back"]);
      check("the recovery code can be typed in, and a refusal is inside the screen", /not a recovery code/i.test(claim.said)
        && lost.length === 0 && claim.low.length === 0 && claim.scroll <= 1 && claim.field >= 16, JSON.stringify({ claim, lost }));
      await page.tap("#claim-back");
      check("BACK goes back to the splash", await page.evaluate(() => !document.getElementById("splash").hidden && document.getElementById("claim").hidden));

      if (vp.splashOnly) {
        // Another visit has no code to show; with every district hot it says so, on all
        // three screens.
        await askFor(proc, "hot");
        await page.reload({ waitUntil: "networkidle" });
        await page.waitForFunction(() => /HOT DISTRICTS/.test(document.getElementById("splash-terminal").textContent)).catch(() => {});
        for (const { name, width, height } of [...VIEWPORTS, vp]) {
          await page.setViewportSize({ width, height });
          const said = await page.evaluate(() => /HOT DISTRICTS/.test(document.getElementById("splash-terminal").textContent)
            && document.getElementById("recovery").hidden);
          const out = await outside(height > 480 ? ["wordmark", ...SPLASH] : SPLASH);
          check(`a later visit with hot districts fits ${name}`, said && out.length === 0, JSON.stringify({ said, out }));
        }
        await ctx.close();
        continue;
      }

      // Drop in and check the world HUD, which is the screen that actually has
      // to survive a small viewport.
      await page.tap("#drop-in");
      let deployed = false;
      for (let i = 0; i < 60 && !deployed; i++) {
        await sleep(500);
        deployed = await page.evaluate(() => window.__smDebug?.screen === "world");
      }
      check("drop-in works by TAP (not just click)", deployed);

      if (deployed) {
        const overflowWorld = await page.evaluate(() => ({
          scrollW: document.documentElement.scrollWidth,
          clientW: document.documentElement.clientWidth,
        }));
        check("world does not scroll horizontally",
          overflowWorld.scrollW <= overflowWorld.clientW + 1, JSON.stringify(overflowWorld));

        const smallInWorld = await page.evaluate((min) => {
          const out = [];
          for (const el of document.querySelectorAll("#hud button, #stance button, #hud [role=button]")) {
            if (el.offsetParent === null) continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) continue;
            if (r.height < min || r.width < min) {
              out.push(`${el.id || el.textContent.trim().slice(0, 12)}=${Math.round(r.width)}x${Math.round(r.height)}`);
            }
          }
          return out;
        }, TAP_MIN);
        check(`HUD tap targets >= ${TAP_MIN}px`, smallInWorld.length === 0, smallInWorld.join(", "));

        // The hand (WH-1) is there on a phone too, and the two sides of the HUD
        // do not run into each other.
        const sides = await page.evaluate(() => {
          const box = (id) => document.getElementById(id).getBoundingClientRect();
          return { hand: document.querySelectorAll("#hand button").length, left: box("hud-left").right, right: box("hud-right").left };
        });
        check("the hand's buttons are on screen beside the rest", sides.hand === 2 && sides.left <= sides.right, JSON.stringify(sides));

        // The minimap must not eat the screen on a small device.
        const mini = await page.evaluate(() => {
          const el = document.getElementById("minimap");
          const r = el.getBoundingClientRect();
          return { w: r.width, h: r.height, vw: window.innerWidth, vh: window.innerHeight };
        });
        const miniFrac = (mini.w * mini.h) / (mini.vw * mini.vh);
        check("minimap takes less than a quarter of the screen", miniFrac < 0.25,
          `${Math.round(mini.w)}x${Math.round(mini.h)} = ${Math.round(miniFrac * 100)}% of viewport`);

        // Nothing in the HUD may sit off-screen where a thumb cannot reach it.
        const offscreen = await page.evaluate(() => {
          const out = [];
          for (const el of document.querySelectorAll("#hud-left, #hud-right, #stance, #hand, #protection, #city-btn, #minimap")) {
            if (el.offsetParent === null) continue;
            const r = el.getBoundingClientRect();
            if (r.right > window.innerWidth + 1 || r.bottom > window.innerHeight + 1
              || r.left < -1 || r.top < -1) {
              out.push(`${el.id}=[${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
            }
          }
          return out;
        });
        check("no HUD element sits off-screen", offscreen.length === 0,
          `${offscreen.join(" ")} (viewport ${vp.width}x${vp.height})`);

        // The board is the pane a player opens most. It folded into City Info
        // (owner-ruled 2026-08-29) and is its DEFAULT tab, so opening City Info
        // opens the board. It must still fit and scroll on a phone.
        // internally rather than pushing the page sideways.
        await page.evaluate(() => document.getElementById("city-btn")?.click());
        await sleep(800);
        const board = await page.evaluate(() => {
          const el = document.getElementById("cityinfo");
          if (el.hidden) return null;
          const r = el.getBoundingClientRect();
          return {
            left: r.left, right: r.right, top: r.top, bottom: r.bottom,
            vw: window.innerWidth, vh: window.innerHeight,
            scrollW: document.documentElement.scrollWidth,
            clientW: document.documentElement.clientWidth,
          };
        });
        check("board overlay opens", board !== null);
        if (board) {
          check("board overlay fits the viewport horizontally",
            board.left >= -1 && board.right <= board.vw + 1,
            `left=${Math.round(board.left)} right=${Math.round(board.right)} vw=${board.vw}`);
          check("open board does not cause horizontal scroll",
            board.scrollW <= board.clientW + 1, `${board.scrollW} > ${board.clientW}`);
          const rowsSmall = await page.evaluate((min) => {
            const out = [];
            for (const el of document.querySelectorAll("#board-list button")) {
              const r = el.getBoundingClientRect();
              if (r.height < min) out.push(`row=${Math.round(r.width)}x${Math.round(r.height)}`);
            }
            return out;
          }, TAP_MIN);
          check(`board rows >= ${TAP_MIN}px tall`, rowsSmall.length === 0, rowsSmall.join(", "));
        }

        // The other-tab screen (Q100), over the board that was open, by tap.
        const second = await ctx.newPage();
        await second.goto(url);
        const pane = () => page.evaluate(() => {
          const box = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
          const button = document.getElementById("take-over"), [l, t, r, b] = box(button);
          return {
            shown: !document.getElementById("elsewhere").hidden, board: !document.getElementById("cityinfo").hidden,
            boxes: [...document.querySelectorAll("#elsewhere > *")].map(box), button: [r - l, b - t],
            onTop: document.elementFromPoint((l + r) / 2, (t + b) / 2) === button,
            scrollW: document.documentElement.scrollWidth, vw: window.innerWidth, vh: window.innerHeight,
          };
        });
        let away = await pane();
        for (let i = 0; i < 60 && !away.shown; i++) { await sleep(250); away = await pane(); }
        check("the other-tab screen fits, with a thumb-sized button nothing covers",
          away.shown && !away.board && away.onTop && away.button.every((n) => n >= TAP_MIN) && away.scrollW <= away.vw + 1
            && away.boxes.every(([l, t, r, b]) => l >= 0 && t >= 0 && r <= away.vw && b <= away.vh), JSON.stringify(away));
        await page.tap("#take-over");
        let back = false;
        for (let i = 0; i < 60 && !back; i++) {
          await sleep(250);
          back = await page.evaluate(() => !document.getElementById("world").hidden);
        }
        check("a tap takes the seat back", back);
        await second.close();
      }
      await ctx.close();
    }

    // Turned away at the door (D79/Q105), in a Norwegian browser on the small phone.
    const { width, height } = VIEWPORTS.at(-1);
    const late = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, locale: "nb-NO" });
    const page = await late.newPage();
    await page.goto(url);
    await page.waitForFunction(() => !document.getElementById("refused").hidden, null, { timeout: 15000 }).catch(() => {});
    const door = await page.evaluate(async () => {
      const el = document.getElementById("refused"), r = el.getBoundingClientRect();
      const texts = await (await fetch("i18n/no.json")).json();
      return { said: el.textContent, ok: el.textContent === texts["reject.too_many_identities"],
        inside: r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth,
        dropIn: document.getElementById("drop-in").disabled };
    });
    const turned = door.ok && door.inside && door.dropIn;
    console.log(`\n${turned ? "ok  " : "FAIL"} a player who is turned away reads why, in Norwegian`);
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
  console.log("\nmobile check OK: the viewports fit, tap targets are thumb-sized, overlays reachable");
}

main().catch((e) => { console.error(e); process.exit(1); });
