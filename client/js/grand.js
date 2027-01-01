// client/js/grand.js — the few large signs on walls at street height (NV-4; specs/11, Q190; S15).
//
// Its ground is dark; what shines is the picture, the name and the frame. Two in three lie, one
// in three stands. One to a block at most, on a wall that looks on a street, with the name of a Firm of the game
// on it, and on some the glyph of the city (`cfg.city`: that share) in place of the picture. Which name is chance: it says nothing about who plays, who is an AI's or where an HQ is.
//
// A BOARD LIES ON ITS WALL. It stands out by three hundredths of a cell, begins over everybody's
// head and ends under the roof, so it hides nothing that its house does not hide already.

import { hash2 } from "./terrain3d.js";
import { LETTER_WIDE } from "./signs.js";

const FACES = [[1, 0], [-1, 0], [0, 1], [0, -1]], BLOCK = 4;

// The name as lines of whole words, with the largest letters for which they fit into
// `wide` x `high`: { lines, size }.
export function setName(name, wide, high, most) {
  const words = name.toUpperCase().split(" ");
  let best = null;
  // Every way to break it into lines.
  for (let cut = 0; cut < 2 ** (words.length - 1); cut++) {
    const lines = [words[0]];
    words.slice(1).forEach((w, i) => { if (cut & (1 << i)) lines.push(w); else lines[lines.length - 1] += ` ${w}`; });
    const size = Math.min(most, wide / (Math.max(...lines.map((l) => l.length)) * LETTER_WIDE), high / (lines.length * LINE));
    if (!best || size > best.size + 1e-9) best = { lines, size };
  }
  return best;
}
export const LINE = 1.12;                 // from one line to the next, in letters

