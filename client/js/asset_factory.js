// client/js/asset_factory.js — procedural Painted Low-Poly Hybrid stand-ins
// (S15, ruling D46). Forked from the sibling project's pattern.
//
// Art ships as CODE here: every model is built from style tokens rather than
// loaded from a file. That is deterministic, diffable in review, adds no binary
// blobs, needs no artist in the loop, and — the part that actually matters for
// this project — is testable headlessly, because three.js builds geometry
// perfectly well in node with no DOM.
//
// THE TINT RULE. Each builder may include meshes named "tint". Those are the
// ONLY meshes recoloured at runtime. Everything else is painted from tokens and
// stays put. This is what lets an agent's detection state (unseen / noticed /
// burned) stay legible without repainting the whole figure — the coat stays the
// coat, the state band changes.
//
// Silhouette is the primary carrier of meaning (7a): shape first, colour
// second, because colour alone fails at a glance and fails entirely for a
// colourblind player.
//
// DETAIL PASS (playtest 3, finding 3 — the deferred half). The first builders
// were literal boxes: one torso, one trouser slab, a head. This pass gives
// figures limbs and structures their furniture, inside raised budgets that are
// still a phone constraint (7b). The floor in triFloor is deliberate: a detail
// pass that quietly regresses to boxes would leave every test green, and "a
// feature can silently do nothing" is this project's signature failure.

import * as THREE from "three";
import { ROOM_KINDS, buildRoom } from "./roombuild.js";

let TOKENS = null;

export function setStyleTokens(tokens) {
  TOKENS = tokens;
}

function body() { return TOKENS?.body ?? {}; }

function mat(colorHex, tokenName = "paintedMatte") {
  const m = TOKENS?.materials?.[tokenName] ?? { roughness: 0.85, metalness: 0 };
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex ?? "#888888"),
    roughness: m.roughness, metalness: m.metalness,
  });
}

function box(w, h, d, colorHex, token) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(colorHex, token));
}
function cyl(rTop, rBottom, h, seg, colorHex, token) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), mat(colorHex, token));
}
function cone(r, h, seg, colorHex, token) {
  return new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat(colorHex, token));
}
function oct(r, colorHex, token) {
  return new THREE.Mesh(new THREE.OctahedronGeometry(r), mat(colorHex, token));
}
function sphere(r, wSeg, hSeg, colorHex, token) {
  return new THREE.Mesh(new THREE.SphereGeometry(r, wSeg, hSeg), mat(colorHex, token));
}
function torus(r, tube, radSeg, tubSeg, colorHex, token) {
  return new THREE.Mesh(new THREE.TorusGeometry(r, tube, radSeg, tubSeg), mat(colorHex, token));
}

// The one slot a runtime tint is allowed to touch.
function tintable(mesh) {
  mesh.name = "tint";
  return mesh;
}

function place(mesh, x, y, z) { mesh.position.set(x, y, z); return mesh; }
function tilt(mesh, rx = 0, ry = 0, rz = 0) { mesh.rotation.set(rx, ry, rz); return mesh; }

// ── Figures ────────────────────────────────────────────────────────────────
// The shared humanoid: boots, long legs, a full-length coat, arms, hands.
// Agent and rival share it deliberately — they ARE the same kind of thing, and
// the tint plus the coat shade carry the difference (see buildRival).
//
// PROPORTIONS (playtest 13, finding 5: "40% taller and sleeker, need to fit a
// trench coat"). The old figure was a 1.03-tall stack that was 0.38 wide at the
// hem — a ratio of 2.7, which is a stocky little person, not the long genre
// silhouette. This one stands 1.45 and is 0.34 at its widest, a ratio of ~4.3.
//
// The height comes from the LEGS and the COAT, not from scaling everything up:
// a uniformly enlarged figure is just a bigger stocky person. The coat skirt
// now hangs from mid-thigh to below the knee as its own flared panel, which is
// what actually reads as a trench coat from a 45-degree camera — a long
// unbroken vertical mass with the legs showing beneath it.
//
// The numbers are laid out so the parts CONNECT rather than float: boots
// 0.00-0.08, legs 0.08-0.44, coat skirt 0.30-0.72 (overlapping the thigh),
// coat body 0.70-1.04, head crown at 1.45.
//
// A FIGURE HAS JOINTS (S15): legs that hang from the hip, and an `upper` body that
// leans and shifts its weight, with a skirt, two arms and a head of its own. figure.js
// says how they stand; the scene only passes it on.
export const FIGURE_HIP = 0.44;
export const FIGURE_HEIGHT = 1.455;
const WAIST = 0.72, SHOULDER = 1.05, NECK = 1.19;

function joint(name, x, y, z, ...parts) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  for (const p of parts) { p.position.x -= x; p.position.y -= y; p.position.z -= z; }
  g.add(...parts);
  return g;
}

// Rounder than a box and cheaper than a sphere: a ring of eight sides, flat front to back.
// `open`: without its two lids, where another part covers them.
function drum(rTop, rBottom, h, flat, hex, token, { sides = 8, open = false } = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, sides, 1, open), mat(hex, token));
  m.geometry.rotateY(Math.PI / sides).scale(1, 1, flat);
  return m;
}

// CLOTH IS DRAWN, NOT TEXTURED (FD-2, specs/12). A part in one colour is a flat patch at street size,
// whatever the lamps do. So its corners are painted: the sides of it by turns deep and high, as folds
// lie; lighter above than at its foot; darker behind than in front. No triangle and no call.
function folded(mesh, { deep, high, top, foot, behind } = body().folds.coat) {
  const geo = mesh.geometry = mesh.geometry.toNonIndexed(), p = geo.attributes.position, n = geo.attributes.normal, shade = [];
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  for (let i = 0; i < p.count; i += 3) {
    const [x, z] = [0, 1].map((k) => [n.getX(i) + n.getX(i + 1) + n.getX(i + 2), n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2)][k]);
    const side = Math.round((Math.atan2(z, x) / Math.PI) * 4 + 8) % 2, own = (side ? high : deep) * (z < -0.5 ? behind : 1);
    for (let k = i; k < i + 3; k++) { const up = (p.getY(k) - min.y) / (max.y - min.y), f = own * (foot + (top - foot) * up); shade.push(f, f, f); }
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(shade, 3));
  return mesh;
}

// A DARK RIM, so that a figure stands off any ground: the part once more, a little larger and inside
// out, so that only its far side is ever drawn, round the edge. It is poured into the mesh of its joint.
// The outline behind walls is made of these alone (buildOutline).
const RIM = 0.017, FINE = 0.011;
function rimmed(mesh, thick = RIM) {
  const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone(), p = geo.attributes.position, size = new THREE.Vector3(), mid = new THREE.Vector3();
  geo.deleteAttribute("color");
  geo.computeBoundingBox();
  geo.boundingBox.getSize(size); geo.boundingBox.getCenter(mid);
  const grow = ["x", "y", "z"].map((k) => 1 + (2 * thick) / size[k]);
  geo.translate(-mid.x, -mid.y, -mid.z).scale(...grow).translate(mid.x, mid.y, mid.z);
  for (let i = 0; i < p.count; i += 3) for (const k of ["X", "Y", "Z"]) { const was = p[`get${k}`](i + 1); p[`set${k}`](i + 1, p[`get${k}`](i + 2)); p[`set${k}`](i + 2, was); }
  const rim = new THREE.Mesh(geo, mat(body().rim));
  rim.position.copy(mesh.position); rim.rotation.copy(mesh.rotation);
  rim.userData.rim = true; mesh.userData.rimmed = true;
  return [mesh, rim];
}
// Lies on another part: a figure's outline does without it.
function on(mesh) { mesh.userData.rimmed = true; return mesh; }

// EACH KIND HAS A BUILD OF ITS OWN (FD-3, specs/12), because at street size the outline speaks first.
// How far apart legs and arms are, how thick, and the trunk at chest, waist and hips.
const BUILD = {
  operative: { stance: 0.07, leg: 1, boot: 1, arm: 0.181, sleeve: 1, chest: 0.166, waist: 0.126, hips: 0.132 },
  patrol: { stance: 0.105, leg: 1.34, boot: 1.42, arm: 0.178, sleeve: 1.16, chest: 0.186, waist: 0.17, hips: 0.176 },
  street: { stance: 0.056, leg: 0.84, boot: 0.86, arm: 0.147, sleeve: 0.92, chest: 0.142, waist: 0.125, hips: 0.131 },
};
const OPEN = { open: true };

function leg(name, side, { stance, leg: thick, boot: size }) {
  const C = body(), x = side * stance, boot = rimmed(place(box(0.095 * size, 0.07 * size, 0.16 * Math.sqrt(size), C.visor), x, 0.035 * size, 0.015), FINE);
  boot[1].position.y += FINE;                                    // nothing of him is under the ground
  return joint(name, x, FIGURE_HIP, 0, ...boot,
    ...rimmed(place(folded(drum(0.062 * thick, 0.05 * thick, 0.38, 1.15, C.trouser, "paintedMatte", { sides: 6, open: true }), C.folds.legs), x, 0.255, 0), FINE));
}

