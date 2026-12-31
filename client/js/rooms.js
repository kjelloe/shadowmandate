// client/js/rooms.js — the room behind the menu (IN-5, S15). It is a picture and nothing else: a scene of its own, drawn
// instead of the street while a menu is open. The street goes on underneath, undrawn, so that it is there again in the
// same frame as he steps out (scene.js, show).

import * as THREE from "three";
import { buildProcedural, applyTint, setCase, FIGURE_HEIGHT } from "./asset_factory.js";
import { resolveVisual, tintFor, detectionMark } from "./asset_resolver.js";
import { ROOMS, THICK, FOOT } from "./roombuild.js";
import { bodyPose, applyPose, KNEEL_DROP } from "./figure.js";
import { slewAlpha, smoothTo } from "./motion.js";
import { lightFrom } from "./lighting.js";
import { gradeAt } from "./grade.js";

export const ROOM_ROLES = { informant: "roomInformant", market: "roomMarket", coverShop: "roomCoverShop", cubby: "roomCubby" };
const ZOOM = [0.55, 1.9], CLOSEST = 1100, LEAST = 60, SEATED = 0.36;        // how far one may zoom; pixels to a cell at the most and the least; how much lower one sits, of his height
const SETTLE = 0.12;                              // seconds: a menu that grows or shrinks moves the room over, it does not jump
const PITCH = Math.PI / 4, WALL_OUT = [[0, -1], [1, 0], [0, 1], [-1, 0]];

// Outlines on the picture, from the room's middle, in cells: of all four views at once, so that it stands still while he turns it.
// `heartOf`: only what matters in it, which is he, whoever he talks to and what stands between them.
const TILT = Math.SQRT1_2, KEEP = 8, AT_LEAST = 210, HEAD = 0.19, FEET = 0.06;
export function outlineOf([w, d, h]) {
  const out = [];
  for (const [a, b] of [[w, d], [d, w]]) {
    const x = (a / 2 + THICK) * TILT, z = (b / 2 + THICK) * TILT, at = (across, away, y) => [across, -away * TILT - (y - h * 0.4) * TILT];
    out.push(at(x - z, x + z, h), at(-x - z, z - x, h), at(x + z, x - z, h), at(-x - z, z - x, -FOOT), at(x + z, x - z, -FOOT), at(z - x, -x - z, -FOOT));
  }
  return hullOf(out);
}
export function heartOf({ size: [, , h], him, them, over }) {
  const boxes = [him, them].filter(Boolean).map(({ x, z }) => [x, z, FEET, FEET, HEAD]);
  if (over) boxes.push([...over, 0.12]);
  const out = [];
  for (const [x, z, a, b, high] of boxes) for (const i of [-1, 1]) for (const j of [-1, 1]) for (const y of [0, high]) for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const p = (x + i * a) * u, q = (z + j * b) * v;
    out.push([(p + q) * TILT, ((q - p) * TILT - y + h * 0.4) * TILT], [(p + q) * TILT, ((p - q) * TILT - y + h * 0.4) * TILT]);
  }
  return hullOf(out);
}
function hullOf(points) {
  const sorted = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const side = (list) => { const out = []; for (const p of list) { while (out.length > 1 && turnOf(out.at(-2), out.at(-1), p) <= 1e-9) out.pop(); out.push(p); } return out.slice(0, -1); };
  return [...side(sorted), ...side(sorted.reverse())];
}
const turnOf = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);

