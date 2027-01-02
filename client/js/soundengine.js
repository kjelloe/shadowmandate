// client/js/soundengine.js — one audio context, four buses, a limiter and a fixed number
// of voices (CF-5, S15). Knows nothing of the game: names of sounds in, sound out.
//
// NOTHING EXISTS BEFORE wake(), which the page calls from a real click or key and only
// while sound is switched on. Until then every request is dropped, not queued.

import { buildSound } from "./soundsynth.js";
import { busGains } from "./soundsettings.js";

const EASE = 0.03, STEP_BACK = 0.2, CLEAR = 18000, STOLEN = 0.012, SAME_STEP = 0.03, FOREVER = 1e6, BUSES = ["ambience", "effects", "interface"];

// Straight up to `knee`, then bending: whatever comes in, no more than `top` goes out.
export function limitCurve(knee = 0.7, top = 0.96, n = 1025) {
  return Float32Array.from({ length: n }, (_, i) => {
    const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x);
    return Math.sign(x) * (a <= knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee)));
  });
}

export function buildMixer(ctx, cfg, settings, behind = false) {
  const { limiter } = cfg, press = ctx.createDynamicsCompressor(), trim = ctx.createGain(), shape = ctx.createWaveShaper(), master = ctx.createGain();
  press.threshold.value = limiter.threshold; press.ratio.value = limiter.ratio; press.knee.value = limiter.knee;
  press.attack.value = limiter.attack; press.release.value = limiter.release;
  trim.gain.value = limiter.trim;                // takes back what the compressor adds by itself
  shape.curve = limitCurve();
  const buses = {}, gains = busGains(settings, cfg, behind);
  // The city goes through one gain more, which only ever fades it in.
  const city = ctx.createGain();
  // What is outside comes through the walls of the house he is in; in the street there are none.
  const dull = ctx.createBiquadFilter(), walls = ctx.createGain();
  dull.type = "lowpass"; dull.Q.value = 0.5; dull.frequency.value = CLEAR;
  city.connect(master);
  for (const name of BUSES) { buses[name] = ctx.createGain(); buses[name].gain.value = gains[name]; buses[name].connect(name === "ambience" ? city : master); }
  dull.connect(walls); walls.connect(buses.ambience);
  master.gain.value = gains.master;
  master.connect(press); press.connect(trim); trim.connect(shape); shape.connect(ctx.destination);
  // Where a recipe goes in: whatever is not of the house he is in, and not a warning, behind the walls.
  const inlet = (recipe) => (recipe.bus === "ambience" && !recipe.indoors ? dull : buses[recipe.bus]);
  const wallsAt = (inside, t, ease) => {
    dull.frequency.setTargetAtTime(inside ? cfg.walls.hz : CLEAR, t, ease);
    walls.gain.setTargetAtTime(inside ? cfg.walls.gain : 1, t, ease);
  };
  return { buses, master, city, inlet, wallsAt, nodes: 10 };
}

