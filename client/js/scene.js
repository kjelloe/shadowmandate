// client/js/scene.js — the 2.5D diorama (S12).
//
// An orthographic camera at the classic 1993 isometric view (playtest 4): 45-degree
// azimuth so every building shows two facades and a roof, pitched at 40
// degrees, close enough to read doorways.
//
// ROTATION IS QUARTER-TURNS ONLY (playtest 13, finding 3). The old rule here was
// "no player rotation at all", for a real reason — a freely spinnable world
// destroys your sense of where the patrol was. But a fixed compass also means
// the two facades pointing away from the camera are permanently unknowable, and
// a stealth game where you cannot look behind a building is hiding the board
// from the player. The compromise keeps both: FOUR discrete azimuths, all in
// the 45-degree family, so every view is the same readable two-facade read and
// the compass has four memorable states rather than a continuum.
//
// The camera CLAMPS to the map. Without that, dropping near a corner leaves
// half the screen showing nothing — which is exactly what playtest 2 saw and
// reasonably read as "off centre".
//
// MOTION IS SMOOTHED HERE, not in the engine: views arrive at 10 Hz and the frame
// loop runs on rAF. smooth.js plays the views back a little behind the newest one,
// so that everybody walks at an even pace, and the camera glides after the operative
// AS DRAWN. It used to follow the reported place, which jumped 23 pixels ten times a
// second under a figure that was smooth.

import * as THREE from "three";
import { setTerrainTokens, withoutFaults, surfaceHeightAt, roadFeatures, softDisc, hash2, TRAIT_STYLES } from "./terrain3d.js";
import { buildCity } from "./cityscape.js";
import { weatherAt, hourAt } from "./atmosphere.js";
import { createQuality, startLevel, LEVELS } from "./quality.js";
import { bodyPose, applyPose, layDown, wayToLie, WAYS, CURLED, KNEEL_DROP } from "./figure.js";
import { createSprites } from "./glow.js";
import { createEffects } from "./effects.js";
import { buildArea, setAreaTokens } from "./area3d.js";
import { kitsOf } from "./interior.js";
import { siteRoles, objectiveCell, buildingRole, siteVisual, burnedGuidance, coverShops, pinnedCells, hqInBuilding, moveTarget, walkOffset, pavementOffset, doorFront, ARRIVE_CLAMP, areaView, goalInside, figureKey, evacDisplay } from "./models.js";
import { buildProcedural, applyTint, buildOutline, setHeld, setCase, FIGURE_HIP, FIGURE_HEIGHT } from "./asset_factory.js";
import { slewAlpha, smoothTo, easeAngle, startGait, advanceGait, gaitPose, onPavement, lessMotion } from "./motion.js";
import { createPlayback, createFollow, springTo, startTrack, noteTrack, playTrack, startStrider, stride } from "./smooth.js";
import { createPixelPass } from "./pixelpass.js";
import { createGlowPass } from "./glowpass.js";
import { lightFrom } from "./lighting.js";
import { gradeAt, setGrade, districtsRound } from "./grade.js";
import { createHandLayer } from "./handlayer.js";
import { aimMarks, apart, insidePicture, isDrawn } from "./hand.js";
import { createCutaway, figureBehindMass } from "./cutaway.js";
import { defaultZoom, nextStep, nearestStep } from "./zoom.js";
import { markSide, openHalf, cellsForBoth, farthestOut, middleFor } from "./keymark.js";
import { createCrowd, lookOf } from "./crowd.js";
import { createRooms } from "./rooms.js";
import { resolveVisual, tintFor, detectionMark } from "./asset_resolver.js";
import { art } from "./assets.js";

export { slewAlpha, smoothTo };

export const CELL = 256;   // world units per cell, matching the engine

// Engine octants are 0=E 1=NE 2=N 3=NW 4=W 5=SW 6=S 7=SE, on a grid where +x is
// east and +y is SOUTH; the diorama maps engine y onto scene +z.
//
// DERIVED, NOT GUESSED. A model's barrel points along +Z, and `rotation.y = t`
// sends +Z to (sin t, 0, cos t). Facing south (engine +y, scene +z) therefore
// needs t = 0, and each octant anticlockwise adds an eighth turn:
//
//   t = octant * PI/4 + PI/2
//
// The first version of this line was `-PI/2 + octant * PI/4` — off by PI, which
// points EVERY camera at its own back. It was checked against the eight unit
// vectors rather than eyeballed, because a camera facing exactly the wrong way
// renders perfectly and reads as a plausible piece of set dressing; the test
// below pins all eight so it cannot drift back.
export function octantToRadians(octant) {
  return (octant & 7) * (Math.PI / 4) + Math.PI / 2;
}

// The palette used to live here as literal hex, duplicated into the minimap.
// It now lives in client/assets/metadata/style_tokens.json, which is the single
// source of truth for both surfaces (D46) — test/art_pipeline.test.js fails if
// a colour creeps back into this file.

// How far from the map edge the camera TARGET must be clamped so the thing
// being followed stays on screen under a rotated view. The first cut clamped
// the whole rotated view rectangle inside the map — which near a corner
// pushed the camera 18 cells off the agent, and an off-screen operative is a
// worse failure than dark backdrop past the map edge (the void is night; the
// missing agent is a bug). A clamped target's worst per-axis offset is the
// margin itself, and rotation stretches that offset by at most
// |cos az| + |sin az| along either screen axis, so keeping
// margin * (|cos| + |sin|) inside the tighter half-extent keeps the target
// visible everywhere. Pure, because this is exactly the kind of maths that
// renders "wrong but plausibly".
export function clampMargin(halfX, halfY, pitch, azimuth) {
  const halfYg = halfY / Math.sin(pitch);
  const c = Math.abs(Math.cos(azimuth)), s = Math.abs(Math.sin(azimuth));
  return Math.min(halfX, halfYg) / (c + s);
}

// Clamp so the visible frustum stays inside the bounds when they are larger
// than the view, and centre it when they are smaller. Per-axis extents, because
// a mission compound is 24x16: clamping both axes against a single size would
// crop the long one or show void past the short one.
export function clampCameraRect(target, sizeX, sizeY, halfSpanX, halfSpanY) {
  const clampAxis = (v, size, half) => {
    if (size <= half * 2) return size / 2;
    return Math.min(size - half, Math.max(half, v));
  };
  return {
    x: clampAxis(target.x, sizeX, halfSpanX),
    y: clampAxis(target.y, sizeY, halfSpanY),
  };
}

// The square case — the city map — kept as its own name because that is what
// every street caller means.
export function clampCamera(target, size, halfSpanX, halfSpanY) {
  return clampCameraRect(target, size, size, halfSpanX, halfSpanY);
}

// The four sanctioned camera azimuths (playtest 13, finding 3). Quarter turns
// off the base 45 degrees: every one of them shows two facades, so rotating
// never lands on the flat single-facade view that reads as a different game.
export const BASE_AZIMUTH = 45 * (Math.PI / 180);
export function azimuthFor(quarter) {
  return BASE_AZIMUTH + (((quarter % 4) + 4) % 4) * (Math.PI / 2);
}

// Screen drag -> ground displacement of the camera TARGET, so the world
// follows the cursor under a right-drag.
//
// DERIVED, NOT GUESSED (the octantToRadians lesson): with the camera behind the
// target at azimuth `az`, the ground vector pointing screen-right is
// (cos az, -sin az) and the one pointing screen-DOWN is (sin az, cos az).
// Vertical screen motion is foreshortened by the pitch, so a pixel of vertical
// drag covers 1/sin(pitch) as much ground as a horizontal one — without that
// term the world slides diagonally away from the cursor, which feels broken in
// a way that is very hard to name while playing.
export function panDelta(dxPx, dyPx, azimuth, pitch, unitsPerPixel) {
  const dx = dxPx * unitsPerPixel;
  const dy = (dyPx * unitsPerPixel) / Math.sin(pitch);
  const c = Math.cos(azimuth), s = Math.sin(azimuth);
  // Negated: dragging right must move the world right, i.e. the camera LEFT.
  return { dx: -(dx * c + dy * s), dy: -(dx * -s + dy * c) };
}

// The ring under a figure follows its size and the zoom. Yours is the bigger one:
// it is how you find yourself. It stays below the shoulders at street zoom
// (specs/10, 5.6); zoomed out it grows past them, because there it is the marker.
const OWN_RING = 1.73, NPC_RING = 1.45;
export function figureRings(figureScale, zoomCells) {
  const zoom = figureScale * Math.max(0.6, Math.min(3, zoomCells / 10));
  return { own: OWN_RING * zoom, npc: NPC_RING * zoom };
}
// The least the picture must show while a weapon is drawn (Q93), in cells across.
// Two numbers, because a wide screen runs out of street at the top and the bottom,
// a phone at its sides. Never closer than the player's own zoom.
function drawnZoom(own, { across, down }, aspect) {
  return Math.max(own, across, down * aspect);
}
// A ring round a place lets go of whoever stands in it (specs/10, 5.6): on the landing
// picture it used to cover him. `far`: how far off he is, in cells.
export const ringShows = (far) => 0.22 + 0.78 * Math.max(0, Math.min(1, (far - 0.5) / 0.4));
const sameList = (a, b) => a === b || (a?.length === b?.length && !!a && a.every((v, i) => v === b[i]));
// The doorway of premises as they stand in the street (asset_factory.js, at the scale of the
// manifest), in cells: how far behind the middle of its cell, how wide and high inside the
// frame, how thick the frame; `least`: never under so many pixels high.
export const DOORWAY = { back: 0.03, wide: 0.22, high: 0.23, edge: 0.022, least: 22 };
export const RING_RADIUS = 0.62, RING_TUBE = 0.07, RING_EDGE = 0.045, RING_DARK = 0.012;

