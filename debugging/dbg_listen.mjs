// debugging/dbg_listen.mjs — the compounds to listen to (IN-7): one file each, as the page would play it at its default settings.
//
//   node debugging/dbg_listen.mjs [folder]     # MP3 files and index.html there, opened straight from disk; needs ffmpeg
//   ONLY=club node debugging/dbg_listen.mjs    # those whose name holds this, and no page
//
// The engine plays the scene, the shipped scene draws it in node, and the shipped client/js/sound.js makes the sound of it in an
// OfflineAudioContext. Nothing is turned up: how loud a hum is against his steps is what is to be judged.
// The guards are sent home, or they would raise the alarm in every second file. Prints the level of each file, in LUFS, and its peak.

import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, normalize } from "node:path";
import { openScene } from "../test/feel_scene.js";
import { makeWorld, placeAgent, RULES } from "../test/helpers.js";
import { apply } from "../engine/reducer.js";
import { CMD_ADVANCE_TICK, CMD_ENTER_AREA, CMD_MOVE, CMD_SET_STANCE } from "../engine/commands.js";
import { placesOf } from "../engine/places.js";
import { buildView } from "../engine/view.js";
import { launchBrowser } from "../tools/browser.mjs";
import { KITS } from "../client/js/interior.js";

const { chromium } = await import("playwright");
const ROOT = new URL("../", import.meta.url).pathname, OUT = process.argv[2] ?? join(homedir(), ".cache/shadowmandate/sound/listen");
const FPS = 30, RATE = 44100, HOURS = RULES.areas.guests.hours, { dayTicks, nightTicks } = RULES.season.dayNight, CYCLE = dayTicks + nightTicks;
const TITLES = { shop: "Shop", restaurant: "Restaurant", depot: "Depot", coldstore: "Cold store", archive: "Archive", laboratory: "Laboratory", club: "Nightclub", bank: "Bank", office: "Office",
  serverhall: "Server hall", clinic: "Clinic", studio: "Film studio", power: "Power station", control: "Control room", metro: "Metro station", store: "Department store", warehouse: "Warehouse" };
const HEAR = {
  shop: ["Fridges humming low. Now and then one shudders, or a drop falls.", "Brighter air and strip lights over the fridges; a till prints now and then."],
  restaurant: ["A cold room somewhere, and a tap that drips into a sink.", "The extractor of the kitchen, a soft chord under it; something sizzles, ice falls at the bar."],
  depot: ["A large draughty hall with an engine note under it; metal ticks as it cools, oil drips."],
  coldstore: ["Fans blowing over ice, steady; ice cracks, a drop falls."],
  archive: ["Almost nothing: dry still air. A shelf creaks, paper settles."],
  laboratory: ["Fume hoods, airy and high, with two thin notes in them; something bubbles."],
  club: ["Amplifiers left on, a dull mains hum; the ice machine behind the bar drops its cubes.", "Dull music, more felt than heard: the only place with a beat. The fog machine breathes."],
  bank: ["A large hushed hall; the vault's works turn over now and then.", "The same hall, wider awake; a machine counts notes."],
  office: ["Air conditioning and strip lights; a copier wakes up, the water cooler gulps, a radiator ticks."],
  serverhall: ["A wall of fans with a whine in it; disks chatter, a relay clicks."],
  clinic: ["A quiet soft ventilation with a mains note; rarely a drop, a tube that flickers.", "Brighter, and a machine that hums up and down; the scanner thumps twice."],
  studio: ["A dead, padded room: faint hiss and a low note; a hot lamp ticks, a tape machine clacks."],
  power: ["The turbine: the deepest and fullest of all; steam lets go, breakers fall."],
  control: ["Consoles: a low hum and a thin high note; radio squelch without a word in it, small relays."],
  metro: ["Draught from the tunnel, rising and falling; drops, metal that ticks. The metro never shuts today, so this is not heard in the game yet.", "The same draught, with the standing trains humming; now and then one lets its air go."],
  store: ["A broad warm ventilation; a screen crackles, the goods lift sets down."],
  warehouse: ["A high hall with wind in it; the racks ping, a dock door rattles."],
};

