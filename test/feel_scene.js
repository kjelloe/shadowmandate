// test/feel_scene.js — the REAL diorama in node, for the walking tests.
//
// three.js needs a WebGL context only to put pixels on a screen. A stand-in
// context that answers every call lets createScene() and draw() run as shipped,
// so a test can read where the figures are, how they are turned and what the
// building materials were told. No pixel is checked here: that is the job of
// debugging/dbg_feel.mjs, in a browser.

import { readFileSync } from "node:fs";
import { Matrix4, Vector3 } from "three";

const root = new URL("../", import.meta.url);
export const json = (path) => JSON.parse(readFileSync(new URL(path, root), "utf8"));

// `floats`: a card that can draw into numbers above one, so that the highest level has its glow.
function standInContext(floats) {
  const answers = {
    getContextAttributes: () => ({ alpha: false, antialias: false }),
    getExtension: (name) => (floats && name === "EXT_color_buffer_float" ? {} : null),
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getSupportedExtensions: () => [],
    getProgramInfoLog: () => "", getShaderInfoLog: () => "",
    getShaderParameter: () => true,
    getProgramParameter: (_, name) => (name === "LINK_STATUS" ? true : 0),
    getError: () => 0, isContextLost: () => false, checkFramebufferStatus: () => 0,
    getParameter: (name) => (name === "VERSION" ? "WebGL 2.0" : name === "SHADING_LANGUAGE_VERSION" ? "WebGL GLSL ES 3.00"
      : name === "SCISSOR_BOX" || name === "VIEWPORT" ? [0, 0, 640, 360] : 16384),
  };
  const shaders = [];                       // the source of each, as the card would get it
  answers.shaders = shaders;
  answers.shaderSource = (_, source) => { shaders.push(source); };
  return new Proxy({}, {
    get: (_, key) => answers[key] ?? (/^[A-Z0-9_]+$/.test(String(key)) ? String(key) : () => ({})),
  });
}

let clock = 1000;

export async function openScene({ tiles, size, seed = 4711, districts = null, sites = null, width = 640, height = 360, floats = false }) {
  globalThis.window ??= { devicePixelRatio: 1 };
  globalThis.self ??= globalThis;
  performance.now = () => clock;
  globalThis.fetch = async (path) => ({ json: async () => json(`client/${path}`) });
  const { loadArt } = await import("../client/js/assets.js");
  const { createScene } = await import("../client/js/scene.js");
  await loadArt();
  const context = standInContext(floats);
  const canvas = {
    width, height, clientWidth: width, clientHeight: height, style: {},
    getContext: (_, asked) => { canvas.asked = asked; return context; }, addEventListener() {}, removeEventListener() {},
  };
  const client = createScene(canvas);
  client.setTerrain(tiles, size, seed, districts, sites);
  const { scene } = client.inspect();
  return {
    client, scene, canvas, shaders: context.shaders,
    draw(view, seconds = 1 / 60) { clock += seconds * 1000; client.draw(view); },
    // Where every vehicle of this frame stands.
    cars() {
      const out = [], m = new Matrix4();
      scene.traverseVisible((o) => {
        if (!o.isInstancedMesh || !o.userData.role?.startsWith("hover")) return;
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); out.push(new Vector3().setFromMatrixPosition(m)); }
      });
      return out;
    },
    // The passers-by of this frame, read back from the instances (client/js/crowd.js): where each stands,
    // which way he is turned, and how far his legs are swung.
    crowd() {
      const of = {}, m = new Matrix4(), read = (mesh, i) => { mesh.getMatrixAt(i, m); return m.clone(); };
      scene.traverseVisible((o) => { if (o.isInstancedMesh && o.userData.part) (of[o.userData.part] ??= []).push(o); });
      if (!of.shade) return [];
      return Array.from({ length: of.shade[0].count }, (_, i) => {
        const legs = [2 * i, 2 * i + 1].map((k) => read(of.leg[0], k)), { elements: e } = legs[0], shade = new Vector3().setFromMatrixPosition(read(of.shade[0], i));
        const size = Math.hypot(e[0], e[1], e[2]), turn = Math.atan2(-e[2], e[0]);
        const swing = ({ elements: q }) => Math.atan2((Math.sin(turn) * q[4] + Math.cos(turn) * q[6]) / size, q[5] / size);
        // Trunks are kept by shape; his is the one that stands on his hem.
        // Hems are kept by cut: his is the one over his shade.
        const near = (m) => Math.hypot(m.elements[12] - shade.x, m.elements[14] - shade.z), hem = of.skirt.flatMap((o) => Array.from({ length: o.count }, (_, k) => read(o, k))).reduce((a, b) => (near(b) < near(a) ? b : a)), over = of.upper.flatMap((o) => Array.from({ length: o.count }, (_, k) => read(o, k))).find((u) => Math.hypot(u.elements[12] - hem.elements[12], u.elements[13] - hem.elements[13], u.elements[14] - hem.elements[14]) < 1e-6);
        return { trunk: over, position: shade, rotation: { y: turn }, joints: { legs, skirt: hem }, legs: legs.map(swing), scale: size };
      });
    },
    people(role) {
      const out = [];
      scene.traverse((o) => { if (o.isGroup && o.visible && o.userData.role === role) out.push(o); });
      return out;
    },
  };
}

export const at = (cell) => cell * 256 + 128;
export function streetView(size, more = {}) {
  return {
    tick: 0, size, night: true, sites: [], buildings: [], holdingSites: [], hq: null, rivalHqs: [],
    patrols: [], rivals: [], civilians: [], agents: [], active: [], districts: [], ...more,
  };
}
export function operative(x, y, more = {}) {
  return { id: 0, state: 1, x: at(x), y: at(y), targetX: at(x), targetY: at(y), facing: 6,
    stance: 1, detection: 0, insideAreaId: -1, insideBuildingId: -1, contractIds: [], ...more };
}