// What hangs from the waist. The long coat is the operatives' mark and ends at the calf; whoever lives
// here has the hem of a jacket, a skirt to the knee or a coat that stands off, and nobody else a hem so low.
// Its lining, across the hem: whoever lies with his feet to the camera would show a hole. Nobody who stands is seen from below.
const lining = (radius, flat, y, hex) => { const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 8), mat(hex, "paintedMatte")); m.geometry.rotateX(Math.PI / 2).rotateY(Math.PI / 8).scale(1, 1, flat); return on(place(m, 0, y, 0)); };
const HEMS = {
  coat: (hex, { hips }) => { const C = body(); return [
    ...rimmed(place(folded(drum(hips, 0.224, 0.555, 0.76, hex, "paintedMatte", OPEN)), 0, 0.4425, 0)),
    on(place(drum(0.222, 0.227, 0.03, 0.76, C.trim, "paintedMatte", OPEN), 0, 0.183, 0)),
    // In front the edge of the coat that lies over, behind the slit it walks with.
    on(place(tilt(box(0.02, 0.535, 0.016, C.trim), -0.126), 0.022, 0.443, 0.137)),
    on(place(tilt(box(0.036, 0.36, 0.016, C.rim), 0.126), 0, 0.355, -0.151)),
    lining(0.222, 0.76, 0.185, hex)]; },
  jacket: (hex, { hips }, folds) => [...rimmed(place(folded(drum(hips, hips * 1.07, 0.18, 0.74, hex, "paintedMatte", OPEN), folds), 0, 0.64, 0)), lining(hips * 1.06, 0.74, 0.56, hex)],
  skirt: (hex, { hips }, folds) => [...rimmed(place(folded(drum(hips, hips * 1.32, 0.33, 0.8, hex, "paintedMatte", OPEN), folds), 0, 0.565, 0)), lining(hips * 1.3, 0.8, 0.41, hex)],
  flared: (hex, { hips }, folds) => [...rimmed(place(folded(tintable(drum(hips * 1.1, 0.212, 0.29, 0.8, "#ffffff", "paintedMatte", OPEN)), folds), 0, 0.6, 0)), lining(0.209, 0.8, 0.465, hex)],
};

// `dyed`: sleeves that take the tint, a passer-by's (Q184).
function personCore(coatHex, { build = "operative", hem = "coat", dyed = false } = {}) {
  const g = new THREE.Group(), C = body(), B = BUILD[build], folds = dyed ? C.folds.street : C.folds.coat;
  g.add(leg("legL", -1, B), leg("legR", 1, B));
  const skirt = joint("skirt", 0, WAIST, 0, ...HEMS[hem](coatHex, B, folds));
  const sleeve = (top, foot, h, lids) => { const m = folded(drum(top * B.sleeve, foot * B.sleeve, h, 1.1, dyed ? "#ffffff" : coatHex, "paintedMatte", { sides: 6, open: !lids }), folds); return dyed ? tintable(m) : m; };
  const arm = (name, side) => joint(name, side * B.arm, SHOULDER, 0,
    ...rimmed(place(tilt(sleeve(0.04, 0.047, 0.25, true), 0, 0, side * 0.06), side * B.arm * 0.95, 0.95, 0), FINE),
    ...rimmed(place(tilt(sleeve(0.043, 0.037, 0.22), -0.16, 0, 0), side * B.arm * 0.965, 0.745, 0.016), FINE),
    place(box(0.05, 0.07, 0.065, C.skin), side * B.arm * 0.97, 0.605, 0.036));
  const upper = joint("upper", 0, WAIST, 0,
    skirt,
    ...rimmed(place(folded(drum(B.chest, B.waist, 0.34, 0.68, coatHex, "paintedMatte", OPEN), folds), 0, 0.87, 0)),
    on(place(drum(B.waist + 0.01, B.waist + 0.01, 0.035, 0.74, C.trouser, "paintedMatte", OPEN), 0, WAIST + 0.005, 0)),        // belt
    arm("armL", 1),
    // His right arm goes away when a drawn weapon raises the other one (holding, below).
    arm("armDown", -1));
  g.add(upper);
  return { figure: g, upper };
}
// Adds to the upper body at the height the part has on the whole figure.
function wear(upper, ...parts) {
  for (const p of parts) p.position.y -= WAIST;
  upper.add(...parts);
}
function headOf(...parts) {
  const C = body();
  return joint("head", 0, NECK, 0,
    on(place(cyl(0.045, 0.05, 0.08, 3, C.skin), 0, 1.21, 0)),
    ...rimmed(place(sphere(0.1, 7, 5, C.skin), 0, 1.318, 0.006), FINE), ...parts);
}

// The same arm raised, with each item that can be in the hand (WH-1). A hand's
// weapon at true size is two pixels at street zoom, so these are about twice life
// size, and pale, because the coat and the road behind them are dark.
// Keyed as `drawn` counts: the item's slot + 1.
const HELD = {
  2: (C) => [
    place(box(0.10, 0.12, 0.26, C.disruptor, "wornMetal"), -0.17, 0.98, 0.54),
    place(box(0.05, 0.05, 0.16, C.visor), -0.17, 1.06, 0.52),
    place(tilt(torus(0.075, 0.018, 3, 6, C.disruptorTip, "signal"), 0, 0, 0), -0.17, 0.98, 0.68),
    place(box(0.13, 0.15, 0.05, C.disruptorTip, "signal"), -0.17, 0.98, 0.75),
  ],
  3: (C) => [
    place(box(0.07, 0.09, 0.40, C.sidearm, "wornMetal"), -0.17, 1.0, 0.62),
    place(box(0.03, 0.025, 0.05, C.visor), -0.17, 1.056, 0.79),
    place(tilt(box(0.06, 0.15, 0.08, C.visor), 0.25), -0.17, 0.90, 0.47),
  ],
};
function holding({ figure, upper }, coatHex) {
  const C = body();
  const raised = joint("armRaised", 0, WAIST, 0,
    ...rimmed(place(tilt(box(0.08, 0.09, 0.22, coatHex), 0.12), -0.175, 1.0, 0.13), FINE),
    ...rimmed(place(box(0.075, 0.08, 0.18, coatHex), -0.17, 0.98, 0.31), FINE),
    place(box(0.08, 0.08, 0.08, C.skin), -0.17, 0.97, 0.43));
  raised.position.y = 0;
  raised.visible = false;
  for (const [drawn, parts] of Object.entries(HELD)) {
    const held = joint(`held${drawn}`, 0, 0, 0, ...parts(C));
    held.position.y = -WAIST;
    raised.add(held);
  }
  upper.add(raised);
  // What he brings back, in his other hand: hidden until he has it.
  const goods = joint("case", 0, 0, 0,
    ...rimmed(place(box(0.055, 0.15, 0.22, C.case), 0, -0.545, 0.036), FINE), place(box(0.02, 0.03, 0.09, C.rim), 0, -0.455, 0.036));
  goods.visible = false;
  figure.getObjectByName("armL").add(goods);
  return figure;
}
export function setCase(figure, carries) {
  const goods = figure.getObjectByName("case");
  if (goods) goods.visible = !!carries;
}

// `drawn` as the engine reports it: 0, or the item's slot + 1. A figure without
// a raised arm (a patrol, a passer-by's shape) is left alone.
export function setHeld(figure, drawn) {
  if (figure.userData?.held === drawn) return;
  const raised = figure.getObjectByName("armRaised");
  if (!raised) return;
  figure.userData.held = drawn;
  raised.visible = drawn > 0;
  figure.getObjectByName("armDown").visible = !(drawn > 0);
  for (const o of raised.children) if (o.name.startsWith("held")) o.visible = o.name === `held${drawn}`;
}

// The tintable band sits at the shoulders where it reads from a 45-degree camera
// without being the whole figure: a full yoke, not a pinstripe, because it is the
// detection readout.
const yoke = (y = 1.085) => rimmed(place(tintable(drum(0.155, 0.196, 0.17, 0.74, "#ffffff", "firmPanel")), 0, y, 0));

// An upright person in a long coat with a POPPED collar: on a long coat this is the
// single detail that says trench rather than overcoat.
function operative(coatHex, collarHex) {
  const C = body(), core = personCore(coatHex);
  wear(core.upper, ...yoke(),
    on(place(tilt(box(0.03, 0.10, 0.12, collarHex), 0, 0, 0.18), -0.082, 1.2, 0)),
    on(place(tilt(box(0.03, 0.10, 0.12, collarHex), 0, 0, -0.18), 0.082, 1.2, 0)),
    on(place(box(0.15, 0.10, 0.03, collarHex), 0, 1.2, -0.062)),
    // Before him the coat is open at the neck; behind him a seam runs down from the collar.
    ...[-1, 1].map((s) => on(place(tilt(box(0.034, 0.17, 0.014, collarHex), -0.24, 0, s * -0.42), s * 0.036, 1.09, 0.139))),
    on(place(box(0.05, 0.05, 0.014, C.trim), 0, WAIST + 0.012, 0.108)),
    on(place(tilt(box(0.016, 0.19, 0.014, collarHex), 0.23), 0, 1.075, -0.139)),
    // The state again on belt and hem: from behind and above, the head covers half the yoke.
    on(place(tintable(drum(0.14, 0.14, 0.03, 0.76, "#ffffff", "firmPanel", OPEN)), 0, WAIST + 0.015, 0)),
    headOf(...rimmed(place(sphere(0.105, 7, 4, C.visor), 0, 1.34, -0.024), FINE),       // hair
      on(place(box(0.16, 0.03, 0.05, C.visor), 0, 1.325, 0.086))));                // glasses
  return holding(core, coatHex);
}
function buildAgent() { const C = body(); return operative(C.coat, C.coatDark); }

