// debugging/dbg_glow_times.mjs — what one picture costs, this client against another, in turns (NV-3, S15).
//
//   SM_GPU=1 BASE=/other/checkout node debugging/dbg_glow_times.mjs       # on the card; without it on the CPU
//   SIZES=1920x1080:high,390x844:medium PLACES=2r,1 ROUNDS=5 …
//
// Milliseconds to draw ONE MORE picture: many of them before the card is waited for, less a few of them, so
// that the way to the card and back falls out. The middle and the least of the rounds: on a busy machine the least says more.

import { openStage, sixPlaces, ROOT } from "./six_lib.mjs";

const env = process.env, FRAMES = Number(env.FRAMES ?? 20), ROUNDS = Number(env.ROUNDS ?? 5), PORT = Number(env.PROBE_PORT ?? 9660);
const sizes = (env.SIZES ?? "1920x1080:high,1920x1080:medium,1920x1080:low,390x844:high,390x844:medium,390x844:low").split(","), stamp = () => new Date().toTimeString().slice(0, 8);
const MORE = `
window.cost1 = ({ view, w, h, hour, rain, level, frames }) => {
  client.setQuality(level); canvas.style.width = w + "px"; canvas.style.height = h + "px"; client.resize(); client.stage({ hour, rain });
  pose(view, 0, 30); client.draw(view);
  const show = client.inspect().show ?? (() => realRender(seam.scene, seam.camera)), gl = seam.renderer.getContext(), one = new Uint8Array(4), out = [];
  const run = (n) => { const t = wallClock(); for (let i = 0; i < n; i++) show(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); return wallClock() - t; };
  run(3);
  for (let i = 0; i < 5; i++) out.push((run(frames + 2) - run(2)) / frames);
  return { ms: out.sort((a, b) => a - b)[2], calls: seam.renderer.info.render.calls, lost: gl.isContextLost() };
};`;
const { chromium } = await import("playwright"), six = sixPlaces(), table = {}, clients = [];
console.log(`on ${stamp()}`);
try {
  const first = await openStage(chromium, PORT, { more: MORE });
  clients.push(["now", first]);
  console.log(`renderer: ${first.renderer}`);
  if (env.BASE) clients.push(["base", await openStage(chromium, PORT + 1, { dir: env.BASE, more: MORE, browser: first.browser })]);
  for (const place of (env.PLACES ?? "2r").split(",")) {
    for (const [, c] of clients) await c.page.evaluate((o) => window.setup(o), six[place].setup);
    for (let r = 0; r < ROUNDS; r++) for (const size of sizes) for (const [name, c] of clients) {
      const [px, level] = size.split(":"), [w, h] = px.split("x").map(Number), { view, hour, rain = 0 } = six[place].photo;
      const got = await c.page.evaluate((o) => window.cost1(o), { view, w, h, hour, rain, level, frames: FRAMES });
      if (got.lost || c.state.failure) throw new Error(`context lost or failed at ${stamp()}: ${c.state.failure}`);
      ((table[`${place} ${size}`] ??= {})[name] ??= []).push(got);
    }
  }
} finally { for (const [, c] of clients.reverse()) await c.close(); console.log(`off ${stamp()}`); }
for (const [size, row] of Object.entries(table)) {
  console.log(size.padEnd(24), Object.entries(row).map(([name, g]) => { const ms = g.map((x) => x.ms).sort((a, b) => a - b); return `${name} ${ms[Math.floor(ms.length / 2)].toFixed(2)} ms (least ${ms[0].toFixed(2)}), ${g[0].calls} calls`; }).join("   |   "));
}
