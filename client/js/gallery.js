// client/js/gallery.js — the asset gallery (S15, slice 7a-3).
//
// Renders every procedural visual through the REAL factory and the real
// lighting, and every portrait through the real draw routines. Two purposes:
// reviewing art without playing, and giving the owner something concrete to
// answer Q41c against — because "what should this look like" is not a question
// anyone can answer from a token file.
//
// It fails LOUDLY on screen. A gallery that renders nothing looks identical to
// a gallery of black assets, and this project has already paid for that
// ambiguity once with the fog bug.

import * as THREE from "three";
import { lightFrom } from "./lighting.js";
import { hexRgb } from "./terrain3d.js";
import { buildProcedural, applyTint, setHeld, countTriangles, setStyleTokens } from "./asset_factory.js";
import { resolveVisual, tintFor, detectionMark } from "./asset_resolver.js";
import {
  portraitLayers, layerDiff, disguiseCount, drawPortrait, setPortraitTokens,
} from "./portraits.js";

const fail = (where, err) => {
  document.getElementById("err").textContent += `${where}: ${err?.message ?? err}\n`;
  console.error(where, err);
};

// Same role list the pipeline test walks, so the gallery cannot quietly show
// fewer things than the game can draw.
const ROLES = [
  "agent", "rival", "patrol", "patrolAlert", "civilian", "civilianHood", "civilianHat", "civilianSkirt", "civilianCoat", "umbrella",
  "hoverCar", "hoverVan", "hoverPod",
  "guard", "guardAlert", "guardDown", "terminal",
  "siteCache", "siteVault", "siteLab", "siteRelay", "siteTransit", "siteWarehouse",
  "camera", "cameraDisabled", "junction", "junctionCut",
  "informant", "market", "coverShop", "cubby", "holding", "ownHq", "rivalHq", "dropship",
  "roomInformant", "roomMarket", "roomCoverShop", "roomCubby",
];

// Poses worth a look of their own: [role, what is in the hand].
const POSES = [["agent", 2], ["agent", 3], ["rival", 3]];
const STAGE = [...ROLES.map((role) => [role, 0]), ...POSES];