// A rival reads as a person too — the shape is the same because they ARE the
// same kind of thing; the tint and the darker coat carry the difference.
function buildRival() { const C = body(); return operative(C.coatDark, C.trouser); }

// A patrol is a thing that is LOOKING. The peaked cap and visor give it a
// direction-reading silhouette that a person figure does not have.
function buildPatrol() {
  const C = body(), core = personCore(C.coatDark, { build: "patrol", hem: "jacket" });
  // Tinted torso AND cap: an alerted patrol has to be unmissable across a
  // street, which a hat brim alone is not.
  wear(core.upper, ...yoke(1.06),
    on(place(box(0.2, 0.2, 0.05, C.visor), 0, 0.92, 0.1)),                         // vest
    on(place(tintable(box(0.2, 0.03, 0.02, "#ffffff", "firmPanel")), 0, 0.9, 0.128)),
    on(place(tintable(box(0.21, 0.075, 0.02, "#ffffff", "firmPanel")), 0, 0.88, -0.118)),   // and a broad bar on his back
    // What he wears over it makes him broad: pieces on the shoulders, in the colour of his state, pouches round the belt.
    ...[-1, 1].flatMap((s) => rimmed(place(tilt(tintable(box(0.12, 0.055, 0.17, "#ffffff", "firmPanel")), 0, 0, s * -0.22), s * 0.166, 1.105, 0), FINE)),
    ...[[-0.17, 0.03], [0.17, 0.03], [-0.07, -0.135], [0.07, -0.135]].flatMap(([x, z]) => rimmed(place(box(0.075, 0.1, 0.07, C.visor), x, 0.69, z), FINE)),
    place(box(0.05, 0.05, 0.05, C.trim), -0.15, 1.155, 0.06),                      // shoulder lamp
    headOf(...rimmed(place(tintable(cyl(0.158, 0.116, 0.095, 10, "#ffffff", "firmPanel")), 0, 1.412, 0), FINE),
      place(box(0.2, 0.022, 0.12, C.visor), 0, 1.362, 0.12)));
  return core.figure;
}

// People who live here. No long coat, that is the operatives' mark; three heads and trunks over three hems, and
// the scene gives each a colour of tokens.body.streetwear. What they carry or wear on
// the head has the colour of their mark in the legend.
const carried = () => TOKENS?.marks?.civilian;
function passerby(extra, hem = "jacket") {
  const C = body(), core = personCore(C.coatDark, { build: "street", hem, dyed: true });
  const jacket = folded(tintable(drum(0.146, 0.138, 0.37, 0.76, "#ffffff")), C.folds.street);
  // Before him it is open on a paler shirt.
  wear(core.upper, ...rimmed(place(jacket, 0, 0.93, 0)), on(place(tilt(box(0.045, 0.32, 0.014, C.shirt), 0.02), 0, 0.94, 0.108)), ...extra(C));
  return core.figure;
}
const plainly = (C) => [on(place(drum(0.09, 0.125, 0.06, 0.8, C.trouser), 0, 1.14, 0)),
    place(box(0.07, 0.13, 0.05, carried()), 0.15, 0.66, 0.06),                       // a bag
    headOf(...rimmed(place(sphere(0.112, 8, 5, C.hair), 0, 1.34, -0.028), FINE))];
const inHat = (C) => [on(place(drum(0.085, 0.12, 0.05, 0.8, C.shirt), 0, 1.13, 0)),
    headOf(place(cyl(0.09, 0.105, 0.105, 9, carried()), 0, 1.4125, 0), ...rimmed(place(cyl(0.16, 0.16, 0.018, 10, carried()), 0, 1.365, 0.004), FINE))];
function buildCivilian() { return passerby(plainly); }
function buildCivilianSkirt() { return passerby(plainly, "skirt"); }
function buildCivilianCoat() { return passerby(inHat, "flared"); }
function buildCivilianHood() {
  return passerby((C) => [...rimmed(place(tintable(sphere(0.13, 8, 6, "#ffffff")), 0, 1.33, -0.034), FINE),
    ...rimmed(place(box(0.16, 0.19, 0.08, carried()), 0, 0.96, -0.135), FINE),                         // a rucksack
    headOf()]);
}
function buildCivilianHat() { return passerby(inHat); }
// Opened when it rains, over whoever carries one.
function buildUmbrella() {
  const g = new THREE.Group(), C = body();
  g.add(place(tintable(cone(0.42, 0.17, 8, "#ffffff")), 0, 1.66, 0), place(cyl(0.012, 0.012, 0.75, 5, C.bars), 0, 1.3, 0));
  g.add(place(sphere(0.02, 5, 4, C.bars), 0, 1.755, 0), place(cone(0.40, 0.15, 8, C.visor), 0, 1.645, 0));
  g.add(place(tilt(torus(0.03, 0.009, 4, 6, C.bars), 0, Math.PI / 2), 0, 0.93, 0));
  return g;
}

// ── Markers ────────────────────────────────────────────────────────────────
// A site is a place something could happen. Since playtest 5 each SITE TYPE
// has its own centrepiece — a vault reads as a vault before you read any
// label — while the shared plinth-and-halo language keeps them all reading as
// MARKERS rather than as objects the world would collide with, and the
// centrepiece stays the tint slot so contract state still recolours it.
function siteBase() {
  const g = new THREE.Group();
  const C = body();
  g.add(place(cyl(0.30, 0.36, 0.10, 8, C.plinth), 0, 0.05, 0));
  g.add(place(tilt(torus(0.34, 0.025, 6, 14, C.bars), Math.PI / 2), 0, 0.46, 0));
  return g;
}

// A cache: a field footlocker — lid ridge, two straps.
function buildSiteCache() {
  const g = siteBase();
  const C = body();
  g.add(place(tintable(box(0.42, 0.24, 0.30, "#ffffff", "signal")), 0, 0.24, 0));
  g.add(place(box(0.44, 0.05, 0.32, C.visor), 0, 0.385, 0));
  g.add(place(box(0.05, 0.30, 0.33, C.post), -0.12, 0.25, 0));
  g.add(place(box(0.05, 0.30, 0.33, C.post), 0.12, 0.25, 0));
  return g;
}

// A vault: a strongbox with a door ring and a dial.
function buildSiteVault() {
  const g = siteBase();
  const C = body();
  g.add(place(box(0.44, 0.44, 0.36, C.kiosk), 0, 0.32, 0));
  g.add(place(tilt(torus(0.15, 0.03, 6, 12, C.bars)), 0, 0.34, 0.185));
  g.add(place(tintable(cyl(0.07, 0.07, 0.05, 8, "#ffffff", "signal")), 0, 0.34, 0.20));
  g.add(place(box(0.05, 0.05, 0.04, C.visor), 0.15, 0.15, 0.185));   // hinge
  return g;
}

// A lab: a glass dome over benched flasks.
function buildSiteLab() {
  const g = siteBase();
  const C = body();
  g.add(place(box(0.46, 0.16, 0.40, C.kiosk), 0, 0.18, 0));
  g.add(place(tintable(sphere(0.21, 10, 6, "#ffffff", "glass")), 0, 0.34, 0));
  g.add(place(cyl(0.035, 0.045, 0.16, 6, C.canvas), -0.15, 0.34, 0.12));
  g.add(place(cyl(0.03, 0.04, 0.22, 6, C.post), 0.16, 0.37, 0.10));
  return g;
}

// A relay: a mast and a tipped dish, feed horn glowing.
function buildSiteRelay() {
  const g = siteBase();
  const C = body();
  g.add(place(cyl(0.025, 0.035, 0.62, 6, C.post), 0, 0.31, 0));
  g.add(place(tilt(cyl(0.22, 0.05, 0.09, 10, C.bars), 0.7, 0, 0.3), 0.06, 0.62, 0.05));
  g.add(place(tintable(sphere(0.06, 8, 6, "#ffffff", "signal")), 0.13, 0.72, 0.11));
  g.add(place(box(0.16, 0.10, 0.12, C.kiosk), 0, 0.10, 0.14));       // relay hut
  return g;
}