// How far out the point of a patrol's ring lies: at the ring, unless he would stand on it. On the
// screen he covers a strip of ground behind him, as wide as he is and, from 45 degrees above, as long
// as he is tall. `away`: the angle between his look and straight up the picture; all in cells.
const STRIP = { wide: 0.034, long: 0.212 };
export function pointFoot(away, radius) {
  const s = Math.abs(Math.sin(away)), c = Math.cos(away), half = 0.57 * radius + 1.9 * RING_EDGE * (radius / RING_RADIUS);
  const past = STRIP.wide * s + STRIP.long * Math.max(0, c), beside = s > 0.02 ? (STRIP.wide + half * Math.max(0, c)) / s : Infinity;
  return Math.max(1.17 * radius, Math.min(past, beside));
}
// Who stands in a ring is drawn over it: every figure that has one leaves this in the picture where he
// is seen, and rings keep off it. Passers-by do not, or a crowd would hide a patrol's ring.
const STOOD_ON = 1;
const standsOut = (m) => Object.assign(m, { stencilWrite: true, stencilRef: STOOD_ON, stencilZPass: THREE.ReplaceStencilOp });
const POSTURE = ["sneak", null, "hurry"];
const CARRY_AGENT = 3;              // engine/agents.js; the page takes nothing from there

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true });
  renderer.toneMapping = THREE.CustomToneMapping;              // grade.js
  const { tokens: given, manifest } = art(), stillLegs = lessMotion(), tokens = stillLegs ? withoutFaults(given) : given;
  renderer.setClearColor(new THREE.Color(tokens.lighting.clear));
  setTerrainTokens(tokens.terrain);
  setAreaTokens(tokens.areaPalette, tokens.tone?.compounds);

  const scene = new THREE.Scene();
  // NO FOG. The first version set Fog(colour, 40, 110) — but an orthographic
  // camera pitched from 90 units up sits well over 110 units from the
  // ground, so EVERY fragment fell beyond fog.far and rendered as 100% fog
  // colour. Fog colour equalled clear colour, so the scene drew perfectly and
  // was completely invisible: an empty-looking canvas with no error anywhere.
  // If depth cueing is wanted later, derive the range from CAMERA_DISTANCE
  // below rather than guessing constants.

  const L = tokens.lighting;
  const key = new THREE.DirectionalLight(new THREE.Color(L.key.color), L.key.intensity);
  scene.add(key);
  const ambient = new THREE.AmbientLight(new THREE.Color(L.ambient.color), L.ambient.intensity);
  scene.add(ambient);
  const bounce = new THREE.DirectionalLight(new THREE.Color(L.bounce.color), L.bounce.intensity);
  scene.add(bounce);
  // D63a: the base tokens are the NIGHT look; lightingDay is what the cycle
  // eases toward. Both ends precomputed; the mix slews so dawn is a fade, not
  // a light switch.
  const DAY = tokens.lightingDay ?? null;
  const lightEnds = DAY ? {
    key: [new THREE.Color(L.key.color), new THREE.Color(DAY.key.color), L.key.intensity, DAY.key.intensity],
    ambient: [new THREE.Color(L.ambient.color), new THREE.Color(DAY.ambient.color), L.ambient.intensity, DAY.ambient.intensity],
    bounce: [new THREE.Color(L.bounce.color), new THREE.Color(DAY.bounce.color), L.bounce.intensity, DAY.bounce.intensity],
    clear: [new THREE.Color(L.clear), new THREE.Color(DAY.clear)],
  } : null;
  const D = tokens.lightingDusk;
  const dusk = { key: new THREE.Color(D.key.color), ambient: new THREE.Color(D.ambient.color), bounce: new THREE.Color(D.bounce.color), clear: new THREE.Color(D.clear) };
  let dayMix = 0;   // 0 = night look, 1 = day look
  let duskMix = 0;  // how much of the light between the two lies over it
  const backdrop = new THREE.Color(), air = new THREE.Color();
  // The hour of this frame, from the view alone (D63a).
  function light(view, dt) {
    const hour = forced.hour ?? hourAt(view, tokens.look.dusk);
    // With the phase known the light is where it has to be; without it, dawn takes two seconds.
    dayMix += (1 - hour.dark - dayMix) * slewAlpha(dt, hour.known ? 0.5 : 2.0);
    duskMix += (hour.dusk - duskMix) * slewAlpha(dt, 0.5);
    const m = Math.max(0, Math.min(1, dayMix)), d = duskMix * 0.85, dim = 1 - 0.12 * weather.rain;
    for (const [lamp, ends, to, more] of [[key, lightEnds.key, dusk.key, D.key.intensity], [ambient, lightEnds.ambient, dusk.ambient, D.ambient.intensity], [bounce, lightEnds.bounce, dusk.bounce, D.bounce.intensity]]) {
      lamp.color.lerpColors(ends[0], ends[1], m).lerp(to, d);
      const plain = ends[2] + (ends[3] - ends[2]) * m;
      lamp.intensity = (plain + (more - plain) * d) * dim;
    }
    backdrop.lerpColors(lightEnds.clear[0], lightEnds.clear[1], m).lerp(dusk.clear, d);
    renderer.setClearColor(backdrop);
    // What falls on something loose in the air.
    air.copy(ambient.color).multiplyScalar(ambient.intensity / Math.PI);
    air.r += (key.color.r * key.intensity) / 5; air.g += (key.color.g * key.intensity) / 5; air.b += (key.color.b * key.intensity) / 5;
    const { road, windows } = tokens.terrain, lit = 1 - (1 - road.dayGlow) * m;
    for (const g of city?.roads.glow ?? []) g.material.opacity = g.opacity * lit * (1 + tokens.look.lamps.inRain * weather.rain);     // drops in the cone of a lamp
    for (const h of city?.roads.heads ?? []) h.dim(lit);
    for (const w of city?.windowed ?? []) w.emissiveIntensity = 1 - (1 - windows.dayGlow) * m;
    return 1 - m;
  }
  // Only for photographs and probes: an hour or a weather that the city does not have.
  const forced = { hour: null, rain: null };
  let weather = { rain: 0, wet: 0 };
  function turnLights(azimuth) {
    key.position.set(...lightFrom(L.key, azimuth));
    bounce.position.set(...lightFrom(L.bounce, azimuth));
  }

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 500);
  let zoomCells = 3.5;          // until the picture has a size (zoom.js): how many cells fit across the view — the
                               // playtest-12 ruling: figures ~50px at default,
                               // the full 8x at closest zoom, buildings 4x on
                               // screen; overview is a zoom-out or the minimap
  let shownCells = zoomCells;  // what is drawn: the zoom, eased out while a weapon is drawn
  let drawnShare = 0;          // how far that ease has gone, 0..1
  let pixelPass = null;        // built the first time the pixel look is asked for
  let pixelLook = false;
  let glowPass = null;         // on the highest level only
  function show(what = scene, by = camera) {
    if (pixelLook) { pixelPass.render(what, by); return; }
    if (quality.level === LEVELS.length - 1 && shines) { (glowPass ??= createGlowPass(renderer, tokens.look.glow.pass)).render(what, by); return; }
    if (glowPass) { glowPass.free(); glowPass = null; }    // a slow machine wants its memory back
    renderer.render(what, by);
  }
  // While a menu is open its room is drawn and the street is not (rooms.js). Everything else about the street has
  // been done by then: who walks where, what is heard, the frame on the radar.
  function showRoom(view, dark) {
    const him = view.agents?.find((a) => a.id === view.inside?.agentId) ?? view.agents?.find((a) => a.insideBuildingId >= 0) ?? view.agents?.[0];
    renderer.setClearColor(rooms.backdrop);
    setGrade(rooms.grade);
    if (roomFrame.width !== width || roomFrame.height !== height) roomFrame = { ...roomFrame, width, height };
    const drawn = rooms.draw({ detection: him?.detection, carries: inHand(him?.carryKind), dark, seconds: clockSeconds, dt: frameDt, azimuth: drawnAzimuth, frame: roomFrame });
    show(drawn.scene, drawn.camera);
  }
  // A card that cannot draw into numbers above one has the picture without the glow.
  const shines = !!renderer.extensions.get("EXT_color_buffer_float") || !!renderer.extensions.get("EXT_color_buffer_half_float");
  let cutOpen = 0;             // how far the hole round the operative is open
  const cutaway = createCutaway(tokens.cutaway);
  const smokeCut = createCutaway(tokens.cutaway);   // smoke never covers him, building or not
  const thingCut = createCutaway(tokens.cutaway);   // nor do signs, cars and what stands about
  const postCut = createCutaway({ clear: tokens.cutaway.post * 0.7, dither: tokens.cutaway.post });
  let terrainTiles = null;     // kept for the walking-position decision (D61)
  const lane = { x: 0, z: 0 }; // the slewed lateral walk offset (D61)
  let city = null;             // everything that stands, shines and drives (cityscape.js)
  let mapSize = 64;
  const markers = new THREE.Group();
  scene.add(markers);

  // A pool of reusable procedural groups, keyed by visual role: markers change
  // every tick and allocating per frame would make the GC the bottleneck.
  const pool = [];
  // One geometry per silhouette, shared by every marker of that shape. Kept
  // low-poly on purpose: these are read at a glance from a tilted camera, and
  // the client must stay cheap enough for a phone.
  // The one piece of geometry that is not a manifest visual: the ring under
  // your own operative, which is a HUD affordance rather than a thing in the
  // world — it is how you find yourself in a busy street.
  const ringGeo = new THREE.TorusGeometry(RING_RADIUS, RING_TUBE, 6, 18);
  const warned = new Set();
  // The objective beacon: a tall thin column you can see over building mass,
  // which is the whole point — an objective you can only see when you are
  // already standing on it is not a marker.
  const beamGeo = new THREE.CylinderGeometry(0.16, 0.16, 9, 8);
  // Mission-target circles are SLIM (playtest 11): a fat ring reads as a
  // zone, a thin one as a destination.
  // The mark of the arrow keys: the one square thing among the rings. One wide, before it is
  // scaled; far out, where it is small, its edge is thicker.
  const squareOf = (inner) => new THREE.RingGeometry(inner * Math.SQRT1_2, Math.SQRT1_2, 4, 1, Math.PI / 4), squareGeo = squareOf(0.8), squareFarGeo = squareOf(0.68);
  // EVERY RING ON THE GROUND HAS A DARK EDGE (NV-1), drawn first: whatever light it lies in, its own colour
  // stands against that. test/marks_win.test.js.
  const edged = (geo, { radius, tube, beak = false, out: pushed = 0 }) => {
    const { position, normal, uv } = geo.attributes, n = position.count, R = radius;
    const point = ([side, foot, tip]) => [0, tip, 0, -side, foot, 0, side, foot, 0];
    const rim = new THREE.RingGeometry(R - tube - RING_EDGE, R + tube + RING_EDGE, 32), r = rim.attributes.position.count, tips = beak ? 3 : 0, m = n + tips;
    const dark = [...rim.attributes.position.array, ...(beak ? point([0.57 * R + 1.9 * RING_EDGE, 1.17 * R - RING_EDGE + pushed, 2.16 * R + 2.1 * RING_EDGE + pushed]) : [])], more = r + 2 * tips;
    const add = (old, list, size) => new THREE.BufferAttribute(new Float32Array([...old.array, ...list]), size), out = geo.clone();
    out.setAttribute("position", add(position, [...(beak ? point([0.57 * R, 1.17 * R + pushed, 2.16 * R + pushed]) : []), ...dark], 3));
    out.setAttribute("normal", add(normal, Array.from({ length: 3 * more }, (_, i) => (i % 3 === 2 ? 1 : 0)), 3));
    out.setAttribute("uv", add(uv, new Array(2 * more).fill(0), 2));
    out.setAttribute("color", new THREE.BufferAttribute(new Float32Array(3 * (m + r + tips)).fill(1, 0, 3 * m).fill(RING_DARK, 3 * m), 3));
    out.setIndex([...Array.from(rim.index.array, (i) => m + i), ...(beak ? [m + r, m + r + 1, m + r + 2] : []), ...geo.index.array, ...(beak ? [n, n + 1, n + 2] : [])]);
    return out;
  };
  // The ring of a patrol has a point: which way he looks (Q80). A figure this small does not say
  // it. One mesh, so that a full street costs no more to draw.
  // The point lies farther out where he would stand on it (pointFoot): one shape for each step of the way.
  const beaks = [], BEAK_STEP = 0.05;
  const beakGeo = (pushed) => { const k = Math.ceil(pushed / BEAK_STEP - 1e-6); return (beaks[k] ??= edged(ringGeo, { radius: RING_RADIUS, tube: RING_TUBE, beak: true, out: k * BEAK_STEP })); };
  const ringEdgedGeo = edged(ringGeo, { radius: RING_RADIUS, tube: RING_TUBE });
  const ringSlimGeo = edged(new THREE.TorusGeometry(RING_RADIUS, 0.03, 6, 18), { radius: RING_RADIUS, tube: 0.03 });
  const ROOM_STEP = 1.25, rooms = createRooms({ tokens, manifest, ringGeo: ringEdgedGeo, still: stillLegs, azimuthNow: () => azimuth });
  let roomFrame = { boxes: [] };
  const haloGeo = edged(new THREE.TorusGeometry(1.25, 0.04, 6, 24), { radius: 1.25, tube: 0.04 });
  let beacon = null, halo = null;
  // The destination pin (playtest 6): where your move order is actually
  // going — which, since taps snap to the nearest routable cell, is not
  // always where you tapped. A HUD affordance like the rings: depth-free,
  // token-coloured, gone the moment the operative arrives.
  const pinGeo = new THREE.ConeGeometry(0.16, 0.34, 8);
  let movePin = null, movePinRing = null;

  // Ask the resolver WHAT to show; the manifest and factory decide HOW. A role
  // the manifest does not know draws nothing and says so, rather than quietly
  // rendering as something else.
  function takeVisual(role, stateMark = null, zoomScale = 1) {
    const resolved = resolveVisual(manifest, role);
    if (resolved.kind !== "procedural") {
      if (!warned.has(role)) { warned.add(role); console.warn(`no visual for role "${role}"`); }
      return null;
    }
    let m = pool.find((x) => !x.inUse && x.role === role);
    if (!m) {
      const group = buildProcedural(resolved.key);
      if (!group) return null;
      // World scale (playtest 7, D60): figures render at a fraction of a cell
      // so the city reads 8x bigger. Class-scaled from tokens; a per-entry
      // manifest scale overrides.
      const baseScale = resolved.entry.scale ?? tokens.scale?.[resolved.entry.class] ?? 1;
      group.scale.setScalar(baseScale);
      group.userData.role = role;
      if (resolved.entry.opens) opened(group);
      if (resolved.entry.outline) group.userData.outline = buildOutline(group);
      if (resolved.entry.class === "figure") stoodOn(group);
      m = { role, group, inUse: false, baseScale, tint: null };
      pool.push(m);
      markers.add(group);
    }
    m.inUse = true;
    m.group.visible = true;
    // Markers that are INFORMATION (sites, the pin) shrink as you close in
    // (playtest 9: "4 times too big at max zoom"); world objects pass 1.
    m.group.scale.setScalar(m.baseScale * zoomScale);
    const tint = tintFor(tokens, resolved.entry, stateMark);
    if (tint && tint !== m.tint) { applyTint(m.group, tint); m.tint = tint; }
    return m.group;
  }

  // Its paint is shared with everything built (asset_factory.js), so a figure gets his own, the same for all of them.
  const ownPaint = new Map();
  function stoodOn(group) {
    group.traverse((o) => {
      if (!o.isMesh) return;
      if (o.name === "tint" || o.userData.role === "outline") { standsOut(o.material); return; }
      if (!ownPaint.has(o.material)) ownPaint.set(o.material, standsOut(o.material.clone()));
      o.material = ownPaint.get(o.material);
    });
  }

  // A model that may stand between him and the camera. Its paint is shared with every
  // figure (asset_factory.js), so it gets its own before the hole goes in.
  function opened(group) {
    group.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); thingCut.patch(o.material); } });
  }

  // ── People (specs/10, 3.1) ──────────────────────────────────────────────
  // Everybody on foot goes through here: eased to the reported place, turned the
  // way they go, stepping with the distance covered, standing on the drawn
  // ground. `facing` overrides the walked direction where the engine's own
  // facing is information (an indoor guard's back is where you take him down).
  const figureScale = tokens.scale?.figure ?? 1;
  const gaits = new Map();
  let frameDt = 0, frameAt = 0;
  // Where everybody was drawn this frame, by the same keys as the easing.
  const placed = new Map();
  const placeOf = (key) => placed.get(key) ?? null;
  // Momentary light and dust, in the street and indoors alike.
  const fx = createSprites(420), dust = createSprites(160, { additive: false });
  fx.mesh.renderOrder = 7; dust.mesh.renderOrder = 2;
  scene.add(fx.mesh, dust.mesh);
  const effects = createEffects(tokens.effects, { still: stillLegs });
  const hand = createHandLayer(scene, tokens, { still: stillLegs, light: fx, effects });
  const crowd = createCrowd(markers, { tokens, manifest, standsOut });
  // `look`: a passer-by, one of the crowd; everybody else is a figure of his own.
  function drawPerson(key, role, x, z, { mark = null, posture = null, facing = null, looks = true,
    heading = 0, ground = () => 0, down = false, drawn = 0, cells = false, look = null, seed = 0, work = false, carries = false } = {}) {
    const p = cells ? stridePos(key, x, z) : { x, z };
    const walk = tokens.walk, tall = look ? crowd.tallOf(look) : 1;
    const before = gaits.get(key);
    facing = hand.facing(key, frameAt, placeOf) ?? facing;
    // A crowd that comes into view together does not march in step.
    const gait = advanceGait(before ?? { ...startGait(p.x, p.z, facing ?? heading), phase: look ? 2 * hash2(0x57e9, seed, 1) : 0 },
      p.x, p.z, frameDt, walk, { snap: SNAP_CELLS, facing, tall });
    gait.crouch = smoothTo(before?.crouch, posture === "sneak" ? 1 : 0, frameAlpha, 2);
    gait.hurry = smoothTo(before?.hurry, posture === "hurry" ? 1 : 0, frameAlpha, 2);
    gait.level = smoothTo(before?.level, ground(p.x, p.z), slewAlpha(frameDt, 0.04), 1);
    // Going down and getting up take a moment; whoever is first seen lying, lies.
    const fell = before?.fallen ?? (down ? 1 : 0), step = stillLegs ? 1 : frameDt / walk.fallSeconds;
    gait.fallen = down ? Math.min(1, fell + step) : Math.max(0, fell - step);
    gait.kneel = smoothTo(before?.kneel, work && !down ? 1 : 0, stillLegs ? 1 : slewAlpha(frameDt, 0.1), 2);
    seed ||= hashOf(key);
    // How he lies is his own (figure.js). Whoever moves on the ground turns on his front and round to where
    // he is going, and stays on it.
    const way = wayToLie(seed), forward = WAYS[way] === "front";
    if (!gait.fallen) { gait.prone = 0; gait.head = gait.heading + (forward ? 0 : Math.PI); }
    else {
      const crawls = down && gait.fallen >= 1 && gait.going > 0.2, share = stillLegs ? 1 : slewAlpha(frameDt, walk.turnOver / 3);
      gait.head = crawls ? easeAngle(before?.head ?? gait.heading, gait.heading, before ? share : 1) : before?.head ?? gait.heading + (forward ? 0 : Math.PI);
      gait.prone = crawls ? (before?.prone ?? 1) + (1 - (before?.prone ?? 1)) * share : before?.prone ?? 0;
    }
    gaits.set(key, gait);
    // Whoever lies has his boots where he stood; `mid` is under the middle of him, as he goes down.
    const fall = 1 - (1 - gait.fallen) ** 2, half = (fall * FIGURE_HEIGHT * figureScale) / 2, aside = WAYS[way] === "side" ? 2 * half * CURLED * (1 - gait.prone) : 0;
    const mid = { x: p.x + Math.sin(gait.head) * half - Math.cos(gait.head) * aside, z: p.z + Math.cos(gait.head) * half + Math.sin(gait.head) * aside };
    placed.set(key, { x: p.x, y: gait.level, z: p.z, mid });
    if (look && !crowd.seen(p.x, gait.level, p.z)) return { ...p, y: gait.level, mid };
    const g = look ? crowd.puppet(look) : takeVisual(role, mark);
    if (!g) return { ...p, y: gait.level, mid };
    setHeld(g, down ? 0 : drawn);
    if (!look) setCase(g, carries && !down);
    const legs = stillLegs ? NO_LEGS : gaitPose(gait, walk, FIGURE_HIP * figureScale);
    const hit = hand.thrown(key, frameAt, placeOf), s = Math.sin(gait.heading), c = Math.cos(gait.heading);
    const pose = bodyPose({ going: gait.going, crouch: gait.crouch, hurry: gait.hurry, swing: legs.leg, phase: gait.phase, fall,
      time: clockSeconds, seed, cfg: walk, kneel: gait.kneel, laden: carries ? 1 : 0, way, prone: gait.prone, still: stillLegs, looks, armed: drawn > 0,
      thrown: hit?.by ?? 0, push: hit && { ahead: hit.x * s + hit.z * c, side: hit.x * c - hit.z * s } }, poseNow);
    const thrown = hit ? tokens.shot.step * hit.by * (1 - fall) : 0;
    g.position.set(p.x + thrown * (hit?.x ?? 0), gait.level + (1 - fall) * legs.lift - gait.kneel * KNEEL_DROP * figureScale, p.z + thrown * (hit?.z ?? 0));
    if (fall) g.position.y += layDown(g.quaternion, { head: gait.head, fall, way, prone: gait.prone }) * figureScale;
    else g.rotation.set(0, gait.heading, 0);
    g.scale.y *= 1 - (1 - walk.sneakHeight) * gait.crouch;
    applyPose(g, pose);
    if (g.userData.outline) g.userData.outline.color.set(tokens.marks[mark ?? role]);
    if (look) crowd.add(look, p.x, gait.level, p.z); else takeDisc(tokens.ground.shade, mid.x, gait.level, mid.z);
    return { ...p, y: gait.level, heading: gait.heading, mid };
  }
  const NO_LEGS = { leg: 0, lift: 0 }, poseNow = {};
  let clockSeconds = 0;            // for what moves by itself; stands still in a frozen picture
  const seeds = new Map();
  function hashOf(key) {
    if (!seeds.has(key)) { let h = 7; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0; seeds.set(key, 1 + (h % 9973)); }
    return seeds.get(key);
  }
  // What a foot stands on. Paint and kerbs are drawn above the road, by up to a quarter of a man, so whoever
  // stood behind one was in it to the knees. Whoever has a road close
  // before him, as the camera looks, goes as high as its paint: that height cannot be seen, legs cut off can.
  let roadTop = {};
  const roadAt = (x, z) => roadTop[terrainTiles[Math.floor(z) * mapSize + Math.floor(x)]] ?? 0;
  const BEFORE_HIM = 0.048;
  const onStreet = (x, z) => (city ? Math.max(surfaceHeightAt(city.surface, x, z), roadAt(x + Math.sin(drawnAzimuth) * BEFORE_HIM, z + Math.cos(drawnAzimuth) * BEFORE_HIM)) : 0);

  const spotOf = (cellX, cellY) => {
    const x = cellX + 0.5, z = cellY + 0.5;
    return { x, y: onStreet(x, z), z };
  };
  // Standing with a weapon drawn, he looks at the first one he could hit.
  function facingAim(key, aims) {
    const me = placeOf(key) ?? tracks.get(key), target = aims.find((a) => !a.blocked);
    if (!me || !target || (gaits.get(key)?.going ?? 0) > 0.3) return null;
    const p = placeOf(target.at) ?? target.spot;
    return Math.atan2(p.x - me.x, p.z - me.z);
  }
  // What is carried by hand. A man who was freed walks.
  const inHand = (kind) => kind > 0 && kind !== CARRY_AGENT;
  // Hands on a man who lies there: he looks at him.
  function atWork(key, hands, keyFor) {
    const me = placeOf(key) ?? tracks.get(key), him = hands && placeOf(keyFor(hands.targetAgentId));
    return me && him ? Math.atan2(him.mid.x - me.x, him.mid.z - me.z) : null;
  }
  let aimed = [];                 // the marks drawn last frame, for a tap to hit

  // Open the buildings in front of the operative while one hides him.
  function drawCutaway(at) {
    const height = FIGURE_HEIGHT * figureScale;
    const hidden = !!at && !!city?.mass
      && figureBehindMass(city.mass, at.x, at.y, at.z, height, drawnAzimuth, PITCH);
    cutOpen += ((hidden ? 1 : 0) - cutOpen) * slewAlpha(frameDt, tokens.cutaway.fadeSeconds / 3);
    if (cutOpen < 0.01) cutOpen = 0;
    cutaway.open(cutOpen);
    // As wide as the hole in the houses while that is open, else no wider than he needs.
    thingCut.open(at ? Math.max(0.5, cutOpen) : 0); thingCut.uniforms.cutLow.value = -99;
    postCut.open(at ? 1 : 0);
    smokeCut.open(at ? 1 : 0);
    if (at) for (const cut of [cutaway, smokeCut, thingCut, postCut]) cut.aim(at.x, at.y + height / 2, at.z, drawnAzimuth, PITCH);
  }

  // A beam is a variable-length line rather than a fixed model, so it is drawn
  // from a shared unit box rather than through the manifest — but its COLOURS
  // still come from tokens, like everything else (D46). Live and dark are
  // wildly different on purpose: this is the one mechanic whose whole
  // counter-play is reading the state at a glance and moving.
  const beamGeoUnit = new THREE.BoxGeometry(1, 1, 1);
  function takeBeam(colour, live) {
    let m = pool.find((x) => !x.inUse && x.role === "__beam");
    if (!m) {
      const mesh = new THREE.Mesh(beamGeoUnit, new THREE.MeshBasicMaterial({
        color: colour, transparent: true, opacity: 0.85,
      }));
      m = { role: "__beam", group: mesh, inUse: false };
      pool.push(m);
      markers.add(mesh);
    }
    m.inUse = true;
    m.group.visible = true;
    m.group.material.color.set(colour);
    // A dark beam stays visible but recedes: you must still be able to SEE
    // where the line is in order to plan a crossing through its gap.
    m.group.material.opacity = live ? 0.85 : 0.25;
    return m.group;
  }

  function takeRing(colour, scalar = 1, slim = false) {
    const role = slim === "beak" ? "__ringBeak" : slim ? "__ringSlim" : "__ring";
    let m = pool.find((x) => !x.inUse && x.role === role);
    if (!m) {
      // Rings are HUD affordances, not things in the world — and the 40-degree
      // camera lets a tower stand between you and your own operative. A HUD
      // marker a building can hide is not a HUD marker, so rings ignore depth
      // and draw after the world.
      const mesh = new THREE.Mesh(slim === "beak" ? beakGeo(0) : slim ? ringSlimGeo : ringEdgedGeo, new THREE.MeshBasicMaterial({
        // In its own colour at every hour: a mark that the night dims is no mark. Transparent, so that it is
        // drawn after the light that lies on the ground and not under it.
        color: colour, depthTest: false, depthWrite: false, vertexColors: true, transparent: true,
        stencilWrite: true, stencilWriteMask: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilRef: STOOD_ON,
      }));
      mesh.renderOrder = 5;
      mesh.rotation.x = -Math.PI / 2;
      mesh.userData.role = "hud";
      m = { role, group: mesh, inUse: false };
      pool.push(m);
      markers.add(mesh);
    }
    m.inUse = true;
    m.group.visible = true;
    m.group.material.color.set(colour);
    showRing(m.group, 1);
    // Pooled rings are shared across users; the re-spray ping scales its ring
    // per frame, so every take starts from its own scalar or the pulse leaks
    // onto whatever ring happens to reuse this slot next frame. The scalar is
    // how a figure's ring follows the figure scale (D60) while cell-anchored
    // rings (HQ, pins, re-spray) stay cell-sized.
    m.group.scale.setScalar(scalar);
    return m.group;
  }

  function showRing(mesh, opacity) {
    mesh.material.opacity = opacity;
    mesh.visible = opacity > 0;
  }
  // The ring round a place: thin while he stands in it, and not there at all where a pane has
  // cut it in half.
  function placeRing(colour, scalar, slim, x, y, z, him) {
    const ring = takeRing(colour, scalar, slim);
    ring.position.set(x, y, z);
    const show = cutByPane(x, z, (slim ? 0.65 : 0.69) * scalar) ? 0 : him ? ringShows(Math.hypot(him.x - x, him.z - z)) : 1;
    showRing(ring, show);
    return ring;
  }
  let pane = null;                 // the open pane, in the picture's own pixels
  function cutByPane(x, z, radius) {
    if (!pane) return false;
    const { sx, sy } = onScreen({ x, y: 0, z }), r = (radius * width) / pictureCells;
    return sx + r > pane.left && sx - r < pane.right && sy + r > pane.top && sy - r < pane.bottom;
  }

  // ── The keyboard's mark (CF-9) ──────────────────────────────────────────
  // main.js says where; it is drawn alike whatever stands there.
  let keyMark = null, chosenAt = null, square = null;
  const markPan = { x: 0, z: 0 };
  const pixelNow = () => pictureCells / width;
  function drawSquare(x, y, z, side = markSide(pixelNow())) {
    if (!square) {
      square = new THREE.Mesh(squareGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(tokens.marks.keyMark), depthTest: false, transparent: true }));
      square.renderOrder = 6;
      square.rotation.x = -Math.PI / 2;
      square.userData.role = "keyMark";
      scene.add(square);
    }
    square.visible = true;
    square.geometry = side / pixelNow() < 30 ? squareFarGeo : squareGeo;
    square.scale.setScalar(side);
    square.position.set(x, y, z);
  }
  // Where the camera looks: at him, moved by the hand that dragged it.
  const lookingAt = (eye) => ({ x: eye.x + (pan?.dx ?? 0), y: eye.z + (pan?.dy ?? 0) });
  // Where he was drawn last, in the cells that the mark is counted in; null when nobody is there.
  let himAt = null;
  // A place on the ground as it lies on the screen, to the right and down, in cells.
  function onPicture(x, z) {
    const c = Math.cos(drawnAzimuth), s = Math.sin(drawnAzimuth);
    return { right: x * c - z * s, down: (x * s + z * c) * Math.sin(PITCH) };
  }
  const picture = () => ({ width, height, shiftX: shift.toX, shiftY: shift.toY });
  // Where it looks while the mark is out (keymark.js): past the edge of the map if need be.
  function withMark(base) {
    const want = { x: 0, z: 0 };
    if (keyMark) {
      const mark = onPicture(keyMark.x + 0.5, keyMark.y + 0.5), him = himAt ? onPicture(himAt.x, himAt.z) : mark, from = onPicture(base.x, base.y), half = openHalf(pictureCells, picture());
      const right = middleFor(from.right, him.right, mark.right, half.right) - from.right, down = (middleFor(from.down + half.low, him.down, mark.down, half.down) - half.low - from.down) / Math.sin(PITCH);
      const c = Math.cos(drawnAzimuth), s = Math.sin(drawnAzimuth);
      want.x = right * c + down * s; want.z = down * c - right * s;
    }
    const share = stillLegs ? 1 : slewAlpha(frameDt, 0.1);
    markPan.x += (want.x - markPan.x) * share; markPan.z += (want.z - markPan.z) * share;
    return { x: base.x + markPan.x, y: base.y + markPan.z };
  }

  // A soft round patch on the ground (specs/10, 5.2): dark under a figure or a
  // car, which is what makes it stand there, and light before a door that opens.
  const discGeo = new THREE.CircleGeometry(1, 20);
  const discFade = softDisc();
  function takeDisc({ color, opacity, radius }, x, y, z) {
    let m = pool.find((d) => !d.inUse && d.role === "__disc");
    if (!m) {
      const mesh = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({
        alphaMap: discFade, transparent: true, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }));
      mesh.rotation.x = -Math.PI / 2;
      m = { role: "__disc", group: mesh, inUse: false };
      pool.push(m);
      markers.add(mesh);
    }
    m.inUse = true;
    m.group.visible = true;
    m.group.material.color.set(color);
    m.group.material.opacity = opacity;
    m.group.scale.setScalar(radius);
    m.group.position.set(x, y + 0.004, z);
  }

  // Going inside is seen (specs/10, 3.6): the engine has him inside at once; here he walks
  // through the door that stands open for him, and comes out of it again.
  // Round the doorway he uses a frame of light stands in the picture, in front of whatever hides
  // it, because from two of the four sides the house is in the way (CF-10). It is about him
  // alone, who is always in his own view.
  const goingIn = new Map(), STEP_IN = 0.62;      // from the street side of his cell into the premises
  let doorway = null;
  function drawDoorway(a, { share, front, shown = Math.min(1, share * 6, (1 - share) * 6) }, colour) {
    if (!front || shown <= 0) return;
    if (!doorway) {
      const { back, wide, high, edge } = DOORWAY, shape = new THREE.Shape(), hole = new THREE.Path();
      const path = (to, w, h, y) => to.moveTo(-w / 2, y).lineTo(w / 2, y).lineTo(w / 2, h).lineTo(-w / 2, h).closePath();
      path(shape, wide + 2 * edge, high + edge, 0); path(hole, wide, high, 0.0001);
      shape.holes.push(hole);
      const lit = (color, opacity) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
      const frame = new THREE.Mesh(new THREE.ShapeGeometry(shape), lit(tokens.marks.agentUnseen, 1)), inside = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), lit(tokens.body.indoors, 0.4));
      inside.position.y = high / 2;
      doorway = new THREE.Group();
      doorway.add(inside, frame);
      doorway.userData = { role: "doorway", back, frame, inside };
      frame.renderOrder = 7; inside.renderOrder = 6;
      scene.add(doorway);
    }
    const { frame, inside, back } = doorway.userData;
    doorway.visible = true;
    frame.material.color.set(colour); frame.material.opacity = shown; inside.material.opacity = 0.4 * shown;
    const x = Math.floor(a.x / CELL) + 0.5 - front.dx * back, z = Math.floor(a.y / CELL) + 0.5 - front.dz * back;
    doorway.position.set(x, onStreet(x, z), z);
    doorway.rotation.y = Math.atan2(front.dx, front.dz);
    doorway.scale.setScalar(Math.max(1, (DOORWAY.least * pixelNow()) / DOORWAY.high));
  }
  function wayIn(view, a, dt) {
    const inside = a.insideBuildingId >= 0, was = goingIn.get(a.id) ?? (inside ? 1 : 0);
    const step = dt / tokens.walk.doorSeconds, share = inside ? Math.min(1, was + step) : Math.max(0, was - step);
    goingIn.set(a.id, share);
    // With less motion wanted he is in or out at once, and the frame stands still for the same moment.
    if (stillLegs) return { share: inside ? 1 : 0, shown: share > 0 && share < 1 ? 1 : 0, dx: 0, dz: 0, front: doorFront(terrainTiles, mapSize, Math.floor(a.x / CELL), Math.floor(a.y / CELL)) };
    if (!share) return { share, front: null, dx: 0, dz: 0 };
    const front = doorFront(terrainTiles, mapSize, Math.floor(a.x / CELL), Math.floor(a.y / CELL));
    return { share, front, dx: -(front?.dx ?? 0) * STEP_IN * share, dz: -(front?.dz ?? 0) * STEP_IN * share };
  }
  const doorLight = { ...tokens.ground.doorLight };   // fades by day
  // The doors of premises slide open for the player's own people and for nobody else
  // (specs/10, 3.6): a door that opened by itself would say that somebody stands there.
  const doorsOpen = new Map();
  function openDoor(id, premises, x, z, dt) {
    let near = 0;
    for (const at of ownPlaces) if (Math.hypot(at.x - x, at.z - z) < tokens.walk.doorOpens) near = 1;
    const was = doorsOpen.get(id) ?? 0, open = was + (near - was) * (stillLegs ? 1 : slewAlpha(dt, 0.1));
    doorsOpen.set(id, open);
    premises.userData.leaves ??= [premises.getObjectByName("leafL"), premises.getObjectByName("leafR")];
    premises.userData.leaves.forEach((leaf, side) => { if (leaf) leaf.position.x = (side ? 1 : -1) * (0.065 + 0.115 * open); });
    if (open > 0.02) fx.push(x + (x - premises.position.x) * 0.35, onStreet(x, z) + 0.02, z + (z - premises.position.z) * 0.35, tokens.body.indoors, 0.45 * open, 0.2, 0.26, premises.rotation.y, { flat: true });
  }
  const ownPlaces = [];            // where the player's own people were drawn last frame

  function ensureBeacon() {
    if (beacon) return;
    beacon = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({
      color: new THREE.Color(tokens.marks.objective), transparent: true, opacity: 0.5,
    }));
    halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({
      color: new THREE.Color(tokens.marks.objective), transparent: true, opacity: 0.85, vertexColors: true, depthWrite: false,
    }));
    beacon.renderOrder = halo.renderOrder = 4;             // over the light on the ground
    halo.rotation.x = -Math.PI / 2;
    scene.add(beacon); scene.add(halo);
  }

  // S05 dropship choreography. Presentation only: it is driven by a wall clock
  // the caller owns, never by the tick, because it is not simulation and must
  // not depend on the world's pacing.
  let dropship = null, flying = null;
  function drawDropship(flight, hqCell) {
    flying = null;
    if (!flight || !hqCell) {
      if (dropship) dropship.visible = false;
      return;
    }
    if (!dropship) {
      const resolved = resolveVisual(manifest, "dropship");
      if (resolved.kind !== "procedural") return;
      dropship = buildProcedural(resolved.key);
      if (!dropship) return;
      // D60 scale: the dropship carries its own manifest override — a
      // vehicle, not a person.
      dropship.scale.setScalar(resolved.entry.scale ?? tokens.scale?.[resolved.entry.class] ?? 1);
      const tint = tintFor(tokens, resolved.entry);
      if (tint) applyTint(dropship, tint);
      scene.add(dropship);
    }
    dropship.visible = true;
    // Comes in along the SCREEN horizontal — the ground direction perpendicular
    // to the view azimuth — so the wing reads broadside to a camera that never
    // rotates; the model's nose is +z, hence atan2 of the axis.
    const ax = Math.cos(drawnAzimuth), az = -Math.sin(drawnAzimuth);
    dropship.position.set(
      hqCell.x + 0.5 + ax * flight.offsetCells,
      flight.height,
      hqCell.y + 0.5 + az * flight.offsetCells);
    // It leans into its way, and rocks a little on its engines.
    const t = performance.now() / 1000, away = Math.max(-1, Math.min(1, flight.offsetCells / 3));
    dropship.rotation.order = "YXZ";
    dropship.rotation.set(-0.22 * Math.abs(away), flight.offsetCells <= 0 ? Math.atan2(ax, az) : Math.atan2(-ax, -az), stillLegs ? 0 : 0.03 * Math.sin(t * 2.1));
    if (!stillLegs) dropship.position.y += 0.012 * Math.sin(t * 2.7);
    flying = { x: dropship.position.x, z: dropship.position.z, height: dropship.position.y, turn: dropship.rotation.y, hover: flight.phase === "hover",
      floor: onStreet(dropship.position.x, dropship.position.z) };
  }

  // Takes geometry, materials and textures off the graphics card; three.js frees
  // none of them by itself.
  function free(group) {
    group.userData.free?.();
    scene.remove(group);
    group.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
      for (const v of Object.values(o.material)) if (v?.isTexture) v.dispose();
      o.material.dispose();
    });
  }

  // Called with whatever city the server last sent, so a new season's, or one that
  // came with a reconnect, replaces the one on screen. True when it built one.
  let shown = null;
  function setTerrain(tiles, size, seed, districts = null, sites = null) {
    if (shown && shown.size === size && shown.seed === seed && sameList(shown.tiles, tiles)
      && sameList(shown.owner, districts?.owner) && sameList(shown.traits, districts?.traits)) return false;
    shown = { tiles, size, seed, owner: districts?.owner, traits: districts?.traits };
    if (city) { city.free(); city = null; }
    if (areaGroup) { free(areaGroup); areaGroup = null; areaGroupId = -1; }
    if (oldHouse) { free(oldHouse); oldHouse = null; }
    tracks.clear(); gaits.clear(); follow.restart(); lying.clear(); goingIn.clear(); doorsOpen.clear(); ownPlaces.length = 0;
    mapSize = size;
    terrainTiles = tiles;
    // By the kind of road: as high as its paint, which lies level with its kerbs.
    roadTop = {};
    for (const m of roadFeatures(tiles, size, seed, tokens.terrain.road).markings) roadTop[tiles[m.y * size + m.x]] = m.h;
    city = buildCity({ tiles, size, seed, districts, sites, tokens, manifest, cutWalls: cutaway, cutThings: thingCut, cutPosts: postCut, cutSmoke: smokeCut, still: stillLegs });
    scene.add(city.group);
    dressLevel();
    return true;
  }

  // ── How much is drawn (quality.js) ───────────────────────────────────────
  const small = globalThis.matchMedia?.("(pointer: coarse)")?.matches ?? false;
  const quality = createQuality(startLevel({ coarse: small }));
  let rainWanted = !small;         // Q74: rain is a setting, off on phones until asked for
  function dressLevel() {
    city?.setLevel(quality.level, { rain: rainWanted });
    ratio = 0; sizeKnown = false;  // the canvas has fewer pixels at a lower level
  }

  // Asking for clientWidth makes the browser lay the page out if the HUD has just
  // changed, and setSize clears the canvas: both only when the size is news.
  let width = 1, height = 1, ratio = 0, sizeKnown = false;
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { sizeKnown = false; }).observe(canvas);
  function resize(asked = true) {
    if (asked || !sizeKnown) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      sizeKnown = typeof ResizeObserver !== "undefined" && !!w && !!h;
      if (!w || !h) return false;
      const wanted = Math.min(window.devicePixelRatio || 1, [1, 1.5, 2][quality.level]);
      if (w !== width || h !== height || wanted !== ratio) {
        width = w; height = h; ratio = wanted;
        renderer.setPixelRatio(ratio);
        renderer.setSize(w, h, false);
        if (!zoomChosen) zoomCells = defaultZoom(tokens.camera.steps, tokens.camera.default, w / h);
        if (!pictureCells) pictureCells = shownCells = zoomCells;
      }
    }
    fitCamera();
    return true;
  }
  // `shownCells` is where the zoom is going; the picture eases there, so that a notch
  // of the wheel is a movement and not a cut.
  let pictureCells = 0;                  // none until the picture has a size
  // How far from the middle of the picture he stands, in pixels: a pane that lies over
  // half of it moves him into the other half.
  const shift = { x: 0, y: 0, toX: 0, toY: 0 };
  function fitCamera() {
    const aspect = width / height;
    const halfX = pictureCells / 2;
    const halfY = halfX / aspect;
    const right = (shift.x * pictureCells) / width, down = (shift.y * pictureCells) / width;
    camera.left = -halfX - right; camera.right = halfX - right;
    camera.top = halfY + down; camera.bottom = -halfY + down;
    camera.updateProjectionMatrix();
  }

  // Q93. Drawing eases the picture out until a target at full range is in it, and
  // holstering eases it back. Under reduced motion it changes at once.
  function easeZoom(view, dt) {
    const cfg = tokens.camera.drawn, want = isDrawn(view) && !zoomIsHis ? 1 : 0;
    drawnShare += (want - drawnShare) * (stillLegs ? 1 : slewAlpha(dt, cfg.easeSeconds / 3));
    if (Math.abs(want - drawnShare) < 0.002) drawnShare = want;
    const out = drawnZoom(zoomCells, cfg, width / height);
    shownCells = zoomCells + (out - zoomCells) * drawnShare;
    // And while the mark is out, as far as it takes to have him in the picture too.
    if (keyMark && himAt && !zoomIsHis) {
      shownCells = Math.max(shownCells, Math.min(farthestOut(width), cellsForBoth(onPicture(keyMark.x + 0.5 - himAt.x, keyMark.y + 0.5 - himAt.z), picture())));
    }
    if (!isDrawn(view) && !keyMark) zoomIsHis = false;
    pictureCells += (shownCells - pictureCells) * (stillLegs ? 1 : slewAlpha(dt, tokens.camera.stepSeconds));
    if (Math.abs(shownCells / pictureCells - 1) < 0.001) pictureCells = shownCells;
    for (const [at, to] of [["x", "toX"], ["y", "toY"]]) {
      shift[at] += (shift[to] - shift[at]) * (stillLegs ? 1 : slewAlpha(dt, tokens.camera.stepSeconds));
      if (Math.abs(shift[to] - shift[at]) < 0.5) shift[at] = shift[to];
    }
    fitCamera();
  }
  // THE PLAYER'S OWN ZOOM WINS. It starts from what he sees, ends the camera's help
  // until he draws or puts out the mark again, and is still his after that.
  let zoomIsHis = false, zoomChosen = false;
  function chooseZoom(cells) {
    const { steps } = tokens.camera;
    zoomCells = shownCells = Math.max(steps[0], Math.min(steps.at(-1), cells));
    drawnShare = 0; zoomIsHis = zoomChosen = true;
    resize();
  }

  // The tilt (playtest 4: "the city does not look like a city"). Pitch 45
  // rather than the old 52 — low enough that facades carry the frame instead
  // of roofs, high enough that the streets the player actually taps stay
  // visible between the towers (40 was tried and buried them) — and a
  // 45-degree azimuth so every building shows two faces, the classic genre
  // read. The azimuth is now a quarter-turn CONTROL (playtest 13); the pitch
  // stays fixed, because pitch is the thing that makes the city read as a city.
  const PITCH = 45 * (Math.PI / 180);
  let quarter = 0;
  let azimuth = azimuthFor(quarter);
  // The slewed azimuth: a quarter turn EASES round rather than cutting, so the
  // player keeps hold of which way they were looking. Cutting was tried first
  // and every rotation read as a fresh drop-in somewhere else.
  let drawnAzimuth = azimuth;
  // Free look (playtest 13): a right-drag offset from whatever the camera would
  // otherwise follow. Non-null means the camera has stopped following.
  let pan = null;
  const HEIGHT = 90;
  // Exported so anything depth-related (fog, near/far) is derived from the
  // real distance instead of a constant somebody guessed.
  const CAMERA_DISTANCE = Math.sqrt(HEIGHT ** 2 + (HEIGHT / Math.tan(PITCH)) ** 2);

  const looksAt = { x: 0, z: 0 };        // the middle of the picture, on the ground
  function place(target) {
    const aspect = width / height;
    const halfX = pictureCells / 2;
    const halfY = halfX / aspect;
    // With a weapon drawn the camera goes a little past the edge of the map: whoever
    // he can hit there must be in the picture, from his boots to his head.
    const margin = Math.max(0, clampMargin(halfX, halfY, PITCH, drawnAzimuth) - tokens.camera.drawn.overscroll * drawnShare);
    const c = withMark(clampCamera(target, mapSize, margin, margin));
    looksAt.x = c.x; looksAt.z = c.y;
    const back = HEIGHT / Math.tan(PITCH);
    camera.position.set(c.x + back * Math.sin(drawnAzimuth), HEIGHT, c.y + back * Math.cos(drawnAzimuth));
    camera.lookAt(c.x, 0, c.y);
    return c;
  }

  // ── Smoothing (playtest 13, finding 6: "movement was completely jerky") ────
  // One track per mover, keyed by a stable id. Presentation only: nothing here can
  // desync anything.
  const playback = createPlayback({ behind: tokens.walk.behindTicks });
  const tracks = new Map();
  let frameAlpha = 1;              // recomputed per frame from real elapsed time
  const SNAP_CELLS = 4;            // beyond this it is a teleport, not a walk
  function trackOf(key, make) {
    let t = tracks.get(key);
    if (!t) { t = make(); t.isNew = true; tracks.set(key, t); } else t.isNew = false;
    t.kept = true;
    return t;
  }
  // Reported in 256ths of a cell: agents and rivals on the street.
  function smoothPos(key, x, z) {
    const t = trackOf(key, startTrack);
    noteTrack(t, playback.count, x, z, SNAP_CELLS);
    return playTrack(t, playback.at);
  }
  // Patrols and passers-by: finely too, and on the pavement.
  function walkerPos(key, who) {
    const { x, z } = onPavement(who, (cx, cy) => pavementOffset(terrainTiles, mapSize, cx, cy, who.id));
    return smoothPos(key, x, z);
  }
  // Reported in whole cells: everybody in a compound.
  const pacing = { count: 0, pace: 0, dt: 0, snap: SNAP_CELLS };
  function stridePos(key, x, z) {
    pacing.count = playback.count; pacing.pace = playback.pace; pacing.dt = frameDt;
    return stride(trackOf(key, () => startStrider(x, z)), x, z, pacing);
  }
  // Movers that vanish (a rival leaving view, a compound emptying) must not
  // keep stale entries forever, or a returning id resumes from where it was
  // last drawn — which after a sortie is a different city.
  function sweepTracks() {
    for (const [k, v] of tracks) {
      if (!v.kept) { tracks.delete(k); gaits.delete(k); } else v.kept = false;
    }
  }

  // The camera glides after whoever it follows; indoors and outdoors are two places.
  const follow = createFollow(tokens.camera.follow);
  const ahead = { x: 0, z: 0 };
  // Where somebody is going, as far as he is really going.
  function wayOf(key) {
    const g = gaits.get(key), going = stillLegs ? 0 : g?.going ?? 0;
    ahead.x = g ? Math.sin(g.heading) * going : 0;
    ahead.z = g ? Math.cos(g.heading) * going : 0;
    return ahead;
  }

  const me = { x: 0, z: 0 }, footing = { x: 0, z: 0 }, NOWHERE = { x: 0, z: 0 };
  let indoors = false;
  function lookAt(x, z, way, dt) { return follow.step(x, z, way.x, way.z, dt, SNAP_CELLS); }

  // The walking position (D61): slew the drawn offset toward the pure decision, so
  // kerb-hops and street crossings are visible movement. A null decision means
  // "standing — hold the position you have".
  function easeLane(view, own, dt) {
    const dest = moveTarget(view);
    if (moveHint && dest) moveHint = { ...moveHint, ...dest };
    const wanted = walkOffset(view, terrainTiles, mapSize, moveHint);
    if (!wanted) return;
    // First sight of the operative: he is already standing there.
    if (!own || tracks.get(`agent:${own.id}`)?.isNew || !laneKnown) {
      lane.x = wanted.dx; lane.z = wanted.dz; laneMove.vx = laneMove.vz = 0;
      laneKnown = !!own;
      return;
    }
    laneMove.x = lane.x; laneMove.z = lane.z;
    springTo(laneMove, wanted.dx, wanted.dz, tokens.walk.laneSeconds, dt);
    lane.x = laneMove.x; lane.z = laneMove.z;
  }
  const laneMove = { x: 0, z: 0, vx: 0, vz: 0 };
  let laneKnown = false;

  let lastFrameAt = 0;
  function draw(view, pinnedIds = null) {
    if (!view || !resize(false)) return;
    // Real elapsed time, so easing is the same speed on a 144Hz laptop and a
    // 30Hz phone. Clamped: a backgrounded tab returns with a multi-second gap,
    // and easing "the rest of the way" over one frame is the snap this exists
    // to avoid.
    const now = (typeof performance !== "undefined" ? performance.now() : Date.now());
    const dt = lastFrameAt ? Math.max(0, Math.min(0.25, (now - lastFrameAt) / 1000)) : 0.1;
    lastFrameAt = now;
    frameAlpha = slewAlpha(dt, 0.07);
    frameDt = dt;
    frameAt = now;
    playback.frame(view, now / 1000, dt);
    if (quality.frame(dt)) dressLevel();
    // The world's tick, running on between two views: what is animated by it glides too.
    const tick = (view.tick ?? 0) - (playback.count - playback.at);
    clockSeconds = (((tick % 36000) + 36000) % 36000) / 10;
    weather = forced.rain !== null ? { rain: forced.rain, wet: forced.rain } : weatherAt(tick, shown?.seed ?? 0, tokens.look.weather);
    easeZoom(view, dt);
    placed.clear();
    // The quarter turn eases; going the short way round matters, or turning
    // from the last quarter to the first spins three-quarters backwards.
    const turn = slewAlpha(dt, 0.12);
    let delta = azimuth - drawnAzimuth;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    drawnAzimuth += delta * turn;
    turnLights(drawnAzimuth);

    for (const m of pool) { m.inUse = false; m.group.visible = false; }
    if (square) square.visible = false;
    if (doorway) doorway.visible = false;

    // Every HUD ring breathes with the zoom (playtest 8): close in they
    // shrink to neat markers, zoomed out they grow so they stay findable.
    const ringZoom = Math.max(0.4, Math.min(2, shownCells / 12));
    const { own: figureRing, npc: npcRing } = figureRings(figureScale, shownCells);
    // Information markers shrink to a quarter at full close-up (playtest 9).
    const markerZoom = Math.max(0.25, Math.min(1, shownCells / 12));

    const dark = light(view, dt);
    city?.begin(); fx.clear(); dust.clear();
    doorLight.opacity = tokens.ground.doorLight.opacity * (0.3 + 0.7 * dark);
    // S17: inside a mission area the diorama IS the compound. The street
    // stays loaded and hidden — exit is a visibility flip, not a rebuild.
    const av = areaView(view);
    if (av) {
      drawAreaMode(av, tick, view, now);
      setGrade(gradeAt({ ...tokens.look.grade, districts: { compound: areaGroup.userData.grade } }, { compound: 1 }, 1));
      sweepTracks();
      effects.draw(now, fx, dust);
      fx.send(); dust.send();
      show();
      // The house as it was goes after the new one has been drawn: whatever the two have in common stays on the card, shaders above all.
      if (oldHouse) { free(oldHouse); oldHouse = null; }
      return;
    }
    runners = [];
    if (indoors) { indoors = false; follow.restart(); }
    if (areaGroup) areaGroup.visible = false;
    if (city) city.group.visible = true;

    const own = view.agents?.find((a) => a.state === 1) ?? view.agents?.[0];
    // The operative as he will be drawn: the played-back place and his side of the street.
    if (own) {
      const p = smoothPos(`agent:${own.id}`, own.x / CELL, own.y / CELL);
      me.x = p.x; me.z = p.z;
    }
    easeLane(view, own, dt);
    footing.x = me.x + lane.x; footing.z = me.z + lane.z;
    himAt = own ? footing : null;
    const eye = own ? lookAt(me.x + lane.x, me.z + lane.z, wayOf(`agent:${own.id}`), dt)
      : view.hq ? lookAt(view.hq.cellX + 0.5, view.hq.cellY + 0.5, NOWHERE, dt)
        : lookAt(view.size / 2, view.size / 2, NOWHERE, dt);
    // Free look: while panned the camera holds the player's chosen ground
    // instead of the operative. The offset is stored rather than an absolute
    // position, so the view still travels with the operative — looking two
    // streets ahead should not become looking at a fixed patch of city.
    place(lookingAt(eye));
    crowd.begin(camera);
    crowd.inRings(false);

    // Procedural visuals stand ON the ground; their own geometry carries the
    // height, so the renderer no longer guesses a lift per marker type.
    const put = (obj, cx, cy, h = 0) => { if (obj) obj.position.set(cx, h, cy); return obj; };
    const at = put;

    // What a site MEANS to this player — the job you took, something on your
    // board, or scenery — is carried by shape and tint together (7a).
    const roles = siteRoles(view);
    for (const s of view.sites) {
      // The type picks the model, the contract state picks the tint mark.
      const sv = siteVisual(roles.get(s.id), s.type);
      at(takeVisual(sv.role, sv.mark, markerZoom), s.cellX + 0.5, s.cellY + 0.5);
    }
    for (const b of view.buildings) {
      // Set back into the building behind, with its own door toward the street.
      const front = doorFront(terrainTiles, mapSize, b.cellX, b.cellY) ?? { dx: 0, dz: 0 };
      const premises = at(takeVisual(buildingRole(b.kind)),
        b.cellX + 0.5 - front.dx * 0.26, b.cellY + 0.5 - front.dz * 0.26);
      if (premises) {
        premises.rotation.y = Math.atan2(front.dx, front.dz);
        openDoor(b.id, premises, b.cellX + 0.5 + front.dx * 0.1, b.cellY + 0.5 + front.dz * 0.1, dt);
      }
      const [px, pz] = [b.cellX + 0.5 + front.dx * 0.14, b.cellY + 0.5 + front.dz * 0.14];
      takeDisc(doorLight, px, onStreet(px, pz), pz);
    }
    for (const h of view.holdingSites) at(takeVisual("holding"), h.cellX + 0.5, h.cellY + 0.5);
    if (view.hq) {
      // Playtest 4: the HQ lives in a building now. When its cell is a
      // building entrance the safehouse IS the structure and the tent stays
      // packed; the tent still ships for the no-safehouse fallback.
      if (!hqInBuilding(view, view.hq)) {
        at(takeVisual("ownHq"), view.hq.cellX + 0.5, view.hq.cellY + 0.5);
      }
      // The ring is the HQ's EMBLEM (playtest 3): a structure alone reads as
      // one more dark building, and a player two streets away had nothing on
      // screen that said "home". Same HUD-affordance ring as the one under
      // the operative, in the Firm's own mark.
      placeRing(tokens.marks.ownHq, ringZoom, false, view.hq.cellX + 0.5, 0.12, view.hq.cellY + 0.5, own && footing);
    }
    for (const h of view.rivalHqs) {
      if (hqInBuilding(view, h)) {
        placeRing(tokens.marks.rivalHq, ringZoom, false, h.cellX + 0.5, 0.12, h.cellY + 0.5, own && footing);
      } else {
        at(takeVisual("rivalHq"), h.cellX + 0.5, h.cellY + 0.5);
      }
    }
    for (const p of view.patrols) {
      // A ring under every patrol (playtest 8 review): at 1/16 scale the
      // figure is pixels tall, and a patrol you cannot see is an ambush —
      // the opposition doctrine, applied to the renderer. Same mark colours
      // the radar speaks, so the two surfaces agree.
      // One that has been put out lies down, like the guards in a compound.
      const role = p.disabled ? "guardDown" : p.alerted ? "patrolAlert" : "patrol";
      const seen = walkerPos(`patrol:${p.id}`, p);
      // He sees less far behind him (Q80): body and head say which way that is.
      const sp = drawPerson(`patrol:${p.id}`, role, seen.x, seen.z,
        { posture: p.alerted ? "hurry" : null, facing: octantToRadians(p.facing), looks: false, ground: onStreet, down: !!p.disabled });
      // An alerted patrol PULSES and wears a bigger ring (playtest 13, finding
      // 4: "patrols when spotted should be red-marked in game"). The tint alone
      // was doing the work, and at 1/8 figure scale a recoloured figure the
      // size of a thumbnail is not a warning.
      const ring = p.alerted
        ? npcRing * 1.55 * (1 + 0.14 * Math.sin(tick / 2))
        : npcRing;
      const mark = at(takeRing(tokens.marks[role], ring, p.disabled ? false : "beak"), sp.mid.x, sp.mid.z, sp.y);
      mark.rotation.z = p.disabled ? 0 : Math.PI + sp.heading;
      if (!p.disabled) mark.geometry = beakGeo(pointFoot(sp.heading - drawnAzimuth - Math.PI, RING_RADIUS * ring) / ring - 1.17 * RING_RADIUS);
    }
    // Sensor beams (S16 8c). Drawn low and thin, spanning both endpoints, so
    // the line you must not be standing in is unambiguous.
    for (const x of view.beams ?? []) {
      const mesh = takeBeam(tokens.marks[x.live ? "beamLive" : "beamDark"], x.live);
      const ax = x.cellX + 0.5, az = x.cellY + 0.5;
      const bx = x.toX + 0.5, bz = x.toY + 0.5;
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz) || 1;
      // Waist height against 1/8-scale figures — a beam over their heads
      // would read as sky decoration, not a line you must not stand in.
      mesh.position.set((ax + bx) / 2, 0.08, (az + bz) / 2);
      mesh.rotation.y = -Math.atan2(dz, dx);
      mesh.scale.set(len + 0.9, 0.04, 0.09);
    }
    for (const j of view.junctions ?? []) {
      at(takeVisual(j.cut ? "junctionCut" : "junction"), j.cellX + 0.5, j.cellY + 0.5);
    }
    // Cameras (S16 8b). The FACING is the whole point: a camera you can see but
    // cannot read the direction of is still an ambush, and D45 requires the
    // challenge to be legible in the world. The model's barrel points along +Z,
    // so the group is turned to the octant the server reports.
    for (const c of view.cameras ?? []) {
      const obj = takeVisual(c.disabled ? "cameraDisabled" : "camera");
      if (!obj) continue;
      at(obj, c.cellX + 0.5, c.cellY + 0.5);
      obj.rotation.y = octantToRadians(c.facing);
    }
    for (const r of view.rivals) {
      const seen = smoothPos(`rival:${r.id}`, r.x / CELL, r.y / CELL);
      const sr = drawPerson(`rival:${r.id}`, "rival", seen.x, seen.z,
        { work: !!r.atHands, heading: octantToRadians(r.facing), ground: onStreet, drawn: r.drawn, down: r.state === 2 });
      at(takeRing(tokens.marks.rival, npcRing), sr.mid.x, sr.mid.z, sr.y);
      if (r.protected) at(takeRing(tokens.marks.protected, npcRing * 1.45, true), sr.mid.x, sr.mid.z, sr.y);
    }
    // S17 ambient life: the crowd. No rings — rings are for things that
    // matter, and a bystander's whole message is that they do not.
    for (const c of view.civilians ?? []) {
      const key = `civ:${c.id}`, seen = walkerPos(key, c);
      drawPerson(key, "civilian", seen.x, seen.z,
        { posture: c.fleeing ? "hurry" : null, heading: octantToRadians(c.facing), ground: onStreet,
          look: lookOf(c.id), seed: c.id + 1 });
      // Whoever has an umbrella opens it, unless he is running for his life.
      const at_ = placed.get(key), tall = crowd.tallOf(lookOf(c.id));
      if (weather.rain > 0.25 && !c.fleeing && hash2(0x5ee7, c.id, 1) < 0.6 && crowd.seen(at_.x, at_.y, at_.z)) {
        crowd.umbrella(at_.x, at_.y, at_.z, Math.min(1, (weather.rain - 0.2) * 4) * tall, c.id, tokens.look.umbrellas[c.id % tokens.look.umbrellas.length]);
      }
    }
    const dest = moveTarget(view);
    let hero = null;
    const aims = aimMarks(view).map((a) => ({
      ...a, at: a.kind === "agent" ? `rival:${a.id}` : `patrol:${a.id}`,
      spot: spotOf(a.cellX, a.cellY),
    }));
    for (const a of view.agents) {
      // The agent's tint is its DETECTION state — gameplay information, so it
      // comes from the resolver rather than being decided here.
      const stateMark = detectionMark(a.detection);
      const at = a === own ? me : smoothPos(`agent:${a.id}`, a.x / CELL, a.y / CELL);
      const way = wayIn(view, a, dt);
      drawDoorway(a, way, tokens.marks[stateMark]);
      if (way.share >= 1) continue;                    // he is inside
      const p = drawPerson(`agent:${a.id}`, "agent", at.x + lane.x + way.dx, at.z + lane.z + way.dz,
        { mark: stateMark, posture: POSTURE[a.stance], work: !!a.hands, carries: inHand(a.carryKind), heading: octantToRadians(a.facing), ground: onStreet,
          facing: atWork(`agent:${a.id}`, a.hands, (id) => (view.agents.some((o) => o.id === id) ? `agent:${id}` : `rival:${id}`)) ?? (a === own ? facingAim(`agent:${a.id}`, aims) : null), drawn: a.drawn, down: a.state === 2 });
      if (a === own) hero = p;
      if (a.protectedTicks > 0) put(takeRing(tokens.marks.protected, figureRing * 1.35, true), p.mid.x, p.mid.z, p.y);
      // The ring is how you find your own operative in a busy street. It is a
      // HUD affordance rather than a thing in the world, so it is not a
      // manifest visual.
      put(takeRing(tokens.marks[stateMark], figureRing), p.mid.x, p.mid.z, p.y);
    }
    drawCutaway(hero);
    for (const a of aims) {
      const p = placeOf(a.at) ?? a.spot;
      at(takeRing(tokens.marks[a.blocked ? "aimBlocked" : "aimClear"], npcRing * 1.8, true), p.x, p.z, p.y);
    }
    const chosen = aims.find((a) => a.at === chosenAt);
    if (chosen) { const p = placeOf(chosen.at) ?? chosen.spot; drawSquare(p.x, p.y + 0.01, p.z, npcRing * 2.54); }
    else if (keyMark) drawSquare(keyMark.x + 0.5, onStreet(keyMark.x + 0.5, keyMark.y + 0.5) + 0.02, keyMark.y + 0.5);
    hand.draw(now, { me: aims.length ? hero : null, heading: hero?.heading, aims, placeOf,
      pixel: pictureCells / width, ground: streetNow(dark) });
    aimed = aims;
    // Pinned contracts (playtest 3): a steady watched-ring at each pinned
    // objective, in the pinned mark — the pulse stays reserved for the
    // CURRENT objective below.
    for (const p of pinnedCells(view, pinnedIds)) {
      placeRing(tokens.marks.pinned, ringZoom, true, p.cellX + 0.5, 0.12, p.cellY + 0.5, own && footing);
    }
    // Cover shops are STANDING landmarks (playtest 13, finding 1): a slim ring
    // on every one, all the time, so a player can plan a burn route before
    // being burned. Slim and steady on purpose — the fat breathing ring below
    // stays reserved for "that one, now".
    for (const shop of coverShops(view)) {
      placeRing(tokens.marks.coverShop, ringZoom * 0.8, true, shop.cellX + 0.5, 0.1, shop.cellY + 0.5, own && footing);
    }
    // Burned (playtest 3): mark the nearest cover shop in the world with a
    // breathing ring in the shop's colour, matching the radar ping.
    const respray = burnedGuidance(view);
    if (respray) {
      placeRing(tokens.marks.coverShop, ringZoom * (1 + 0.35 * (0.5 + 0.5 * Math.sin(tick / 3))), false,
        respray.cellX + 0.5, 0.12, respray.cellY + 0.5, own && footing);
    }
    // The destination pin: a bobbing cone over the cell the move order is
    // heading for, with a small ground ring. Rendered through the ring pool's
    // rules (depth-free) so a tower can never hide where you are going.
    if (dest) {
      if (!movePin) {
        movePin = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({
          color: new THREE.Color(tokens.marks.dropZone), depthTest: false,
        }));
        movePin.renderOrder = 5;
        movePin.rotation.x = Math.PI;      // apex down
        scene.add(movePin);
        movePinRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
          color: new THREE.Color(tokens.marks.dropZone), depthTest: false,
        }));
        movePinRing.renderOrder = 5;
        movePinRing.rotation.x = -Math.PI / 2;
        scene.add(movePinRing);
      }
      const bob = 0.06 * Math.sin(tick / 2);
      // The pin stands on the SPOT the player tapped (playtest 11), not the
      // cell centre — the same clamp the arrival offset uses, so the pin and
      // the operative's final position agree.
      const hx = dest.cellX + 0.5 + Math.max(-ARRIVE_CLAMP, Math.min(ARRIVE_CLAMP, moveHint?.dx ?? 0));
      const hz = dest.cellY + 0.5 + Math.max(-ARRIVE_CLAMP, Math.min(ARRIVE_CLAMP, moveHint?.dz ?? 0));
      movePin.visible = true; movePinRing.visible = true;
      movePin.scale.setScalar(markerZoom);
      movePin.position.set(hx, 0.45 * markerZoom + 0.3 + bob, hz);
      movePinRing.position.set(hx, 0.1, hz);
      movePinRing.scale.setScalar(0.55 * Math.max(markerZoom, 0.4));
    } else if (movePin) {
      movePin.visible = false; movePinRing.visible = false;
    }

    // Faulty street lamps blink in two opposite phases off the world tick —
    // decorative, so it keys off the same clock as everything else animated.
    const blink = city?.roads.blink;
    if (blink) {
      const phase = Math.floor(tick / 6) % 2 === 0;
      for (const p of blink.A) p.visible = phase;
      for (const p of blink.B) p.visible = !phase;
    }

    // The objective beacon, pulsing so it reads as live rather than painted on.
    const objective = objectiveCell(view);
    if (objective) {
      ensureBeacon();
      const pulse = 0.5 + 0.35 * Math.sin(tick / 4);
      beacon.visible = true; halo.visible = true;
      beacon.scale.set(markerZoom, 1, markerZoom);
      beacon.position.set(objective.cellX + 0.5, 4.5, objective.cellY + 0.5);
      beacon.material.opacity = 0.25 + 0.25 * pulse;
      halo.position.set(objective.cellX + 0.5, 0.08, objective.cellY + 0.5);
      halo.scale.setScalar(ringZoom * (0.85 + 0.3 * pulse));
      halo.material.opacity = 0.5 + 0.4 * pulse;
    } else if (beacon) {
      beacon.visible = false; halo.visible = false;
    }

    crowd.send();
    sweepTracks();
    drawMoments(view, now, streetNow(dark));
    drawCity(tick, dt, dark);
    fx.send(); dust.send();
    if (rooms.kind()) { showRoom(view, dark); return; }
    setGrade(gradeAt(tokens.look.grade, districtsRound(looksAt.x, looksAt.z, mapSize, districtAt), dark));
    show();
  }

  const districtAt = (x, z) => (shown?.owner ? TRAIT_STYLES[shown.traits[shown.owner[z * mapSize + x]]] : null);
  // How wet the street is now, the way to the camera, and the light that lies in it (glow.js): for whatever is seen in it.
  const toward = { x: 0, z: 1 };
  function streetNow(dark) {
    toward.x = Math.sin(drawnAzimuth); toward.z = Math.cos(drawnAzimuth);
    return { wet: Math.max(weather.wet, tokens.look.wet.night * dark), toward, water: city?.light ?? null };
  }

  // What happens to whom, at the places they have just been drawn.
  const lying = new Map();         // rivals who lay there last frame
  function drawMoments(view, now, ground) {
    ownPlaces.length = 0;
    for (const a of view.agents) { const at = placeOf(`agent:${a.id}`); if (at) ownPlaces.push(at); }
    for (const p of view.patrols) {
      const at = p.disabled && placeOf(`patrol:${p.id}`);
      if (at) effects.arcs({ ...at.mid, y: at.y }, now, fx);
    }
    // Taken away from under his eyes: he lay there a frame ago, beside one of yours, and is gone.
    const near = (a) => view.agents.some((o) => { const p = o.state === 1 && placeOf(`agent:${o.id}`); return p && Math.hypot(p.x - a.x, p.z - a.z) < 1.3; });
    for (const [id, at] of lying) {
      if (!view.rivals.some((r) => r.id === id) && near(at)) { effects.burst("taken", { x: at.x, y: at.y + 0.06, z: at.z }, now); effects.burst("puff", at, now); }
    }
    lying.clear();
    for (const r of view.rivals) { const at = r.state === 2 && placeOf(`rival:${r.id}`); if (at) lying.set(r.id, { ...at.mid, y: at.y }); }
    const evac = evacDisplay(view);
    if (evac) {
      const x = view.hq.cellX + 0.5, z = view.hq.cellY + 0.5;
      effects.evac({ x, y: onStreet(x, z), z }, now, fx, { color: tokens.marks.ownHq, paused: evac.paused });
    }
    if (flying) effects.ship({ ...flying, ground }, now, fx, dust, city?.shade ?? dust);
    effects.draw(now, fx, dust);
  }

  // Everything that belongs to no one, after the people: cars look where they are.
  // Cells along the longer side of the picture: a phone sees twice as far up the street
  // as it is wide, and rain and haze have to reach that far.
  const longSide = () => pictureCells * Math.max(1, height / width);
  function drawCity(tick, dt, dark) {
    if (!city) return;
    const { wet } = streetNow(dark);
    city.frame({ tick, dt, dark, dusk: duskMix, rain: weather.rain, wet, focus: looksAt, toward, tilt: PITCH,
      span: longSide(), pixel: pictureCells / width, dot: pictureCells / (width * ratio), near: pictureCells * 1.15 + 0.5, people: placed, air });
  }

  // ── S17: the compound diorama ────────────────────────────────────────────
  // Built off-map so the street never shows behind it: past the map edge the
  // backdrop is the night void, which is what "elsewhere" should look like.
  const AREA_ORIGIN = { x: -60, z: -60 };
  let areaGroup = null, areaGroupId = -1, areaOpen = false, oldHouse = null;
  let runners = [];                // the guests who run, the nearest first, by their keys

  const inArea = (gx, gy) => [AREA_ORIGIN.x + gx + 0.5, AREA_ORIGIN.z + gy + 0.5];
  function drawAreaMode(av, tick, view, now) {
    // It is cleared when the last guest has gone: nobody puts a chair on the table that somebody sits at.
    const { area, self } = av, sites = view.sites ?? [], open = sites.find((s) => s.id === area.siteId)?.open === 1 || area.guests?.length > 0;
    // THE COMPOUND IS PLAYED AT STREET SCALE (playtest 13, finding 6: "size of
    // the map has to be scaled up at least 8 times... figures were only a few
    // pixels"). That factor is not a guess — it is exactly what the old framing
    // cost. Fitting the whole 24x16 compound put ~28 cells across the screen
    // while the street plays at 3.5, so every figure indoors rendered at an
    // EIGHTH of its street size. Following the operative at the same shownCells
    // is the missing 8x, and it comes with the zoom control working indoors
    // like it does outside.
    //
    // Ring and marker factors therefore use the same formulas as the street,
    // off the same shownCells, so a figure and its ring are the same size on
    // both sides of the door.
    const s = {
      tick,
      ringZoom: Math.max(0.4, Math.min(2, shownCells / 12)),
      rings: figureRings(figureScale, shownCells),
      markerZoom: Math.max(0.25, Math.min(1, shownCells / 12)),
    };
    if (city) city.group.visible = false;
    if (movePin) { movePin.visible = false; movePinRing.visible = false; }
    if (areaGroupId !== area.id || areaOpen !== open) {
      if (areaGroup) { if (oldHouse) free(oldHouse); oldHouse = areaGroup; oldHouse.visible = false; }
      areaGroup = buildArea(area, AREA_ORIGIN.x, AREA_ORIGIN.z, { look: tokens.look, patch: (m) => thingCut.patch(m), kit: kitsOf(sites, shown?.traits).get(area.siteId), open });
      areaGroupId = area.id; areaOpen = open;
      scene.add(areaGroup);
    }
    areaGroup.visible = true;

    // FOLLOW THE OPERATIVE, exactly as the street does. `resize()` has already
    // set the projection from shownCells; all that is left is where to stand.
    // Clamped to the compound so the camera never drifts off the walls into the
    // void — the same promise the street makes about the map edge, and the
    // reason `clampCameraRect` exists: a compound is 24x16, not square, and
    // clamping both axes against one size would either crop the long axis or
    // let the short one show black.
    const aspect = width / height;
    const halfX = pictureCells / 2, halfY = halfX / aspect;
    const margin = clampMargin(halfX, halfY, PITCH, drawnAzimuth);
    if (!indoors) { indoors = true; follow.restart(); }
    const selfKey = figureKey(view, self.id), walked = stridePos(selfKey, ...inArea(self.areaCol, self.areaRow));
    const eye = lookAt(walked.x - AREA_ORIGIN.x, walked.z - AREA_ORIGIN.z, wayOf(selfKey), frameDt);
    himAt = { x: walked.x - AREA_ORIGIN.x, z: walked.z - AREA_ORIGIN.z };
    const c = withMark(clampCameraRect(lookingAt(eye), area.width, area.height, margin, margin));
    const cx = AREA_ORIGIN.x + c.x, cz = AREA_ORIGIN.z + c.y;
    const back = HEIGHT / Math.tan(PITCH);
    camera.position.set(cx + back * Math.sin(drawnAzimuth), HEIGHT, cz + back * Math.cos(drawnAzimuth));
    camera.lookAt(cx, 0, cz);

    const at = (obj, gx, gy, h = 0) => {
      if (obj) obj.position.set(AREA_ORIGIN.x + gx + 0.5, h, AREA_ORIGIN.z + gy + 0.5);
      return obj;
    };

    const ring = (colour, scale, p) => takeRing(colour, scale).position.set(p.mid.x, 0.04, p.mid.z);

    // Guards: role carries the state (manifest tints), ring matches the radarless
    // indoor read — same mark vocabulary as street patrols. Positions are eased
    // like everything else: indoors the engine moves in WHOLE cells every few
    // ticks, which is the harshest stepping anywhere in the game.
    for (const g of area.guards) {
      const role = g.down ? "guardDown" : g.alerted ? "guardAlert" : "guard";
      // A downed guard lies down — the one pose change that must be legible.
      // Compounds count quarter turns where the street counts eighths.
      const p = drawPerson(`aguard:${area.id}:${g.id}`, role, ...inArea(g.x, g.y),
        { facing: octantToRadians(g.facing * 2), looks: false, down: !!g.down, posture: g.alerted ? "hurry" : null, cells: true });
      // Larger too, as in the street: the colour alone would have to say it.
      ring(tokens.marks[role], s.rings.npc * (g.alerted && !g.down ? 1.55 : 1), p);
    }
    for (const t of area.terminals) at(takeVisual("terminal"), t.x, t.y);
    for (const o of area.occupants ?? []) {
      const p = drawPerson(`aocc:${area.id}:${o.id}`, "rival", ...inArea(o.x, o.y), { down: o.state === 2, cells: true, carries: inHand(o.carrying) });
      ring(tokens.marks.rival, s.rings.npc, p);
    }
    // Guests are drawn as the street's people are. Who runs has a ring that points where he runs, who is stunned the arcs.
    crowd.begin(camera);                                // and nobody out there
    crowd.inRings(true);
    const guestKey = (id) => `aguest:${area.id}:${id}`;
    for (const g of area.guests ?? []) {
      const p = drawPerson(guestKey(g.id), "civilian", ...inArea(g.x, g.y), { look: lookOf(g.id + 5 * area.id), seed: g.id + 1, cells: true, posture: g.runs && !g.stunned ? "hurry" : null, heading: octantToRadians(g.facing * 2) });
      if (g.stunned) effects.arcs({ ...p.mid, y: 0 }, now, fx);
      else if (g.runs) { const size = s.rings.npc * 1.55, mark = takeRing(tokens.marks.guestRuns, size, "beak"); mark.position.set(p.mid.x, 0.04, p.mid.z); mark.rotation.z = Math.PI + (p.heading ?? 0); mark.geometry = beakGeo(pointFoot((p.heading ?? 0) - drawnAzimuth - Math.PI, RING_RADIUS * size) / size - 1.17 * RING_RADIUS); }
    }
    crowd.send();
    const away = (g) => Math.abs(g.x - self.areaCol) + Math.abs(g.y - self.areaRow);
    runners = (area.guests ?? []).filter((g) => g.runs && !g.stunned).sort((a, b) => away(a) - away(b) || a.id - b.id).map((g) => guestKey(g.id));
    const aims = aimMarks(view).map((a) => { const [x, z] = inArea(a.cellX, a.cellY); return { ...a, at: guestKey(a.id), spot: { x, y: 0, z } }; });
    const stateMark = detectionMark(self.detection);
    const sp = drawPerson(selfKey, "agent", walked.x, walked.z,
      { mark: stateMark, posture: POSTURE[self.stance], work: !!self.hands, facing: atWork(selfKey, self.hands, (id) => `aocc:${area.id}:${id}`) ?? facingAim(selfKey, aims), drawn: self.drawn, carries: inHand(self.carryKind) });
    for (const a of aims) { const p = placeOf(a.at) ?? a.spot; takeRing(tokens.marks[a.blocked ? "aimBlocked" : "aimClear"], s.rings.npc * 1.8, true).position.set(p.x, 0.04, p.z); }
    const chosen = aims.find((a) => a.at === chosenAt);
    if (chosen) { const p = placeOf(chosen.at) ?? chosen.spot; drawSquare(p.x, 0.05, p.z, s.rings.npc * 2.54); }
    hand.draw(now, { me: aims.length ? sp : null, heading: sp.heading, aims, placeOf, pixel: pictureCells / width });
    aimed = aims;
    thingCut.open(1); thingCut.uniforms.cutLow.value = 0.02 - (FIGURE_HEIGHT * figureScale) / 2;
    thingCut.aim(sp.x, sp.y + (FIGURE_HEIGHT * figureScale) / 2, sp.z, drawnAzimuth, PITCH);
    toward.x = Math.sin(drawnAzimuth); toward.z = Math.cos(drawnAzimuth);
    looksAt.x = cx; looksAt.z = cz;
    areaGroup.userData.frame({ tick, focus: looksAt, toward, span: longSide(), pixel: pictureCells / width, tilt: PITCH, still: stillLegs });
    ring(tokens.marks[stateMark], s.rings.own, sp);

    // Exit affordance: a steady ring on each entry door, in the landing mark —
    // the "where you leave" colour the player already knows from drop-in.
    for (const d of area.doors ?? []) {
      at(takeRing(tokens.marks.dropZone, s.ringZoom, true), d.x, d.y, 0.08);
    }

    // The objective: the same pulsing beacon the street uses, so "go here"
    // reads identically indoors. Gone when the objective is the DOOR (goalInside), and the
    // door rings are already on.
    if (keyMark && !chosen) drawSquare(AREA_ORIGIN.x + keyMark.x + 0.5, 0.05, AREA_ORIGIN.z + keyMark.y + 0.5);

    ensureBeacon();
    if (goalInside(view)?.at === "ring") {
      const pulse = 0.5 + 0.35 * Math.sin(s.tick / 4);
      beacon.visible = true; halo.visible = true;
      beacon.scale.set(s.markerZoom, 1, s.markerZoom);
      beacon.position.set(AREA_ORIGIN.x + area.objective.x + 0.5, 4.5, AREA_ORIGIN.z + area.objective.y + 0.5);
      beacon.material.opacity = 0.25 + 0.25 * pulse;
      halo.position.set(AREA_ORIGIN.x + area.objective.x + 0.5, 0.08, AREA_ORIGIN.z + area.objective.y + 0.5);
      halo.scale.setScalar(s.ringZoom * (0.85 + 0.3 * pulse));
      halo.material.opacity = 0.5 + 0.4 * pulse;
    } else {
      beacon.visible = false; halo.visible = false;
    }
  }

  // Screen -> AREA cell while indoors: the same ground-plane intersection,
  // shifted by the compound's origin.
  function screenToAreaCell(sx, sy) {
    const c = screenToCell(sx, sy);
    if (!c) return null;
    return { x: c.x - AREA_ORIGIN.x, y: c.y - AREA_ORIGIN.z, fx: c.fx, fz: c.fz };
  }

  // Screen -> cell, by intersecting the ground plane. Tap-to-move needs this
  // to be right or the game feels broken in the most basic way.
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function screenToCell(sx, sy) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const ndc = new THREE.Vector2((sx / w) * 2 - 1, -(sy / h) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, hit)) return null;
    // fx/fz: WHERE in the cell the tap landed (playtest 9). The engine is
    // cell-granular and only ever receives the cell — the fraction feeds the
    // walking-position choice, so tapping near a kerb walks that sidewalk.
    const x = Math.floor(hit.x), y = Math.floor(hit.z);
    return { x, y, fx: hit.x - x, fz: hit.z - y };
  }

  // Where a place in the world is on the screen, in the canvas's own pixels.
  function onScreen({ x, y, z }, up = 0) {
    const v = new THREE.Vector3(x, y + up, z).project(camera);
    return { sx: ((v.x + 1) / 2) * width, sy: ((1 - v.y) / 2) * height };
  }
  const shotKeys = (e, own) => {
    const keyOf = (id) => (id < 0 ? null : own.has(id) ? `agent:${id}` : `rival:${id}`);
    return { by: keyOf(e.agentId), target: keyOf(e.targetAgentId ?? -1) };
  };

  // The lateral the player ASKED for, remembered per move order (D61).
  let moveHint = null;
  function setMoveHint(hint) { moveHint = hint; }

  return {
    draw, resize, setTerrain, screenToCell, screenToAreaCell, setMoveHint, drawDropship,
    cameraDistance: () => CAMERA_DISTANCE,
    // In a room the zoom is the room's own, and the street's is as he left it.
    zoomBy(f) { if (rooms.kind()) rooms.zoomBy(1 / f); else chooseZoom(shownCells * f); },             // under two fingers, until they let go
    zoomStep(steps) { if (rooms.kind()) rooms.zoomBy(ROOM_STEP ** -steps); else chooseZoom(nextStep(tokens.camera.steps, shownCells, steps)); },
    settleZoom() { if (!rooms.kind()) chooseZoom(nearestStep(tokens.camera.steps, shownCells)); },
    // The room behind the menu, by the role of the house, or null: the street. True when it is another one than before.
    // `free`: the edges of the stacks beside and over it, in pixels.
    showRoom(kind, boxes = []) { roomFrame = { boxes }; return rooms.show(kind); },
    // He stands `x`, `y` pixels from the middle of the picture instead of in it, because of
    // `over`, the pane that lies over the rest.
    shiftPicture(x, y, over = null) { shift.toX = x; shift.toY = y; pane = over; },
    // ── The keyboard (CF-9) ────────────────────────────────────────────────
    // The cell the arrow keys have got to, of the city or of the compound he is in; null: none.
    setMark(cell) { keyMark = cell; },
    // From one corner of it to the other, in the picture's pixels.
    markAcross: () => (markSide(pixelNow()) * Math.SQRT2) / pixelNow(),
    // Which of the marked targets Tab has got to, by its `at`.
    chooseTarget(at) { chosenAt = at; },
    targets: () => aimed.map(({ at, blocked }) => ({ at, blocked })),
    inAreaOnScreen: (x, y) => onScreen({ x: AREA_ORIGIN.x + x, y: 0, z: AREA_ORIGIN.z + y }),
    // The corners of the picture on the ground, in cells, clockwise: the frame on the radar.
    groundFrame: () => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => {
      raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
      const hit = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
      return { x: hit.x, y: hit.z };
    }),
    // Where somebody is drawn, boots and crown, and where a place on the street is.
    figureOnScreen(key) {
      const p = placeOf(key);
      return p && { feet: onScreen(p), head: onScreen(p, FIGURE_HEIGHT * figureScale) };
    },
    // The ring round a figure of the player's, as a box in the picture's pixels.
    ringOnScreen(key) {
      const p = placeOf(key), r = p && (figureRings(figureScale, shownCells).own * (RING_RADIUS + RING_TUBE + RING_EDGE)) / pixelNow(), mid = p && onScreen(p);
      return p && { left: mid.sx - r, right: mid.sx + r, top: mid.sy - r * Math.sin(PITCH), bottom: mid.sy + r * Math.sin(PITCH) };
    },
    groundOnScreen: (x, z) => onScreen({ x, y: 0, z }),
    // ── The camera controls (playtest 13, finding 3) ────────────────────────
    rotateBy(steps) {
      quarter = (((quarter + steps) % 4) + 4) % 4;
      azimuth = azimuthFor(quarter);
    },
    quarter: () => quarter,
    // Screen pixels in, ground offset out. The renderer owns the projection, so
    // it owns the conversion — main.js only forwards the drag.
    panByPixels(dxPx, dyPx) {
      if (rooms.kind()) return;            // there is nothing beside a room
      const w = canvas.clientWidth || 1;
      const d = panDelta(dxPx, dyPx, drawnAzimuth, PITCH, shownCells / w);
      pan = { dx: (pan?.dx ?? 0) + d.dx, dy: (pan?.dy ?? 0) + d.dy };
    },
    // The camera glides back from where he had pushed it.
    recentre() { if (pan) follow.nudge(pan.dx, pan.dy); pan = null; },
    isPanned: () => pan !== null,
    // ── Quality and settings ───────────────────────────────────────────────
    quality: () => LEVELS[quality.level],
    setQuality(name) { quality.fix(name); dressLevel(); },     // null: chosen by itself again
    setRain(on) { rainWanted = !!on; dressLevel(); },
    rainShown: () => rainWanted,
    // For a photograph or a probe: an hour { dark, dusk } or a rain (0 to 1) of its own; null ends it.
    stage({ hour = null, rain = null } = {}) { forced.hour = hour ? { known: true, ...hour } : null; forced.rain = rain; },
    setPixelLook(on) {
      pixelLook = !!on;
      if (on) pixelPass ??= createPixelPass(renderer, tokens.pixelPass);
    },
    // ── Weapons (WH-1) ─────────────────────────────────────────────────────
    // A `shotFired` event and the view it came with.
    shot(e, view) {
      const own = new Set((view.agents ?? []).map((a) => a.id));
      const patrol = e.targetAgentId < 0 && e.hit
        ? (view.patrols ?? []).find((p) => Math.abs(p.x - e.cellX) + Math.abs(p.y - e.cellY) <= 1 && p.disabled) : null;
      const keys = shotKeys(e, own);
      hand.shot(e, { ...keys, target: patrol ? `patrol:${patrol.id}` : keys.target,
        from: { ...spotOf(0, 0), x: e.fromX / CELL, z: e.fromY / CELL }, spot: spotOf(e.cellX, e.cellY) }, performance.now());
    },
    // The player's own shot, the moment he taps: `target` is a mark from overlay().
    fired(by, target) { hand.fired({ by, target: target.at, spot: target.spot }, performance.now()); },
    // A `guestStunned` event: the one shot there is in a compound (D104). By whoever is drawn in the one he is in, and nobody else.
    stunned(e, view) {
      const inside = areaView(view), guest = inside?.area.guests?.find((g) => g.id === e.guestId);
      const own = inside?.self.id === e.agentId, rival = inside?.area.occupants.find((o) => o.id === e.agentId);
      if (!guest || !(own || rival)) return;
      const spot = (x, y) => { const [X, z] = inArea(x, y); return { x: X, y: 0, z }; };
      hand.shot({ hit: 1 }, { by: own ? figureKey(view, e.agentId) : `aocc:${inside.area.id}:${rival.id}`, target: `aguest:${inside.area.id}:${guest.id}`,
        from: own ? spot(inside.self.areaCol, inside.self.areaRow) : spot(rival.x, rival.y), spot: spot(guest.x, guest.y) }, performance.now());
    },
    // A word over whoever it concerns: `agentId`, `rivalId`, or the cell that was shot at.
    word(text, e) {
      const who = text.agentId !== undefined ? `agent:${text.agentId}` : text.rivalId !== undefined ? `rival:${text.rivalId}` : null;
      const spot = who ? placeOf(who) : spotOf(e.cellX, e.cellY);
      if (spot) hand.word(text, { target: who, spot }, performance.now());
    },
    // What the page writes over the picture: aim marks and words, in pixels.
    overlay(buttons = []) {
      if (rooms.kind()) return { aims: [], words: [] };        // they stand over people in the street
      return {
        // The nearest guest who runs and is not in the picture. Who can be aimed at has his mark at its edge already.
        runner: runners.filter((key) => !aimed.some((a) => a.at === key)).map((key) => onScreen(placeOf(key), 0.1)).find(({ sx, sy }) => sx < 0 || sy < 0 || sx > width || sy > height) ?? null,
        aims: apart(aimed.map((a) => ({ ...a, ...insidePicture(onScreen(placeOf(a.at) ?? a.spot, 0.1), width, height, buttons) }))),
        words: hand.words(performance.now(), placeOf).map((w) => ({ ...w, ...insidePicture(onScreen(w.place, 0.26 + 0.08 * w.age), width, height) })),
      };
    },
    // How somebody walks and where he is drawn, by the key of the figure (sound.js).
    walker: (key) => gaits.get(key) ?? null,
    // Read by debugging/dbg_feel.mjs, which measures THIS renderer's picture
    // instead of rebuilding a scene of its own that could drift from it.
    inspect: () => ({ rooms, show, scene, camera, renderer, shownCells, city, weather, looksAt, areaAt: AREA_ORIGIN }),
  };
}
