// client/js/motion.js — how a figure turns and steps (specs/10, 3.1). Pure and
// node-testable: positions in, a pose out. Presentation only; nothing here
// reaches the engine.
//
// STEPS FOLLOW DISTANCE, NEVER TIME. A walk cycle on a clock slides whenever
// the speed changes, and stands marching on the spot when the figure stops.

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
// table. Past the last entry the cadence holds and the stride grows: patrols
// and passers-by still move several times faster than a person (specs/10, 3.2),
// and a fixed stride would put twenty-five steps in a second.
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

export function startGait(x, z, heading = 0) {
  return { x, z, fromX: x, fromZ: z, heading, wanted: heading, phase: 0, speed: 0, going: 0 };
}

const MOVING = 0.02;        // cells a second; below this the figure stands
const HEADING_AFTER = 0.01; // cells walked before a new direction is believed

// One frame of walking to (x, z). `phase` counts steps; `going` fades the legs
// in and out so that stopping ends in a stand, not in a frozen stride.
// `facing` pins the direction for a figure whose facing the engine reports.
export function advanceGait(gait, x, z, dt, walk, { snap = Infinity, facing = null } = {}) {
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
    phase: gait.phase + moved / stepLength(speed, walk.steps),
    going: gait.going + ((speedNow > MOVING ? 1 : 0) - gait.going) * slewAlpha(dt, 0.07),
  };
}

// The legs' swing in radians and the lift of the body in cells. `legCells` is
// the hip height as drawn: a leg swings as far as its step needs, up to
// maxSwing. A longer step than the leg can span is covered in the air, which is
// what a jog is.
export function gaitPose(gait, walk, legCells) {
  const reach = Math.min(1, stepLength(gait.speed, walk.steps) / (2 * legCells));
  const swing = Math.min(walk.maxSwing, Math.asin(reach));
  return {
    leg: swing * Math.sin(Math.PI * gait.phase) * gait.going,
    lift: walk.bob * Math.abs(Math.cos(Math.PI * gait.phase)) * gait.going,
  };
}
