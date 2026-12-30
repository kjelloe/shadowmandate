// client/js/handlayer.js — aim lines and shots in the diorama (WH-1, specs/10
// 6.6). Drawing only: who can be hit is decided by the engine and picked by
// hand.js; the scene says where everybody stands.
//
// Everything here is drawn over the world. A line that a building could hide
// would not tell you that the building is what is in the way.

import * as THREE from "three";
import { fadeTexture } from "./terrain3d.js";
import { inStreet } from "./effects.js";

// The end of the barrel, from the middle of the figure: he holds it in his right hand.
const MUZZLE = { out: 0.105, up: 0.124, right: 0.021 }, BODY = 0.1;
const BEHIND = 0.12;                       // cells from whoever is hit to the dust and the flash of it, away from the camera
const DASH = 0.09;                         // cells from one dash to the next
const smooth = (t) => t * t * (3 - 2 * t);
const ANSWER_MS = 1000;                    // how long a shot of your own waits for the server's word

// `light`: a batch of glow.js sprites; `effects`: effects.js, for the sparks.
// A line with a dark edge, drawn first: on a wet street under lamps there is light as pale as the line is (NV-1).
// One mesh, so it costs no call more. `round`: how thick the edge is, as a share of the line.
export const LINE_DARK = 0.012;
function edgedLine(round = 2.4) {
  const inner = new THREE.BoxGeometry(1, 1, 1), outer = new THREE.BoxGeometry(1, round, round), both = new THREE.BufferGeometry(), n = inner.attributes.position.count;
  for (const [name, size] of [["position", 3], ["uv", 2]]) both.setAttribute(name, new THREE.Float32BufferAttribute([...outer.attributes[name].array, ...inner.attributes[name].array], size));
  both.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(6 * n).fill(LINE_DARK, 0, 3 * n).fill(1, 3 * n), 3));
  both.setIndex([...outer.index.array, ...Array.from(inner.index.array, (i) => i + n)]);
  return both;
}

