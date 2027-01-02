// debugging/dbg_sound.mjs — every sound measured without ears (CF-5, S15).
//
//   node debugging/dbg_sound.mjs            # a table; WAV files in ~/.cache/shadowmandate/sound/wav
//   ONLY=siren node debugging/dbg_sound.mjs # the ones whose name holds this; WAV_DIR: another folder
//
// The shipped recipes and the shipped mixer, drawn by an OfflineAudioContext in headless
// Chromium. Peak and RMS (over the time it sounds) in dB of full, after its bus and the
// limiter at the default levels; DC as a share of full; centroid: the middle of its
// spectrum in Hz; high: the share of its power above 4 kHz; loud: its level as the ear weighs it, dB(A). Exit 1 on
// silence, clipping, DC, a hard start or a harsh sound.
//
// The hum of every compound (IN-7), open and shut, over half a minute, is measured further: a CLICK is a jump in
// it, a SEAM one where its noise begins again, a BEAT a pulse that is no music; and it must lie well under his own steps and under the quietest
// warning, and near the other compounds (the limits in ROOM).

import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, normalize } from "node:path";
import { launchBrowser } from "../tools/browser.mjs";

const { chromium } = await import("playwright");
const ROOT = new URL("../", import.meta.url).pathname, OUT = process.env.WAV_DIR ?? join(homedir(), ".cache/shadowmandate/sound/wav");
const MIME = { js: "text/javascript", json: "application/json", html: "text/html" };
const PAGE = '<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script>';

const server = createServer((req, res) => {
  const path = normalize(req.url.split("?")[0]);
  if (path === "/") { res.setHeader("content-type", MIME.html); res.end(PAGE); return; }
  try {
    const body = readFileSync(join(ROOT, path));
    res.setHeader("content-type", MIME[path.split(".").pop()] ?? "text/plain"); res.end(body);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((ok) => server.listen(Number(process.env.PROBE_PORT ?? 0), "127.0.0.1", ok));

function wav(samples, rate) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), 44 + i * 2));
  return b;
}

// dB(A): how far a hum stays under a step at MOVE and under the quietest warning, and how far two hums may be apart. beat, jump: how far
// one line of its envelope, and one jump of its wave, may stand out from the rest.
const ROOM = { seconds: 30, underStep: 2.5, underWarning: 9, smallUnderWarning: 2, cityUnder: 1.5, apart: 6, beat: 30, jump: 8, seam: 5, music: ["room.club.open"] };
const WARNINGS = ["noticed", "burned", "warn", "alert", "refused", "siren.1", "siren.2"];

