// debugging/dbg_marks.mjs — does every mark stand out from the ground it stands on (specs/11, rule 1)?
// The picture is drawn twice, with the mark and without it: the pixels that differ are the mark, and
// the same pixels of the other picture are the ground behind it. Also a man against his paving.
//
//   node debugging/dbg_marks.mjs                        # LEAST=0.10: the limit (Oklab); exit 1 when a mark is lost
//   CLIENT_DIR=/other/checkout LEVEL=medium …           # any client folder, a lower level

import { openStage, world, placeIn, sixPlaces, NIGHT, DAY, ROOT } from "./six_lib.mjs";
import { roadFeatures, lampReach, setTerrainTokens } from "../client/js/terrain3d.js";
import { createCityLook } from "../client/js/citylook.js";
import { readFileSync } from "node:fs";

const env = process.env, LEAST = Number(env.LEAST ?? 0.10), EDGE = 0.2;
const tokens = JSON.parse(readFileSync(`${ROOT}client/assets/metadata/style_tokens.json`, "utf8"));
setTerrainTokens(tokens.terrain);
const { chromium } = await import("playwright");
const MORE = `window.level = (l) => client.setQuality(l);
const decode = (c) => (c /= 255, c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lab = (p) => { const [r, g, c] = p.map(decode), l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * c), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * c), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.6300 * c);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s]; };
const far = (a, b) => { const [p, q] = [lab(a), lab(b)]; return Math.hypot(...p.map((v, i) => v - q[i])); };
window.against = ({ view, hour, rain, zoom, quarter = 0, want }) => {
  canvas.style.width = "1280px"; canvas.style.height = "720px"; client.resize(); client.stage({ hour, rain });
  if (zoom) client.zoomBy(zoom / client.inspect().shownCells);
  pose(view, quarter, 60);
  const inspect = client.inspect(), draw = inspect.show ?? (() => realRender(seam.scene, seam.camera)), gl = seam.renderer.getContext();
  const take = () => { draw(); const b = new Uint8Array(canvas.width * canvas.height * 4); gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
  const objective = new THREE.Color(want.hex), hide = [];
  eachMesh((o) => {
    if (!o.visible) return;
    const hud = o.userData.role === "hud" || o.userData.role === "keyMark", place = o.renderOrder >= 4 && o.material.isMeshBasicMaterial && o.material.transparent && o.material.color?.getHex() === objective.getHex() || want.place && o.material.isMeshBasicMaterial && o.material.color?.getHex() === objective.getHex();
    if (want.person ? classOf(o) === "operative" : (hud || place) && (want.any || o.material.color.getHex() === objective.getHex())) hide.push(o);
  });
  if (want.person) eachMesh((o) => { if (o.userData.role === "hud") o.visible = false; });
  const on = take(); for (const o of hide) o.visible = false;
  const off = take(); for (const o of hide) o.visible = true;
  const px = [];
  for (let i = 0; i < on.length; i += 4) { const d = Math.abs(on[i] - off[i]) + Math.abs(on[i + 1] - off[i + 1]) + Math.abs(on[i + 2] - off[i + 2]); if (d > 6) px.push([[on[i], on[i + 1], on[i + 2]], [off[i], off[i + 1], off[i + 2]]]); }
  if (px.length < 60) return { n: px.length };
  const light = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b, mean = (l) => [0, 1, 2].map((k) => Math.round(l.reduce((a, p) => a + p[k], 0) / l.length));
  if (want.person) { px.sort((a, b) => light(a[0]) - light(b[0])); const coat = px.slice(0, Math.ceil(px.length * 0.67)); return { n: px.length, coat: light(mean(coat.map((p) => p[0]))), ground: light(mean(px.map((p) => p[1]))) }; }
  // Its core: the paler half of what an edge has mixed is left out, and so is a dark rim.
  const target = [want.hex.slice(1, 3), want.hex.slice(3, 5), want.hex.slice(5, 7)].map((h) => parseInt(h, 16));
  px.sort((a, b) => far(a[0], target) - far(b[0], target));
  const core = px.slice(0, Math.ceil(px.length * 0.4)), each = core.map((p) => far(p[0], p[1])).sort((a, b) => a - b);
  const rim = px.map((p) => p[0]).sort((a, b) => light(a) - light(b)).slice(0, Math.ceil(px.length * 0.15));
  return { n: px.length, rim: far(mean(core.map((p) => p[0])), mean(rim)), mark: mean(core.map((p) => p[0])), ground: mean(core.map((p) => p[1])), apart: far(mean(core.map((p) => p[0])), mean(core.map((p) => p[1]))), worst: each[Math.floor(each.length * 0.1)] };
};`;

