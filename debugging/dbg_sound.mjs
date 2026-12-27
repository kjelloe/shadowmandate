// debugging/dbg_sound.mjs — every sound measured without ears (CF-5, S15).
//
//   node debugging/dbg_sound.mjs            # a table; WAV files in ~/.cache/shadowmandate/sound/wav
//   ONLY=siren node debugging/dbg_sound.mjs # the ones whose name holds this
//
// The shipped recipes and the shipped mixer, drawn by an OfflineAudioContext in headless
// Chromium. Peak and RMS (over the time it sounds) in dB of full, after its bus and the
// limiter at the default levels; DC as a share of full; centroid: the middle of its
// spectrum in Hz; high: the share of its power above 4 kHz. Exit 1 on silence, clipping, DC, a hard start
// or a harsh sound.

import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, normalize } from "node:path";
import { launchBrowser } from "../tools/browser.mjs";

const { chromium } = await import("playwright");
const ROOT = new URL("../", import.meta.url).pathname, OUT = join(homedir(), ".cache/shadowmandate/sound/wav");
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

const browser = await launchBrowser(chromium, { headless: true });
let failed = 0;
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async () => {
    const { buildSound, soundSeconds } = await import("/client/js/soundsynth.js"), { buildMixer } = await import("/client/js/soundengine.js");
    const cfg = (await (await fetch("/client/assets/metadata/style_tokens.json")).json()).sound, RATE = 44100;
    const play = async (names, { gain = 1, seconds }) => {
      const ctx = new OfflineAudioContext(1, Math.ceil(RATE * seconds), RATE), mixer = buildMixer(ctx, cfg, cfg.defaults);
      names.forEach((name, i) => {
        const r = cfg.sounds[name], level = ctx.createGain();
        level.gain.value = r.gain * gain; level.connect(mixer.buses[r.bus]);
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
      let all = 0, weighted = 0, high = 0;
      sum.forEach((v, i) => { const hz = (i * RATE) / N; all += v; weighted += v * hz; if (hz > 4000) high += v; });
      return { centroid: weighted / all, high: high / all };
    };
    window.measure = async (names, seconds) => {
      const data = await play(names, { seconds });
      let peak = 0, dc = 0, first = -1, last = 0, jump = 0;
      data.forEach((v, i) => { peak = Math.max(peak, Math.abs(v)); dc += v; });
      data.forEach((v, i) => { if (Math.abs(v) > peak / 100) { if (first < 0) first = i; last = i; } if (i) jump = Math.max(jump, Math.abs(v - data[i - 1])); });
      const part = data.subarray(Math.max(0, first), last + 1), rms = Math.sqrt(part.reduce((s, v) => s + v * v, 0) / part.length);
      return { peak, rms, dc: dc / data.length, seconds: part.length / RATE, start: Math.abs(data[0]), jump, ...spectrum(part), samples: Array.from(data) };
    };
    window.soundList = Object.entries(cfg.sounds).map(([name, r]) => ({ name, bus: r.bus, loop: !!r.loop, seconds: r.loop ? 6 : soundSeconds(r) + 0.3 }));
    window.voices = cfg.voices; window.loops = cfg.loops;
  });
  mkdirSync(OUT, { recursive: true });
  const db = (v) => (v > 0 ? 20 * Math.log10(v) : -Infinity).toFixed(1).padStart(6);
  const line = (name, bus, m) => {
    const bad = [m.peak < 0.003 && "SILENT", m.peak > 0.965 && "CLIPS", Math.abs(m.dc) > 0.004 && "DC", m.start > 0.002 && "HARD START", (m.centroid > 4000 || m.high > 0.45) && "HARSH"].filter(Boolean);
    failed += bad.length;
    console.log(`${name.padEnd(20)} ${bus.padEnd(9)} ${db(m.peak)} ${db(m.rms)} ${m.seconds.toFixed(2).padStart(6)} ${String(Math.round(m.centroid)).padStart(6)} ${(100 * m.high).toFixed(0).padStart(4)}% ${m.dc.toFixed(4).padStart(8)}  ${bad.join(" ")}`);
  };
  console.log(`${"sound".padEnd(20)} ${"bus".padEnd(9)}   peak    rms    sec centre  high       DC`);
  const list = (await page.evaluate(() => window.soundList)).filter((s) => s.name.includes(process.env.ONLY ?? ""));
  for (const s of list) {
    const m = await page.evaluate(([n, sec]) => window.measure([n], sec), [s.name, s.seconds]);
    line(s.name, s.bus + (s.loop ? "~" : ""), m);
    writeFileSync(join(OUT, `${s.name}.wav`), wav(m.samples, 44100));
  }
  if (!process.env.ONLY) {
    // The worst the page can ask for: every place taken by the loudest there is.
    const worst = list.filter((s) => !s.loop).slice(0, 60).map((s) => s.name).filter((n) => /^(shot|hit|fall|ship|hurt|burned|raid|standoff|step\.(road|stone|soft|plate)|captured|alert)/.test(n)).slice(0, 16);
    const all = [...worst, "bed.industrial", "rain", "wind", "murmur", "car", "car", "car", "train", "sign.0", "sign.1", "siren.3", "siren.2", "ship", "evac.beacon"];
    const m = await page.evaluate((n) => window.measure(n, 6), all);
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
