// client/js/figure.js — how a figure stands, breathes, sneaks, runs and falls (S15).
// Pure arithmetic from a gait and the clock to the angles of asset_factory's joints.
//
// The legs are motion.js's, because steps follow distance. Everything here is what the
// rest of the body does about it. A figure whose FACING is information (a guard in a
// compound, whoever has drawn) keeps his head where the engine points him.

import { hash2 } from "./terrain3d.js";

const JOINTS = ["legL", "legR", "upper", "skirt", "armL", "armDown", "armRaised", "head"];
export function jointsOf(figure) {
  if (!figure.userData.joints) figure.userData.joints = Object.fromEntries(JOINTS.map((n) => [n, figure.getObjectByName(n) ?? null]));
  return figure.userData.joints;
}

const smooth = (t) => t * t * (3 - 2 * t);
// Somebody standing about looks here, then there: a new direction every few seconds,
// taken in a third of a second. -1..1.
export function glance(time, seed, every = 3.4) {
  const t = time / every + (seed % 97) * 0.37, i = Math.floor(t), share = Math.min(1, (t - i) * every / 0.35);
  const at = (k) => { const h = hash2(0x91a, seed, k); return h < 0.4 ? 0 : (h - 0.7) / 0.3; };
  return at(i - 1) + (at(i) - at(i - 1)) * smooth(share);
}

const POSE = { lean: 0, leg: 0, sway: 0, breathe: 0, arm: 0, armOut: 0, elbow: 0, skirt: 0, skirtSide: 0, look: 0, nod: 0, throwArms: 0, kneel: 0, legL: 0, legR: 0, legOut: 0, legOutR: 0, armL: 0, armR: 0, armOutR: 0 };
const THROWN = { lean: 0.45, arms: 2.8, head: 0.35 };     // radians at the height of it
// `going` 0..1 walking, `crouch` 0..1 sneaking, `swing` the legs' angle now,
// `hurry` 0..1, `fall` 0..1 lying; `thrown` 0..1 by a hit, `push` the way it goes, in his
// own terms; `kneel` 0..1 at work on his knee; `laden` something in his left hand; `way`, `prone` how he
// lies (below). Angles in radians, into `out`.
export function bodyPose({ going, crouch, hurry, swing, phase, fall, time, seed, cfg, still, looks = true, armed = false, thrown = 0, push = null, kneel = 0, laden = 0, way = 0, prone = 0 }, out = { ...POSE }) {
  const rest = still ? 0 : 1 - going, DEG = Math.PI / 180, own = (seed % 13) * 0.7;
  out.lean = (cfg.leanSneak * crouch * (0.35 + 0.65 * going) + cfg.leanHurry * hurry * going) * DEG;
  // Weight from one leg to the other, and the chest.
  out.sway = rest * cfg.sway * Math.sin(time * 0.8 + own) + (still ? 0 : going * 0.035 * Math.sin(Math.PI * phase));
  out.breathe = rest * cfg.breathe * Math.sin(time * 1.9 + own);
  const reach = 0.75 + 0.55 * hurry - 0.55 * crouch;
  out.arm = -swing * reach;
  out.armOut = 0.03 + 0.05 * hurry * going + rest * 0.012 * Math.sin(time * 1.1 + own);
  out.elbow = -(0.30 * crouch + 0.35 * hurry * going);
  // The coat trails behind him and swings with the step.
  out.skirt = going * (0.10 + 0.16 * hurry) + (still ? 0 : 0.07 * going * Math.sin(2 * Math.PI * phase));
  out.skirtSide = (still ? 0 : 1) * (going * 0.05 * Math.sin(Math.PI * phase) + rest * 0.018 * Math.sin(time * 1.3 + own));
  out.look = still || !looks || armed ? 0 : (0.25 + 0.75 * rest) * cfg.glance * glance(time, seed);
  out.nod = -out.lean * 0.8;             // he looks where he goes, not at his feet
  out.throwArms = THROWN.arms * thrown;
  if (thrown > 0) {
    out.lean += THROWN.lean * thrown * push.ahead;
    out.sway -= THROWN.lean * thrown * push.side;
    out.armOut += 0.45 * thrown;
    out.nod -= THROWN.head * thrown;
  }
  out.kneel = kneel;
  if (kneel > 0) {                        // on one knee, bent over what he does with both hands
    out.lean += 0.5 * kneel; out.nod = -0.1 * kneel + out.nod * (1 - kneel); out.arm *= 1 - kneel; out.elbow -= 1.25 * kneel; out.skirt *= 1 - kneel;
    out.look *= 1 - kneel;
  }
  out.legL = swing - (swing + 0.2) * kneel; out.legR = -swing + (swing + 1.15) * kneel; out.legOut = 0; out.legOutR = 0;
  out.armL = out.arm * (1 - 0.65 * laden) + out.elbow - out.throwArms; out.armR = -out.arm + out.elbow - out.throwArms;
  out.armOutR = -out.armOut;
  if (fall > 0) {
    const pose = LIE[WAYS[way]], alternate = still ? 0 : going * Math.sin(Math.PI * phase);
    const at = (n) => { const lies = pose[n], crawls = CRAWL[n] + (CRAWL_SWING[n] ?? 0) * alternate; return lies + (crawls - lies) * prone; };
    for (const n of ["sway", "breathe", "skirtSide"]) out[n] *= 1 - fall;
    out.sway += fall * prone * 0.09 * alternate;
    for (const n of Object.keys(CRAWL)) out[n] += (at(n) - out[n]) * fall;
  }
  return out;
}