// Where he stands: on paving with no lamp by, in the middle of a warm pool and a cool one, and by a sign.
const w = world(1000), { view: base } = placeIn(w, "commercial"), { lamps } = roadFeatures(w.tiles, 64, 1000, tokens.terrain.road);
const styles = (await import("../client/js/terrain3d.js")).TRAIT_STYLES, styleAt = (x, y) => styles[w.districts.traits[w.districts.owner[Math.floor(y) * 64 + Math.floor(x)]]];
const lampsAt = lamps.filter((l) => l.state === "lit").map((l) => { const { ax, az } = lampReach(l); return { ...l, px: l.x + 0.5 + l.dx + ax, pz: l.y + 0.5 + l.dz + az }; });
const inside = (l, s) => l.x > 8 && l.x < 56 && l.y > 8 && l.y < 56 && [-2, 0, 2].every((dx) => [-2, 0, 2].every((dy) => styleAt(l.x + dx, l.y + dy) === s));
const pool = (s, warm) => { const l = lampsAt.find((q) => inside(q, s) && !!q.warm === warm); return [l.px, l.pz]; };
const here = [base.agents[0].x / 256, base.agents[0].y / 256];
const dark = lampsAt.length && (() => { for (let y = 10; y < 54; y++) for (let x = 10; x < 54; x++) if (w.tiles[y * 64 + x] === 1 && inside({ x, y }, "residential") && lampsAt.every((l) => Math.hypot(l.px - x - 0.5, l.pz - y - 0.5) > 0.95)) return [x + 0.5, y + 0.5]; return here; })();
// Where the called-out patrol of picture 2 stands: under a pink sign, beside a lit machine.
const called = sixPlaces()["2"].photo.view.patrols[1], bySign = [called.x + 0.12, called.y + 0.5];
// In a bank of mist: where the noise that citylook.js makes them of is thick at tick 4000, on a street of the port. And beside a park.
const { data: grains, width: grainy } = createCityLook(tokens.look).uniforms.cityNoise.value.image, [windX, windZ] = tokens.look.wind;
const grainAt = (u, v) => { const k = (t) => ((Math.floor(t * grainy) % grainy) + grainy) % grainy; return grains[(k(v) * grainy + k(u)) * 4] / 255; };
const thick = (x, z) => { const d = 400 * 0.018, one = (f, m) => grainAt(x * f - windX * d * m, z * f - windZ * d * m); return one(0.115, 1) * 0.62 + one(0.31, 2.1) * 0.38; };
const misty = (style) => { for (let y = 10; y < 54; y++) for (let x = 10; x < 54; x++) if (w.tiles[y * 64 + x] === 1 && inside({ x, y }, style) && lampsAt.every((l) => Math.hypot(l.px - x - 0.5, l.pz - y - 0.5) > 0.6) && thick(x + 0.5, y + 0.5) > 0.56) return [x + 0.5, y + 0.5]; return null; };
const parkAt = sixPlaces().park.photo.view.agents[0], byPark = [parkAt.x / 256, parkAt.y / 256];
const SPOTS = {
  "dry day": [dark, DAY, 0], "night, no lamp": [dark, NIGHT, 0], "rain, no lamp": [dark, NIGHT, 1],
  "warm pool, homes": [pool("residential", true), NIGHT, 0], "warm pool, shops, rain": [pool("commercial", true), NIGHT, 1], "cool pool, shops": [pool("commercial", false), NIGHT, 0], "cool pool, rain": [pool("commercial", false), NIGHT, 1],
  "mist in the port": [misty("port"), NIGHT, 0], "mist in the port, day": [misty("port"), DAY, 0], "mist in the port, rain": [misty("port"), NIGHT, 1], "beside a park": [byPark, NIGHT, 0],
  "beside a sign": [bySign, NIGHT, 0], "beside a sign, rain": [bySign, NIGHT, 1],
};
const m = tokens.marks;
const at = (x, z) => ({ x: Math.round(x * 256), y: Math.round(z * 256) });
const agent = (p, more = {}) => ({ id: 0, state: 1, ...p, targetX: p.x, targetY: p.y, facing: 6, stance: 1, detection: 0, insideAreaId: -1, insideBuildingId: -1, contractIds: [], drawn: 0, aim: [], protectedTicks: 0, ...more });
const MARKS = {
  "own ring": [m.agentUnseen, (p) => ({ agents: [agent(p)] })], noticed: [m.agentNoticed, (p) => ({ agents: [agent(p, { detection: 1 })] })], burned: [m.agentBurned, (p) => ({ agents: [agent(p, { detection: 2 })] })],
  protected: [m.protected, (p) => ({ agents: [agent(p, { protectedTicks: 500 })] })],
  rival: [m.rival, (p) => ({ agents: [agent({ x: p.x + 200, y: p.y + 200 })], rivals: [{ id: 90, firmId: 1, ...p, facing: 5, state: 1, detection: 0, drawn: 0, protected: 0 }] })],
  "patrol calm": [m.patrol, (p) => ({ agents: [agent({ x: p.x + 200, y: p.y + 200 })], patrols: [{ id: 1, x: p.x >> 8, y: p.y >> 8, offX: 0, offY: 0, facing: 4, alerted: 0, disabled: 0 }] })],
  "patrol alarmed": [m.patrolAlert, (p) => ({ agents: [agent({ x: p.x + 200, y: p.y + 200 })], patrols: [{ id: 1, x: p.x >> 8, y: p.y >> 8, offX: 0, offY: 0, facing: 4, alerted: 1, disabled: 0 }] })],
  objective: [m.objective, (p) => ({ agents: [agent({ x: p.x + 200, y: p.y + 200 }, { contractIds: [1] })], active: [{ id: 1, goalX: p.x >> 8, goalY: p.y >> 8, kind: 0, stage: 0 }] })],
  "aim line": [m.aimClear, (p) => ({ agents: [agent(p, { drawn: 3, aim: [{ kind: "agent", id: 90, cellX: (p.x + 256) >> 8, cellY: p.y >> 8, blocked: null }] })], rivals: [{ id: 90, firmId: 1, x: p.x + 256, y: p.y, facing: 5, state: 1, detection: 0, drawn: 0, protected: 0 }] })],
};
const stage = await openStage(chromium, Number(env.PROBE_PORT ?? 9640), { dir: env.CLIENT_DIR ?? ROOT, more: MORE }), rows = {};
try {
  await stage.page.evaluate(([o, level]) => { window.setup(o); window.level(level); }, [w.setup, env.LEVEL ?? "high"]);
  for (const [spot, [[x, z], hour, rain]] of Object.entries(SPOTS)) {
    const empty = { ...base, rivals: [], patrols: [], civilians: [], active: [], hq: null, buildings: [], sites: [], cameras: [], beams: [], junctions: [], holdingSites: [], rivalHqs: [] };
    for (const [mark, [hex, make]] of Object.entries(MARKS)) rows[`${mark} | ${spot}`] = await stage.page.evaluate((o) => window.against(o), { view: { ...empty, ...make(at(x, z)) }, hour, rain, want: { hex, place: mark === "objective" } });
    rows[`HIMSELF | ${spot}`] = await stage.page.evaluate((o) => window.against(o), { view: { ...empty, agents: [agent(at(x, z))] }, hour, rain, want: { hex: "#000000", person: true } });
    if (stage.state.failure) throw new Error(stage.state.failure);
  }
} finally { await stage.close(); }
let lost = 0;
for (const [name, r] of Object.entries(rows)) {
  if (r.coat !== undefined) { console.log(`${name.padEnd(40)} coat ${r.coat.toFixed(0)}, ground with his shade on it ${r.ground.toFixed(0)}: ${(r.ground - r.coat).toFixed(0)}`); continue; }
  if (r.apart === undefined) { lost++; console.log(`${name.padEnd(40)} NOT FOUND (${r.n} pixels)`); continue; }
  const verdict = r.worst >= LEAST ? "" : r.rim >= EDGE ? "by its edge" : "LOST";
  if (verdict === "LOST") lost++;
  console.log(`${name.padEnd(40)} ${r.apart.toFixed(3)}  worst tenth ${r.worst.toFixed(3)}  from its edge ${r.rim.toFixed(2)}  [${r.mark}] on [${r.ground}]  ${verdict}`);
}
console.log(lost ? `${lost} marks are lost` : "every mark stands out");
process.exitCode = lost ? 1 : 0;