// How large that outline can be with its middle there and nothing of it under `boxes` (what stands on the page) or over the edge.
// An edge keeps it away from a box as long as every corner of the box lies beyond it.
function fitOf(outline, { width, height, boxes }) {
  const ways = outline.map(([x, y], i) => { const [u, v] = outline[(i + 1) % outline.length], long = Math.hypot(u - x, v - y); return [(v - y) / long, (x - u) / long]; });
  ways.push([1, 0], [-1, 0], [0, 1], [0, -1]);
  const reach = ways.map(([a, b]) => Math.max(...outline.map(([x, y]) => a * x + b * y))), [right, left, below, above] = reach.slice(-4);
  return (x, y) => {
    let most = Math.min((width - KEEP - x) / right, (x - KEEP) / left, (height - KEEP - y) / below, (y - KEEP) / above);
    for (const b of boxes) {
      if (most <= 0) return 0;
      let far = 0;
      for (let i = 0; i < ways.length; i++) { const [p, q] = ways[i]; far = Math.max(far, (p * ((p > 0 ? b.left : b.right) - x) + q * ((q > 0 ? b.top : b.bottom) - y) - KEEP) / reach[i]); }
      most = Math.min(most, far);
    }
    return Math.max(0, most);
  };
}
function highest(of, { width, height }) {
  let best = { x: width / 2, y: height / 2, most: -1 };
  const look = (x, y) => { const most = of(x, y); if (most > best.most + 1e-6) best = { x, y, most }; };
  for (let y = 8; y < height; y += 16) for (let x = 8; x < width; x += 16) look(x, y);
  for (let step = 8; step >= 0.5; step /= 2) for (let again = true; again;) {
    const { x, y } = best;
    for (const dx of [-step, 0, step]) for (const dy of [-step, 0, step]) look(x + dx, y + dy);
    again = best.x !== x || best.y !== y;
  }
  return best;
}
// As large as can be with nothing of it covered. Where that would be a toy (a small phone, a menu across a low screen) it is
// AT_LEAST pixels wide, bare walls and corners go under the controls, and what matters in it still does not.
export function placeRoom(page, room) {
  const whole = fitOf(outlineOf(room.size), page), heart = fitOf(heartOf(room), page);
  const { x, y, most } = highest(whole, page), least = AT_LEAST / ((room.size[0] + room.size[1]) * TILT);
  if (most >= least) return { x, y, scale: Math.min(CLOSEST, most), whole: true };
  const seen = fitOf(outlineOf(room.size), { ...page, boxes: [] }), at = highest((u, v) => { const k = Math.min(heart(u, v), seen(u, v)); return k < least ? k : least + whole(u, v); }, page);
  return { x: at.x, y: at.y, scale: Math.max(LEAST, Math.min(least, at.most)), whole: false };
}

