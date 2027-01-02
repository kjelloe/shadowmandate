// client/js/soundsynth.js — a sound from its recipe (CF-5, S15; D46: made in code).
//
// A recipe is a list of parts from the style tokens (`sound.sounds`). A part is a wave or a
// noise, a filter, and either an envelope or, in a loop, a wobble. Works on any audio
// context: the page's, an offline one for the probe, a stand-in for the tests.

import { hash2 } from "./terrain3d.js";

const NOISE_SECONDS = 3, SILENT = 0.0001;

// Noise is kept per context: white, or tilted down by 6 dB (brown) or about half of that (pink).
const kept = new WeakMap();
function noiseBuffer(ctx, kind, seconds) {
  if (!kept.has(ctx)) kept.set(ctx, new Map());
  const mine = kept.get(ctx), key = `${kind} ${seconds}`;
  if (mine.has(key)) return mine.get(key);
  const n = Math.floor(ctx.sampleRate * seconds), fade = Math.floor(ctx.sampleRate * 0.15), raw = new Float32Array(n + fade);
  let low = 0, a = 0, b = 0, c = 0, state = 0x2545f491;
  for (let i = 0; i < raw.length; i++) {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    const w = (state >>> 0) / 2147483648 - 1;
    if (kind === "brown") { low = (low + 0.02 * w) / 1.02; raw[i] = low * 3.5; }
    else if (kind === "pink") { a = 0.997 * a + 0.03 * w; b = 0.963 * b + 0.09 * w; c = 0.57 * c + 0.3 * w; raw[i] = (a + b + c + 0.05 * w) * 1.1; }
    else raw[i] = w;
  }
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate), data = buffer.getChannelData(0);
  let sum = 0;
  // The end runs into the beginning, so a loop has no seam.
  for (let i = 0; i < n; i++) { const t = i / fade; data[i] = i < fade ? raw[i] * Math.sqrt(t) + raw[n + i] * Math.sqrt(1 - t) : raw[i]; sum += data[i]; }
  for (let i = 0; i < n; i++) data[i] -= sum / n;
  mine.set(key, buffer);
  return buffer;
}

export const partSeconds = (p) => (p.at ?? 0) + (p.attack ?? 0.002) + (p.hold ?? 0) + (p.decay ?? 0.1);
export const soundSeconds = (recipe) => Math.max(...recipe.parts.map(partSeconds));

// The parts of one sound, playing into `out` from `when` on. Returns how to turn it
// (`rate`), how to end it, and how many nodes it holds. `turn` makes two of a kind differ.
export function buildSound(ctx, recipe, out, { when = ctx.currentTime, rate = 1, turn = 0 } = {}) {
  const sources = [], nodes = [], tuned = [], loop = !!recipe.loop, seconds = recipe.long ?? NOISE_SECONDS;
  const keep = (n) => { nodes.push(n); return n; };
  recipe.parts.forEach((p, i) => {
    const from = when + (p.at ?? 0), long = (p.attack ?? 0.002) + (p.hold ?? 0) + (p.decay ?? 0.1);
    const vary = 1 + (recipe.vary ?? 0) * (2 * hash2(0x50, turn, i) - 1);
    let source, pitch, base;
    if (p.noise) {
      source = keep(ctx.createBufferSource());
      source.buffer = noiseBuffer(ctx, p.noise, seconds); source.loop = true;
      pitch = source.playbackRate; base = vary * (p.rate ?? 1);
    } else {
      source = keep(ctx.createOscillator());
      source.type = p.wave;
      pitch = source.frequency; base = p.hz[0] * vary;
    }
    pitch.setValueAtTime(base * rate, from);
    if (p.hz?.length > 1) pitch.exponentialRampToValueAtTime(p.hz[1] * vary * rate, from + (p.glide ?? long));
    tuned.push({ pitch, base });

    const level = keep(ctx.createGain());
    let last = source, filter = null;
    if (p.filter) {
      const [type, hz, q = 0.7, to] = p.filter;
      filter = keep(ctx.createBiquadFilter());
      filter.type = type; filter.Q.value = q;
      filter.frequency.setValueAtTime(hz, from);
      if (to) filter.frequency.exponentialRampToValueAtTime(to, from + (p.glide ?? long));
      last.connect(filter); last = filter;
    }
    last.connect(level); level.connect(out);
    if (loop) level.gain.setValueAtTime(p.gain, from);
    else {
      level.gain.setValueAtTime(0, from);
      level.gain.linearRampToValueAtTime(p.gain, from + (p.attack ?? 0.002));
      if (p.hold) level.gain.setValueAtTime(p.gain, from + (p.attack ?? 0.002) + p.hold);
      level.gain.exponentialRampToValueAtTime(SILENT, from + long);
    }
    for (const w of p.wobbles ?? []) {
      const lfo = keep(ctx.createOscillator()), depth = keep(ctx.createGain());
      lfo.type = w.wave ?? "sine"; lfo.frequency.setValueAtTime(w.hz, from);
      depth.gain.setValueAtTime(w.depth, from);
      lfo.connect(depth); depth.connect(w.of === "gain" ? level.gain : w.of === "filter" ? filter.frequency : pitch);
      sources.push(lfo); lfo.start(from);
      if (!loop) lfo.stop(from + long + 0.02);
    }
    sources.push(source);
    if (p.noise) source.start(from, hash2(0x51, turn, i) * (seconds - 0.1)); else source.start(from);
    if (!loop) source.stop(from + long + 0.02);
  });
  return {
    nodes: nodes.length, ends: loop ? Infinity : when + soundSeconds(recipe) + 0.02,
    setRate(r, at, ease) { for (const { pitch, base } of tuned) pitch.setTargetAtTime(base * r, at, ease); },
    stop(at) { for (const s of sources) s.stop(at); },
    free() { for (const n of nodes) n.disconnect(); },
  };
}