// A city with such a place. Its patrols and passers-by are left out of the files of the places.
function cityWith(place) {
  for (let seed = 1000; ; seed++) {
    const s = makeWorld({ seed }), at = placesOf(s.sites, s.districts.map((d) => d.trait)), site = s.sites.find((x) => at.get(x.id) === place);
    if (site) return { state: s, site };
  }
}
function timeFor(place, open) {
  const own = HOURS[place];
  if (!own) return Math.trunc(dayTicks / 2);
  for (let mille = 250; mille < 2000; mille += 250) {
    const isOpen = mille >= own.from && mille < own.to;
    if (isOpen === open || place === "metro") return mille < 1000 ? Math.trunc((dayTicks * mille) / 1000) : dayTicks + Math.trunc((nightTicks * (mille - 1000)) / 1000);
  }
  throw new Error(`${place} is never ${open ? "open" : "shut"}`);
}

// What the page got and drew. `script`: { second: (state) => command | null }; `start`: on the street.
async function play(place, { open = false, seconds = 25, script = {}, street = false, each = () => {} }) {
  let { state, site } = cityWith(place), home = site, day = 0;
  const session = { tiles: state.map.cells, districtMap: { owner: state.districtOwner, traits: state.districts.map((d) => d.trait) } };
  const stage = await openScene({ tiles: state.map.cells, size: state.size, districts: session.districtMap });
  // A dry hour of that kind: rain is heard as well, and would be in some files and not in others.
  const dry = (tick) => { state.tick = tick; stage.draw(buildView(state, 0, RULES.detection)); return stage.client.inspect().weather.rain === 0; };
  placeAgent(state, { cellX: home.cellX, cellY: home.cellY });
  while (!dry(timeFor(place, open) + CYCLE * day)) if (++day > 20) throw new Error("it always rains");
  if (!street) state = apply(state, { type: CMD_ENTER_AREA, agentId: 0 });
  const views = [], frames = [];
  for (let n = 0; n < seconds * 10; n++) {
    const wanted = n % 10 === 0 ? script[n / 10]?.(state) : null;
    for (const a of state.areas) a.guards = [];
    state.patrols = [];
    const events = [];
    for (const command of wanted ? [].concat(wanted) : []) { state = apply(state, command); events.push(...state.events); }
    state = apply(state, { type: CMD_ADVANCE_TICK });
    events.push(...state.events);
    each(state, n, events);
    const view = JSON.parse(JSON.stringify(buildView(state, 0, RULES.detection)));
    if (place === "metro" && !open) { for (const s of view.sites) if (s.id === home.id) s.open = 0; for (const a of view.areas) a.guests = []; }
    for (let f = 0; f < FPS / 10; f++) {
      stage.draw(view, 1 / FPS);
      const { looksAt, camera, shownCells, weather, city, areaAt } = stage.client.inspect(), gaits = {};
      for (const key of [...view.agents.map((a) => `agent:${a.id}`), ...view.civilians.map((c) => `civ:${c.id}`), ...view.areas.map((a) => `aself:${a.id}`)]) { const g = stage.client.walker(key); if (g) gaits[key] = { x: g.x, z: g.z, phase: g.phase, going: g.going }; }
      frames.push({ view: n, events: f ? [] : events.filter((e) => e.firmId === 0 || e.agentId === 0), rain: stage.client.rainShown(), gaits, look: { looksAt: { ...looksAt }, areaAt, shownCells, weather: { ...weather }, camera: { matrixWorld: { elements: camera.matrixWorld.elements.slice(0, 3) } },
        city: { traffic: { cars: city.traffic.cars.map((c) => ({ id: c.id, sway: c.sway, now: c.now && { ...c.now } })) } } } });
    }
    for (const a of view.areas) if (views.some((v) => v.areas.some((b) => b.id === a.id))) delete a.tiles;
    views.push(view);
  }
  const { city } = stage.client.inspect();
  return { views, frames, session, seconds, scenery: { lanes: city.traffic.lanes, signs: city.plan.signs.map(({ x, y, z }) => ({ x, y, z })), vents: city.plan.vents } };
}