export function createHandLayer(scene, tokens, { still = false, light = null, effects = null } = {}) {
  const cfg = tokens.shot, warm = tokens.look.lamps.warm.glow;      // the lamps' colour, which no mark has
  const box = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.IcosahedronGeometry(1, 1), edged = edgedLine();
  const dashes = fadeTexture((u) => (u < 0.55 ? 1 : 0), 16);
  dashes.wrapS = THREE.RepeatWrapping;
  const lines = [], aimed = [], glows = [], broken = [], balls = [], shots = [], words = [];

  const over = (extra) => new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, ...extra });
  function take(pool, make) {
    let m = pool.find((x) => !x.visible);
    if (!m) { m = make(); m.renderOrder = 6; m.userData.role = "hud"; pool.push(m); scene.add(m); }
    m.visible = true;
    return m;
  }
  function line(from, to, color, width, { dashed = false, aim = false, shines = false, opacity = 1 } = {}) {
    const m = take(dashed ? broken : aim ? aimed : shines ? glows : lines, () =>
      new THREE.Mesh(aim ? edged : box, over({ vertexColors: aim, ...(dashed ? { alphaMap: dashes.clone() } : shines ? { blending: THREE.AdditiveBlending } : {}) })));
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
    // Whoever was just hit: how far he is thrown, 0..1, and which way (from the shooter), or null.
    thrown(key, now, placeOf) {
      if (still) return null;
      const s = shots.findLast((x) => x.event.hit && x.target === key), me = placeOf(key);
      const t = s && me ? ageOf(s, now) / cfg.flinchMs : 1;
      if (t >= 1) return null;
      const by = placeOf(s.by) ?? s.from, x = me.x - by.x, z = me.z - by.z, far = Math.hypot(x, z) || 1;
      return { by: smooth(Math.min(1, t / 0.18, (1 - t) / 0.5)), x: x / far, z: z / far };
    },

    // `aims`: [{ at: key, blocked }] for the operative `me`; `pixel` in cells.
    // `ground`: how wet the street is, the way to the camera, and the batch of light that lies in it.
    draw(now, { me, heading, aims, pixel, placeOf, ground = { wet: 0, toward: { x: 0, z: 1 }, water: null } }) {
      for (const m of [...lines, ...aimed, ...glows, ...broken, ...balls]) m.visible = false;
      for (const l of lights) l.intensity = 0;
      for (const list of [shots, words]) {
        while (list.length && ageOf(list[0], now) > Math.max(cfg.wordMs, cfg.sparkMs)) list.shift();
      }
      if (me) {
        const from = muzzle(me, heading);
        for (const a of aims) {
          const to = placeOf(a.at) ?? a.spot;
          line(from, chest(to), tokens.marks[a.blocked ? "aimBlocked" : "aimClear"], pixel * (a.blocked ? 2 : 1.6),
            { dashed: !!a.blocked, aim: true, opacity: a.blocked ? 0.9 : 0.8 });
        }
      }
      let lit = 0;
      for (const s of shots) {
        const age = ageOf(s, now);
        if (!placeOf(s.by) && !s.from) continue;
        const by = placeOf(s.by) ?? s.from, to = placeOf(s.target) ?? s.spot;
        const from = muzzle(by, Math.atan2(to.x - by.x, to.z - by.z));
        if (!s.asked && age < (still ? cfg.stillMs : cfg.lineMs)) {
          line(from, chest(to), warm, pixel * 3 * cfg.falloff.wide, { shines: true, opacity: cfg.falloff.opacity * (still ? 1 : 1 - 0.6 * (age / cfg.lineMs)) });
          line(from, chest(to), cfg.line, pixel * 3);
          // The shot leaves some light along its way.
          for (let k = 0; light && !still && k < 5; k++) {
            const share = (k + 0.5) / 5, c = chest(to);
            light.push(from.x + (c.x - from.x) * share, from.y + (c.y - from.y) * share, from.z + (c.z - from.z) * share, warm, cfg.halo.line * (1 - age / cfg.lineMs), 0.06);
          }
        }
        if (!still && !s.flashed && age < cfg.flashMs) {
          glow(from, cfg.flash, 0.022, 1);
          const share = 1 - age / cfg.flashMs, turn = Math.atan2(to.x - by.x, to.z - by.z);
          light?.push(from.x, from.y, from.z, cfg.flash, cfg.halo.muzzle * share, cfg.halo.radius);
          light?.push(from.x + Math.sin(turn) * 0.06, by.y + 0.012, from.z + Math.cos(turn) * 0.06, cfg.flash, cfg.halo.ground * share, 0.22, 0.32, turn, { flat: true });
          inStreet({ x: from.x, z: from.z, up: from.y - by.y, floor: by.y }, cfg.flash, cfg.halo.mirror * share, cfg.halo.image, ground);
          if (lit < lights.length) {
            const l = lights[lit++];
            l.position.set(from.x, from.y + 0.12, from.z);
            l.intensity = cfg.light.intensity;
          }
        }
        if (!s.asked && !s.landed) {
          s.landed = true;
          const back = { x: -ground.toward.x * BEHIND, z: -ground.toward.z * BEHIND };
          effects?.burst(s.event.hit ? "hit" : "miss", { ...chest(to), back }, now);
          effects?.burst("puff", { x: to.x + back.x, y: to.y + 0.03, z: to.z + back.z }, now);
          effects?.burst("mark", { x: to.x, y: to.y, z: to.z }, now);
        }
        // Small and short, or it hides the man who is hit. Where nothing moves it is all there is, and stands longer.
        const ballMs = still ? cfg.sparkMs : cfg.ballMs;
        if (!s.asked && age < ballMs) {
          const share = age / ballMs;
          glow(chest(to), s.event.hit ? cfg.spark : tokens.marks.aimBlocked, cfg.ball[s.event.hit ? "hit" : "miss"] * (still ? 1 : 1 + 0.6 * share), 1 - share);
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