// ── On the ground ──────────────────────────────────────────────────────────
// Three ways to lie, by his number, so that two who lie there are two men; and one way to crawl: on his
// front, head first, arms and legs by turns with the way he makes. `roll` is about his own length:
// 0 on his back, half a turn on his front. `lift`: how thick he is there, in units of the model.
export const WAYS = ["back", "side", "front"];
const LIE = {
  back: { lean: 0, nod: 0, look: 0.7, skirt: 0, armL: 0.1, armOut: 0.85, armR: -0.3, armOutR: -0.5, legL: 0.05, legOut: 0.1, legR: -0.35, legOutR: -0.42 },
  side: { lean: 0.42, nod: 0.35, look: 0, skirt: -0.75, armL: -1.35, armOut: 0.05, armR: -0.8, armOutR: 0, legL: -1.0, legOut: 0, legR: -0.6, legOutR: 0 },
  front: { lean: -0.04, nod: -0.1, look: 1.1, skirt: 0, armL: -2.7, armOut: 0.3, armR: -0.35, armOutR: -0.6, legL: 0, legOut: 0.2, legR: 0, legOutR: -0.32 },
};
const CRAWL = { lean: -0.12, nod: -0.55, look: 0, skirt: 0, armL: -2.6, armOut: 0.55, armR: -2.6, armOutR: -0.55, legL: 0, legOut: 0.24, legR: 0, legOutR: -0.24 };
const CRAWL_SWING = { armL: 0.5, armOut: 0.45, armR: -0.5, armOutR: 0.45,          // one reaches ahead, the other is drawn in at his side
   legOut: 0.2, legOutR: 0.2 };
const ROLL = { back: 0, side: Math.PI / 2, front: Math.PI }, LIFT = { back: 0.15, side: 0.2, front: 0.15 };
export const CURLED = 0.11;                 // how far before his feet the middle of one on his side is, as a share of his height
export const wayToLie = (seed) => seed % WAYS.length;
// How the whole of him is turned, into a quaternion of three.js, and how high he lies. `head`: the direction
// his head lies in, or, upright, the one that leads there.
export function layDown(quaternion, { head, fall, way, prone }) {
  const name = WAYS[way], ahead = name === "front" || prone > 0.5, roll = ROLL[name] + (Math.PI - ROLL[name]) * prone;
  const half = (fall * Math.PI) / 4, turned = (axis, a) => [axis === 0 ? Math.sin(a) : 0, axis === 1 ? Math.sin(a) : 0, 0, Math.cos(a)];
  const times = ([a, b, c, d], [x, y, z, w]) => [d * x + a * w + b * z - c * y, d * y - a * z + b * w + c * x, d * z + a * y - b * x + c * w, d * w - a * x - b * y - c * z];
  // Fallen, both are the same: on his face with his head there. On the way down they are not.
  const q = ahead && fall < 1 ? times(turned(1, head / 2), turned(0, half)) : times(times(turned(1, (head + Math.PI) / 2), turned(0, -half)), turned(1, (roll * fall) / 2));
  quaternion.set(...q);
  return fall * (LIFT[name] + (LIFT.front - LIFT[name]) * prone);
}

export const KNEEL_DROP = 0.18;             // units of the model
export function applyPose(figure, pose) {
  const j = jointsOf(figure);
  // The lean is the body's: a leg that leaned too would push its foot into the ground.
  // Legs have no knee: the one before him is shorter by as much as he is lower.
  if (j.legL) { j.legL.rotation.set(pose.legL, 0, pose.legOut); j.legL.scale.y = 1 - 0.5 * pose.kneel; }
  if (j.legR) j.legR.rotation.set(pose.legR, 0, pose.legOutR);
  if (!j.upper) return;
  j.upper.rotation.set(pose.lean + pose.breathe * 0.4, 0, pose.sway);
  if (j.skirt) { j.skirt.rotation.set(pose.skirt - pose.lean, 0, pose.skirtSide - pose.sway); j.skirt.scale.y = 1 - 0.16 * pose.kneel; }
  if (j.armL) j.armL.rotation.set(pose.armL, 0, pose.armOut);
  if (j.armDown) j.armDown.rotation.set(pose.armR, 0, pose.armOutR);
  if (j.armRaised) j.armRaised.rotation.set(-pose.lean - 0.35 * pose.throwArms, 0, 0);
  if (j.head) j.head.rotation.set(pose.nod, pose.look, 0);
}