// A transit hub: a sign gantry with a hanging plate.
function buildSiteTransit() {
  const g = siteBase();
  const C = body();
  g.add(place(cyl(0.03, 0.035, 0.66, 6, C.post), -0.28, 0.33, 0));
  g.add(place(cyl(0.03, 0.035, 0.66, 6, C.post), 0.28, 0.33, 0));
  g.add(place(box(0.66, 0.05, 0.06, C.post), 0, 0.66, 0));
  g.add(place(tintable(box(0.40, 0.18, 0.04, "#ffffff", "signal")), 0, 0.52, 0));
  return g;
}

// A warehouse: stacked pallets under a tarp.
function buildSiteWarehouse() {
  const g = siteBase();
  const C = body();
  g.add(place(box(0.24, 0.20, 0.24, C.kiosk), -0.12, 0.20, 0.04));
  g.add(place(box(0.22, 0.18, 0.22, C.post), 0.14, 0.19, -0.06));
  g.add(place(box(0.20, 0.16, 0.20, C.kiosk), 0.0, 0.42, 0));
  g.add(place(tintable(box(0.30, 0.06, 0.30, "#ffffff", "signal")), 0, 0.54, 0));
  return g;
}

// ── Structures ─────────────────────────────────────────────────────────────
// Premises you can walk into. Three distinct roof profiles, because "which shop
// is that" has to be answerable without reading a label. The detail pass hangs
// working-city furniture on all three: corner posts, a framed doorway with an
// awning, a shuttered window, a wall vent.
// Parts in one colour each, or with painted corners of their own, poured into one mesh: however much stands on premises, it is one draw call.
// What looks at the ground goes: the camera looks down on them. `as`: "paint", "tint", or "light", which shines whatever the hour is.
function poured(parts, as = "paint") {
  const position = [], color = [], v = new THREE.Vector3();
  for (const m of parts) {
    m.updateMatrix();
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, { position: p, color: own } = geo.attributes, { r, g, b } = as === "tint" ? WHITE : m.material.color, k = m.userData.k ?? 1;
    for (let i = 0; i < p.count; i += 3) {
      const [a, c, d] = [0, 1, 2].map((n) => new THREE.Vector3().fromBufferAttribute(p, i + n).applyMatrix4(m.matrix));
      if (v.subVectors(c, a).cross(d.clone().sub(a)).normalize().y < -0.99) continue;
      for (const [n, q] of [a, c, d].entries()) { position.push(q.x, q.y, q.z); color.push(...(own ? [own.getX(i + n), own.getY(i + n), own.getZ(i + n)] : [r * k, g * k, b * k])); }
    }
  }
  const geometry = new THREE.BufferGeometry(), material = as === "light" ? new THREE.MeshBasicMaterial() : mat("#ffffff", as === "tint" ? "signal" : "paintedMatte");
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geometry.computeVertexNormals(); material.vertexColors = true;
  const mesh = new THREE.Mesh(geometry, material);
  return as === "tint" ? tintable(mesh) : mesh;
}
const shaded = (mesh, k) => { mesh.userData.k = k; return mesh; };

// ── Rooms behind panes ── A picture of a room, painted on the wall in flat sheets of colour, one lying a hair over the other: seen from the street it is
// a room behind glass, and nothing in it can be reached, stands for anything or says who is there (S15). x from -w/2 to w/2, y from 0 to h.
const SHEET = 0.0003;
function picture(w, h, paint) {
  const position = [], color = [], c = new THREE.Color();
  let sheet = 0;
  // `k`: how bright, for all of it or for every corner.
  const poly = (points, hex, k = 1) => {
    c.set(hex); sheet += SHEET;
    for (let i = 1; i < points.length - 1; i++) for (const n of [0, i, i + 1]) { const s = k[n] ?? k; position.push(points[n][0], points[n][1], sheet); color.push(c.r * s, c.g * s, c.b * s); }
  };
  const box = (x, y, wide, high, hex, k) => poly([[x - wide / 2, y], [x + wide / 2, y], [x + wide / 2, y + high], [x - wide / 2, y + high]], hex, k);
  paint({ poly, box, w, h });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, mat("#ffffff"));
}
// Back wall, floor and the two walls beside it, brighter toward the lamp at x.
function hollow({ poly, w, h }, C, { deep = 0.16, lampX = 0 } = {}) {
  const [l, r, d] = [-w / 2, w / 2, w * deep], near = (x) => 1.25 - Math.min(0.75, (1.5 * Math.abs(x - lampX)) / w), foot = h * 0.24;
  poly([[l, 0], [r, 0], [r - d, foot], [l + d, foot]], C.floor, [0.7, 0.7, near(r - d), near(l + d)]);
  poly([[l, 0], [l + d, foot], [l + d, h], [l, h]], C.side, [0.5, near(l + d), near(l + d), 0.5]);
  poly([[r - d, foot], [r, 0], [r, h], [r - d, h]], C.side, [near(r - d), 0.5, 0.5, near(r - d)]);
  poly([[l + d, foot], [r - d, foot], [r - d, h], [l + d, h]], C.wall, [near(l + d) * 0.8, near(r - d) * 0.8, near(r - d), near(l + d)]);
}
const shine = ({ poly, w, h }, C) => { for (const [from, wide] of [[0.62, 0.035], [0.5, 0.07]]) poly([[-w / 2, h * from], [-w / 2, h * (from - wide)], [-w / 2 + h * (1 - from + wide), h], [-w / 2 + h * (1 - from), h]], C.shine, [0.5, 0.5, 1, 1]); };
const lampOn = ({ box, poly }, C, x, y, s) => { poly([[x - s, y], [x + s, y], [x + s * 0.5, y + s], [x - s * 0.5, y + s]], C.lamp); };
// `wide` is the window in the side of the house, `slim` the one beside the door.
const ROOMS = {
  // Where the informant sits when somebody comes: a desk with its lamp and an empty chair, papers on a board, files. The blind is half down.
  informant: {
    wide(p, C) {
      const { box, poly, w, h } = p; hollow(p, C, { lampX: 0.05 });
      box(-0.07, 0.11, 0.13, 0.075, C.board); for (const [x, y] of [[-0.11, 0.145], [-0.075, 0.125], [-0.035, 0.15]]) box(x, y, 0.024, 0.026, C.paper, 0.8);
      box(0.155, 0.045, 0.05, 0.14, C.cabinet); for (const y of [0.09, 0.135]) box(0.155, y, 0.034, 0.008, C.paper, 0.5);
      box(-0.02, 0.04, 0.05, 0.075, C.chair); poly([[-0.09, 0.052], [0.12, 0.052], [0.105, 0.074], [-0.075, 0.074]], C.desk, 1.5); box(0.015, 0.01, 0.21, 0.042, C.desk);
      box(0.055, 0.066, 0.006, 0.035, C.chair); lampOn(p, C, 0.055, 0.098, 0.024); box(-0.035, 0.062, 0.04, 0.007, C.paper);
      for (let i = 0; i < 4; i++) box(0, h - 0.018 - i * 0.019, w, 0.013, C.blind, 1 - i * 0.12); shine(p, C);
    },
    slim(p, C) { const { box, h, w } = p; hollow(p, C); box(0, 0.03, 0.08, 0.14, C.cabinet); for (const y of [0.06, 0.1, 0.14]) box(0, y, 0.05, 0.008, C.paper, 0.6); for (let i = 0; i < 5; i++) box(0, h - 0.018 - i * 0.019, w, 0.013, C.blind, 1 - i * 0.1); },
  },
  // The vendor's: tins and boxes to the ceiling, and on the counter the three things that are for sale (S09): soles, a harness, a jammer.
  market: {
    wide(p, C) {
      const { box, poly } = p; hollow(p, C, { deep: 0.1 });
      for (const [row, y] of [0.125, 0.185].entries()) { box(0, y - 0.008, 0.4, 0.008, C.shelf); for (let i = 0; i < 8; i++) if ((i * 5 + row * 3) % 7) box(-0.175 + i * 0.05, y, 0.036 - ((i + row) % 3) * 0.006, 0.026 + ((i * 3 + row) % 4) * 0.005, C.goods[(i + row * 2) % C.goods.length]); }
      box(0, 0.246, 0.16, 0.012, C.lamp, 0.9);
      poly([[-0.23, 0.062], [0.23, 0.062], [0.205, 0.088], [-0.205, 0.088]], C.top); box(0, 0, 0.46, 0.062, C.counter); for (const x of [-0.115, 0.115]) box(x, 0.008, 0.2, 0.046, C.counter, 0.7);
      for (const x of [-0.155, -0.115]) poly([[x - 0.015, 0.076], [x + 0.015, 0.076], [x + 0.015, 0.084], [x - 0.002, 0.088], [x - 0.006, 0.102], [x - 0.015, 0.102]], C.soles);
      box(0, 0.074, 0.056, 0.044, C.harness); for (const x of [-0.014, 0.014]) box(x, 0.074, 0.008, 0.044, C.counter, 0.6); box(0, 0.092, 0.056, 0.007, C.counter, 0.6);
      box(0.13, 0.076, 0.056, 0.03, C.jammer); for (const x of [0.112, 0.13, 0.148]) box(x, 0.106, 0.005, 0.03, C.jammer, 1.3); shine(p, C);
    },
    slim(p, C) { const { box } = p; hollow(p, C); for (const [row, y] of [0.03, 0.095, 0.16, 0.22].entries()) { box(0, y - 0.008, 0.12, 0.008, C.shelf); for (const i of [0, 1, 2]) box(-0.038 + i * 0.038, y, 0.03, 0.028 + ((i + row) % 3) * 0.007, C.goods[(i * 2 + row) % C.goods.length]); } },
  },
  // The wardrobe: coats close together on a rail, bad wigs and a hat on the shelf over it, a tall mirror and a stool.
  coverShop: {
    wide(p, C) {
      const { box, poly } = p; hollow(p, C, { deep: 0.12, lampX: 0.09 });
      box(-0.06, 0.202, 0.27, 0.008, C.shelf); for (const [i, x] of [-0.155, -0.105, -0.06].entries()) { const s = 0.017; poly([[x - s, 0.21], [x + s, 0.21], [x + s, 0.224], [x + s * 0.5, 0.236], [x - s * 0.5, 0.236], [x - s, 0.224]], C.wigs[i]); }
      box(0.01, 0.21, 0.062, 0.006, C.wigs[0]); box(0.01, 0.216, 0.034, 0.018, C.wigs[0]);
      box(-0.06, 0.186, 0.27, 0.005, C.rail);
      for (let i = 0; i < 9; i++) { const x = -0.18 + i * 0.03, low = 0.062 + ((i * 5) % 4) * 0.009; poly([[x - 0.015, low], [x + 0.013, low], [x + 0.01, 0.176], [x + 0.001, 0.186], [x - 0.011, 0.176]], C.coats[(i * 2) % C.coats.length], i % 2 ? 0.8 : 1.05); }
      box(0.15, 0.04, 0.078, 0.182, C.frame); poly([[0.12, 0.049], [0.18, 0.049], [0.18, 0.213], [0.12, 0.213]], C.mirror, [0.6, 0.8, 1.1, 0.8]);
      box(0.045, 0.054, 0.05, 0.012, C.frame, 1.3); for (const x of [0.026, 0.064]) box(x, 0.018, 0.005, 0.036, C.frame); lampOn(p, C, 0.075, 0.23, 0.018); shine(p, C);
    },
    slim(p, C) { const { box, poly } = p; hollow(p, C); box(0, 0.2, 0.12, 0.006, C.rail); for (let i = 0; i < 4; i++) { const x = -0.042 + i * 0.028; poly([[x - 0.014, 0.06 + (i % 2) * 0.015], [x + 0.013, 0.06 + (i % 2) * 0.015], [x + 0.01, 0.19], [x, 0.2], [x - 0.011, 0.19]], C.coats[(i * 2 + 1) % C.coats.length], i % 2 ? 0.8 : 1.05); } },
  },
  // Through the clear sheet in the canvas, from above: a table with a map and a lamp on it, and a stool. Not what the Firm keeps (nobody is told that).
  tent: { wide(p, C) { const { box, poly, w, h } = p; poly([[-w / 2, 0], [w / 2, 0], [w / 2 - 0.035, h], [-w / 2 + 0.035, h]], C.floor, [0.7, 0.7, 1, 1]); box(-0.02, 0.05, 0.2, 0.11, C.table); box(-0.045, 0.065, 0.11, 0.078, C.map); box(-0.045, 0.1, 0.11, 0.004, C.table, 0.8); box(-0.03, 0.065, 0.004, 0.078, C.table, 0.8); box(0.055, 0.09, 0.034, 0.034, C.lamp); box(0.12, 0.04, 0.045, 0.045, C.stool); } },
};
const roomOf = (role) => TOKENS?.panes?.rooms?.[role] ?? {};
const PANE = { wide: 0.46, high: 0.26, foot: 0.15, slim: 0.135, tall: 0.27, up: 0.1 };
const paneOf = (role, slim = false) => picture(slim ? PANE.slim : PANE.wide, slim ? PANE.tall : PANE.high, (p) => ROOMS[role][slim ? "slim" : "wide"](p, roomOf(role)));