const walk = (dx, stance = 1) => (state) => {
  const a = state.agents[0], view = buildView(state, 0, RULES.detection).areas[0], { width } = view;
  // As far along the hall as he comes, up to seven cells.
  const free = view.tiles.flatMap((t, i) => (t < 2 ? [{ x: i % width, y: Math.trunc(i / width) }] : [])).filter((c) => Math.abs(c.y - a.areaRow) <= 3 && Math.abs(c.x - a.areaCol) <= 7 && (c.x - a.areaCol) * dx > 0);
  const to = free.sort((p, q) => Math.abs(q.x - a.areaCol) - Math.abs(p.x - a.areaCol))[0] ?? { x: a.areaCol, y: a.areaRow - 4 };
  return [{ type: CMD_SET_STANCE, agentId: 0, stance }, { type: CMD_MOVE, agentId: 0, cellX: to.x, cellY: to.y }];
};
const about = { 7: walk(1), 16: walk(-1) };
const list = [
  ...Object.keys(KITS).flatMap((place) => (HOURS[place] ? [true, false] : [null]).map((open) => ({ place, open, name: `${place}${open === null ? "" : open ? "-open" : "-shut"}`, of: { open: !!open, script: about } }))),
  { name: "walking-in", place: "club", of: { open: true, seconds: 32, street: true, script: { 10: () => ({ type: CMD_ENTER_AREA, agentId: 0 }), 13: walk(1),
    22: (state) => { const a = state.agents[0]; Object.assign(a, { insideAreaId: -1, areaCol: -1, areaRow: -1, route: [], routeIdx: 0 }); return null; } } , each(state, n, events) { if (n === 220) events.push({ type: "areaExited", firmId: 0, agentId: 0 }); } } },
  { name: "alarm", place: "power", of: { seconds: 25, script: about, each(state, n, events) { const area = state.areas[0]; if (n === 120) events.push({ type: "areaAlarm", firmId: 0, areaId: area.id, stage: 1 }); area.alarmStage = n >= 120 ? 1 : 0; } } },
].filter((f) => f.name.includes(process.env.ONLY ?? ""));

const MIME = { js: "text/javascript", json: "application/json", html: "text/html" };
const PAGE = '<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script>';
let scene = "";
const server = createServer((req, res) => {
  const path = normalize(req.url.split("?")[0]);
  if (path === "/" || path === "/scene") { res.setHeader("content-type", path === "/" ? MIME.html : MIME.json); res.end(path === "/" ? PAGE : scene); return; }
  if (path === "/sound" && req.method === "POST") { const parts = []; req.on("data", (d) => parts.push(d)); req.on("end", () => { server.emit("sound", Buffer.concat(parts)); res.end(); }); return; }
  try { const body = readFileSync(join(ROOT, path)); res.setHeader("content-type", MIME[path.split(".").pop()] ?? "text/plain"); res.end(body); } catch { res.statusCode = 404; res.end(); }
});
await new Promise((ok) => server.listen(Number(process.env.PROBE_PORT ?? 0), "127.0.0.1", ok));

mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser(chromium, { headless: true }), levels = new Map();
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => { throw e; });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  for (const { name, place, of } of list) {
    scene = JSON.stringify(await play(place, of));
    const got = new Promise((done) => server.once("sound", done));
    const stats = await page.evaluate(async ({ RATE, FPS }) => {
      const { views, frames, session, seconds, scenery } = await (await fetch("/scene")).json(), tokens = await (await fetch("/client/assets/metadata/style_tokens.json")).json();
      const { createSound } = await import("/client/js/sound.js");
      // A compound's plan came with the first view that had it.
      const tiles = new Map(); for (const v of views) for (const a of v.areas) if (a.tiles) tiles.set(a.id, a.tiles); else a.tiles = tiles.get(a.id);
      let ctx; class Offline extends OfflineAudioContext { constructor() { super(2, RATE * seconds, RATE); ctx = this; } get state() { return "running"; } }
      const on = {}, page = { hidden: false, defaultView: null, addEventListener: (type, fn) => { on[type] = fn; }, querySelectorAll: () => [] };
      let at = 0;
      const sound = createSound({ tokens, t: (k) => k, page, storage: { getItem: () => null, setItem() {} }, Context: Offline, now: () => at * 1000, onError: (e) => { throw e; } });
      on.click({ type: "pointerup" }); sound.screen("world");
      let shown = -1;
      frames.forEach((frame, i) => ctx.suspend(Math.max(0.003, i / FPS)).then(() => {
        at = i / FPS;
        const view = views[frame.view];
        if (frame.view !== shown) { shown = frame.view; sound.heard(view, frame.events, 0); }
        const look = { ...frame.look, city: { traffic: { ...frame.look.city.traffic, lanes: scenery.lanes }, plan: { signs: scenery.signs, vents: scenery.vents } } };
        sound.frame(view, { inspect: () => look, walker: (k) => frame.gaits[k] ?? null, rainShown: () => frame.rain }, session);
        ctx.resume();
      }));
      const buffer = await ctx.startRendering(), [l, r] = [0, 1].map((c) => buffer.getChannelData(c)), both = new Float32Array(l.length * 2);
      l.forEach((v, i) => { both[2 * i] = v; both[2 * i + 1] = r[i]; });
      await fetch("/sound", { method: "POST", body: both.buffer });
      return sound.stats();
    }, { RATE, FPS });
    const pcm = await got, file = join(OUT, `${name}.mp3`), raw = ["-hide_banner", "-f", "f32le", "-ar", String(RATE), "-ac", "2", "-i", "pipe:0"];
    const made = spawnSync("ffmpeg", ["-y", ...raw, "-b:a", "224k", file], { input: pcm, maxBuffer: 1e9 });
    if (made.status !== 0) throw new Error(String(made.stderr).slice(-400));
    const measured = String(spawnSync("ffmpeg", [...raw, "-af", "ebur128", "-f", "null", "-"], { input: pcm, maxBuffer: 1e9 }).stderr);
    const samples = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4), peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    levels.set(name, measured.match(/I:\s+(-?[\d.]+) LUFS/g)?.at(-1) ?? "?");
    console.log(`${name.padEnd(20)} ${levels.get(name).padEnd(20)} peak ${(20 * Math.log10(peak)).toFixed(1)} dB  played ${stats.played}, loops ${stats.loops.join(" ")}`);
  }
} finally { await browser.close(); server.close(); }