export function createSoundEngine({ cfg, settings, Context }) {
  let ctx = null, mixer = null, turn = 0, hidden = false, behind = false, inside = false, now = settings;
  let voices = [];                       // { name, gain, priority, ends, sound, level, side }
  const loops = new Map(), lastAt = new Map(), count = { played: 0, dropped: 0, stolen: 0, most: 0 };
  const ready = () => !!ctx && ctx.state === "running" && now.on;

  function strip(recipe, gain, pan) {
    const level = ctx.createGain(), side = ctx.createStereoPanner();
    level.gain.value = gain; side.pan.value = pan;
    level.connect(side); side.connect(mixer.inlet(recipe));
    return { level, side };
  }
  const drop = (v) => { v.sound.free(); v.level.disconnect(); v.side.disconnect(); };
  function sweep() {
    const t = ctx.currentTime;
    voices = voices.filter((v) => { if (v.ends > t) return true; drop(v); return false; });
    for (const [slot, l] of loops) if (l.ends <= t) { drop(l); loops.delete(slot); }
  }
  // Ends without a click. It keeps its place in the list until it is silent.
  function fade(v, seconds) {
    const t = ctx.currentTime;
    v.level.gain.cancelScheduledValues(t);
    v.level.gain.setTargetAtTime(0, t, seconds / 4);
    v.ends = t + seconds; v.leaving = true;
    v.sound.stop(v.ends);
  }
  // A city that starts, or comes back, comes from nothing: fourteen loops at once were a blow.
  function dawn() {
    const { gain } = mixer.city, t = ctx.currentTime;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(0, t);
    gain.linearRampToValueAtTime(1, t + cfg.fadeIn);
  }
  const weakest = (list) => list.reduce((w, v) => (!w || v.priority < w.priority || (v.priority === w.priority && v.gain < w.gain) ? v : w), null);

  // True when it sounds. A full house gives way to what matters more, else says no.
  function play(name, { gain = 1, pan = 0, rate = 1 } = {}) {
    const recipe = cfg.sounds[name];
    if (!recipe) throw new Error(`no sound "${name}"`);
    if (!ready() || gain * recipe.gain < 0.003) return false;
    const t = ctx.currentTime;
    // The same thing twice in one step counts once.
    if (t - (lastAt.get(name) ?? -1) < SAME_STEP) return false;
    sweep();
    const alive = voices.filter((v) => !v.leaving), mine = { priority: recipe.priority, gain: gain * recipe.gain };
    if (alive.length >= cfg.voices) {
      const w = weakest(alive);
      if (w.priority > mine.priority || (w.priority === mine.priority && w.gain >= mine.gain)) { count.dropped++; return false; }
      fade(w, STOLEN); count.stolen++;
    }
    lastAt.set(name, t);
    const s = strip(recipe, mine.gain, pan), sound = buildSound(ctx, recipe, s.level, { when: t, rate, turn: turn++ });
    voices.push({ name, ...mine, ...s, sound, ends: sound.ends });
    count.played++; count.most = Math.max(count.most, voices.filter((v) => !v.leaving).length);
    return true;
  }

  // What should be sounding all the time from now on: [{ slot, sound, gain, pan, rate }].
  // Whatever is not in the list any more fades out and is taken down.
  function hold(wanted) {
    if (!ctx || (wanted.length && !ready())) return;
    sweep();
    const t = ctx.currentTime, list = wanted.map((w) => ({ ...w, recipe: cfg.sounds[w.sound] })).filter((w) => w.gain * w.recipe.gain >= 0.001)
      .sort((a, b) => b.recipe.priority - a.recipe.priority || b.gain - a.gain).slice(0, cfg.loops);
    const slots = new Set(list.map((w) => w.slot));
    if (list.length && !loops.size) dawn();
    for (const [slot, l] of loops) if (!slots.has(slot) && !l.leaving) fade(l, l.ease * 5);
    for (const w of list) {
      let l = loops.get(w.slot);
      const ease = w.recipe.ease ?? 0.12;
      // Wanted again before it was gone: a later stop takes the place of the earlier one.
      if (l?.leaving) { l.leaving = false; l.ends = Infinity; l.sound.stop(t + FOREVER); }
      if (!l) {
        const s = strip(w.recipe, 0, w.pan ?? 0);
        l = { name: w.sound, ...s, ease, ends: Infinity, sound: buildSound(ctx, w.recipe, s.level, { when: t, rate: w.rate ?? 1, turn: turn++ }) };
        loops.set(w.slot, l);
      } else if (w.rate !== undefined) l.sound.setRate(w.rate, t, ease);
      l.level.gain.setTargetAtTime(w.gain * w.recipe.gain, t, ease);
      l.side.pan.setTargetAtTime(w.pan ?? 0, t, ease);
    }
  }

  function settle() {
    if (!ctx) return;
    const want = !hidden && now.on;
    if (want && ctx.state !== "running") { dawn(); return ctx.resume(); }
    if (!want && ctx.state === "running") return ctx.suspend();
  }
  return {
    play, hold,
    // From a click or a key of the player's, and from nowhere else.
    wake() {
      if (!now.on || !Context) return;
      if (!ctx) { ctx = new Context({ latencyHint: "interactive" }); mixer = buildMixer(ctx, cfg, now, behind); if (inside) mixer.wallsAt(true, 0, EASE); }
      return settle();
    },
    set(next) {
      now = next;
      if (!ctx) return;
      const gains = busGains(now, cfg, behind), t = ctx.currentTime;
      mixer.master.gain.setTargetAtTime(gains.master, t, EASE);
      for (const name of BUSES) mixer.buses[name].gain.setTargetAtTime(gains[name], t, EASE);
      return settle();
    },
    // The city steps back while he reads in a pane.
    behind(pane) {
      if (pane === behind) return;
      behind = pane;
      if (ctx) mixer.buses.ambience.gain.setTargetAtTime(busGains(now, cfg, behind).ambience, ctx.currentTime, STEP_BACK);
    },
    // He has gone into a house, or come out of it: the city stays what it is, and goes dull.
    within(house) {
      if (house === inside) return;
      inside = house;
      if (ctx) mixer.wallsAt(inside, ctx.currentTime, cfg.walls.ease);
    },
    hide(h) { hidden = h; return settle(); },
    awake: ready,
    stats: () => {
      const alive = [...voices, ...loops.values()];
      return { state: ctx?.state ?? "none", voices: voices.length, loops: [...loops.keys()], ...count,
        nodes: mixer ? mixer.nodes + alive.reduce((n, v) => n + v.sound.nodes + 2, 0) : 0 };
    },
  };
}
