// client/js/handlayer.js — aim lines and shots in the diorama (WH-1, specs/10
// 6.6). Drawing only: who can be hit is decided by the engine and picked by
// hand.js; the scene says where everybody stands.
//
// Everything here is drawn over the world. A line that a building could hide
// would not tell you that the building is what is in the way.

import * as THREE from "three";
import { fadeTexture } from "./terrain3d.js";

// The end of the barrel, from the middle of the figure: he holds it in his right hand.
const MUZZLE = { out: 0.105, up: 0.124, right: 0.021 }, BODY = 0.1;
const DASH = 0.09;                         // cells from one dash to the next
const ANSWER_MS = 1000;                    // how long a shot of your own waits for the server's word

export function createHandLayer(scene, tokens, { still = false } = {}) {
  const cfg = tokens.shot;
  const box = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.IcosahedronGeometry(1, 1);
  const dashes = fadeTexture((u) => (u < 0.55 ? 1 : 0), 16);
  dashes.wrapS = THREE.RepeatWrapping;
  const lines = [], broken = [], balls = [], shots = [], words = [];

  const over = (extra) => new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, ...extra });
  function take(pool, make) {
    let m = pool.find((x) => !x.visible);
    if (!m) { m = make(); m.renderOrder = 6; m.userData.role = "hud"; pool.push(m); scene.add(m); }
    m.visible = true;
    return m;
  }
  function line(from, to, color, width, { dashed = false, opacity = 1 } = {}) {
    const m = take(dashed ? broken : lines, () =>
      new THREE.Mesh(box, over(dashed ? { alphaMap: dashes.clone() } : {})));
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, length = Math.hypot(dx, dy, dz) || 1e-3;
    m.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    m.rotation.set(0, -Math.atan2(dz, dx), Math.asin(dy / length));
    m.scale.set(length, width, width);
    m.material.color.set(color);
    m.material.opacity = opacity;
    if (dashed) m.material.alphaMap.repeat.set(length / DASH, 1);
  }
  function glow({ x, y, z }, color, radius, opacity) {
    const m = take(balls, () => new THREE.Mesh(ball, over({})));
    m.position.set(x, y, z);
    m.scale.setScalar(radius);
    m.material.color.set(color);
    m.material.opacity = opacity;
  }

  // Two lights that are always there, dark: adding a light to a scene rebuilds
  // every material in it.
  const lights = [0, 1].map(() => {
    const l = new THREE.PointLight(new THREE.Color(cfg.flash), 0, cfg.light.reach);
    scene.add(l);
    return l;
  });

  const muzzle = (p, heading) => ({
    x: p.x + Math.sin(heading) * MUZZLE.out - Math.cos(heading) * MUZZLE.right,
    y: p.y + MUZZLE.up,
    z: p.z + Math.cos(heading) * MUZZLE.out + Math.sin(heading) * MUZZLE.right,
  });
  const chest = (p) => ({ x: p.x, y: p.y + BODY, z: p.z });
  const ageOf = (s, now) => now - s.at;

  return {
    // `by` and `target` are keys of placed people; `spot` is where the target
    // cell is, for a shot at nobody we can see.
    shot(event, { by, target, from, spot }, now) {
      const own = shots.find((s) => s.asked && !s.answered && s.by === by && ageOf(s, now) < ANSWER_MS);
      if (own) own.answered = true;
      shots.push({ event, by, target, from, spot, at: now, flashed: !!own });
    },
    // The player's own finger, before the server has answered: a flash and a turn,
    // never a line or a spark, because nobody knows yet that anything was hit.
    fired({ by, target, spot }, now) {
      shots.push({ event: { hit: 0 }, by, target, spot, at: now, asked: true });
    },
    word(text, { target, spot }, now) { words.push({ ...text, target, spot, at: now }); },

    // Whoever fires looks where he fires, for as long as the spark lasts.
    facing(key, now, placeOf) {
      const s = shots.findLast((x) => x.by === key && ageOf(x, now) < cfg.sparkMs);
      const me = s && placeOf(key);
      if (!me) return null;
      const to = placeOf(s.target) ?? s.spot;
      return Math.atan2(to.x - me.x, to.z - me.z);
    },
    // How far someone who was just hit leans back, 0..1.
    flinch(key, now) {
      if (still) return 0;
      const s = shots.findLast((x) => x.event.hit && x.target === key);
      const age = s ? ageOf(s, now) : Infinity;
      return age < cfg.flinchMs ? Math.sin((Math.PI * age) / cfg.flinchMs) : 0;
    },

    // `aims`: [{ at: key, blocked }] for the operative `me`; `pixel` in cells.
    draw(now, { me, heading, aims, pixel, placeOf }) {
      for (const m of [...lines, ...broken, ...balls]) m.visible = false;
      for (const l of lights) l.intensity = 0;
      for (const list of [shots, words]) {
        while (list.length && ageOf(list[0], now) > Math.max(cfg.wordMs, cfg.sparkMs)) list.shift();
      }
      if (me) {
        const from = muzzle(me, heading);
        for (const a of aims) {
          const to = placeOf(a.at) ?? a.spot;
          line(from, chest(to), tokens.marks[a.blocked ? "aimBlocked" : "aimClear"], pixel * (a.blocked ? 2 : 1.6),
            { dashed: !!a.blocked, opacity: a.blocked ? 0.9 : 0.8 });
        }
      }
      let lit = 0;
      for (const s of shots) {
        const age = ageOf(s, now);
        if (!placeOf(s.by) && !s.from) continue;
        const by = placeOf(s.by) ?? s.from, to = placeOf(s.target) ?? s.spot;
        const from = muzzle(by, Math.atan2(to.x - by.x, to.z - by.z));
        if (!s.asked && age < (still ? cfg.stillMs : cfg.lineMs)) line(from, chest(to), cfg.line, pixel * 3);
        if (!still && !s.flashed && age < cfg.flashMs) {
          glow(from, cfg.flash, 0.035, 1);
          if (lit < lights.length) {
            const l = lights[lit++];
            l.position.set(from.x, from.y + 0.12, from.z);
            l.intensity = cfg.light.intensity;
          }
        }
        if (!s.asked && age < cfg.sparkMs) {
          const share = age / cfg.sparkMs;
          glow(chest(to), s.event.hit ? cfg.spark : tokens.marks.aimBlocked,
            (s.event.hit ? 0.03 : 0.015) * (still ? 1 : 1 + share), 1 - share);
        }
      }
    },
    // Words still to be read, with the place they belong to.
    words(now, placeOf) {
      return words.filter((w) => ageOf(w, now) < cfg.wordMs)
        .map((w) => ({ ...w, place: placeOf(w.target) ?? w.spot, age: ageOf(w, now) / cfg.wordMs }));
    },
  };
}
