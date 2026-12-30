// client/js/roofroom.js — who has which ground on the roofs (specs/12, S15). No two things up there may touch: what the
// massing puts there, signs, landmarks, rails, pipes and all the small ones. dressing.js asks here before it places one.

import { gardenBox, ROOF_ROUND, roundOnRoof } from "./terrain3d.js";
import { TUBE_WIDE } from "./signs.js";

const AIR = 0.006;                       // between two of them
const around = (kind, x, z, hx, hz, more) => ({ kind, x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, ...more });
const turned = (turn, [w, d]) => (Math.abs(Math.sin(turn)) > 0.5 ? [d, w] : [w, d]);
export const touches = (a, b, air = AIR) => a.x0 < b.x1 + air && a.x1 > b.x0 - air && a.z0 < b.z1 + air && a.z1 > b.z0 - air;

// The ground a thing of dressing.js's plan takes. `spans`: half its width and depth. A plinth is a little wider than what it carries.
export const boxOfThing = (t, spans) => { const more = t.plinth ? 0.01 : 0; return around(t.kind, t.x, t.z, ...turned(t.turn, spans).map((v) => v + more)); };
export const boxOfRail = (t) => around("rail", t.x, t.z, ...(t.alongX ? [t.long / 2, 0.0035] : [0.0035, t.long / 2]));
// A sign that stands on a roof, or is painted on it; null for one on a wall.
export function boxOfSign(s) {
  const along = (half, deep, off = 0) => around(s.kind, s.x + s.nx * off, s.z + s.nz * off, s.nx ? deep : half, s.nx ? half : deep);
  if (s.kind === "pylon") return along(s.cell / 2 + 0.016, s.cell / 2 + 0.016);
  if (s.kind === "crown") return along((s.count * s.cell) / 2 + 0.012, 0.018);
  if (s.kind === "billboard") return along(s.wide / 2 + 0.0125, 0.0245, -0.0245);
  if (s.kind === "tube" && s.roof) return along(s.long / 2, TUBE_WIDE / 2);
  if (s.kind === "mark") { const half = [(s.count * s.cell) / 2, s.cell / 2]; return around(s.kind, s.x, s.z, ...(s.turn % 2 ? [half[1], half[0]] : half)); }
  return null;
}
// What the massing has put on a roof cell.
export function boxOfDecor(d, b) {
  if (d.kind === "garden") return { kind: d.kind, ...gardenBox(b) };
  if (!ROOF_ROUND[d.kind]) return null;
  const half = d.kind === "mast" ? 0.025 : ROOF_ROUND[d.kind][2];
  return around(d.kind, ...roundOnRoof(d, b), half, half);
}

export function createRoom(size) {
  const cells = new Map();
  const over = (box, visit) => {
    for (let y = Math.floor(box.z0 - AIR); y <= Math.floor(box.z1 + AIR); y++) for (let x = Math.floor(box.x0 - AIR); x <= Math.floor(box.x1 + AIR); x++) if (visit(y * size + x)) return true;
    return false;
  };
  return {
    take(box) { if (box) over(box, (key) => { if (!cells.has(key)) cells.set(key, []); cells.get(key).push(box); return false; }); },
    // `but`: one whose neighbour it may be, such as the garden it stands in or the next length of the same pipe.
    free: (box, but = null) => !over(box, (key) => (cells.get(key) ?? []).some((o) => o !== but && !(but && o.line === but) && touches(box, o))),
  };
}