const browser = await launchBrowser(chromium, { headless: true });
let failed = 0;
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async () => {
    const { buildSound, soundSeconds } = await import("/client/js/soundsynth.js"), { buildMixer } = await import("/client/js/soundengine.js");
    const cfg = (await (await fetch("/client/assets/metadata/style_tokens.json")).json()).sound, RATE = 44100;
    const play = async (names, { gain = 1, seconds, walls = false }) => {
      const ctx = new OfflineAudioContext(1, Math.ceil(RATE * seconds), RATE), mixer = buildMixer(ctx, cfg, cfg.defaults);
      if (walls) mixer.wallsAt(true, 0, 0.001);
      names.forEach((name, i) => {
        const r = cfg.sounds[name], level = ctx.createGain();
        level.gain.value = r.gain * gain; level.connect(mixer.inlet(r));
        buildSound(ctx, r, level, { when: 0.01, turn: i });
      });
      return (await ctx.startRendering()).getChannelData(0);
    };
    const spectrum = (data) => {
      const N = 4096, sum = new Float64Array(N / 2);
      for (let at = 0; at + N <= Math.max(data.length, N); at += N) {
        const re = new Float64Array(N), im = new Float64Array(N);
        for (let i = 0; i < N; i++) re[i] = (data[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
        for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) [re[i], re[j]] = [re[j], re[i]]; }
        for (let len = 2; len <= N; len *= 2) for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
          const a = (-2 * Math.PI * k) / len, c = Math.cos(a), s = Math.sin(a), p = i + k, q = p + len / 2;
          const x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c;
          re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y;
        }
        for (let i = 1; i < N / 2; i++) sum[i] += re[i] ** 2 + im[i] ** 2;
      }
      let all = 0, weighted = 0, high = 0, ear = 0;
      const a = (f) => (12194 ** 2 * f ** 4 / ((f * f + 20.6 ** 2) * (f * f + 12194 ** 2) * Math.sqrt((f * f + 107.7 ** 2) * (f * f + 737.9 ** 2)))) * 1.2589;
      sum.forEach((v, i) => { const hz = (i * RATE) / N; all += v; weighted += v * hz; if (hz > 4000) high += v; ear += v * a(hz) ** 2; });
      return { centroid: weighted / all, high: high / all, ear: Math.sqrt(ear / all) };
    };
    // How far the largest jump stands out of the usual ones, and the strongest line of its envelope between 0.4 and 8 Hz.
    const standsOut = (data) => {
      let sum = 0, most = 0, n = 0;
      for (let i = 4410; i < data.length - 1; i++) { const d = data[i + 1] - 2 * data[i] + data[i - 1]; sum += d * d; n++; most = Math.max(most, Math.abs(d)); }
      const hop = RATE / 50, env = Array.from({ length: Math.floor(data.length / hop) - 5 }, (_, k) => { let s = 0; for (let i = 0; i < hop; i++) s += data[(k + 5) * hop + i] ** 2; return Math.sqrt(s / hop); });
      const mid = env.reduce((s, v) => s + v, 0) / env.length, lines = [];
      for (let k = Math.ceil(0.4 * env.length / 50); k < 8 * env.length / 50; k++) { let re = 0, im = 0; env.forEach((v, i) => { const a = (2 * Math.PI * k * i) / env.length, w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / env.length); re += (v - mid) * w * Math.cos(a); im += (v - mid) * w * Math.sin(a); }); lines.push(re * re + im * im); }
      return { jump: most / Math.sqrt(sum / n), beat: Math.max(...lines) / (lines.reduce((s, v) => s + v, 0) / lines.length) };
    };
    window.measure = async (names, seconds, { gain = 1, keep = Infinity, hum = false, walls = false } = {}) => {
      const data = await play(names, { seconds, gain, walls });
      let peak = 0, dc = 0, first = -1, last = 0;
      data.forEach((v, i) => { peak = Math.max(peak, Math.abs(v)); dc += v; });
      data.forEach((v, i) => { if (Math.abs(v) > peak / 100) { if (first < 0) first = i; last = i; } });
      const part = data.subarray(Math.max(0, first), last + 1), rms = Math.sqrt(part.reduce((s, v) => s + v * v, 0) / part.length);
      return { peak, rms, dc: dc / data.length, seconds: part.length / RATE, start: Math.abs(data[0]), ...spectrum(part), ...(hum ? standsOut(data) : {}), samples: Array.from(data.subarray(0, Math.min(data.length, keep * RATE))) };
    };
    // The noise of the long loops bare, past its end: under a filter a seam is a dull bump that no jump gives away.
    window.seams = async () => {
      const out = [], met = new Set();
      for (const [name, r] of Object.entries(cfg.sounds)) for (const p of name.startsWith("room.") ? r.parts : []) {
        const key = `${p.noise} ${r.long}`;
        if (!p.noise || met.has(key)) continue;
        met.add(key);
        const ctx = new OfflineAudioContext(1, RATE * (r.long + 3), RATE);
        buildSound(ctx, { loop: true, long: r.long, parts: [{ noise: p.noise, gain: 0.3 }] }, ctx.destination, { when: 0.01 });
        out.push([key, standsOut((await ctx.startRendering()).getChannelData(0)).jump]);
      }
      return out;
    };
    window.soundList = Object.entries(cfg.sounds).map(([name, r]) => ({ name, bus: r.bus, loop: !!r.loop, seconds: r.loop ? 6 : soundSeconds(r) + 0.3 }));
    window.move = cfg.steps.stance[1];
  });
  mkdirSync(OUT, { recursive: true });
  const db = (v) => (v > 0 ? 20 * Math.log10(v) : -Infinity).toFixed(1).padStart(6);
  const line = (name, bus, m, more = []) => {
    const bad = [m.peak < 0.003 && "SILENT", m.peak > 0.965 && "CLIPS", Math.abs(m.dc) > 0.004 && "DC", m.start > 0.002 && "HARD START", (m.centroid > 4000 || m.high > 0.45) && "HARSH", ...more].filter(Boolean);
    failed += bad.length;
    console.log(`${name.padEnd(20)} ${bus.padEnd(9)} ${db(m.peak)} ${db(m.rms)} ${m.seconds.toFixed(2).padStart(6)} ${String(Math.round(m.centroid)).padStart(6)} ${(100 * m.high).toFixed(0).padStart(4)}% ${m.dc.toFixed(4).padStart(8)} ${db(m.rms * m.ear)}  ${bad.join(" ")}`);
  };
  console.log(`${"sound".padEnd(20)} ${"bus".padEnd(9)}   peak    rms    sec centre  high       DC   loud`);
  const all = await page.evaluate(() => window.soundList), list = all.filter((s) => s.name.includes(process.env.ONLY ?? "")), hums = all.filter((s) => s.name.startsWith("room."));
  const loud = (m) => 20 * Math.log10(m.rms * m.ear), small = new Map();
  for (const s of list.filter((s) => !hums.includes(s))) {
    const m = await page.evaluate(([n, sec]) => window.measure([n], sec), [s.name, s.seconds]);
    line(s.name, s.bus + (s.loop ? "~" : ""), m);
    if (s.name.startsWith("in.")) small.set(s.name, loud(m));
    writeFileSync(join(OUT, `${s.name}.wav`), wav(m.samples, 44100));
  }
  if (list.some((s) => hums.includes(s))) {
    const of = async (name, gain) => loud(await page.evaluate(([n, g]) => window.measure([n], 1.5, { gain: g }), [name, gain]));
    const steps = []; for (const s of all.filter((s) => /^step\.(?!other|wet)/.test(s.name))) steps.push(await of(s.name, await page.evaluate(() => window.move)));
    const warnings = []; for (const name of WARNINGS) warnings.push(await of(name, 1));
    const step = Math.min(...steps), warning = Math.min(...warnings);
    const got = []; for (const s of hums) got.push([s, await page.evaluate(([n, sec]) => window.measure([n], sec, { keep: 12, hum: true }), [s.name, ROOM.seconds])]);
    const quietest = Math.min(...got.map(([, m]) => loud(m)));
    console.log(`\nthe compounds; the softest step at MOVE ${step.toFixed(1)} dB(A), the quietest warning ${warning.toFixed(1)}`);
    for (const [s, m] of got) if (list.includes(s)) {
      line(s.name, `jump ${m.jump.toFixed(1)}`, m, [m.jump > ROOM.jump && "CLICK", m.beat > ROOM.beat && !ROOM.music.includes(s.name) && `BEAT ${m.beat.toFixed(0)}`, loud(m) > step - ROOM.underStep && "OVER HIS STEPS", loud(m) > warning - ROOM.underWarning && "OVER A WARNING", loud(m) > quietest + ROOM.apart && "LOUDER THAN THE OTHERS"]);
      writeFileSync(join(OUT, `${s.name}.wav`), wav(m.samples, 44100));
    }
    for (const [noise, jump] of await page.evaluate(() => window.seams())) { if (jump > ROOM.seam) failed++; console.log(`${noise} s, bare: jump ${jump.toFixed(1)}${jump > ROOM.seam ? " SEAM" : ""}`); }
    // What comes through the walls is under every hum, by night, when a district is loudest.
    for (const s of all.filter((s) => s.name.startsWith("bed."))) {
      const l = loud(await page.evaluate((n) => window.measure([n], 6, { walls: true }), s.name));
      if (l > quietest - ROOM.cityUnder) { failed++; console.log(`${s.name} through a wall OVER A HUM: ${l.toFixed(1)}`); } else console.log(`${s.name} through a wall ${l.toFixed(1)}`);
    }
    for (const [name, l] of small) if (l > warning - ROOM.smallUnderWarning) { failed++; console.log(`${name} OVER A WARNING: ${l.toFixed(1)}`); }
    console.log();
  }
  if (!process.env.ONLY) {
    // The worst the page can ask for: every place taken by the loudest there is.
    const worst = list.filter((s) => !s.loop).slice(0, 60).map((s) => s.name).filter((n) => /^(shot|hit|fall|ship|hurt|burned|raid|standoff|step\.(road|stone|soft|plate)|captured|alert)/.test(n)).slice(0, 16);
    const full = [...worst, "bed.industrial", "rain", "wind", "murmur", "car", "car", "car", "train", "sign.0", "sign.1", "siren.3", "siren.2", "ship", "evac.beacon"];
    const m = await page.evaluate((n) => window.measure(n, 6), full);
    line(`${worst.length} voices + 14 loops`, "all", m);
    writeFileSync(join(OUT, "everything.wav"), wav(m.samples, 44100));
    const street = await page.evaluate(() => window.measure(["bed.commercial", "wind", "murmur", "car", "sign.0", "step.stone"], 6));
    line("a commercial street", "all", street);
    writeFileSync(join(OUT, "street.wav"), wav(street.samples, 44100));
  }
  console.log(`\nWAV files in ${OUT}${failed ? `\n${failed} FAULTS` : ""}`);
} finally {
  await browser.close();
  server.close();
}
process.exit(failed ? 1 : 0);
