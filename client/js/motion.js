// client/js/motion.js — how a figure turns and steps (specs/10, 3.1). Pure and
// node-testable: positions in, a pose out. Presentation only; nothing here
// reaches the engine.
//
// STEPS FOLLOW DISTANCE, NEVER TIME. A walk cycle on a clock slides whenever
// the speed changes, and stands marching on the spot when the figure stops.

// Whether he has asked his system for less motion. What moves by itself then stands still or is left out: faulty
// lamps, rain, rings in puddles, litter, steam, leaves, signs, legs. People and cars go on: they are the world, and
// where they are is what he plays by (S15).
export const lessMotion = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

// Frame-rate independent easing. A fixed per-frame factor was fine while
// drawing happened only on a 10Hz snapshot; on rAF it would ease six times
// faster on a 60Hz screen than a 10Hz one, making the smoothing itself a
// function of the player's monitor.
export function slewAlpha(dtSeconds, tauSeconds) {
  if (!(dtSeconds > 0)) return 0;
  return 1 - Math.exp(-dtSeconds / Math.max(1e-4, tauSeconds));
}

// Ease a coordinate toward its reported value, but SNAP across large jumps.
// Entering a compound, exiting one, and a drop-in are all teleports; easing
// through them would draw the operative sliding across sixty cells of void.
export function smoothTo(prev, next, alpha, snap) {
  if (prev === null || prev === undefined) return next;
  if (Math.abs(next - prev) > snap) return next;
  return prev + (next - prev) * alpha;
}

// Models face +Z, and `rotation.y = t` sends +Z to (sin t, cos t).
export function headingOf(dx, dz) {
  return Math.atan2(dx, dz);
}

// Ease an angle the short way round.
export function easeAngle(prev, next, alpha) {
  const turn = Math.atan2(Math.sin(next - prev), Math.cos(next - prev));
  return prev + turn * alpha;
}

// Cells covered by one step at this speed (cells a second), from the token
// table. Past the last entry the cadence holds and the stride grows, as a run does.
export function stepLength(speed, steps) {
  let [prevSpeed, prevLength] = steps[0];
  if (speed <= prevSpeed) return prevLength;
  for (const [s, length] of steps.slice(1)) {
    if (speed <= s) {
      return prevLength + ((length - prevLength) * (speed - prevSpeed)) / (s - prevSpeed);
    }
    [prevSpeed, prevLength] = [s, length];
  }
  return prevLength * (speed / prevSpeed);
}

// Where on the pavement somebody is drawn whom the engine has between the middles of two cells:
// `kerb(x, y)` is the pavement of a cell, and he goes over from the one to the other as he walks,
// so nothing jumps where the cell changes or the street turns.
export function onPavement(who, kerb) {
  const share = (Math.abs(who.offX) + Math.abs(who.offY)) / 256;
  const here = kerb(who.x, who.y), other = share ? kerb(who.x + Math.sign(who.offX), who.y + Math.sign(who.offY)) : here;
  return {
    x: who.x + 0.5 + who.offX / 256 + here.dx + (other.dx - here.dx) * share,
    z: who.y + 0.5 + who.offY / 256 + here.dz + (other.dz - here.dz) * share,
  };
}

export function startGait(x, z, heading = 0) {
  return { x, z, fromX: x, fromZ: z, heading, wanted: heading, phase: 0, speed: 0, going: 0 };
}

const MOVING = 0.02;        // cells a second; below this the figure stands
const HEADING_AFTER = 0.01; // cells walked before a new direction is believed

// One frame of walking to (x, z). `phase` counts steps; `going` fades the legs
// in and out so that stopping ends in a stand, not in a frozen stride.
// `facing` pins the direction for a figure whose facing the engine reports.
// `tall`: his height as a share of the others'. A shorter man takes shorter steps, and more of them; his
// legs are shorter by the same share, so they swing as far (gaitPose).
export function advanceGait(gait, x, z, dt, walk, { snap = Infinity, facing = null, tall = 1 } = {}) {
  const moved = Math.hypot(x - gait.x, z - gait.z);
  if (moved > snap) return startGait(x, z, facing ?? gait.wanted);
  const speedNow = dt > 0 ? moved / dt : 0;
  const speed = gait.speed + (speedNow - gait.speed) * slewAlpha(dt, 0.25);
  let { fromX, fromZ, wanted } = gait;
  if (Math.hypot(x - fromX, z - fromZ) >= HEADING_AFTER) {
    wanted = headingOf(x - fromX, z - fromZ);
    fromX = x; fromZ = z;
  }
  wanted = facing ?? wanted;
  return {
    x, z, fromX, fromZ, wanted, speed,
    // An exponential is 95% there after three time constants.
    heading: easeAngle(gait.heading, wanted, slewAlpha(dt, walk.turnSeconds / 3)),
    phase: gait.phase + moved / (tall * stepLength(speed, walk.steps)),
    going: gait.going + ((speedNow > MOVING ? 1 : 0) - gait.going) * slewAlpha(dt, 0.07),
  };
}

// The legs' swing in radians and the lift of the body in cells. `legCells` is
// the hip height as drawn: a leg swings as far as its step needs, up to
// maxSwing. A longer step than the leg can span is covered in the air, which is
// what a jog is.
export function gaitPose(gait, walk, legCells) {
  const reach = Math.min(1, stepLength(gait.speed, walk.steps) / (2 * legCells));
  const span = Math.min(Math.sin(walk.maxSwing), reach);
  // Even, not a sine: the body goes forward at one speed, so the foot that is down has to go back
  // at the same one, or it slides.
  const share = (2 / Math.PI) * Math.asin(Math.sin(Math.PI * gait.phase));
  return {
    leg: Math.asin(span * share) * gait.going,
    lift: walk.bob * Math.abs(Math.cos(Math.PI * gait.phase)) * gait.going,
  };
}