// `base`: cell -> its building box. `taken`: "x,y" of cells whose wall has something already.
// `doors`: cells with a front door, which has a light of its own. `cfg`: tokens.dressing.grand. Returns the signs, each with the cells it hangs on.
export function grandSigns({ size, seed, tile, road, base, taken, doors, hues, pictures }, cfg) {
  const signs = [], seen = new Set(), h = (salt, x, y) => hash2(seed ^ salt, x, y);
  // Seven has nothing in common with sixteen names: the next board has another one.
  const first = Math.floor(h(0x6a05, 0, 0) * cfg.names.length);
  const pick = (list, v) => list[Math.floor(v * list.length) % list.length];
  const wallOf = (b, [dx, dy]) => (dx ? (dx > 0 ? b.x1 : b.x0) : (dy > 0 ? b.z1 : b.z0));
  // What is free of this wall: the board goes no higher than the lowest house it hangs on.
  function board(cells, dir, stands = false) {
    const [dx] = dir, low = stands ? cfg.tall.low : cfg.lows[cells[0].style] ?? cfg.low, wall = wallOf(cells[0], dir), top = Math.min(...cells.map((b) => b.h)) - cfg.roof, high = Math.min(stands ? cfg.tall.highMost : cfg.highMost, top - low);
    const from = Math.min(...cells.map((b) => (dx ? b.z0 : b.x0))), to = Math.max(...cells.map((b) => (dx ? b.z1 : b.x1)));
    const wide = Math.min(stands ? Math.min(cfg.tall.wideMost, high * cfg.tall.wide) : cfg.wideMost, to - from - 2 * cfg.edge);
    // A board that begins lower than usual would lie over what hangs above a door.
    if (low < cfg.low && cells.some((b) => doors.has(`${b.x},${b.y}`))) return null;
    if (high < (stands ? cfg.tall.highLeast : cfg.highLeast) || (!stands && wide < cfg.wideLeast) || cells.some((b) => Math.abs(wallOf(b, dir) - wall) > 0.002)) return null;
    return { cells, dir, stands, wall, wide, high, y: low + high / 2, mid: (from + to) / 2 };
  }
  // The next name in turn that is large enough to be read on it.
  function nameFor(wide, high, stands, from) {
    const list = cfg.names.map((_, i) => cfg.names[(from + i * 3) % cfg.names.length]);
    return list.find((name) => layBoard({ wide, high, name, stands }, cfg).size >= cfg.letterLeast) ?? list[0];
  }
  // Another hue than the two boards nearest by have; where that is no hue, than the nearest has.
  function hueFor(list, at, v) {
    const near = signs.map((s) => [Math.max(Math.abs(s.x - at.x), Math.abs(s.z - at.z)), s.hex]).filter(([far]) => far < cfg.alike).sort((a, b) => a[0] - b[0]).slice(0, 2);
    for (let n = near.length; n >= 0; n--) {
      const left = list.filter((hex) => !near.slice(0, n).some(([, other]) => other === hex));
      if (left.length) return pick(left, v);
    }
    return list[0];
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (tile(x, y) !== BLOCK || seen.has(y * size + x)) continue;
    const block = [[x, y]], found = [], standing = [], weigh = (got, cx, cy, dir) => [got.wide * got.high * (0.5 + h(0x6a02 + dir[0] * 3 + dir[1] * 7, cx, cy)), got];
    seen.add(y * size + x);
    for (let i = 0; i < block.length; i++) for (const [dx, dy] of FACES) {
      const [nx, ny] = [block[i][0] + dx, block[i][1] + dy], key = ny * size + nx;
      if (tile(nx, ny) === BLOCK && !seen.has(key)) { seen.add(key); block.push([nx, ny]); }
    }
    for (const [cx, cy] of block) {
      const b = base.get(cy * size + cx);
      if (!b || taken.has(`${cx},${cy}`) || h(0x6a01, x, y) >= (cfg.share[b.style] ?? 0)) continue;
      for (const dir of FACES) {
        if (!road(cx + dir[0], cy + dir[1])) continue;
        // Alone, or with the next cell of the same house.
        const [ax, ay] = dir[0] ? [0, 1] : [1, 0], next = base.get((cy + ay) * size + cx + ax);
        const both = next && next.lot === b.lot && !taken.has(`${cx + ax},${cy + ay}`) && road(cx + ax + dir[0], cy + ay + dir[1]) ? board([b, next], dir) : null;
        const got = both ?? board([b], dir);
        if (got) found.push(weigh(got, cx, cy, dir));
        const upright = board([b], dir, true);
        if (upright) standing.push(weigh(upright, cx, cy, dir));
      }
    }
    if (!found.length && !standing.length) continue;
    // As many stand as should by now, wherever a wall is high enough for one.
    const stand = standing.length && signs.filter((s) => s.stands).length < cfg.upright * (signs.length + 1);
    const [, { cells, dir: [dx, dy], stands, wall, wide, high, y: up, mid }] = (stand || !found.length ? standing : found).reduce((a, b) => (b[0] > a[0] ? b : a)), [{ style }] = cells;
    const at = { x: dx ? wall + dx * cfg.out : mid, z: dx ? mid : wall + dy * cfg.out };
    signs.push({ kind: "grand", ...at, y: up, stands, nx: dx, nz: dy, wide, high, style, piece: `grand ${x},${y}`,
      cells: cells.map((b) => `${b.x},${b.y}`), hex: hueFor(cfg.hues[style] ?? hues[style], at, h(0x6a03, x, y)), picture: h(0x6a07, x, y) < (cfg.city ?? 0) ? "city" : pick(pictures[style], h(0x6a04, x, y)), name: nameFor(wide, high, stands, first + signs.length * 7), v: h(0x6a06, x, y), mode: "steady" });
  }
  return signs;
}