if (!process.env.ONLY) {
  const player = (name, label) => `<figure><figcaption>${label}</figcaption><audio controls preload="metadata" src="${name}.mp3"></audio></figure>`;
  const card = (place) => `<section><h3>${TITLES[place]}</h3>${HOURS[place] ? `<div class="two"><div>${player(`${place}-open`, "Open")}<p>${HEAR[place][1]}</p></div><div>${player(`${place}-shut`, "Shut")}<p>${HEAR[place][0]}</p></div></div>`
    : `${player(place, "As it is")}<p>${HEAR[place][0]}</p>`}</section>`;
  const six = Object.keys(HOURS), rest = Object.keys(KITS).filter((p) => !HOURS[p]);
  writeFileSync(join(OUT, "index.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Shadow Mandate: the compounds, to listen to</title>
<style>:root{color-scheme:light dark;--ink:#1d2228;--soft:#5b6570;--ground:#f4f3ef;--card:#fff;--line:#d9d6cd}@media(prefers-color-scheme:dark){:root{--ink:#e6e4de;--soft:#9aa4ae;--ground:#14171b;--card:#1d2227;--line:#333a41}}
body{margin:0 auto;max-width:60rem;padding:1.5rem 1rem 4rem;background:var(--ground);color:var(--ink);font:16px/1.5 system-ui,sans-serif}h1{font-size:1.6rem;margin:0 0 .5rem}h2{margin:2.5rem 0 .75rem;font-size:1.2rem}h3{margin:0 0 .5rem;font-size:1.05rem}
p{margin:.4rem 0 0;color:var(--soft)}header p{max-width:44rem;color:var(--ink)}section{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:1rem;margin:0 0 .75rem}figure{margin:0}figcaption{font-size:.85rem;font-weight:600}audio{width:100%;margin-top:.25rem}
.two{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(17rem,1fr))}.grid{display:grid;gap:.75rem;grid-template-columns:repeat(auto-fit,minmax(20rem,1fr))}.grid section{margin:0}</style>
<header><h1>The compounds, to listen to</h1><p>Each file is what the game plays at its default settings: nothing is turned up. Start with “Walking in” and set the volume so that the street is as loud as you would play it. Then leave the volume alone.
In the file of each place you stand still, walk a few steps from second 7, and back from second 16. Headphones show more than small speakers. Nobody has listened to these before you: they were made by measurement.</p></header>
<h2>In and out, and an alarm</h2>
<section><h3>Walking in</h3>${player("walking-in", "Street, into an open nightclub, and out again")}<p>Second 10: the door. The street should go dull at once and stay behind the wall, without a click. Second 22: the street is back.</p></section>
<section><h3>Alarm in the power station</h3>${player("alarm", "The fullest hum, with the compound’s alarm over it")}<p>Second 12: the warning, then the siren. Both must be clear over the turbine.</p></section>
<h2>Places with hours: open beside shut</h2>${six.map(card).join("\n")}
<h2>The other eleven</h2><div class="grid">${rest.map(card).join("\n")}</div></html>\n`);
  console.log(`\n${join(OUT, "index.html")}`);
}
process.exit(0);
