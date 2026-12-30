// client/js/attract.js — the title diorama (playtest 10).
//
// A living splash: the dark city at street level, and a twenty-four-second
// vignette in the classic genre register — an operative sneaks the sidewalk,
// ducks behind crates while a patrol's vision cone sweeps past, closes on a
// rival and walks them off captive. Pure THEATRE: wall-clock driven, no
// server, no engine, and none of the world's honesty rules apply — but every
// colour and model comes from the same tokens and manifest as the game
// (D46), so the splash can never advertise a look the game does not have.
//
// The script is a PURE function of looped seconds, so the choreography is
// unit-testable without WebGL — the same split as models.js everywhere else.

import * as THREE from "three";
import { lightFrom } from "./lighting.js";
import { setTerrainTokens, withoutFaults, hash2 } from "./terrain3d.js";
import { buildCity } from "./cityscape.js";
import { createQuality, startLevel } from "./quality.js";
import { bodyPose, applyPose } from "./figure.js";
import { createSprites } from "./glow.js";
import { gradeAt, setGrade } from "./grade.js";
import { createSignPile, glyphTile, pictureTile } from "./signs.js";
import { startGait, advanceGait, gaitPose, lessMotion } from "./motion.js";
import { buildProcedural, applyTint, FIGURE_HIP } from "./asset_factory.js";
import { art } from "./assets.js";

export const ATTRACT_PERIOD = 24;   // seconds per loop

// Piecewise-linear keyframing: value moves a->b across [t0, t1].
function seg(t, t0, t1, a, b) {
  if (t <= t0) return a;
  if (t >= t1) return b;
  return a + ((t - t0) / (t1 - t0)) * (b - a);
}

// The choreography. Coordinates are cells on the little stage (14 x 10, one
// east-west street across row 5, the north sidewalk at z 4.62).
//
//   0-6s   the operative sneaks east along the north sidewalk
//   4-9s   the patrol's cone sweeps toward the walkway; the operative holds
//          BEHIND the crates while it passes (hidden = the story beat)
//   9-13s  cone away; the operative closes on the rival by the doorway
//   13-14s the CAPTURE: a red flash, the rival becomes a captive
//   14-19s both walk east and exit — a capture mission, in miniature
//   19-24s empty street; the patrol keeps its watch; loop
export function attractScript(tRaw) {
  const t = ((tRaw % ATTRACT_PERIOD) + ATTRACT_PERIOD) % ATTRACT_PERIOD;
  const agent = {
    x: t < 9 ? seg(t, 0, 6, 0.4, 3.2)
      : t < 14 ? seg(t, 9, 13, 3.2, 4.9)
        : seg(t, 14, 19, 4.9, 8.5),
    z: 4.62,
    // Hidden while the cone is on the walkway: tucked at the crates.
    hidden: t >= 5 && t < 9 ? 1 : 0,
    present: t < 19 ? 1 : 0,
  };
  const rival = {
    x: t < 14 ? 5.5 : seg(t, 14, 19, 5.5, 9.2),
    z: 4.62,
    captive: t >= 13.2 ? 1 : 0,
    present: t < 19 ? 1 : 0,
  };
  // The patrol stands south of the street and SWEEPS: away, onto the
  // walkway (while the operative hides), and away again.
  const face = t < 4 ? seg(t, 0, 4, 0.5, 0.1)
    : t < 9 ? seg(t, 4, 6.5, 0.1, -1.1)          // onto the walkway
      : seg(t, 9, 12, -1.1, 0.6);                 // and off it
  const patrol = { x: 4.2, z: 5.42, face };
  // The capture flash: a fast pulse at the moment of the grab.
  const flash = t >= 13 && t < 14 ? 1 - (t - 13) : 0;
  return { agent, rival, patrol, flash };
}

// The stage: mass north and south, one street between - sidewalks, lamps
// and markings come from the same road pass the game uses.
export const STAGE_W = 14, STAGE_H = 10;
export function stageTiles() {
  const tiles = new Uint8Array(STAGE_W * STAGE_H);
  // Mass NORTH of the street only: the camera looks from the south-east, and
  // towers south of the street would stand between it and the whole vignette.
  // South is open yard — dark ground the action reads against.
  tiles.fill(8);
  for (let y = 0; y < 5; y++) for (let x = 0; x < STAGE_W; x++) tiles[y * STAGE_W + x] = 4;
  for (let x = 0; x < STAGE_W; x++) tiles[5 * STAGE_W + x] = 1;
  return tiles;
}

// The stage as buildCity wants it: square, and a shopping street.
function stageCity() {
  const tiles = new Array(STAGE_W * STAGE_W).fill(8);
  stageTiles().forEach((t, i) => { tiles[i] = t; });
  return { tiles, size: STAGE_W, districts: { owner: new Array(STAGE_W * STAGE_W).fill(0), traits: [2] } };
}

