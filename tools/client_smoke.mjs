// tools/client_smoke.mjs — can a REAL browser load the client without errors,
// drop in, and see the world tick? (S12 gate, milestone 7h.)
//
// This catches what node tests structurally cannot: load order, DOM wiring,
// module-graph 404s, CSS that beats [hidden], a renderer that throws, an
// importmap that does not resolve. Every one of the five playtest defects in
// this project was invisible to a green suite and obvious within ten seconds of
// a real page load — that gap is what this file exists to close.
//
//   node tools/client_smoke.mjs           # needs playwright
//   HEADED=1 node tools/client_smoke.mjs  # watch it
//
// Exit 0 = healthy · 1 = FAILURES (listed) · 2 = playwright not installed.

import { spawn } from "node:child_process";
import { launchBrowser } from "./browser.mjs";
import { watchErrors } from "./caught.mjs";
import { pageLoad, saidLoad } from "./page_load.mjs";
import { claimPort, ownWord, untilOurs } from "./port.mjs";
import { setTimeout as sleep } from "node:timers/promises";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";

const HEADED = process.env.HEADED === "1";
const PORT = Number(process.env.SMOKE_PORT ?? 8977), WORD = ownWord();

// The server is a plain `node server/index.js`, so run it as one rather than
// importing it — that is also what the deploy does, so the gate exercises the
// real entry point.
function startServer() {
  const proc = spawn(process.execPath, ["server/index.js"], {
    // TICK_MS: headless SwiftShader cannot render a 10Hz diorama and service
    // automation at the same time, so every interaction queues behind a frame
    // and the gate takes minutes. Slowing wall-clock pacing changes no
    // simulation outcome (the reducer counts ticks, it never reads a clock) and
    // still reproduces the defects this gate exists for — a list that rebuilds
    // per view update rebuilds at any rate.
    env: { ...process.env, PORT: String(PORT), SEED: "4711", COMMIT: WORD,
      LEDGER_PATH: joinPath(mkdtempSync(joinPath(tmpdir(), "sm-smoke-")), "ledger.json"),
      // D26: the render path must handle 128 as well as the 64 default.
      //   SIZE=128 node tools/client_smoke.mjs
      SIZE: process.env.SIZE ?? "64",
      TICK_MS: process.env.TICK_MS ?? "250" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const log = [];
  proc.stdout.on("data", (d) => log.push(String(d)));
  proc.stderr.on("data", (d) => log.push(String(d)));
  return { proc, log };
}

async function main() {
  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    console.error("playwright not installed: npm i -D playwright");
    process.exit(2);
  }

  await claimPort(PORT, "SMOKE_PORT");
  const { proc, log } = startServer();
  const failures = [];
  let browser;
  try {
    if (!await untilOurs(proc, `http://127.0.0.1:${PORT}`, WORD)) {
      console.error("server never became healthy:\n" + log.join(""));
      process.exit(1);
    }
    const url = `http://127.0.0.1:${PORT}`;
    browser = await launchBrowser(chromium, { headless: !HEADED });
    // Small viewport on purpose: headless SwiftShader renders unthrottled rAF
    // frames, and a full-size 3D scene saturates the main thread and starves
    // the click queue. That is a harness artefact, not a client bug (real GPUs
    // vsync), so keep the frames cheap instead of chasing flake.
    const errors = [], context = await browser.newContext({ viewport: { width: 640, height: 360 } });
    await watchErrors(context, (what) => errors.push(what));
    const page = await context.newPage();
    page.on("requestfailed", (r) => errors.push(`404/failed: ${r.url()}`));
    const asked = [];
    page.on("request", (r) => asked.push(new URL(r.url()).pathname));
    page.on("websocket", (s) => asked.push(new URL(s.url()).pathname));

    page.setDefaultTimeout(8000);   // a buried button should fail fast, not after 30s
    await page.goto(url, { waitUntil: "networkidle" });
    if (errors.length) failures.push(`errors at LOAD — ${errors.join(" | ")}`);

    // The splash must be the visible screen. Playtest 1 shipped with a CSS rule
    // that beat [hidden] and stacked every screen at once, so this is a real
    // regression guard, not ceremony.
    const splashVisible = await page.isVisible("#splash");
    if (!splashVisible) failures.push("splash screen is not visible on load");
    let stacked = false;
    for (const hidden of ["dropzone", "debrief", "world"]) {
      if (await page.isVisible(`#${hidden}`)) {
        stacked = true;
        failures.push(`#${hidden} is visible on load — [hidden] is being overridden (playtest-1 defect)`);
      }
    }
    // Bail immediately. With every screen stacked, #drop-in is buried and the
    // click below just times out after 30s with a message about a locator,
    // which buries the actual diagnosis under a harness error.
    if (stacked) {
      console.error("CLIENT SMOKE FAILED (screens are stacked — check the [hidden] rule in style.css):");
      for (const f of failures) console.error("  - " + f);
      process.exit(1);
    }

    // three.js must resolve through the importmap out of /vendor. If this 404s
    // the diorama is silently blank, which cost a whole playtest round.
    const vendorOk = (await page.request.get(`${url}/vendor/three/build/three.module.js`)).ok();
    if (!vendorOk) failures.push("/vendor/three/build/three.module.js did not serve — blank diorama");

    // Drop in, and wait for the world screen the way a player would.
    //
    // A PLAYER PICKS A DISTRICT. This used to click DROP IN and then sit out the
    // picker's 15-second auto-deploy timer — with a wait budget of exactly
    // 60 x 250ms = 15 seconds. Zero margin against the very timer it was waiting
    // for, so the gate was one slow frame from red for as long as it has
    // existed, and it finally tipped when the splash grew a button and a
    // hundred more i18n keys. (The ui gate never flaked because it waits 30s.)
    //
    // Clicking a district is both faster and a REAL input path; the auto-timer
    // is the fallback, not the flow. The budget is 30s regardless, so this is
    // not racing anything.
    await page.click("#drop-in");
    try {
      await page.waitForSelector("#zone-districts li", { timeout: 8000 });
      await page.evaluate(() => document.querySelector("#zone-districts li")?.click());
    } catch {
      // No picker: fall through and let the auto-timer do it. Still a pass if
      // the world arrives — the point is the world, not which path got there.
    }
    let deployed = false;
    for (let i = 0; i < 60 && !deployed; i++) {
      await sleep(500);
      deployed = await page.evaluate(() => window.__smDebug?.screen === "world");
    }
    if (!deployed) {
      const dbg = await page.evaluate(() => window.__smDebug ?? null);
      failures.push(`drop-in never reached the world screen (debug: ${JSON.stringify(dbg)})`);
    } else {
      // A fresh context gets the first piece of advice, and it can be closed (CF-11).
      const advice = await page.waitForFunction(() => window.__smDebug.step === "walk", null, { timeout: 20000 }).then(() => true, () => false);
      await page.evaluate(() => document.getElementById("step-ok").click());
      if (!advice || await page.evaluate(() => window.__smDebug.step === "walk" && !document.getElementById("step").hidden)) failures.push("the first landing gives no advice, or it cannot be closed");
      // The world must actually TICK. A frozen world renders identically to a
      // live one, so compare two samples rather than trusting a single read.
      const t1 = await page.evaluate(() => window.__smDebug.tick);
      await sleep(1500);
      const t2 = await page.evaluate(() => window.__smDebug.tick);
      if (!(t2 > t1)) failures.push(`world is not ticking (tick ${t1} -> ${t2})`);

      // The canvas must have real pixels, and the agent must exist.
      const canvas = await page.evaluate(() => {
        const c = document.getElementById("view");
        return c ? { w: c.width, h: c.height } : null;
      });
      if (!canvas || canvas.w < 2 || canvas.h < 2) {
        failures.push(`diorama canvas has no size: ${JSON.stringify(canvas)}`);
      }
      // One page load is what test/requests.test.js holds the limit of an address against.
      const awaited = pageLoad(), extra = asked.filter((p) => !awaited.includes(p)), never = awaited.filter((p) => !asked.includes(p));
      console.log(`one page load: ${asked.length} requests`);
      if (extra.length || never.length || asked.length !== awaited.length) failures.push(`one page load is not what tools/page_load.mjs says: also asked for ${extra.join(", ") || "nothing"}, never for ${never.join(", ") || "nothing"}, ${asked.length} against ${awaited.length}`);
      if (asked.length !== saidLoad()) failures.push(`RUNNING.md says one page load is ${saidLoad()} requests, and it is ${asked.length}`);

      const agent = await page.evaluate(() => window.__smDebug.agent);
      if (!agent) failures.push("no own agent in the view after drop-in");

      // Every way to draw the city, with a look at the picture: a program that the card refuses leaves an even
      // surface behind, as the pixel look did after the curve came in.
      const looks = [["the highest level", "high", false], ["the middle one", "medium", false], ["the lowest", "low", false], ["the pixel look", "high", true]];
      for (const [name, level, pixels] of looks) {
        const colours = await page.evaluate(([level, pixels]) => window.__smLook(level, pixels), [level, pixels]);
        if (!(colours > 60)) failures.push(`${name} shows no city: ${colours} colours in the picture`);
      }
      await page.evaluate(() => window.__smLook(null, false));
    }

    if (errors.length) failures.push(`runtime errors — ${errors.join(" | ")}`);
  } catch (e) {
    // Collect rather than throw: a timeout here is usually a SYMPTOM of a
    // failure already recorded above, and the recorded one is the useful
    // diagnosis. Losing it to an unhandled throw is how a gate ends up
    // reporting "waiting for locator" instead of "the screens are stacked".
    failures.push(`harness: ${e.message.split("\n")[0]}`);
  } finally {
    if (browser) await browser.close();
    proc.kill("SIGTERM");
  }

  if (failures.length) {
    console.error("CLIENT SMOKE FAILED:");
    for (const f of failures) console.error("  - " + f);
    process.exit(1);
  }
  console.log("client smoke OK: loads clean, one screen visible, vendor three.js serves, drop-in deploys, world ticks");
}

main().catch((e) => { console.error(e); process.exit(1); });
