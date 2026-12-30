// client/js/effects.js — things that happen for a moment (specs/10 6.6, 3.8; S15):
// sparks, dust, the arcs over somebody who has been stunned, the wash under the
// dropship, the beacon that calls it. Drawn with glow.js's sprites: soft squares, a
// fixed number of them, no object made per frame.
//
// EVERY ONE BELONGS TO SOMETHING ON THE PICTURE. The scene names a place it has just
// drawn somebody or something at; nothing here looks into a view, and nothing glows
// where nobody was drawn.

import { hash2 } from "./terrain3d.js";

const TAU = Math.PI * 2, GRAVITY = 2.4;
// What shines `up` above a wet street, as it stands in it (glow.js): the camera looks down at 45
// degrees, so its image lies as far toward the camera, and uneven ground draws it out further.
// `ground`: { wet, toward: the way to the camera, water: the city's batch of moving light, or null }.
export function inStreet({ x, z, up, floor }, hex, share, [wide, long], { wet, toward, water }) {
  const off = up + long * 0.3;
  water?.push(x + toward.x * off, floor + 0.009, z + toward.z * off, hex, share * wet, wide, long, Math.atan2(toward.x, toward.z), { flat: true, wet: true });
}

export function createEffects(cfg, { still = false } = {}) {
  // A ring of bursts: { kind, x, y, z, at, seed }.
  const bursts = Array.from({ length: 24 }, () => ({ kind: null, x: 0, y: 0, z: 0, at: -1e9, seed: 0, back: null }));
  let next = 0, born = 0;
  const h = (seed, k) => hash2(0xeff, seed, k);

  return {
    // kind: a key of tokens.effects.bursts. `now` in milliseconds. `back`: how far behind the grains
    // the flash is, so that it shines round whoever stands there and not over his legs.
    burst(kind, { x, y, z, back = null }, now) {
      if (still && !cfg.bursts[kind].mark) return;
      const b = bursts[next];
      next = (next + 1) % bursts.length;
      b.kind = kind; b.x = x; b.y = y; b.z = z; b.at = now; b.back = back; b.seed = born++ % 4096;
    },
    draw(now, light, dust) {
      for (const b of bursts) {
        const c = b.kind && cfg.bursts[b.kind], age = (now - b.at) / 1000;
        if (!c || age < 0 || age > c.seconds) continue;
        if (c.mark) { dust.push(b.x, b.y + 0.004, b.z, c.color, c.opacity * Math.min(1, 2 * (1 - age / c.seconds)), c.size, c.size * 1.3, h(b.seed, 0) * TAU, { flat: true }); continue; }
        const left = 1 - age / c.seconds, batch = c.dust ? dust : light;
        for (let k = 0; k < c.count; k++) {
          const a = h(b.seed, k) * TAU, speed = c.speed * (0.4 + 0.6 * h(b.seed, k + 40)), up = c.up * (0.3 + 0.7 * h(b.seed, k + 80));
          const run = c.dust ? 1 - (1 - Math.min(1, age / c.seconds)) ** 2 : age;
          const x = b.x + Math.cos(a) * speed * run, z = b.z + Math.sin(a) * speed * run;
          const y = Math.max(0.05, b.y + up * age - (c.dust ? 0 : GRAVITY * age * age));
          batch.push(x, y, z, c.color, left * c.opacity, c.size * (c.dust ? 1 + 2.5 * (1 - left) : left), undefined, 0, { hard: !c.dust });
        }
        if (c.flash) light.push(b.x + (b.back?.x ?? 0), b.y, b.z + (b.back?.z ?? 0), c.color, Math.max(0, left * 2 - 1) * c.flash, 0.16);
      }
    },
    // Crooked little lines that jump about a body, for as long as it is out of action.
    arcs({ x, y, z }, now, light, { strength = 1 } = {}) {
      const c = cfg.arcs, { spread } = c, turn = still ? 0 : Math.floor(now / c.everyMs);
      for (let i = 0; i < c.count; i++) {
        const seed = turn * 7 + i * 131 + Math.round(x * 50) * 3;
        if (!still && h(seed, 0) < 0.35) continue;
        let px = (h(seed, 1) - 0.5) * 2 * spread, pz = (h(seed, 2) - 0.5) * 2 * spread, py = 0.02 + 0.07 * h(seed, 3), a = h(seed, 4) * TAU;
        for (let k = 0; k < 3; k++) {
          a += (h(seed, 5 + k) - 0.5) * 2.6;
          const len = c.length * (0.7 + 0.6 * h(seed, 9 + k)), dx = Math.sin(a) * len, dy = Math.cos(a) * len;
          light.push(x + px, y + py, z + pz, c.color, c.opacity * strength, c.width, len, -a, { hard: true });
          px += dx; pz -= dx * 0.4; py = Math.max(0.01, py + dy * 1.4);
        }
      }
      light.push(x, y + 0.02, z, c.color, c.halo * strength * (still ? 1 : 0.6 + 0.4 * h(turn, 3)), spread * 1.5, spread * 1.5, 0, { flat: true });
    },
    // The dropship at `height` over the ground `floor`: its shade, its lamps, and what
    // its engines blow away. `turn`: the way its nose points; `ground`: how wet the
    // street is, and the way to the camera.
    ship({ x, z, height, floor, turn, hover, ground = { wet: 0, toward: { x: 0, z: 1 }, water: null } }, now, light, dust, shade) {
      const c = cfg.ship, near = Math.max(0, 1 - (height - 0.5) / 1.6), s = Math.sin(turn), k = Math.cos(turn), t = now / 1000;
      const at = (side, along) => [x + k * side + s * along, z - s * side + k * along];
      shade.push(x, floor + 0.008, z, c.shade, 0.2 + 0.4 * near, 0.26, 0.3, turn, { flat: true });
      for (const side of [-0.23, 0.23]) {
        const [ex, ez] = at(side, -0.03);
        light.push(ex, height, ez, c.engine, 0.7 + 0.2 * (still ? 0 : Math.sin(t * 31 + side)), 0.075);
        light.push(ex, height - 0.09, ez, c.engine, 0.35, 0.05, 0.11);
        inStreet({ x: ex, z: ez, up: height - floor, floor }, c.engine, c.mirror * near, c.image, ground);
      }
      const blink = still || (t * 1.4) % 1 < 0.18;
      if (blink) { const [lx, lz] = at(-0.32, -0.03), [rx, rz] = at(0.32, -0.03); light.push(lx, height + 0.04, lz, c.port, 1, 0.06); light.push(rx, height + 0.04, rz, c.starboard, 1, 0.06); }
      if (near <= 0) return;
      // The lamp under the belly, and its light on the street.
      light.push(x, floor + 0.012, z, c.lamp, c.onGround * near, 0.44, 0.44, 0, { flat: true });
      light.push(x, floor + 0.013, z, c.pale, c.middle * near, 0.26, 0.26, 0, { flat: true });
      light.push(x, floor + 0.011, z, c.lamp, c.edge * near, 0.3, 0.3, 0, { flat: true, hard: true });
      for (let i = 1; i <= 7; i++) light.push(x, floor + (height - floor) * (i / 8), z, c.lamp, c.column * near, 0.03 + 0.021 * (8 - i), (height - floor) / 8);
      if (still) return;
      for (let i = 0; i < c.dust; i++) {
        const age = (t * (0.9 + 0.5 * h(i, 1)) + h(i, 2)) % 1, a = h(i, 3) * TAU + Math.floor(t + h(i, 2)) * 2.1, r = 0.12 + age * (0.55 + 0.35 * h(i, 4));
        dust.push(x + Math.cos(a) * r, floor + 0.03 + 0.07 * age, z + Math.sin(a) * r, c.dustColor, near * (hover ? 0.34 : 0.2) * (1 - age) * Math.min(1, age * 6), 0.05 + 0.12 * age);
      }
      // Paper from a dry street, spray from a wet one.
      const swept = (i, salt, pace) => { const age = (t * pace * (0.8 + 0.5 * h(i, salt)) + h(i, salt + 1)) % 1, a = h(i, salt + 2) * TAU + Math.floor(t * pace + h(i, salt + 1)) * 2.4; return [age, Math.cos(a), Math.sin(a), Math.min(1, age * 8) * (1 - age)]; };
      if (ground.wet < 0.35) for (let i = 0; i < c.paper; i++) {
        const [age, dx, dz, seen] = swept(i, 11, 0.45), r = 0.25 + 0.95 * age;
        dust.push(x + dx * r, floor + 0.03 + 0.16 * Math.abs(Math.sin(age * 7 + i)) * (1 - age), z + dz * r, c.paperColor, near * seen * 1.6, 0.014, 0.004 + 0.012 * Math.abs(Math.cos(t * 9 + i * 2)), t * 5 + i, { hard: true });
      } else for (let i = 0; i < c.spray.count; i++) {
        const [age, dx, dz, seen] = swept(i, 21, 1.5), r = 0.3 + 0.55 * age;
        light.push(x + dx * r, floor + 0.02 + 0.5 * age * (1 - age), z + dz * r, c.spray.color, near * seen * c.spray.opacity * ground.wet, 0.006, 0.02);
      }
    },
    // Light that runs up from the HQ while the way out is being opened; it holds still
    // while the count is held.
    evac({ x, y, z }, now, light, { color, paused }) {
      const c = cfg.evac, t = still || paused ? 0.35 : now / 1000;
      for (let i = 0; i < c.rings; i++) {
        const up = (t * c.speed + i / c.rings) % 1;
        light.push(x, y + 0.02 + up * c.high, z, color, c.opacity * (1 - up) * Math.min(1, up * 5), 0.30 * (1 - 0.6 * up), 0.30 * (1 - 0.6 * up), 0, { flat: true });
      }
      light.push(x, y + 0.05, z, color, paused ? 0.25 : 0.4 + 0.2 * Math.sin(t * 5), 0.2);
    },
  };
}