// The page is usable first and pretty second: the city behind it is built half a second
// after the splash is up, when the socket has had its turn. Built at once, it kept a
// machine without a graphics card from answering for four seconds more.
const AFTER_MS = 500;
export function createAttract(canvas) {
  let stage = null, waiting = null;
  return {
    start() {
      if (stage) { stage.start(); return; }
      waiting ??= setTimeout(() => { waiting = null; stage = buildStage(canvas); stage.start(); }, AFTER_MS);
    },
    stop() { clearTimeout(waiting); waiting = null; stage?.stop(); },
  };
}

function buildStage(canvas) {
  const { tokens: given, manifest } = art(), still = lessMotion(), tokens = still ? withoutFaults(given) : given;
  setTerrainTokens(tokens.terrain);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.CustomToneMapping;              // grade.js
  renderer.setClearColor(new THREE.Color(tokens.lighting.clear));
  const scene = new THREE.Scene();

  const L = tokens.lighting;
  const key = new THREE.DirectionalLight(new THREE.Color(L.key.color), L.key.intensity);
  key.position.set(...lightFrom(L.key, 0));      // this camera looks from +Z
  scene.add(key);
  scene.add(new THREE.AmbientLight(new THREE.Color(L.ambient.color), L.ambient.intensity));

  // ── SP-1: the cyberpunk grade (tokens.splash) ──
  // Three depth layers behind the stage: a vertical haze gradient sky, a FAR
  // skyline washed toward the glow, a NEAR skyline darker and sharper. Both
  // silhouettes are canvas-painted textures — towers with pinprick windows —
  // because at splash distance a skyline IS a texture, not geometry.
  const SP = tokens.splash;
  const skylineTexture = (hex, seedBase, litDensity) => {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 160;
    const g = c.getContext("2d");
    // Deterministic little LCG so the skyline is the same every load.
    let r = seedBase >>> 0;
    const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    g.fillStyle = hex;
    let x = 0;
    while (x < c.width) {
      const w = 18 + Math.trunc(rnd() * 40);
      const h = 40 + Math.trunc(rnd() * 110);
      g.fillRect(x, c.height - h, w, h);
      // Rooftop masts on a few towers — the reference's antenna line.
      if (rnd() < 0.3) g.fillRect(x + w / 2, c.height - h - 14, 2, 14);
      // Lit windows: two temperatures, warm dominant (the game's own rule).
      for (let wy = c.height - h + 4; wy < c.height - 6; wy += 7) {
        for (let wx = x + 3; wx < x + w - 3; wx += 6) {
          if (rnd() < litDensity) {
            g.fillStyle = rnd() < 0.7 ? SP.windowWarm : SP.windowCool;
            g.globalAlpha = 0.5 + rnd() * 0.5;
            g.fillRect(wx, wy, 2, 3);
            g.globalAlpha = 1;
            g.fillStyle = hex;
          }
        }
      }
      x += w + 2 + Math.trunc(rnd() * 10);
    }
    const tex = new THREE.CanvasTexture(c);
    // The tokens are what the screen should show; without this they came out washed.
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;   // crisp pixel windows, per the ref
    return tex;
  };
  const layer = (tex, w, h, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false }));
    m.position.set(4.6, y, z);
    scene.add(m);
    return m;
  };
  // The sky: a tall gradient quad, magenta glow pooling at the horizon.
  {
    const c = document.createElement("canvas");
    c.width = 4; c.height = 256;
    const g = c.getContext("2d");
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, SP.skyTop);
    grad.addColorStop(0.42, SP.skyMid);
    grad.addColorStop(0.72, SP.skyGlow);
    grad.addColorStop(1, SP.skyGlow);
    g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    layer(tex, 60, 26, 6, -12);
  }
  layer(skylineTexture(SP.skylineFar, 0xfa7, 0.5), 44, 9.6, 3.4, -8);
  layer(skylineTexture(SP.skylineNear, 0xb33, 0.35), 34, 7.2, 2.4, -4.5);

  // Haze: real fog, its range DERIVED from the layout (camera z 9.2, near
  // skyline z -4.5 => distances ~5..14) — the fog-bug lesson says never
  // guess these numbers against an unknown camera distance.
  scene.fog = new THREE.Fog(new THREE.Color(SP.hazeFog), 6, 17);

  // The magenta rim light from behind the mass: what separates dark towers
  // from a dark sky in the reference.
  const rim = new THREE.DirectionalLight(new THREE.Color(SP.rim), 0.55);
  rim.position.set(2, 6, -10);
  scene.add(rim);
  // A faint magenta FILL from the camera side: the near mass read as a
  // featureless black wall without it — the reference's towers are dark,
  // never void.
  const fill = new THREE.DirectionalLight(new THREE.Color(SP.skyGlow), 0.22);
  fill.position.set(5, 3, 12);
  scene.add(fill);

  // The game's own city, in the game's own rain: whatever the street gains, the title
  // has. Its rain is this scene's to choose, like the hour.
  const city = buildCity({ ...stageCity(), seed: 20260823, tokens, manifest });
  scene.add(city.group);
  const small = globalThis.matchMedia?.("(pointer: coarse)")?.matches ?? false;
  // The title gives way like the diorama does (quality.js), and further: buttons lie over it.
  const quality = createQuality(startLevel({ coarse: small }));
  city.setLevel(quality.level);
  const air = new THREE.Color(SP.rain.light), toward = { x: 0, z: 1 }, middle = { x: 4.6, z: 5.2 }, nobody = new Map();

  // Neon signage on the north facades (the mass front sits at z = 5), in the
  // reference's proportions: pink dominant, cyan second, amber sparse. The same signs
  // as in the street, several times as big, and at the FRAME EDGES: the splash terminal
  // owns the centre of the screen, and a sign behind frosted glass does not exist.
  const signClock = { glowTick: { value: 0 }, glowNight: { value: 1 } };
  const signs = createSignPile({ ...tokens.look.signs, panel: 0.10 }), halos = createSprites(64), hung = [];
  const hang = (hex, x, y, cell, count, upright, picture) => {
    const wide = upright ? cell : cell * count, tall = upright ? cell * count : cell;
    for (let i = 0; i < count; i++) {
      const along = (i - (count - 1) / 2) * cell;
      signs.glyph(x + (upright ? 0 : along), y - (upright ? along : 0), 5.06, 0, 1, cell * 0.96,
        i ? glyphTile(hash2(0x51a, i, Math.round(x * 10))) : pictureTile(picture), hex, { mode: "neon", phase: (x * 0.37) % 1 });
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(wide + 0.07, tall + 0.07, 0.05), new THREE.MeshLambertMaterial({ color: new THREE.Color(tokens.dressing.colors.signBox) }));
    back.position.set(x, y, 5.025);
    scene.add(back);
    hung.push({ hex, x, y, wide, tall });
  };
  hang(SP.neonPink, 0.95, 1.75, 0.34, 5, true, "bowl");
  hang(SP.neonCyan, 8.3, 1.65, 0.3, 4, true, "waves");
  hang(SP.neonPink, 7.1, 0.92, 0.2, 5, false, "ring");
  hang(SP.neonAmber, 2.35, 0.98, 0.19, 4, false, "bolt");
  scene.add(signs.build(signClock), halos.mesh);

  // The crates the operative hides behind — placed FOR the choreography, in
  // the clutter tokens' paint.
  const crateHex = tokens.terrain.clutter.crate;
  for (const [cx, cz, s] of [[2.9, 4.52, 2], [3.14, 4.72, 1.6]]) {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.055 * s, 0.055 * s, 0.055 * s),
      new THREE.MeshLambertMaterial({ color: new THREE.Color(crateHex) }));
    crate.position.set(cx, 0.0275 * s, cz);
    scene.add(crate);
  }

  // Theatre cheats SCALE, never colour: actors play at twice the world's
  // figure scale so the vignette reads from across the room. The game itself
  // never does this — the splash is a stage, not the world.
  const figScale = (tokens.scale?.figure ?? 1) * 2;
  const makeFigure = (key, tint) => {
    const g = buildProcedural(key);
    g.scale.setScalar(figScale);
    if (tint) applyTint(g, tint);
    scene.add(g);
    return g;
  };
  const agent = makeFigure("agent", tokens.marks.agentUnseen);
  const rival = makeFigure("rival", tokens.marks.rival);
  const patrol = makeFigure("patrol", tokens.marks.patrol);

  // The patrol's vision cone: lying flat, apex at the patrol, swinging with
  // the script's facing. The same visual grammar as the game's beams.
  const coneLen = 2.4;
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.75, coneLen, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(tokens.marks.patrol),
      transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide,
    }));
  scene.add(cone);

  // The capture flash: a burn-red ring that blinks over the grab.
  const flashRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.03, 6, 18),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(tokens.marks.agentBurned),
      transparent: true, opacity: 0, depthTest: false,
    }));
  flashRing.rotation.x = -Math.PI / 2;
  flashRing.renderOrder = 5;
  scene.add(flashRing);

  // SP-1: STREET LEVEL. The game plays dimetric; the splash stands on the
  // pavement like the reference — a low perspective camera looking north
  // across the street at the lit mass, skyline and haze stacked behind.
  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 200);
  camera.position.set(4.6, 1.05, 10.6);
  camera.lookAt(4.6, 1.7, 0.0);

  // Accessibility: a reduced-motion browser gets one composed still of the
  // city (`still`) instead of the looping vignette.
  let raf = null, t0 = null, last = 0, width = 0, height = 0, restUntil = 0;
  const gaits = new Map(), pose = {};
  // Everybody on the stage walks with the game's own legs.
  function walk(who, key, x, z, dt, now, { crouch = 0, facing = null } = {}) {
    const slow = { ...tokens.walk, steps: tokens.walk.steps.map(([s, l]) => [s * 2, l * 2]), bob: tokens.walk.bob * 2 };
    const gait = advanceGait(gaits.get(key) ?? startGait(x, z, facing ?? Math.PI / 2), x, z, dt, slow, { snap: 1, facing });
    gaits.set(key, gait);
    const legs = still ? { leg: 0, lift: 0 } : gaitPose(gait, slow, FIGURE_HIP * figScale);
    bodyPose({ going: gait.going, crouch, hurry: 0, swing: legs.leg, phase: gait.phase, fall: 0, time: now / 1000, seed: key.length, cfg: tokens.walk, still }, pose);
    who.position.set(x, legs.lift + 0.045, z);
    who.rotation.y = gait.heading;
    applyPose(who, pose);
  }
  function frame(now) {
    if (!still) {
      raf = requestAnimationFrame(frame);
      // Never more than half of the page's time: a slow machine still has to answer a click.
      if (now < restUntil) return;
    }
    const began = performance.now();
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (last && quality.frame((now - last) / 1000)) { city.setLevel(quality.level); width = 0; }
    if (w !== width || h !== height) {
      width = w; height = h;
      renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, [0.6, 1.5, 2][quality.level]));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    const tick = still ? 40 : now / 100;
    city.begin();
    city.frame({ tick, dt, dark: 1, rain: still ? 0 : SP.rain.rain, wet: SP.rain.wet, focus: middle, toward, tilt: SP.rain.tilt, span: 8, pixel: 6 / w, dot: 6 / canvas.width, near: 9, people: nobody, air });
    const blink = city.roads.blink, odd = Math.floor(tick / 6) % 2 === 1;
    for (const p of blink?.A ?? []) p.visible = !odd;
    for (const p of blink?.B ?? []) p.visible = odd;
    signClock.glowTick.value = tick % 36000;
    halos.clear();
    for (const h of hung) {
      halos.push(h.x, h.y, 5.1, h.hex, 0.38, h.wide * 0.8 + 0.4, h.tall * 0.62 + 0.4);
      // And in the wet street, drawn out toward whoever looks.
      halos.push(h.x, 0.056, 6.15, h.hex, 0.42, 0.16 + h.wide * 0.35, 0.75, 0, { flat: true });
    }
    halos.send();

    if (t0 === null) t0 = now;
    const s = attractScript((now - t0) / 1000);
    agent.visible = !!s.agent.present;
    walk(agent, "agent", s.agent.x, s.agent.z, dt, now, { crouch: s.agent.hidden ? 1 : 0.4 });
    // Hiding reads as a crouch: the figure drops, tucked at the crates.
    const low = s.agent.hidden ? 0.72 : 1;
    agent.scale.setScalar(agent.scale.x + (figScale * low - agent.scale.x) * Math.min(1, dt * 9));
    rival.visible = !!s.rival.present;
    walk(rival, "rival", s.rival.x, s.rival.z, dt, now, { facing: s.rival.captive ? Math.PI / 2 : 0.4 });
    walk(patrol, "patrol", s.patrol.x, s.patrol.z, dt, now, { facing: s.patrol.face + Math.PI });
    const fx = s.patrol.x + Math.sin(s.patrol.face + Math.PI) * coneLen / 2;
    const fz = s.patrol.z + Math.cos(s.patrol.face + Math.PI) * coneLen / 2;
    cone.position.set(fx, 0.03, fz);
    cone.rotation.set(Math.PI / 2, 0, -(s.patrol.face + Math.PI));
    flashRing.material.opacity = s.flash * 0.9;
    flashRing.position.set(s.rival.x, 0.05, s.rival.z);
    flashRing.scale.setScalar(1 + (1 - s.flash) * 1.5);
    setGrade(gradeAt(tokens.look.grade, { commercial: 1 }, 1));     // the diorama has the same curve, and its own hour
    renderer.render(scene, camera);
    const took = performance.now() - began;
    restUntil = took > 12 ? performance.now() + took : 0;
  }

  return {
    start() { if (raf === null) { t0 = null; raf = requestAnimationFrame(frame); } },
    // Stopped whenever the splash is hidden — the same battery rule as the
    // main diorama: no 3D frames for nobody.
    stop() { if (raf !== null) { cancelAnimationFrame(raf); raf = null; } },
  };
}