async function main() {
  const [tokens, manifest] = await Promise.all([
    fetch("assets/metadata/style_tokens.json").then((r) => r.json()),
    fetch("assets/metadata/asset_manifest.json").then((r) => r.json()),
  ]);
  setStyleTokens(tokens);
  // The gallery loads tokens itself rather than through loadArt(), so it must
  // hand them to every consumer. Missing this drew nothing and said so, loudly,
  // which is exactly what this page is for.
  setPortraitTokens(tokens.portrait);

  // ── The 3D stage ─────────────────────────────────────────────────────────
  const canvas = document.getElementById("stage");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(new THREE.Color(tokens.lighting.clear));

  const scene = new THREE.Scene();
  const L = tokens.lighting;
  const key = new THREE.DirectionalLight(new THREE.Color(L.key.color), L.key.intensity);
  key.position.set(...lightFrom(L.key, 0));      // this camera looks from +Z
  scene.add(key);
  scene.add(new THREE.AmbientLight(new THREE.Color(L.ambient.color), L.ambient.intensity));
  const bounce = new THREE.DirectionalLight(new THREE.Color(L.bounce.color), L.bounce.intensity);
  bounce.position.set(...lightFrom(L.bounce, 0));
  scene.add(bounce);

  // A ground plane so the figures are not floating in a void — they are read
  // standing on a street in the game, and judging them any other way is
  // judging something the player never sees.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    // The road's own colour, written raw as the diorama writes it.
    new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(...hexRgb(tokens.terrain.tiles["1"])) }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const labels = document.getElementById("stage-labels");
  // Row pitch had to grow with the figures (playtest 13, finding 5): at 1.455
  // model units a standing figure now overlaps the row behind it at the old
  // 2.4, and a gallery where the art collides with itself cannot be reviewed.
  const COLS = 9, SPACING = 1.9, ROW_DEPTH = 3.1;
  STAGE.forEach(([role, drawn], i) => {
    try {
      const resolved = resolveVisual(manifest, role);
      if (resolved.kind !== "procedural") throw new Error(`unresolved: ${resolved.kind}`);
      const group = buildProcedural(resolved.key);
      setHeld(group, drawn);
      if (resolved.entry.class === "room") group.scale.setScalar(2.2);        // in cells; everybody else here is in units of a figure
      const tint = tintFor(tokens, resolved.entry, detectionMark(0));
      if (tint) applyTint(group, tint);
      const col = i % COLS, row = Math.floor(i / COLS);
      group.position.set((col - (COLS - 1) / 2) * SPACING, 0, (row - 0.5) * ROW_DEPTH);
      scene.add(group);

      const li = document.createElement("li");
      li.textContent = `${role}${drawn ? `, drawn ${drawn}` : ""} · ${countTriangles(group)} tris`;
      labels.appendChild(li);
    } catch (err) {
      fail(`role ${role}`, err);
    }
  });

  // The diorama's own camera angle. Reviewing art from an angle the player
  // never uses is how art gets approved and then looks wrong in game — and this
  // page had quietly drifted into doing exactly that: it kept PITCH 52 after
  // playtest 4 moved the diorama to 45, so every figure has been reviewed from
  // seven degrees above where anyone actually sees it.
  const aspect = canvas.width / canvas.height;
  const PITCH = 45 * (Math.PI / 180), HEIGHT = 9;
  // FIT THE FRAME TO THE CAST, never to a constant. halfX was hardcoded at 7.6,
  // which silently cropped the last rows off the stage — roles that exist, that
  // the labels list, and that nobody could actually look at. "Look at the
  // gallery" is the whole art-review procedure here, so a gallery that quietly
  // omits visuals is worse than no gallery. Derived from the layout, so adding
  // a role reframes the page instead of pushing one off the bottom.
  const rows = Math.ceil(STAGE.length / COLS);
  const zNear = -0.5 * ROW_DEPTH - 1.0, zFar = (rows - 1.5) * ROW_DEPTH + 1.0;
  const centreZ = (zNear + zFar) / 2;
  const needX = (COLS * SPACING) / 2 + 0.4;
  // The ground span foreshortens by sin(pitch); the extra 1.6 is headroom for
  // the tallest structure standing at the back row.
  const needY = ((zFar - zNear) * Math.sin(PITCH)) / 2 + 1.6;
  let halfX = Math.max(needX, needY * aspect);
  const halfY = halfX / aspect;
  const camera = new THREE.OrthographicCamera(-halfX, halfX, halfY, -halfY, 0.1, 200);
  camera.position.set(0, HEIGHT, centreZ + HEIGHT / Math.tan(PITCH));
  camera.lookAt(0, 0.55, centreZ);
  renderer.render(scene, camera);

  // ── Portraits ────────────────────────────────────────────────────────────
  const list = document.getElementById("portraits");
  for (let id = 0; id < disguiseCount(); id++) {
    try {
      const li = document.createElement("li");
      const c = document.createElement("canvas");
      c.width = 96; c.height = 96;
      drawPortrait(c.getContext("2d"), id, 96);
      const info = portraitLayers(id);
      const diff = id === 0 ? "the house look" : `changes: ${layerDiff(0, id).join(", ")}`;
      li.appendChild(c);
      const name = document.createElement("div");
      name.textContent = info.name;
      const d = document.createElement("div");
      d.className = "diff";
      d.textContent = diff;
      li.append(name, d);
      list.appendChild(li);
    } catch (err) {
      fail(`portrait ${id}`, err);
    }
  }

  // ── Firm palettes ────────────────────────────────────────────────────────
  const firms = document.getElementById("firms");
  for (const f of tokens.firms) {
    const li = document.createElement("li");
    li.innerHTML = `<strong>${f.name}</strong> · symbol: ${f.symbol}<br>`;
    for (const slot of ["primary", "accent", "trim"]) {
      const s = document.createElement("span");
      s.className = "swatch";
      s.style.background = f[slot];
      li.appendChild(s);
      li.appendChild(document.createTextNode(`${slot} `));
    }
    firms.appendChild(li);
  }

  document.body.dataset.galleryReady = "1";
}

main().catch((e) => fail("gallery", e));
