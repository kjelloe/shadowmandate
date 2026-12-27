// client/js/smooth.js — between two views (S12, S15). Pure and node-testable:
// arrivals and frame times in, places out.
//
// The server says ten times a second where everybody is; the screen is drawn sixty
// times. Easing toward the newest place makes a figure dash and dawdle ten times a
// second, and a camera that follows the newest place jumps. So the picture is played
// back a little more than one tick BEHIND the newest view, at an even pace, between
// two places the server really sent. Nothing is ever guessed ahead of the server.
//
// Time is counted in ticks as they arrive ("count"), because a gate or a slow server
// ticks at a pace of its own.

const FIRST_PACE = 0.1;                  // seconds a tick, until two views have been timed
const SLOWEST = 0.6, FASTEST = 0.02;
const RESTART = 20;                      // ticks missed: a pause or a new world, not a walk

// Views that came late, with everything that happened meanwhile: the shots in them are over.
export const isLate = (last, view) => !!last && view.tick - last.tick > RESTART;

export function createPlayback({ behind = 1.25 } = {}) {
  let last = null, count = 0, arrived = 0, pace = FIRST_PACE, at = 0, timed = 0;
  return {
    // One frame, `now` and `dt` in seconds. Returns true when the view is a new one.
    frame(view, now, dt) {
      const fresh = view !== last;
      if (fresh) {
        const said = last ? (view.tick ?? 0) - (last.tick ?? 0) : 0;
        const ticks = said > 0 ? said : 1;
        if (last && ticks <= RESTART) {
          const each = Math.min(SLOWEST, Math.max(FASTEST, (now - arrived) / ticks));
          pace += (each - pace) * (timed++ < 4 ? 0.4 : 0.08);
        }
        count += ticks; arrived = now;
        if (!last || ticks > RESTART) at = count;
        last = view;
      }
      const wanted = count + (now - arrived) / pace - behind;
      if (Math.abs(wanted - at) > 4) at = wanted;
      // A late or an early view changes the pace a little, never the place.
      else at += (dt / pace) * (1 + Math.max(-0.25, Math.min(0.25, (wanted - at) * 0.35)));
      at = Math.min(at, count);
      return fresh;
    },
    get at() { return at; },
    get count() { return count; },
    get pace() { return pace; },
  };
}

// Somebody whose place is reported finely: drawn on the line between two reports.
// `track` is reused from frame to frame.
const KEEP = 8;
export function startTrack() { return { seen: [], x: 0, z: 0 }; }
export function noteTrack(track, count, x, z, snap = Infinity) {
  const { seen } = track, newest = seen.at(-1);
  if (newest && Math.hypot(x - newest.x, z - newest.z) > snap) seen.length = 0;
  if (seen.at(-1)?.count === count) { seen.at(-1).x = x; seen.at(-1).z = z; return; }
  const slot = seen.length >= KEEP ? seen.shift() : {};
  slot.count = count; slot.x = x; slot.z = z;
  seen.push(slot);
}
export function playTrack(track, at) {
  const { seen } = track;
  let i = seen.length - 1;
  while (i > 0 && seen[i - 1].count >= at) i--;
  const b = seen[i], a = seen[i - 1];
  if (!a || at >= b.count) { track.x = b.x; track.z = b.z; return track; }
  const share = Math.max(0, (at - a.count) / (b.count - a.count));
  track.x = a.x + (b.x - a.x) * share;
  track.z = a.z + (b.z - a.z) * share;
  return track;
}

// Somebody whose place is reported in whole cells, one cell every few ticks. He takes
// as long for a cell as he took for the last one, so he walks instead of hopping.
const FIRST_CADENCE = 3, SLOWEST_CADENCE = 10;
export function startStrider(x, z) { return { x, z, toX: x, toZ: z, since: null, speed: 0 }; }
export function stride(s, x, z, { count, pace, dt, snap = Infinity }) {
  if (Math.hypot(x - s.x, z - s.z) > snap) return Object.assign(s, startStrider(x, z));
  if (x !== s.toX || z !== s.toZ) {
    const took = s.since === null ? FIRST_CADENCE : Math.min(SLOWEST_CADENCE, Math.max(1, count - s.since));
    s.toX = x; s.toZ = z; s.since = count;
    s.speed = Math.hypot(x - s.x, z - s.z) / (took * pace);
  }
  const left = Math.hypot(s.toX - s.x, s.toZ - s.z), step = s.speed * dt;
  if (left <= step || left < 1e-6) { s.x = s.toX; s.z = s.toZ; } else {
    s.x += ((s.toX - s.x) / left) * step;
    s.z += ((s.toZ - s.z) / left) * step;
  }
  return s;
}

// A spring without overshoot: `v` holds { x, z, vx, vz }. `time` is about how long it
// takes, in seconds. Exact for any frame length, so a slow frame cannot make it swing.
export function springTo(v, x, z, time, dt) {
  const w = 2 / Math.max(1e-4, time), k = Math.exp(-w * dt);
  for (const [p, q, to] of [["x", "vx", x], ["z", "vz", z]]) {
    const off = v[p] - to, push = (v[q] + w * off) * dt;
    v[p] = to + (off + push) * k;
    v[q] = (v[q] - w * push) * k;
  }
  return v;
}

// What the camera looks at. It leaves small steps alone (`deadZone`), looks a little
// ahead of somebody who walks (`lead`, specs/10 4.3), and glides.
export function createFollow({ deadZone, lead, leadSeconds, followSeconds }) {
  const eye = { x: 0, z: 0, vx: 0, vz: 0 }, ahead = { x: 0, z: 0, vx: 0, vz: 0 }, held = { x: 0, z: 0 };
  let started = false;
  return {
    // (x, z): whom it follows; (dirX, dirZ): where he goes, length 0 when he stands.
    step(x, z, dirX, dirZ, dt, snap = 4) {
      if (!started || Math.hypot(x - held.x, z - held.z) > snap) {
        Object.assign(eye, { x, z, vx: 0, vz: 0 });
        Object.assign(ahead, { x: 0, z: 0, vx: 0, vz: 0 });
        held.x = x; held.z = z; started = true;
        return eye;
      }
      const off = Math.hypot(x - held.x, z - held.z);
      if (off > deadZone) {
        held.x += ((x - held.x) / off) * (off - deadZone);
        held.z += ((z - held.z) / off) * (off - deadZone);
      }
      springTo(ahead, dirX * lead, dirZ * lead, leadSeconds, dt);
      return springTo(eye, held.x + ahead.x, held.z + ahead.z, followSeconds, dt);
    },
    // Push the camera without moving what it follows: it glides back from there.
    nudge(dx, dz) { eye.x += dx; eye.z += dz; },
    restart() { started = false; },
  };
}