// `roof(C)`: { parts, tint }: what stands on the walls, and what of it has the colour of its mark, which has to be seen from above and from all
// four sides. `room`: whose picture hangs behind its panes. Without one it is a recess and no shop: walls without joints.
function kiosk(roof, room = null) {
  const g = new THREE.Group(), C = body(), plain = !room, lit = [place(box(0.26, 0.34, 0.02, C.indoors), 0, 0.17, 0.362)], parts = [place(box(0.72, 0.52, 0.72, C.kiosk), 0, 0.26, 0)], sides = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  for (const [x, z] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) parts.push(place(box(0.07, 0.54, 0.07, C.post), x, 0.27, z));
  // The door side has no plinth before the door, and every wall a course over the windows.
  for (const [dx, dz] of sides) {
    const on = (along, up, out, w, h, d, hex, k = 1) => parts.push(shaded(place(box(dx ? d : w, h, dx ? w : d, hex), dx * (0.36 + out) + dz * along, up, dz * (0.36 + out) + dx * along), k));
    on(0, 0.47, 0.012, 0.72, 0.03, 0.024, C.post);
    if (plain) continue;
    if (dz !== 1) {
      on(0, 0.03, 0.01, 0.72, 0.06, 0.02, C.plinth);
      if (dz) for (const x of [-0.12, 0.12]) { on(x, 0.25, 0.008, 0.035, 0.42, 0.016, C.kioskRoof, 1.15); on(2 * x, 0.25, 0.002, 0.012, 0.42, 0.004, C.visor); }
      else {
        const { wide, high, foot } = PANE;
        lit.push(tilt(place(paneOf(room), dx * 0.362, foot, 0), 0, (dx * Math.PI) / 2));
        on(0, foot - 0.01, 0.022, wide + 0.05, 0.02, 0.044, C.post); on(0, foot + high + 0.006, 0.014, wide + 0.04, 0.014, 0.028, C.post); for (const way of [-1, 1]) on(way * (wide / 2 + 0.008), foot + high / 2, 0.012, 0.018, high, 0.024, C.post);
      }
      continue;
    }
    // Two bays beside the door; the leaves slide in behind them.
    const { slim, tall, up } = PANE;
    for (const way of [-1, 1]) { const x = way * 0.2475; on(x, up + tall / 2 - 0.005, 0.0325, slim + 0.022, tall + 0.03, 0.065, C.post); lit.push(place(paneOf(room, true), x, up, 0.4255)); on(x, up - 0.02, 0.037, slim + 0.03, 0.016, 0.074, C.kioskRoof); }
  }
  // A doorway with somebody at home: light behind two leaves that slide apart when
  // the operative comes (scene.js moves them).
  for (const side of [-1, 1]) {
    const leaf = place(poured([box(0.13, 0.34, 0.03, C.visor), place(box(0.012, 0.09, 0.012, C.bars), -side * 0.045, 0, 0.02)]), side * 0.065, 0.17, 0.385);
    leaf.name = side < 0 ? "leafL" : "leafR";
    g.add(leaf);
  }
  parts.push(place(box(0.32, 0.04, 0.05, C.post), 0, 0.36, 0.37), place(box(0.04, 0.34, 0.05, C.post), -0.15, 0.17, 0.37), place(box(0.04, 0.34, 0.05, C.post), 0.15, 0.17, 0.37),   // lintel, jambs
    place(tilt(box(0.40, 0.03, 0.22, C.canvas), 0.5), 0, 0.44, 0.44),                                                      // awning
    place(box(0.24, 0.16, 0.03, C.visor), 0, 0.30, -0.365), place(box(0.28, 0.03, 0.04, C.kioskRoof), 0, 0.40, -0.365),      // rear window, shutter
    ...(plain ? [place(box(0.10, 0.10, 0.03, C.bars), 0.26, 0.40, 0.365)] : []));                                            // wall vent
  const top = roof(C);
  g.add(poured([...parts, ...top.parts]), poured([place(box(0.76, 0.08, 0.10, "#ffffff"), 0, 0.56, 0.34), ...top.tint], "tint"), poured(lit, "light"));
  return g;
}
const ringOf = (n, make) => Array.from({ length: n }, (_, i) => make((i / n) * Math.PI * 2, i));
// The informant: a turret in the middle of a roof of plates, with a parapet and ears.
function buildKioskTall() {
  return kiosk((C) => ({
    parts: [place(box(0.8, 0.03, 0.8, C.kioskRoof), 0, 0.535, 0), ...[-0.27, 0.27].flatMap((v) => [place(box(0.72, 0.008, 0.014, C.visor), 0, 0.553, v), place(box(0.014, 0.008, 0.72, C.visor), v, 0.553, 0)]),
      ...[-1, 1].flatMap((s) => [shaded(place(box(0.8, 0.05, 0.04, C.post), 0, 0.56, s * 0.38), 1.1), shaded(place(box(0.04, 0.05, 0.72, C.post), s * 0.38, 0.56, 0), 1.1)]),
      place(cyl(0.2, 0.22, 0.06, 10, C.post), 0, 0.58, 0), place(cyl(0.14, 0.16, 0.44, 10, C.post), 0, 0.76, 0), place(cyl(0.17, 0.155, 0.04, 10, C.kioskRoof), 0, 0.97, 0),
      place(sphere(0.07, 6, 4, C.bars), 0, 1.02, 0),
      place(box(0.012, 0.3, 0.012, C.bars), -0.27, 0.7, -0.27), place(box(0.1, 0.01, 0.01, C.bars), -0.27, 0.8, -0.27), place(box(0.07, 0.01, 0.01, C.bars), -0.27, 0.75, -0.27), place(box(0.14, 0.08, 0.1, C.bars), 0.26, 0.59, -0.26)],
    tint: [place(cyl(0.16, 0.162, 0.07, 10, "#ffffff"), 0, 0.86, 0)],
  }), "informant");
}
// The market: a striped canopy over the whole house, and goods on it.
function buildKioskWide() {
  return kiosk((C) => ({
    parts: [place(box(0.92, 0.04, 0.92, C.post), 0, 0.55, 0), ...ringOf(4, (a, i) => shaded(place(box(i % 2 ? 0.03 : 0.95, 0.055, i % 2 ? 0.95 : 0.03, C.post), i % 2 ? (i - 2) * 0.46 : 0, 0.565, i % 2 ? 0 : (i - 1) * 0.46), 1.25)),
      ...[-3, -1, 1, 3].map((k) => shaded(tilt(place(box(0.124, 0.014, 0.88, C.canvas), k * 0.124, 0.588, 0), 0, 0, 0), 0.8)),
      place(box(0.16, 0.10, 0.16, C.bars), 0.24, 0.645, -0.2), place(cyl(0.05, 0.05, 0.03, 8, C.visor), 0.24, 0.71, -0.2),
      place(box(0.16, 0.09, 0.13, C.kioskRoof), -0.24, 0.64, -0.24), place(box(0.17, 0.02, 0.03, C.post), -0.24, 0.65, -0.24), place(box(0.1, 0.07, 0.1, C.post), -0.24, 0.72, -0.24), place(box(0.12, 0.07, 0.12, C.canvas), -0.05, 0.63, -0.28)],
    tint: [-2, 0, 2].map((k) => place(box(0.124, 0.022, 0.88, "#ffffff"), k * 0.124, 0.592, 0)),
  }), "market");
}
// The cover shop: a round roof in three courses with ribs, every other panel of the lowest in the colour of its mark. The recess to hide in: the same outline, bare.
// Panels and no ring: rings are marks (S15).
const everyOther = (geometry) => { geometry.setIndex(Array.from(geometry.index.array).filter((_, i) => Math.floor(i / 6) % 2)); return new THREE.Mesh(geometry, mat("#ffffff")); };
const peak = (rich) => (C) => {
  const course = (r0, r1, y0, y1, k) => shaded(place(new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, y1 - y0, 8), mat(C.kioskRoof)), 0, (y0 + y1) / 2, 0), k), slope = Math.atan2(0.56, 0.4);
  if (!rich) return { parts: [place(cone(0.56, 0.40, 8, C.kioskRoof), 0, 0.72, 0), place(sphere(0.05, 6, 4, C.bars), 0, 0.94, 0)], tint: [] };
  return {
    parts: [course(0.5, 0.36, 0.56, 0.68, 0.95), course(0.4, 0.2, 0.67, 0.81, 1.1), course(0.24, 0.03, 0.8, 0.93, 1.25), place(cyl(0.05, 0.06, 0.05, 8, C.post), 0, 0.92, 0), place(sphere(0.05, 8, 6, C.bars), 0, 0.97, 0),
      ...ringOf(8, (a) => { const rib = box(0.022, 0.63, 0.022, C.post); rib.rotation.set(-slope, a, 0, "YXZ"); return shaded(place(rib, Math.sin(a) * 0.27, 0.745, Math.cos(a) * 0.27), 1.2); }),
      place(box(0.1, 0.14, 0.1, C.post), 0.22, 0.79, -0.2), place(box(0.12, 0.02, 0.12, C.bars), 0.22, 0.865, -0.2)],
    tint: [place(everyOther(new THREE.CylinderGeometry(0.367, 0.507, 0.12, 8, 1, true)), 0, 0.622, 0)],
  };
};
function buildKioskPeak() { return kiosk(peak(true), "coverShop"); }
function buildKioskNook() { return kiosk(peak(false)); }

