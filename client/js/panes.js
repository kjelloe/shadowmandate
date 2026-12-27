// client/js/panes.js — where he stands in the picture while a pane is open (CF-8, S12).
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
