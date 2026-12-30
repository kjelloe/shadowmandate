// client/js/zoom.js — the zooms there are, and how a wheel gets from one to the next
// (CF-8, specs/10 4.3). Pure. A zoom is the number of cells across the picture; the
// steps themselves are tokens (`camera.steps`).

// Nearer than this to where he is, a step is no change he would see.
const SAME = 1.12;

// `by`: +1 one step out, -1 one step in.
export function nextStep(steps, from, by) {
  let at = from;
  for (let i = 0; i < Math.abs(by); i++) {
    at = by > 0 ? steps.find((s) => s > at * SAME) ?? steps.at(-1) : steps.findLast((s) => s < at / SAME) ?? steps[0];
  }
  return at;
}

export const nearestStep = (steps, from) =>
  steps.reduce((best, s) => (Math.abs(Math.log(s / from)) < Math.abs(Math.log(best / from)) ? s : best));

// `upright`: a picture that is narrower than so much of its height is a phone held upright, and starts nearer (D99).
export const defaultZoom = (steps, { across, down, upright }, aspect) => {
  const least = aspect < upright.aspect ? upright.across : across;
  return steps.find((s) => s >= least && s >= down * aspect) ?? steps.at(-1);
};

// A mouse wheel sends one large number a notch, a touchpad many small ones: both come out
// as whole steps. A pinch on a touchpad arrives as a wheel with ctrl held, and smaller.
const NOTCH = 60, PER_STEP = 100, LINE = 33, PINCH = 5, PAUSE_MS = 250;
export function createWheel() {
  let sum = 0, last = -Infinity;
  return ({ deltaY, deltaMode = 0, ctrlKey = false }, now) => {
    const moved = deltaY * (deltaMode ? LINE : 1) * (ctrlKey ? PINCH : 1);
    if (now - last > PAUSE_MS || Math.sign(moved) !== Math.sign(sum)) sum = 0;
    last = now;
    if (Math.abs(moved) >= NOTCH && !ctrlKey) { sum = 0; return Math.sign(moved); }
    sum += moved;
    if (Math.abs(sum) < PER_STEP) return 0;
    const step = Math.sign(sum);
    sum = 0;
    return step;
  };
}