// Where your people are held: a PRISON BLOCK (playtest 5 — the anchors get
// architecture). Perimeter walls, corner watchtowers, a barred gate, and the
// tint band running over the gate so state still reads at a glance.
function buildHoldingPen() {
  const g = new THREE.Group();
  const C = body();
  g.add(place(box(1.04, 0.06, 1.04, C.plinth), 0, 0.03, 0));
  // Perimeter walls with a gate gap on the south face.
  g.add(place(box(1.0, 0.34, 0.07, C.kiosk), 0, 0.20, -0.485));
  g.add(place(box(0.07, 0.34, 1.0, C.kiosk), -0.485, 0.20, 0));
  g.add(place(box(0.07, 0.34, 1.0, C.kiosk), 0.485, 0.20, 0));
  g.add(place(box(0.34, 0.34, 0.07, C.kiosk), -0.33, 0.20, 0.485));
  g.add(place(box(0.34, 0.34, 0.07, C.kiosk), 0.33, 0.20, 0.485));
  // Wire coils along the wall tops: one lying along x, two along z.
  g.add(place(tilt(cyl(0.03, 0.03, 0.96, 5, C.bars), 0, 0, Math.PI / 2), 0, 0.40, -0.485));
  g.add(place(tilt(cyl(0.03, 0.03, 0.96, 5, C.bars), Math.PI / 2, 0, 0), -0.485, 0.40, 0));
  g.add(place(tilt(cyl(0.03, 0.03, 0.96, 5, C.bars), Math.PI / 2, 0, 0), 0.485, 0.40, 0));
  // The gate: bars in the south gap.
  for (const x of [-0.10, 0, 0.10]) {
    g.add(place(cyl(0.018, 0.018, 0.32, 5, C.bars), x, 0.19, 0.485));
  }
  // The cell block inside, with a dark slit-window band.
  g.add(place(box(0.56, 0.40, 0.44, C.plinth), -0.08, 0.23, -0.10));
  g.add(place(box(0.58, 0.08, 0.46, C.visor), -0.08, 0.30, -0.10));
  // Corner watchtowers: leg, cabin, cap.
  for (const [x, z] of [[-0.47, -0.47], [0.47, -0.47], [-0.47, 0.47], [0.47, 0.47]]) {
    g.add(place(cyl(0.035, 0.045, 0.52, 5, C.post), x, 0.26, z));
    g.add(place(box(0.16, 0.12, 0.16, C.kiosk), x, 0.58, z));
    g.add(place(cone(0.12, 0.09, 4, C.kioskRoof), x, 0.685, z));
  }
  // The state band, arched over the gate.
  g.add(place(tintable(box(0.34, 0.08, 0.10, "#ffffff", "signal")), 0, 0.42, 0.485));
  return g;
}

// The Field HQ: a canvas shelter with a working camp around it — mast, crates,
// a sandbag arc — and a flag. The flag is the tint slot, which is how you find
// your own base at a glance, and how a rival base reads as someone else's from
// the same distance.
function buildFieldHq() {
  const g = new THREE.Group();
  const C = body();
  g.add(place(box(1.10, 0.10, 1.10, C.plinth), 0, 0.05, 0));
  g.add(place(cone(0.72, 0.52, 8, C.canvas), 0, 0.36, 0));
  g.add(place(tilt(box(0.26, 0.30, 0.03, C.visor), -0.62), 0, 0.22, 0.52));  // entrance flap
  // A clear sheet in the canvas on two sides. Painted and not lit, so that it goes into the one mesh of the tent.
  for (const way of [0, 1]) { const a = Math.PI * (0.375 + way), pane = picture(PANE.wide * 0.6, 0.2, (p) => ROOMS.tent.wide(p, roomOf("tent"))); pane.rotation.set(-Math.atan2(0.72 * Math.cos(Math.PI / 8), 0.52), a, 0, "YXZ"); g.add(place(pane, Math.sin(a) * 0.525, 0.225, Math.cos(a) * 0.525)); }
  g.add(place(cyl(0.035, 0.035, 0.90, 6, C.post), 0.42, 0.55, 0.42));
  g.add(place(tintable(box(0.34, 0.20, 0.03, "#ffffff", "firmPanel")), 0.60, 0.88, 0.42));
  // Comms mast: an HQ is a place that TALKS to somewhere.
  g.add(place(cyl(0.018, 0.022, 1.05, 6, C.bars), -0.42, 0.62, -0.38));
  g.add(place(box(0.20, 0.02, 0.02, C.bars), -0.42, 1.00, -0.38));
  g.add(place(box(0.13, 0.02, 0.02, C.bars), -0.42, 1.10, -0.38));
  g.add(place(sphere(0.035, 6, 5, C.visor), -0.42, 1.17, -0.38));
  // Supplies.
  g.add(place(box(0.20, 0.16, 0.20, C.kiosk), 0.40, 0.18, -0.36));
  g.add(place(tilt(box(0.16, 0.13, 0.16, C.kioskRoof), 0, 0.5, 0), 0.42, 0.325, -0.33));
  // A sandbag arc guarding the entrance side.
  for (let i = 0; i < 5; i++) {
    const a = -0.55 + i * 0.275;
    const s = place(sphere(0.085, 8, 5, C.kioskRoof), Math.sin(a) * 0.62 - 0.05, 0.115, Math.cos(a) * 0.62);
    s.scale.set(1.25, 0.62, 1);
    g.add(s);
  }
  return g;
}

