// client/js/panes.js — where he stands in the picture while a pane is open and what gives way to
// whom in it (CF-8, CF-9; S12).
// Pure: boxes in the picture's own pixels in, an offset from its middle out.

// He keeps this far above the edge of a pane that comes from below.
const ABOVE = 66;

// `left`: the right edge of what stands at his left. A pane beside him: he moves to the
// middle of what is free. A pane below him: he moves up, out of its way.
export function pictureShift({ width, height, left = 0, pane = null }) {
  if (!pane) return { x: 0, y: 0 };
  if (pane.top < height * 0.4) {
    // Between the stacks stand only panes for which nobody has to be seen.
    return { x: pane.left > width * 0.45 ? Math.round((left + pane.left) / 2 - width / 2) : 0, y: 0 };
  }
  return { x: 0, y: Math.round(Math.min(0, pane.top - ABOVE - height / 2)) };
}

// A house's menu on a phone held sideways stands at the right edge (IN-5), like City Info: between the stacks it
// left its room nothing but a strip. As low as `max-height: 480px` in the stylesheet, and no wider than where a pane
// stands between the stacks. Under 560 half a screen has no room for the controls that go there, so it stays.
const LOW = 480, SMALL = 560, WIDE = 1099;
export const isAside = (pane, { width, height }) => pane === "building" && height <= LOW && width >= SMALL && width <= WIDE;

// How far the city is darkened round a pane (NV-7): most of the way to him and no further, because
// whoever comes for him has to be seen. `at`: where he stands, from the middle.
const SHADE_MOST = 120, SHADE_CLEAR = 40, SHADE_SHARE = 0.7;
export function paneShade({ width, height, at, pane }) {
  if (!pane) return null;
  const x = width / 2 + at.x, y = height / 2 + at.y, { left, right, top, bottom } = pane;
  const far = Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
  return { left, top, width: right - left, height: bottom - top, reach: Math.round(Math.max(0, Math.min(SHADE_MOST, (far - SHADE_CLEAR) * SHADE_SHARE))) };
}

// Where the arrow has no place, the line at the top says which way it is (CF-12). It goes on
// saying so for a while: the longer line may take the arrow's place, and the two would swap for ever.
const KEEP_MS = 3000;
export function createWayInWords() {
  let until = -Infinity;
  return (hasPlace, now) => { if (!hasPlace) until = now + KEEP_MS; return now < until; };
}

// Where the arrow to the objective stands: as far from the middle as it can be without lying
// on somebody he could shoot at or over anything of the page (CF-10), or null. `clear`: who has
// to be seen; `behind`: the boxes of what stands over the picture; `label`: the size of what is
// written on the inner side of it. All from the middle, in pixels.
const ARROW = [0.34, 0.27, 0.38, 0.22, 0.18], APART = 40, INNER = 26, TIP = 13, HALF = 9, GAP = 3;
const within = (q, wide, high, b) => q.x + wide > b.left - GAP && q.x - wide < b.right + GAP && q.y + high > b.top - GAP && q.y - high < b.bottom + GAP;
// `radii`: how far out it may stand, the farthest first.
export function arrowPlace({ angle, width, height, clear = [], behind = [], label = { width: 0, height: 0 }, radii = ARROW.map((share) => Math.min(width, height) * share) }) {
  const at = (r) => ({ x: Math.cos(angle) * r, y: Math.sin(angle) * r }), wide = label.width / 2, high = label.height / 2;
  // As far in as the writing needs in this direction, not to lie under the arrow (which goes 11
  // pixels on from its place, and is HALF of 18 to every side of its middle).
  const inner = Math.max(INNER, Math.min((wide + HALF) / (Math.abs(Math.cos(angle)) || 1e-9), (high + HALF) / (Math.abs(Math.sin(angle)) || 1e-9)) - 4);
  for (const r of radii) {
    const tip = at(r), text = at(r - inner);
    if (behind.some((b) => within(tip, TIP, TIP, b) || within(text, wide, high, b))) continue;
    if (clear.every((p) => [tip, text].every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= APART))) return { tip, text };
  }
  return null;
}
// For what is out of the picture and is told at its edge: from the edge of `frame` inward. On an upright phone the buttons reach far down, so the last is near to him.
const INWARD = [1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52, 0.44, 0.36, 0.3];
export function edgePlaces(angle, { left, right, top, bottom }) {
  const c = Math.cos(angle), s = Math.sin(angle), to = Math.min((c > 0 ? right : -left) / (Math.abs(c) || 1e-9), (s > 0 ? bottom : -top) / (Math.abs(s) || 1e-9));
  return INWARD.map((share) => (to - TIP) * share);
}