export function createRooms({ tokens, manifest, ringGeo, still, azimuthNow }) {
  const cfg = tokens.rooms, scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  const lamps = [["key", THREE.DirectionalLight], ["ambient", THREE.AmbientLight], ["bounce", THREE.DirectionalLight]].map(([name, Kind]) => { const lamp = new Kind(new THREE.Color(cfg.light[name].color), cfg.light[name].intensity); lamp.name = name; scene.add(lamp); return lamp; });
  const backdrop = new THREE.Color(cfg.backdrop), [night, day] = [cfg.glass.night, cfg.glass.day].map((hex) => new THREE.Color(hex));
  const grade = gradeAt({ ...tokens.look.grade, districts: { room: cfg.grade } }, { room: 1 }, 1), size = tokens.scale.figure, posed = {};
  let fitted = {}, kind = null, room = null, turned = 0, zoom = 1, own = [], place = null;

  const visual = (role) => { const found = resolveVisual(manifest, role); return found.kind === "procedural" ? { group: buildProcedural(found.key), entry: found.entry } : null; };
  // The paint of a figure is shared with everything built (asset_factory.js): only what is his own may be freed.
  const keep = (group, all) => group.traverse((o) => { if (o.isMesh) own.push(o.geometry, ...(all || o.name === "tint" ? [o.material] : [])); });
  function person(role, { x, z, sits = false, crouches = false }, toward) {
    const { group } = visual(role), at = new THREE.Group();
    keep(group, false);
    group.scale.setScalar(size);
    at.position.set(x, sits ? -SEATED * FIGURE_HEIGHT * size : crouches ? -KNEEL_DROP * size : 0, z);
    at.rotation.y = toward ? Math.atan2(toward.x - x, toward.z - z) : Math.PI;
    at.add(group);
    room.add(at);
    return { at, group, crouches };
  }

  function clear() {
    if (room) scene.remove(room);
    for (const x of own) x.dispose();
    room = null; own = []; kind = null;
  }
  function enter(next) {
    clear();
    const { group } = visual(ROOM_ROLES[next]), plan = ROOMS[next];
    kind = next; room = group; zoom = 1; place = null;
    keep(group, true);
    turned = azimuthNow() - Math.PI / 4;           // the far walls are the furnished ones, from wherever he looked at the street
    room.rotation.y = turned;
    const him = person("agent", plan.him, plan.them), them = plan.them && person(plan.them.role, plan.them, plan.him);
    if (them) applyTint(them.group, cfg.wears[next]);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(plan.him.x, 0.004, plan.him.z); ring.scale.setScalar(cfg.ring); ring.name = "ring";
    own.push(ring.material);
    room.add(ring);
    Object.assign(room.userData, { him, them, ring, mark: null });
    scene.add(room);
  }
  // `mark`: the detection he is known by; `dark` 0 to 1; `frame`: { width, height, boxes } of the page.
  function draw({ detection = 0, carries = false, dark, seconds, dt, azimuth, frame }) {
    const { him, them, ring, mark } = room.userData, now = detectionMark(detection), { size: extent } = ROOMS[kind], [w, d, h] = extent;
    if (mark !== now) { applyTint(him.group, tintFor(tokens, { tint: "state" }, now)); ring.material.color.set(tokens.marks[now]); room.userData.mark = now; }
    setCase(him.group, carries);
    for (const [who, seed] of [[him, 3], [them, 8]]) if (who) {
      const pose = bodyPose({ going: 0, crouch: 0, kneel: who.crouches ? 1 : 0, hurry: 0, swing: 0, phase: 0, fall: 0, time: seconds, seed, cfg: tokens.walk, still, looks: false, laden: who === him && carries ? 1 : 0 }, posed);
      applyPose(who.group, pose);
    }
    const view = [Math.sin(azimuth), Math.cos(azimuth)], c = Math.cos(turned), s = Math.sin(turned);
    for (const [side, [x, z]] of WALL_OUT.entries()) room.getObjectByName(`wall${side}`).visible = (x * c + z * s) * view[0] + (z * c - x * s) * view[1] < 0.12;
    const glass = room.getObjectByName("glass");
    glass?.material.color.lerpColors(day, night, dark);
    camera.position.set(view[0] * 4, h * 0.4 + 4, view[1] * 4);
    camera.lookAt(0, h * 0.4, 0);
    room.traverse((o) => { if (o.name === "halo") { o.rotation.set(0, azimuth - turned, 0); o.rotateX(-PITCH); } });
    for (const lamp of lamps) if (lamp.isDirectionalLight) lamp.position.set(...lightFrom(cfg.light[lamp.name], azimuth));
    if (fitted.frame !== frame || fitted.kind !== kind) fitted = { frame, kind, ...placeRoom(frame, ROOMS[kind]) };
    const alpha = still ? 1 : slewAlpha(dt, SETTLE), { width, height } = frame;
    place = Object.fromEntries(["x", "y", "scale"].map((k) => [k, smoothTo(place?.[k], fitted[k], alpha, Infinity)]));
    const { x, y } = place, scale = place.scale * zoom;
    Object.assign(camera, { left: -x / scale, right: (width - x) / scale, top: y / scale, bottom: (y - height) / scale });
    camera.updateProjectionMatrix();
    return { scene, camera };
  }
  return {
    // The room of that name, or null: the street again.
    show(next) { if (next === kind) return false; if (next) enter(next); else clear(); return true; },
    kind: () => kind, place: () => kind && { ...place, zoom, whole: fitted.whole, outline: outlineOf(ROOMS[kind].size), heart: heartOf(ROOMS[kind]) }, grade, backdrop, scene, camera, draw,
    zoomBy(f) { zoom = Math.max(ZOOM[0], Math.min(ZOOM[1], zoom * f)); },
  };
}