// A camera on a post (S16 8b). It must be findable at a glance and readable at
// a glance in TWO ways: where it is, and which way it is pointing — a stealth
// obstacle the player cannot see is not a puzzle, it is an ambush. The barrel
// is the direction cue; scene.js rotates the whole group to the facing the
// server reports. The lens is the tint slot, so a disabled camera (8d) can go
// dark without rebuilding the model.
function buildCamera() {
  const g = new THREE.Group();
  const C = body();
  g.add(place(cyl(0.06, 0.08, 0.80, 8, C.post), 0, 0.40, 0));
  g.add(place(cyl(0.015, 0.015, 0.74, 5, C.visor), 0.055, 0.37, 0));   // cable conduit
  g.add(place(box(0.10, 0.06, 0.12, C.bars), 0, 0.79, 0));             // bracket
  // A wide housing and a LONG barrel. The first version was a thin post with a
  // 0.055 lens: legible in a gallery at 1200px, unreadable in the diorama,
  // where the one thing a player must read is which way it is looking. A camera
  // whose direction cannot be seen is an ambush, not a puzzle (D45).
  g.add(place(box(0.30, 0.24, 0.34, C.bars), 0, 0.92, 0));
  // The barrel points along +Z; scene.js turns the group so +Z is the facing.
  g.add(place(cyl(0.09, 0.11, 0.34, 10, C.kioskRoof), 0, 0.92, 0.30));
  // A brow over the lens, so the "front" is obvious even from behind.
  g.add(place(box(0.30, 0.05, 0.16, C.visor), 0, 1.06, 0.20));
  g.add(place(tintable(sphere(0.10, 10, 8, "#ffffff", "glass")), 0, 0.92, 0.46));
  return g;
}

// A junction box (S16 8d): a wall cabinet on a short plinth with a handle and
// its conduits. It has to read as INTERACTIVE at a glance — it is the one
// fixture the player walks up to and uses, rather than avoids.
function buildJunction() {
  const g = new THREE.Group();
  const C = body();
  g.add(place(box(0.44, 0.10, 0.34, C.plinth), 0, 0.05, 0));
  g.add(place(box(0.38, 0.46, 0.26, C.kiosk), 0, 0.33, 0));
  g.add(place(cyl(0.025, 0.025, 0.30, 6, C.bars), -0.12, 0.68, -0.06)); // conduits up
  g.add(place(cyl(0.025, 0.025, 0.24, 6, C.bars), 0.10, 0.65, -0.06));
  g.add(place(box(0.30, 0.06, 0.04, C.bars), 0, 0.45, 0.15));           // handle
  g.add(place(box(0.10, 0.08, 0.02, C.kioskRoof), -0.11, 0.36, 0.14));  // hazard plate
  g.add(place(tintable(box(0.30, 0.12, 0.04, "#ffffff", "signal")), 0, 0.24, 0.15));
  return g;
}

// The dropship (S05). Presentation only — it never exists in engine state — but
// it is the first thing a player sees every session, so it gets a silhouette
// rather than a box: a swept wing, a nose, and a lit spine so it reads
// against the night ground while it is still high up.
function buildDropship() {
  const g = new THREE.Group();
  const C = body();
  // SIZED AND LIT TO READ FROM ABOVE. The first version was a 1.7-cell dark
  // grey wing with its identity strip on the UNDERSIDE — which the diorama's
  // top-down camera never sees — and against the night ground it was a smudge
  // the size of a marker. This is the first thing a player sees each session;
  // if it does not read, the whole five seconds are wasted.
  g.add(place(box(0.80, 0.38, 2.10, C.kioskRoof), 0, 0, 0));            // fuselage
  g.add(place(tilt(cone(0.38, 0.55, 8, C.kioskRoof), Math.PI / 2), 0, 0, 1.30)); // nose
  g.add(place(box(2.80, 0.12, 0.70, C.post), 0, 0.10, -0.15));          // wing
  g.add(place(tilt(box(0.34, 0.10, 0.60, C.post), 0, 0, 0.35), -1.48, 0.18, -0.15)); // winglets
  g.add(place(tilt(box(0.34, 0.10, 0.60, C.post), 0, 0, -0.35), 1.48, 0.18, -0.15));
  g.add(place(box(0.90, 0.10, 0.50, C.post), 0, 0.10, -1.05));          // tailplane
  g.add(place(tilt(box(0.06, 0.34, 0.40, C.post), 0, 0, 0.18), -0.40, 0.28, -1.02)); // twin fins
  g.add(place(tilt(box(0.06, 0.34, 0.40, C.post), 0, 0, -0.18), 0.40, 0.28, -1.02));
  g.add(place(box(0.50, 0.26, 0.55, C.visor), 0, 0.22, 0.85));          // canopy
  for (const x of [-1.15, 1.15]) {
    const pod = place(cyl(0.14, 0.17, 0.52, 8, C.bars), x, 0.14, -0.15);
    pod.rotation.x = Math.PI / 2;
    g.add(pod);
    g.add(place(torus(0.16, 0.03, 6, 10, C.visor), x, 0.14, 0.13));     // intake ring
  }
  g.add(place(box(0.05, 0.16, 0.70, C.bars), -0.30, -0.26, 0.20));      // skids
  g.add(place(box(0.05, 0.16, 0.70, C.bars), 0.30, -0.26, 0.20));
  // Identity on the SPINE, where the camera actually looks, and bright enough
  // to separate the silhouette from the ground it flies over.
  g.add(place(tintable(box(0.42, 0.10, 1.80, "#ffffff", "signal")), 0, 0.26, -0.10));
  return g;
}


// Traffic (CF-4): three bodies on a cushion of air. The coachwork is the tint slot;
// traffic takes its colour from tokens.traffic.paints. The model's nose is +Z.
// A body is a box whose top is smaller than its floor: `front` and `back` say by how much.
function wedge(w, h, l, front, back, side, hex, token) {
  const g = new THREE.BoxGeometry(w, h, l), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < 0) continue;
    p.setX(i, p.getX(i) * (1 - side));
    p.setZ(i, p.getZ(i) > 0 ? p.getZ(i) - front : p.getZ(i) + back);
  }
  g.computeVertexNormals();
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return new THREE.Mesh(flat, mat(hex, token));
}
function chassis(C, length) {
  return [
    place(box(0.38, 0.05, length - 0.08, C.visor), 0, 0.075, 0),
    place(box(0.07, 0.07, 0.3, C.bars), -0.17, 0.07, length * 0.27), place(box(0.07, 0.07, 0.3, C.bars), 0.17, 0.07, length * 0.27),
    place(box(0.07, 0.07, 0.3, C.bars), -0.17, 0.07, -length * 0.27), place(box(0.07, 0.07, 0.3, C.bars), 0.17, 0.07, -length * 0.27),
  ];
}
function lampsOf(C, length, y) {
  return [-0.13, 0.13].flatMap((x) => [
    place(box(0.08, 0.035, 0.02, C.headlight), x, y, length / 2 - 0.005),
    place(box(0.09, 0.03, 0.02, C.taillight), x, y + 0.02, -length / 2 + 0.005)]);
}
function buildHoverCar() {
  const g = new THREE.Group(), C = body();
  g.add(...chassis(C, 1.38));
  g.add(place(tintable(wedge(0.42, 0.13, 1.38, 0.10, 0.03, 0.06, "#ffffff", "firmPanel")), 0, 0.165, 0));
  g.add(place(wedge(0.37, 0.14, 0.72, 0.20, 0.13, 0.16, C.carGlass, "glass"), 0, 0.30, -0.08));
  g.add(place(tintable(box(0.29, 0.02, 0.36, "#ffffff", "firmPanel")), 0, 0.376, -0.11));
  g.add(place(box(0.36, 0.02, 0.07, C.visor), 0, 0.235, -0.62));
  g.add(...lampsOf(C, 1.38, 0.16));
  return g;
}
function buildHoverVan() {
  const g = new THREE.Group(), C = body();
  g.add(...chassis(C, 1.44));
  g.add(place(tintable(wedge(0.43, 0.33, 1.02, 0.0, 0.0, 0.03, "#ffffff", "firmPanel")), 0, 0.265, -0.2));
  g.add(place(tintable(wedge(0.42, 0.16, 0.42, 0.05, 0.0, 0.03, "#ffffff", "firmPanel")), 0, 0.18, 0.5));
  g.add(place(wedge(0.4, 0.15, 0.34, 0.17, 0.0, 0.08, C.carGlass, "glass"), 0, 0.33, 0.46));
  for (const z of [-0.5, -0.2, 0.1]) g.add(place(box(0.445, 0.02, 0.03, C.visor), 0, 0.3, z));
  g.add(place(box(0.2, 0.05, 0.16, C.bars), 0.05, 0.45, -0.35));
  g.add(...lampsOf(C, 1.44, 0.16));
  return g;
}
function buildHoverPod() {
  const g = new THREE.Group(), C = body();
  g.add(...chassis(C, 1.02));
  g.add(place(tintable(wedge(0.40, 0.14, 1.02, 0.06, 0.06, 0.05, "#ffffff", "firmPanel")), 0, 0.17, 0));
  g.add(place(wedge(0.37, 0.19, 0.74, 0.16, 0.12, 0.14, C.carGlass, "glass"), 0, 0.33, -0.02));
  g.add(place(tintable(box(0.3, 0.025, 0.42, "#ffffff", "firmPanel")), 0, 0.43, -0.04));
  g.add(place(box(0.14, 0.05, 0.07, C.headlight), 0, 0.465, 0.0));                 // a sign on the roof: for hire
  g.add(...lampsOf(C, 1.02, 0.17));
  return g;
}

