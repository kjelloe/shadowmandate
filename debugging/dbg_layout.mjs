// debugging/dbg_layout.mjs — every state of the page at every phone size, photographed,
// with what covers what and what is too small to press (CF-8, S12).
//
//   node debugging/dbg_layout.mjs                    # ~/.cache/shadowmandate/layout/*.png
//   SCREEN=sideways-640x360 LABEL=after LOCALE=nb-NO node debugging/dbg_layout.mjs
//   WIDTH=1280 HEIGHT=720 node debugging/dbg_layout.mjs   # a window of any size, no touch
//   NOTCH=1 node debugging/dbg_layout.mjs            # with the safe areas of a phone with a notch
//
// The shipped server, page and socket (tools/layout.mjs). On the CPU.

import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { launchBrowser } from "../tools/browser.mjs";
import { claimPort } from "../tools/port.mjs";
import { readLayout, walkThrough, wireOf, withoutPictures, paintNow, paintNoMore, setNotch, SCREENS, FAULTS } from "../tools/layout.mjs";
import { QUIET } from "../tools/stage.mjs";
import { endsWithUs, tempFolder } from "../tools/scratch.mjs";

const PORT = Number(process.env.PROBE_PORT ?? 8996), LABEL = process.env.LABEL ?? "layout";
const OUT = process.env.OUT ?? join(homedir(), ".cache/shadowmandate/layout"), ROOT = new URL("../", import.meta.url).pathname;
const own = process.env.WIDTH && { name: `window-${process.env.WIDTH}x${process.env.HEIGHT}`, width: Number(process.env.WIDTH), height: Number(process.env.HEIGHT), window: true };
const screens = own ? [own] : SCREENS.filter((s) => !process.env.SCREEN || s.name === process.env.SCREEN);

const { chromium } = await import("playwright");
mkdirSync(OUT, { recursive: true });
await claimPort(PORT, "PROBE_PORT");
const server = endsWithUs(spawn(process.execPath, ["--import", "./tools/stage_door.mjs", "server/index.js"], {
  cwd: ROOT, stdio: ["ignore", "ignore", "inherit", "ipc"],
  env: { ...process.env, PORT: String(PORT), SEED: "4711", TICK_MS: "250", SEAT_SECRET: QUIET, IDENTITIES_PER_ADDRESS: "0",
    LEDGER_PATH: join(tempFolder("layout"), "ledger.json") },
}));
let browser = null;
const table = {};
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch { /* not up yet */ }
    await sleep(200);
  }
  browser = await launchBrowser(chromium);
  for (const screen of screens) {
    const context = await browser.newContext({ viewport: { width: screen.width, height: screen.height }, locale: process.env.LOCALE ?? "en-GB",
      hasTouch: !screen.window, isMobile: !screen.window });
    await withoutPictures(context);                      // painted for the photograph alone
    const page = await context.newPage();
    page.setDefaultTimeout(90000);
    page.on("pageerror", (e) => { console.error("the page reported:", e.message); process.exitCode = 1; });
    if (process.env.NOTCH) await setNotch(await context.newCDPSession(page), screen);
    const wire = await wireOf(page), rows = table[screen.name] = {};
    await walkThrough(page, server, `http://127.0.0.1:${PORT}/`, async (name, { show, tab } = {}) => {
      const got = rows[name] = await readLayout(page, { show });
      console.log(`${screen.name} ${name}${tab ? ` (${tab})` : ""}: ${got.controls} controls, smallest ${got.smallest}, ${got.hints} keys printed`,
        ...FAULTS.filter((k) => got[k].length).map((k) => `\n    ${k}: ${got[k].join("; ")}`), got.sideways ? "\n    scrolls sideways" : "");
      if (process.env.PHOTOS === "0") return;
      const style = show && await page.addStyleTag({ content: show.map((id) => `#${id}[hidden]{display:inline-block !important}`).join("") });
      await paintNow(page);
      await page.screenshot({ path: join(OUT, `${LABEL}-${screen.name}-${name}.png`), timeout: 90000 });
      await paintNoMore(page);
      if (style) await style.evaluate((el) => el.remove());
    }, { wire }).catch((e) => { console.error(`${screen.name} stopped: ${e.message.split("\n")[0]}`); process.exitCode = 1; });
    await context.close();
  }
  writeFileSync(join(OUT, `${LABEL}.json`), JSON.stringify(table, null, 1));
  for (const [name, rows] of Object.entries(table)) {
    const sum = (k) => Object.values(rows).reduce((n, r) => n + r[k].length, 0);
    console.log(`${name}: ${Object.keys(rows).length} states, ${sum("overlaps")} overlaps, ${sum("small")} small, ${sum("outside")} outside, ${sum("cut")} cut off, ${sum("tiny")} in small letters, ${sum("unseen")} not in sight, smallest ${Math.min(...Object.values(rows).map((r) => r.smallest ?? 99))}`);
  }
} finally {
  await browser?.close();
  server.kill();
}
