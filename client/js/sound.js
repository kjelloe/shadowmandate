// client/js/sound.js — the sound of the game, put together (CF-5, S12, S15). main.js tells
// it which screen is up, what a view brought and when a frame was drawn; the rest is
// decided in soundcues.js (what happened) and soundbed.js (what is always there).
//
// It only ever reads: the scene through inspect() and walker(), the view as it came.

import { createSoundEngine } from "./soundengine.js";
import { readSoundSettings, writeSoundSettings } from "./soundsettings.js";
import { buildSoundPanel } from "./soundpanel.js";
import { earOf, hear } from "./soundspace.js";
import { walkersIn, footfalls, cuesFor } from "./soundcues.js";
import { bedFor, farCues, roomCues, districtAt, surfaceUnder, roomOf, openOf } from "./soundbed.js";
import { areaView } from "./models.js";
import { hourAt } from "./atmosphere.js";

// Browsers count these as "the player has done something". A finger going down is none.
const GESTURES = ["pointerup", "keydown", "click"];
const BED_EVERY = 100, STEP_GAP = 160, OWN_SHOT = 1500;      // milliseconds
// Panels that have a sound of their own, or that open because something happened.
const SPEAK_FOR_THEMSELVES = ["standoff", "captured", "evac"];

export function createSound({ tokens, t, panel = null, page = globalThis.document, storage = globalThis.localStorage,
  Context = globalThis.AudioContext, now = () => performance.now(), onSettings = () => {}, onError = () => {} }) {
  const cfg = tokens.sound;
  let settings = readSoundSettings(storage, cfg.defaults), broken = false, relabel = () => {};
  const engine = createSoundEngine({ cfg, settings, Context });

  let screen = "splash", prev = null, bedAt = -1e9, farTick = null, eye = null, scene = null, hovering = false, shotAt = -1e9, room = null;
  const steps = new Map(), held = new Map();

  // Sound is the least of the game: when it breaks it says so once and is gone.
  const guard = (fn) => (...args) => {
    if (broken) return undefined;
    try { return fn(...args); } catch (err) { broken = true; try { engine.hold([]); } catch { /* it is the engine */ } onError(err); return undefined; }
  };
  const failed = (p) => p?.catch?.(() => { /* the browser said not now; the next click asks again */ });

  function placed(cue) {
    if (cue.who === undefined && cue.x === undefined) return { gain: 1, pan: 0 };
    const at = cue.who === undefined ? cue : scene?.walker(cue.who);
    return at && eye ? hear(eye, at.x, at.z, cfg.reach.cue) : null;
  }

  // A view and the events it came with.
  function heard(view, events, firmId) {
    const cues = view ? cuesFor(prev, view, events, firmId) : [];
    prev = view;
    if (!engine.awake()) return;
    for (const cue of cues) {
      // His own shot has been heard when he fired it.
      if (cue.shot && now() - shotAt < OWN_SHOT) { shotAt = -1e9; continue; }
      const at = placed(cue);
      if (at) engine.play(cue.sound, at);
    }
  }

  // What lies on the floor before what it is made of.
  const floorUnder = (x, z) => { const { lies, floor } = room.floorAt(x, z); return cfg.steps.floors[lies] ?? cfg.steps.floors[floor]; };

  // The house he is in: the same one for as long as he is in it.
  function enter(view, session, look) {
    const area = areaView(view)?.area ?? null;
    if (!area) { room = null; return null; }
    if (room?.id !== area.id) room = { id: area.id, ...roomOf(area, view, session.districtMap, look.areaAt) };
    return area;
  }

  function walk(view, session, weather) {
    const at = now();
    for (const w of walkersIn(view, cfg.steps)) {
      const gait = scene.walker(w.key);
      if (!gait) continue;
      const feet = footfalls(gait.phase), last = steps.get(w.key);
      if (!last) { steps.set(w.key, { feet, at: -1e9, seen: at }); continue; }
      last.seen = at;
      if (gait.going < 0.3 || feet < last.feet) last.feet = feet;
      if (feet === last.feet || at - last.at < STEP_GAP) continue;
      last.feet = feet; last.at = at;
      const from = hear(eye, gait.x, gait.z, w.own ? cfg.reach.cue : cfg.reach.steps), indoors = !!room;
      const under = indoors ? floorUnder(gait.x, gait.z) : surfaceUnder(session.tiles, view.size, gait.x, gait.z);
      const gain = w.gain * from.gain;
      engine.play(`${w.own ? "step" : "step.other"}.${under}`, { gain, pan: from.pan });
      if (w.own && !indoors && weather.wet > 0.2) engine.play("step.wet", { gain: gain * weather.wet, pan: from.pan });
    }
    for (const [key, s] of steps) if (s.seen !== at) steps.delete(key);
  }

  // After a frame of the city has been drawn.
  function frame(view, renderer, session, flight = null) {
    if (!engine.awake() || screen !== "world") return;
    scene = renderer;
    const look = renderer.inspect(), at = now(), { weather, city } = look;
    eye = earOf(look);
    const area = enter(view, session, look);
    walk(view, session, weather);
    if (flight?.phase === "hover" && !hovering) engine.play("ship.door", { pan: 0 });
    hovering = flight?.phase === "hover";
    if (at - bedAt < BED_EVERY) return;
    bedAt = at;
    const { dark } = hourAt(view, tokens.look.dusk), site = area && view.sites?.find((s) => s.id === area.siteId), seed = view.worldSeed ?? 1;
    engine.within(!!area);
    engine.hold(bedFor({ view, ear: eye, dark, weather, rainShown: renderer.rainShown(), tick: view.tick, size: view.size, districts: session.districtMap, city, flight, room }, cfg.bed, held));
    const from = farTick !== null && view.tick >= farTick && view.tick - farTick < 50 ? farTick : view.tick;
    farTick = view.tick;
    const style = area && !site ? null : districtAt(session.districtMap, view.size, site ? site.cellX : eye.x, site ? site.cellY : eye.z);
    const small = area ? roomCues({ from, to: view.tick, seed: seed ^ area.siteId, room, open: openOf(area, view), ear: eye }, cfg.bed) : [];
    for (const cue of [...farCues({ from, to: view.tick, seed, dark, music: settings.music, style }, cfg.bed), ...small]) engine.play(cue.sound, cue);
  }

  function show(id) {
    if (id === screen) return;
    screen = id;
    if (id === "world") return;
    engine.hold([]); engine.within(false);
    room = null; steps.clear(); held.clear(); farTick = null; prev = null; hovering = false;
  }

  function change(next) {
    settings = { ...settings, ...next };
    writeSoundSettings(storage, settings);
    onSettings(settings);
    failed(engine.set(settings));
    if (next.on) failed(engine.wake());
  }

  const press = guard((ev) => {
    // A click made by a script is none of the player's, and the browser would say so.
    if (page.defaultView?.navigator?.userActivation?.isActive === false) return;
    failed(engine.wake());
    if (ev.type !== "click") return;
    const button = ev.target?.closest?.("button, #zone-districts li");
    if (button && !button.disabled) engine.play("click");
  });
  if (page) {
    for (const type of GESTURES) page.addEventListener(type, press, { capture: true, passive: true });
    page.addEventListener("visibilitychange", () => failed(engine.hide(page.hidden)));
    const Watch = page.defaultView?.MutationObserver;
    if (Watch) {
      const watch = new Watch(guard((list) => {
        for (const { target, oldValue } of list) if (target.hidden === (oldValue === null)) engine.play(target.hidden ? "pane.close" : "pane.open");
      }));
      for (const el of page.querySelectorAll(".overlay")) if (!SPEAK_FOR_THEMSELVES.includes(el.id)) watch.observe(el, { attributes: true, attributeFilter: ["hidden"], attributeOldValue: true });
    }
  }
  if (panel) {
    if (Context) relabel = buildSoundPanel(panel, { t, get: () => settings, set: guard(change) });
    else panel.hidden = true;
  }

  onSettings(Context ? settings : { ...settings, on: false });

  const stats = () => ({ ...engine.stats(), broken, settings });
  if (page?.defaultView) page.defaultView.__smSound = stats;      // read by debugging/dbg_sound_live.mjs
  return {
    heard: guard(heard), frame: guard(frame), screen: guard(show),
    // The player's own shot, the moment he taps: the picture does not wait for the server either.
    fired: guard((slot) => { shotAt = now(); engine.play(["suppress", "shot.stun", "shot.sidearm"][slot] ?? "shot.sidearm"); }),
    // The mute of a shortcut: on or off, remembered like the button. Returns what it is now.
    toggle: guard(() => { change({ on: !settings.on }); relabel(); return settings.on; }),
    behind: guard((pane) => engine.behind(pane)),
    stats,
  };
}