// One large board in one street of each commercial district (LT-1). `boards`: what grandSigns gave; `small`: cells whose houses carry signs of their own; `districtAt`: null outside a commercial district.
// The street is the one with most of them. Returns the boards, of which one a district is `hero`; those it took the place of are gone.
export function heroBoards(boards, { size, seed, road, base, taken, districtAt, small, hues, pictures }, cfg) {
  const { board: hero } = cfg, best = new Map(), h = (salt, x, y) => hash2(seed ^ salt, x, y);
  for (const b of base.values()) for (const dir of FACES) {
    const [ax, ay] = dir[0] ? [0, 1] : [1, 0], cells = [], owner = districtAt(b.x, b.y);
    for (let i = 0; i < 3; i++) {
      const n = base.get((b.y + i * ay) * size + b.x + i * ax);
      if (b.style !== "commercial" || owner === null || !n || n.lot !== b.lot || taken.has(`${n.x},${n.y}`) || !road(n.x + dir[0], n.y + dir[1]) || districtAt(n.x, n.y) !== owner) break;
      cells.push(n);
      const wallOf = (c) => (dir[0] ? (dir[0] > 0 ? c.x1 : c.x0) : (dir[1] > 0 ? c.z1 : c.z0)), from = dir[0] ? b.z0 : b.x0, to = dir[0] ? n.z1 : n.x1;
      const high = Math.min(hero.highMost, Math.min(...cells.map((c) => c.h)) - cfg.roof - cfg.low), wide = Math.min(hero.wideMost, to - from - 2 * cfg.edge);
      if (high < hero.highLeast || wide < hero.wideLeast || cells.some((c) => Math.abs(wallOf(c) - wallOf(b)) > 0.002)) continue;
      // Signs on both sides of the street before it, as far as it reaches.
      let many = 0;
      for (let d = -hero.reach; d <= hero.reach; d++) for (const over of [0, 1, 2]) if (small.has(`${b.x + ax * d + dir[0] * over},${b.y + ay * d + dir[1] * over}`)) many++;
      const worth = wide * high * (1 + 0.25 * many) * (0.9 + 0.2 * h(0x6b01, b.x, b.y));
      if (worth > (best.get(owner)?.worth ?? 0)) best.set(owner, { worth, cells: [...cells], dir, wall: wallOf(b), wide, high, mid: (from + to) / 2 });
    }
  }
  const made = [...best.values()].map(({ cells, dir: [dx, dy], wall, wide, high, mid }, i) => {
    const { x, y } = cells[0], v = h(0x6b02, x, y);
    return { kind: "grand", hero: true, x: dx ? wall + dx * cfg.out : mid, z: dx ? mid : wall + dy * cfg.out, y: cfg.low + high / 2, stands: false, nx: dx, nz: dy, wide, high, style: "commercial", piece: `hero ${x},${y}`,
      cells: cells.map((c) => `${c.x},${c.y}`), hex: (cfg.hues.commercial ?? hues.commercial)[Math.floor(v * 2)], picture: pictures.commercial[Math.floor(h(0x6b03, x, y) * 2)], name: cfg.names[(Math.floor(h(0x6b04, 0, 0) * 16) + i * 7) % cfg.names.length], v, mode: "steady" };
  });
  const under = new Set(made.flatMap((s) => s.cells));
  return boards.filter((s) => !s.cells.some((c) => under.has(c))).concat(made);
}
// The pieces that make room for it: the nearest in its street, on both sides.
export function beside(hero, signs, { small, reach }) {
  const along = (s) => Math.abs(hero.nx ? s.z - hero.z : s.x - hero.x), across = (s) => (hero.nx ? (s.x - hero.x) * hero.nx : (s.z - hero.z) * hero.nz), near = new Map();
  for (const s of signs) if (!s.hero && s.piece && !s.roof && ["blade", "banner", "screen", "grand", "tube"].includes(s.kind) && along(s) <= reach && across(s) > -0.3 && across(s) < 1.7) near.set(s.piece, Math.min(near.get(s.piece) ?? 9, along(s)));
  return new Set([...near].sort((a, b) => a[1] - b[1]).slice(0, small).map(([piece]) => piece));
}

// Where everything on a board goes, from its middle: the picture on the left of a wide one and at
// the top of a high one, the name in the rest. On one that stands the name runs down (`down`) when
// it can be larger so. { picture: { x, y, size }, lines: [{ text, x, y }], size, down }
export function layBoard({ wide, high, name, stands = false }, cfg) {
  const across = !stands, { margin: gap, picture: share } = across ? cfg : cfg.tall, w = wide - 2 * gap, hi = high - 2 * gap;
  const size = across ? Math.min(hi, w * share) : Math.min(w, hi * share);
  const room = across ? [w - size - gap, hi] : [w, hi - size - gap], flat = setName(name, ...room, cfg.letterMost), turned = across ? null : setName(name, room[1], room[0], cfg.letterMost);
  const down = !!turned && turned.size > flat.size, { lines, size: letter } = down ? turned : flat;
  const x = across ? (size + gap) / 2 : 0, y = across ? 0 : -(size + gap) / 2, off = (i) => ((lines.length - 1) / 2 - i) * letter * LINE;
  return { picture: { x: across ? -(w - size) / 2 : 0, y: across ? 0 : (hi - size) / 2, size }, size: letter, down,
    lines: lines.map((text, i) => (down ? { text, x: x + off(i), y } : { text, x, y: y + off(i) })) };
}
