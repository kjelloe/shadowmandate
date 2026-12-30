// client/js/minimap.js — the corner radar.
//
// This is the old full-screen 2D renderer, sized down. At 160px it reads as a
// radar rather than a low-resolution world, which is what it was always better
// suited to being.

// The tile palette used to be a literal table here, hand-synced against a
// second copy in terrain3d.js. It is a style token now (D46): the radar and the
// diorama read the SAME table, so they cannot drift apart, and a Q41c look
// candidate changes both at once.
const CELL = 256, BLOCK = 4;

import { siteRoles, objectiveCell, siteRole, burnedGuidance, pinnedCells, coverShops } from "./models.js";
import { mark, terrain } from "./assets.js";
import { detectionMark } from "./asset_resolver.js";

// By the way he looks: longer than it is wide, or the point is not to be told from a corner.
const TRIANGLE = { 0: [[3.6, 0], [-2, 2], [-2, -2]], 2: [[0, -3.6], [2, 2], [-2, 2]], 4: [[-3.6, 0], [2, 2], [2, -2]], 6: [[0, 3.6], [2, -2], [-2, -2]] };
const FLAT = [[-3.2, -0.9], [3.2, -0.9], [3.2, 0.9], [-3.2, 0.9]];

export function createMinimap(canvas) {
  const ctx = canvas.getContext("2d");
  let tiles = null, baked = null, bakedSize = 0;

  // The terrain never changes, so bake it once to an offscreen canvas and blit
  // it each frame. Re-drawing 4096 rects per tick for a 160px widget would be
  // absurd. Several pixels a cell, so that a street is a line and a block has an edge.
  const FINE = 6;
  function bake(size) {
    baked = document.createElement("canvas");
    baked.width = size * FINE; baked.height = size * FINE;
    const b = baked.getContext("2d");
    const T = terrain();
    const at = (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? BLOCK : tiles[y * size + x]);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        b.fillStyle = T.tiles[tiles[y * size + x]] ?? T.unknown;
        b.fillRect(x * FINE, y * FINE, FINE, FINE);
        if (at(x, y) !== BLOCK) continue;
        // The side the light comes from.
        b.globalAlpha = 0.5;
        b.fillStyle = T.radarEdge;
        if (at(x, y - 1) !== BLOCK) b.fillRect(x * FINE, y * FINE, FINE, 1);
        if (at(x - 1, y) !== BLOCK) b.fillRect(x * FINE, y * FINE, 1, FINE);
        b.globalAlpha = 1;
      }
    }
    bakedSize = size;
  }

  // As many pixels as the screen has: on a phone the radar was drawn at half of them.
  // Asked twice a second, because asking has the browser lay out the page.
  let shown = 0, dots = 1, askedAt = -1e9;
  function fit() {
    const now = Date.now();
    if (now - askedAt < 500) return;
    askedAt = now;
    const css = canvas.clientWidth || canvas.width, ratio = Math.min(globalThis.devicePixelRatio || 1, 3);
    if (css === shown && ratio === dots) return;
    shown = css; dots = ratio;
    canvas.width = canvas.height = Math.round(css * ratio);
  }

  return {
    setTiles(next, size) { tiles = next; if (tiles) bake(size); },
    hasTiles() { return tiles !== null; },
    draw(view, pinnedIds = null, frame = null, keyCell = null) {
      if (!view) return;
      fit();
      const w = shown, h = shown;
      ctx.setTransform(dots, 0, 0, dots, 0, 0);
      ctx.fillStyle = terrain().backdrop;
      ctx.fillRect(0, 0, w, h);
      if (baked) ctx.drawImage(baked, 0, 0, bakedSize * FINE, bakedSize * FINE, 0, 0, w, h);
      const s = w / view.size;
      const dot = (cx, cy, colour, r = 1.6) => {
        ctx.fillStyle = colour;
        ctx.beginPath(); ctx.arc(cx * s, cy * s, r, 0, Math.PI * 2); ctx.fill();
      };
      // Who is who is said by the shape too: a point for his own, a triangle for a patrol,
      // a diamond for a rival.
      const shape = (cx, cy, colour, points) => {
        ctx.fillStyle = colour;
        ctx.beginPath();
        for (const [x, y] of points) ctx.lineTo(cx * s + x, cy * s + y);
        ctx.closePath(); ctx.fill();
      };
      const box = (cx, cy, colour, half) => { ctx.strokeStyle = colour; ctx.lineWidth = 1.4; ctx.strokeRect(cx * s - half, cy * s - half, half * 2, half * 2); };
      // What the picture shows of it, at its true size, under everything that means more.
      if (frame) {
        ctx.strokeStyle = mark("viewFrame"); ctx.lineWidth = 1;
        ctx.beginPath();
        for (const { x, y } of frame) ctx.lineTo(x * s, y * s);
        ctx.closePath(); ctx.stroke();
      }
      // Same colour language as the diorama — two views that disagree about
      // what is highlighted are worse than one view.
      const roles = siteRoles(view);
      for (const site of view.sites) {
        const role = roles.get(site.id);
        dot(site.cellX, site.cellY,
          mark(siteRole(role)),
          role ? 2.2 : 1.4);
      }
      const objective = objectiveCell(view);
      if (objective) {
        const pulse = 3 + 1.6 * Math.sin(view.tick / 4);
        // Same mark as the world's objective ring (playtest 11): the two
        // surfaces must agree about what the mission-target colour means.
        ctx.strokeStyle = mark("objective"); ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(objective.cellX * s, objective.cellY * s, pulse, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Cover shops, ALWAYS (playtest 13, finding 1). Drawn before the movers
      // so a patrol dot is never hidden under a piece of scenery: the radar's
      // job is to show what can hurt you first.
      //
      // A HOLLOW marker, not a dot. The first cut drew filled dots and they were
      // indistinguishable from the site tokens already covering the radar —
      // present, findable only if you knew to look, which is not what "visible
      // as a place of interest" means. Shape carries the kind; the token carries
      // the colour, as everywhere else (D46).
      for (const shop of coverShops(view)) {
        ctx.strokeStyle = mark("coverShop"); ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(shop.cellX * s, shop.cellY * s, 2.8, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Patrols. An ALERTED one is a caution marker, not a dot in a different
      // colour (playtest 13, finding 4): it is bigger, it pulses, and it wears
      // a ring. At radar scale a 1.6px dot changing hue is simply not something
      // a player notices while doing anything else.
      for (const p of view.patrols) {
        const x = p.x + p.offX / 256, y = p.y + p.offY / 256;
        // Put out he lies there: flat, and pointing nowhere, for he sees nobody.
        if (p.disabled) { shape(x, y, mark("patrolDown"), FLAT); continue; }
        // The point of the triangle is where he looks (Q80), called out or not.
        if (!p.alerted) { shape(x, y, mark("patrol"), TRIANGLE[p.facing]); continue; }
        const pulse = 1 + 0.25 * Math.sin(view.tick / 2);
        shape(x, y, mark("patrolAlert"), TRIANGLE[p.facing].map(([px, py]) => [px * 1.3 * pulse, py * 1.3 * pulse]));
        ctx.strokeStyle = mark("patrolAlert"); ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x * s, y * s, 5.2 * pulse, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Cameras on the radar too: knowing WHERE the watched ground is, is half
      // of planning a route around it. Small, because a camera is a fixture
      // rather than a mover — the radar's job is to show what changed.
      for (const x of view.beams ?? []) {
        ctx.strokeStyle = mark(x.live ? "beamLive" : "beamDark");
        ctx.lineWidth = x.live ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(x.cellX * s, x.cellY * s);
        ctx.lineTo(x.toX * s, x.toY * s);
        ctx.stroke();
      }
      for (const c of view.cameras ?? []) {
        if (c.disabled) box(c.cellX, c.cellY, mark("cameraDisabled"), 1.2);
        else dot(c.cellX, c.cellY, mark("camera"), 1.2);
      }
      // Tents he has seen or paid to know of. The informant says that the door is on the map.
      for (const h of view.rivalHqs ?? []) box(h.cellX, h.cellY, mark("rivalHq"), 2.8);
      // Pinned contracts (playtest 3): a steady double ring over the site
      // token, distinct from the objective's PULSING ring — the pulse means
      // "current", the steady ring means "watched".
      for (const p of pinnedCells(view, pinnedIds)) {
        ctx.strokeStyle = mark("pinned"); ctx.lineWidth = 1.2;
        for (const r of [3.4, 5]) {
          ctx.beginPath(); ctx.arc(p.cellX * s, p.cellY * s, r, 0, Math.PI * 2); ctx.stroke();
        }
      }
      // Burned (playtest 3): ping the nearest cover shop. Same pulse rhythm as
      // the objective ring but in the shop's own colour, so "go here to fix
      // this" cannot be mistaken for "go here to work".
      const respray = burnedGuidance(view);
      if (respray) {
        const pulse = 3 + 1.8 * Math.sin(view.tick / 3);
        ctx.strokeStyle = mark("coverShop"); ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(respray.cellX * s, respray.cellY * s, pulse, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (const r of view.rivals) {
        shape(r.x / CELL, r.y / CELL, mark("rival"), [[0, -3], [3, 0], [0, 3], [-3, 0]]);
        if (!r.protected) continue;
        ctx.strokeStyle = mark("protected"); ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc((r.x / CELL) * s, (r.y / CELL) * s, 4, 0, Math.PI * 2); ctx.stroke();
      }
      // The HQ as an EMBLEM, not a dot (playtest 3): the dot vanished into the
      // dark ground and a player who drifted two streets away had no idea
      // where home was. Ring + core reads at radar size on every tile colour.
      if (view.hq) {
        const hx = view.hq.cellX * s, hy = view.hq.cellY * s;
        ctx.strokeStyle = mark("ownHq"); ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(hx, hy, 4.4, 0, Math.PI * 2); ctx.stroke();
        dot(view.hq.cellX, view.hq.cellY, mark("ownHq"), 2.4);
      }
      for (const a of view.agents) {
        const colour = mark(detectionMark(a.detection));
        dot(a.x / CELL, a.y / CELL, colour, 2.6);
      }
      if (keyCell) box(keyCell.x + 0.5, keyCell.y + 0.5, mark("keyMark"), 3.6);
    },
  };
}
