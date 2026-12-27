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

// Where the arrow to the objective stands: as far from the middle as it can be without lying
// on somebody he could shoot at or half behind a pane, or null. `clear`: what has to be seen,
// `pane`: its box, both from the middle, in pixels. The number of cells stands on the inner
// side of it.
const ARROW = [0.34, 0.27, 0.38], APART = 40, INNER = 26;
export function arrowPlace({ angle, width, height, clear = [], pane = null }) {
  const at = (r) => ({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  for (const share of ARROW) {
    const r = Math.min(width, height) * share, tip = at(r), text = at(r - INNER);
    const behind = (q) => pane && q.x > pane.left - 14 && q.x < pane.right + 14 && q.y > pane.top - 14 && q.y < pane.bottom + 14;
    if (![tip, text].some(behind) && clear.every((p) => [tip, text].every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= APART))) return { tip, text };
  }
  return null;
}
