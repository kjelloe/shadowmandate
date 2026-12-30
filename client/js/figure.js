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

const POSE = { lean: 0, leg: 0, sway: 0, breathe: 0, arm: 0, armOut: 0, elbow: 0, skirt: 0, skirtSide: 0, look: 0, nod: 0, throwArms: 0 };
const THROWN = { lean: 0.45, arms: 2.8, head: 0.35 };     // radians at the height of it
// `going` 0..1 walking, `crouch` 0..1 sneaking, `swing` the legs' angle now,
// `hurry` 0..1, `fall` 0..1 lying; `thrown` 0..1 by a hit, `push` the way it goes, in his
// own terms. Angles in radians, into `out`.
export function bodyPose({ going, crouch, hurry, swing, phase, fall, time, seed, cfg, still, looks = true, armed = false, thrown = 0, push = null }, out = { ...POSE }) {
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
  if (fall > 0) {
    const k = 1 - fall;
    for (const n of ["lean", "sway", "breathe", "arm", "elbow", "skirt", "skirtSide", "nod", "throwArms"]) out[n] *= k;
    out.look = out.look * k + fall * 0.7;
    out.armOut = out.armOut * k + fall * 0.75;
  }
  return out;
}

export function applyPose(figure, pose, swing, fall) {
  const j = jointsOf(figure);
  // The lean is the body's: a leg that leaned too would push its foot into the ground.
  if (j.legL) j.legL.rotation.set(fall ? 0.22 * fall : swing, 0, fall * 0.10);
  if (j.legR) j.legR.rotation.set(fall ? -0.10 * fall : -swing, 0, -fall * 0.16);
  if (!j.upper) return;
  j.upper.rotation.set(pose.lean + pose.breathe * 0.4, 0, pose.sway);
  if (j.skirt) j.skirt.rotation.set(pose.skirt - pose.lean, 0, pose.skirtSide - pose.sway);
  if (j.armL) j.armL.rotation.set(pose.arm + pose.elbow - pose.throwArms, 0, pose.armOut);
  if (j.armDown) j.armDown.rotation.set(-pose.arm + pose.elbow - pose.throwArms, 0, -pose.armOut);
  if (j.armRaised) j.armRaised.rotation.set(-pose.lean - 0.35 * pose.throwArms, 0, 0);
  if (j.head) j.head.rotation.set(pose.nod, pose.look, 0);
}