const BUILDERS = {
  hoverCar: buildHoverCar,
  hoverVan: buildHoverVan,
  hoverPod: buildHoverPod,
  civilian: buildCivilian,
  civilianHood: buildCivilianHood,
  civilianHat: buildCivilianHat,
  civilianSkirt: buildCivilianSkirt,
  civilianCoat: buildCivilianCoat,
  umbrella: buildUmbrella,
  camera: buildCamera,
  dropship: buildDropship,
  junction: buildJunction,
  agent: buildAgent,
  rival: buildRival,
  patrol: buildPatrol,
  siteCache: buildSiteCache,
  siteVault: buildSiteVault,
  siteLab: buildSiteLab,
  siteRelay: buildSiteRelay,
  siteTransit: buildSiteTransit,
  siteWarehouse: buildSiteWarehouse,
  kioskTall: buildKioskTall,
  kioskWide: buildKioskWide,
  kioskNook: buildKioskNook, kioskPeak: buildKioskPeak,
  holdingPen: buildHoldingPen,
  fieldHq: buildFieldHq,
  ...Object.fromEntries(ROOM_KINDS.map((kind) => [`room${kind[0].toUpperCase()}${kind.slice(1)}`, () => buildRoom(kind, TOKENS)])),
};

export function proceduralKeys() {
  return Object.keys(BUILDERS);
}

export function buildProcedural(key) {
  const builder = BUILDERS[key];
  if (!builder) return null;
  const g = compact(builder());
  g.userData.proceduralKey = key;
  return g;
}

// A model is written as many small parts and drawn as few: within each joint, every
// part without a name becomes one mesh that carries the colours of its corners. A
// figure was sixteen draw calls and is eight. Leaves of doors and joints stay; the tints
// of one joint become one tint, since they are only ever recoloured together.
const shared = new Map();
function paintFor(material) {
  const key = `${material.roughness.toFixed(2)}`;
  if (!shared.has(key)) shared.set(key, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: material.roughness, metalness: 0 }));
  return shared.get(key);
}
function compact(group) {
  for (const o of [...group.children]) if (o.isGroup) compact(o);
  const plain = group.children.filter((o) => o.isMesh && !o.children.length && o.material.isMeshStandardMaterial && !o.material.transparent);
  const parts = plain.filter((o) => !o.name), tints = plain.filter((o) => o.name === "tint");
  if (parts.some((o) => o.userData.rim)) group.userData.outline = outlineOf(plain);
  for (const o of tints) o.material.vertexColors = !!o.geometry.attributes.color;
  if (parts.length > 1) group.add(new THREE.Mesh(pourTogether(group, parts), paintFor(parts[0].material)));
  if (tints.length > 1 && tints.every((o) => sameMaterial(o.material, tints[0].material))) {
    const shaded = tints.some((o) => o.geometry.attributes.color), mesh = new THREE.Mesh(pourTogether(group, tints, shaded ? "shade" : false), tints[0].material);
    mesh.material.vertexColors = shaded;
    mesh.name = "tint";
    group.add(mesh);
  }
  return group;
}
const sameMaterial = (a, b) => a.color.equals(b.color) && a.emissive.equals(b.emissive) && a.emissiveIntensity === b.emissiveIntensity && a.roughness === b.roughness && a.metalness === b.metalness;
const WHITE = new THREE.Color(1, 1, 1);
// A joint as its outline needs it: rims the right way out, and what has none and lies on nothing.
function outlineOf(meshes) {
  const out = [], v = new THREE.Vector3();
  for (const o of meshes) {
    if (o.userData.rimmed) continue;
    o.updateMatrix();
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = geo.attributes.position;
    for (let i = 0; i < p.count; i += 3) for (const k of o.userData.rim ? [0, 2, 1] : [0, 1, 2]) out.push(...v.fromBufferAttribute(p, i + k).applyMatrix4(o.matrix));
  }
  return out;
}
function pourTogether(group, parts, colours = true) {
  const position = [], normal = [], color = [], v = new THREE.Vector3(), turn = new THREE.Matrix3();
  for (const o of parts) {
    o.updateMatrix();
    turn.getNormalMatrix(o.matrix);
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, own = geo.attributes.color, { r, g, b } = colours === "shade" ? WHITE : o.material.color;
    for (let i = 0; i < geo.attributes.position.count; i++) {
      v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(o.matrix); position.push(v.x, v.y, v.z);
      v.fromBufferAttribute(geo.attributes.normal, i).applyMatrix3(turn).normalize(); normal.push(v.x, v.y, v.z);
      if (own) color.push(r * own.getX(i), g * own.getY(i), b * own.getZ(i)); else color.push(r, g, b);
    }
    group.remove(o);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  if (colours) geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  return geo;
}

// Recolour only the meshes the tint rule allows. Returns how many it touched,
// so a caller (or a test) can tell "tinted nothing" from "tinted something" —
// a visual that silently accepts a tint and shows none is the failure mode.
export function applyTint(group, colorHex) {
  let touched = 0;
  group.traverse((o) => {
    if (o.isMesh && o.name === "tint") {
      o.material.color.set(colorHex);
      touched++;
    }
  });
  return touched;
}

// A flat silhouette of a figure, visible only where something stands in front
// of it (specs/10, 3.1). It is drawn before the body and after the world, so
// the body never counts as "something". Returns the material: its colour is the
// caller's business. One mesh for the body and one per leg, so a silhouette
// costs three draw calls.
const OUTLINE_BIAS = "0.04";     // cells toward the camera
export function buildOutline(figure) {
  const material = new THREE.MeshBasicMaterial({ depthFunc: THREE.GreaterDepth, depthWrite: false });
  // Only what stands well in front counts. A foot passing over raised road paint
  // or a kerb edge is a few hundredths of a cell "behind" it and would flash.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>",
      `#include <project_vertex>
      gl_Position = projectionMatrix * (mvPosition + vec4(0.0, 0.0, ${OUTLINE_BIAS}, 0.0));`);
  };
  figure.updateMatrixWorld(true);
  // One for each leg, one for a raised arm, and one for all the rest at rest.
  const own = (o) => /^leg[LR]$|^armRaised$/.test(o.name), upper = figure.getObjectByName("upper") ?? figure;
  const parts = [upper];
  figure.traverse((o) => { if (own(o)) parts.push(o); });
  // Whatever is his is drawn after his outline, or the outline shows on it. What he carries has none.
  figure.traverse((o) => { if (o.isMesh) o.renderOrder = 4; });
  for (const part of parts) {
    const inverse = part.matrixWorld.clone().invert(), positions = [];
    const collect = (o) => {
      if (o !== part && own(o) || o.name === "case") return;
      const drawn = o.userData.outline;
      if (drawn) { const v = new THREE.Vector3(); for (let i = 0; i < drawn.length; i += 3) positions.push(...v.fromArray(drawn, i).applyMatrix4(o.matrixWorld).applyMatrix4(inverse)); }
      if (o.isMesh && !o.parent.userData.outline) {
        const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone())
          .applyMatrix4(o.matrixWorld).applyMatrix4(inverse);
        for (const v of geo.attributes.position.array) positions.push(v);
      }
      o.children.forEach(collect);
    };
    collect(part);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const silhouette = new THREE.Mesh(geometry, material);
    silhouette.userData.role = "outline";
    silhouette.renderOrder = 3;
    part.add(silhouette);
  }
  return material;
}

export function countTriangles(object3d) {
  let tris = 0;
  object3d.traverse((o) => {
    const g = o.geometry;
    if (!g) return;
    tris += g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
  });
  return Math.round(tris);
}
