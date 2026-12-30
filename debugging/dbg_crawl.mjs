// debugging/dbg_crawl.mjs — does the wet ground crawl while the camera walks (NV-2, S15)?
//
//   node debugging/dbg_crawl.mjs                        # CLIENT_DIR=/other/checkout: another client
//   SCREENS=1280x720:high,390x844:medium RAIN=1 …
//
// He walks slowly along a street at night and the client's own camera follows, 60 frames a second, with the
// city's clock standing still, so that nothing changes but the picture's place. The light of points that are
// FIXED TO THE GROUND is read in every frame, between the pixels. What is painted on the ground stays
// what it is; a pattern that crawls, or is finer than the pixels, changes. In steps of 255 from one frame to the next.

import { openStage, sixPlaces, ROOT } from "./six_lib.mjs";

const env = process.env, screens = (env.SCREENS ?? "1280x720:high,390x844:medium").split(","), FRAMES = Number(env.FRAMES ?? 60);
const MORE = `
window.crawl = ({ view, w, h, hour, rain, level, frames, speed }) => {
  client.setQuality(level); canvas.style.width = w + "px"; canvas.style.height = h + "px"; client.resize(); client.stage({ hour, rain });
  const him = view.agents[0], at = (i) => ({ ...view, agents: [{ ...him, y: him.y + i * speed * 256, targetY: him.y + 2560 }], patrols: [], civilians: [], rivals: [] });
  pose(at(0), 0, 60);
  const gl = seam.renderer.getContext(), W = canvas.width, H = canvas.height, px = new Uint8Array(W * H * 4), k = W / w, points = [];
  // Ground the camera sees: a grid round him, and no roof or wall before it.
  const { mass } = client.inspect().city, x0 = him.x / 256, z0 = him.y / 256;
  for (let dx = -1.6; dx <= 1.6; dx += 0.037) for (let dz = -1.6; dz <= 1.6; dz += 0.041) {
    const x = x0 + dx, z = z0 + dz, tile = tileMap.value.image.data[(Math.floor(z) * mapSize.value + Math.floor(x)) * 4];
    if (tile !== Math.round(code("road") * 255) || Math.hypot(dx, dz) < 0.3 || massBefore(mass, x, 0.05, z, Math.PI / 4, Math.PI / 4)) continue;
    points.push({ x, z, last: null, sum: 0, n: 0, most: 0, light: 0 });
  }
  for (let i = 1; i <= frames + 90; i++) {
    clock += 1000 / 60;
    seam.renderer.render = i > 90 ? realRender : () => {};
    client.draw(at(i));
    if (i <= 90) continue;
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const lum = (x, y) => { const o = ((H - 1 - y) * W + x) * 4; return 0.299 * px[o] + 0.587 * px[o + 1] + 0.114 * px[o + 2]; };
    for (const p of points) {
      const s = client.groundOnScreen(p.x, p.z), sx = s.sx * k - 0.5, sy = s.sy * k - 0.5, ix = Math.floor(sx), iy = Math.floor(sy);
      if (ix < 0 || iy < 0 || ix >= W - 1 || iy >= H - 1) { p.last = null; continue; }
      const fx = sx - ix, fy = sy - iy, v = (lum(ix, iy) * (1 - fx) + lum(ix + 1, iy) * fx) * (1 - fy) + (lum(ix, iy + 1) * (1 - fx) + lum(ix + 1, iy + 1) * fx) * fy;
      if (p.last !== null) { const d = Math.abs(v - p.last); p.sum += d; p.n++; p.most = Math.max(p.most, d); p.light += v; }
      p.last = v;
    }
  }
  seam.renderer.render = realRender;
  const seen = points.filter((p) => p.n > frames * 0.7), each = seen.map((p) => p.sum / p.n).sort((a, b) => a - b);
  return { points: seen.length, mean: each.reduce((a, b) => a + b, 0) / each.length, p95: each[Math.floor(each.length * 0.95)], light: seen.reduce((a, p) => a + p.light / p.n, 0) / seen.length };
};`;
const { chromium } = await import("playwright"), stage = await openStage(chromium, Number(env.PROBE_PORT ?? 9690), { dir: env.CLIENT_DIR ?? ROOT, more: `const { massBefore } = await import("/js/cutaway.js");${MORE}` });
try {
  const six = sixPlaces();
  for (const place of ["2", "1"]) {
    await stage.page.evaluate((o) => window.setup(o), six[place].setup);
    for (const screen of screens) {
      const [px, level] = screen.split(":"), [w, h] = px.split("x").map(Number);
      const r = await stage.page.evaluate((o) => window.crawl(o), { view: { ...six[place].photo.view, tick: 4000 }, hour: { dark: 1, dusk: 0 }, rain: Number(env.RAIN ?? 0), w, h, level, frames: FRAMES, speed: 0.2 / 60 });
      if (stage.state.failure) throw new Error(stage.state.failure);
      console.log(`place ${place} ${screen}: a point changes by ${r.mean.toFixed(2)} from frame to frame, 95th ${r.p95.toFixed(2)}, of a light of ${r.light.toFixed(0)} (${r.points} points)`);
    }
  }
} finally { await stage.close(); }
