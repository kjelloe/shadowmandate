// client/js/crowd.js — passers-by, drawn all at once (CF-14, S15).
//
// A figure of its own costs eight draw calls and a patch of shade. Here each PART of a passer-by is
// one call for everybody: legs, two arms, three hems, a trunk and a head for each of three, umbrellas,
// shade. Fourteen calls at most, whether three are about or three hundred.
//
// NOBODY IS POSED TWICE. The scene poses a puppet, which is the very figure of asset_factory.js
// without its meshes, by the same lines as an operative or a patrol, and `add` writes down where its
// joints have come to. So how they walk cannot drift from how everybody else does.

import * as THREE from "three";
import { buildProcedural } from "./asset_factory.js";
import { resolveVisual } from "./asset_resolver.js";
import { softDisc } from "./terrain3d.js";

// Five shapes in four coats: three trunks with their heads, and three hems (FD-3). By his number, so that he is
// the same man in every browser; seven and twenty have no common divisor, so the twenty come round
// evenly and neighbours differ in both. `size`: 0 to 1 between the least and the greatest height, in seven steps that come round on their own.
export const SHAPES = ["civilian", "civilianHood", "civilianHat", "civilianSkirt", "civilianCoat"];
const LIKE = { civilianSkirt: "civilian", civilianCoat: "civilianHat" };        // whose trunk and head it has
const HEM_OF = { civilianHood: "civilian", civilianHat: "civilian" };           // and whose hem
const COATS = 4, HEIGHTS = 7;
export const LOOKS = SHAPES.length * COATS;
export function lookOf(id) {
  const n = (id * 7) % LOOKS;
  return { shape: n % SHAPES.length, coat: Math.floor(n / SHAPES.length), size: ((id * 3) % HEIGHTS) / (HEIGHTS - 1) };
}

// The meshes that hang on this joint itself, as one: the colour of each corner, and whether it is of
// the part that takes a colour of its own (the "tint" of asset_factory.js). Such meshes are moved on their
// joint, never turned, so a normal stays what it was.
function bake(joint) {
  const position = [], normal = [], color = [], worn = [], v = new THREE.Vector3();
  for (const o of joint.children) {
    if (!o.isMesh) continue;
    o.updateMatrix();
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, own = geo.attributes.color, tint = o.name === "tint" ? 1 : 0, { r, g, b } = o.material.color;
    for (let i = 0; i < geo.attributes.position.count; i++) {
      v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(o.matrix); position.push(v.x, v.y, v.z);
      v.fromBufferAttribute(geo.attributes.normal, i); normal.push(v.x, v.y, v.z);
      if (own) color.push(own.getX(i), own.getY(i), own.getZ(i)); else color.push(r, g, b);
      worn.push(tint);
    }
  }
  const geo = new THREE.BufferGeometry();
  for (const [name, list, size] of [["position", position, 3], ["normal", normal, 3], ["color", color, 3], ["worn", worn, 1]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  geo.userData.tinted = worn.includes(1);
  return geo;
}

// One call: `n` of the same thing, each in its own place.
const FIRST = 32;
function createBatch(parent, geometry, material, role, part) {
  let mesh = null, n = 0;
  function make(capacity) {
    const was = mesh;
    mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (geometry.userData.tinted) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;            // whoever is out of the picture is not added
    mesh.userData.role = role; mesh.userData.part = part;
    if (was) {
      mesh.instanceMatrix.array.set(was.instanceMatrix.array);
      if (was.instanceColor) mesh.instanceColor.array.set(was.instanceColor.array);
      was.removeFromParent();
      was.dispose();
    }
    parent.add(mesh);
  }
  make(FIRST);
  return {
    clear() { n = 0; },
    add(matrix, color = null) {
      if (n === mesh.instanceMatrix.count) make(n * 2);
      mesh.setMatrixAt(n, matrix);
      if (mesh.instanceColor) mesh.setColorAt(n, color);
      n++;
    },
    send() {
      mesh.count = n;
      mesh.visible = n > 0;
      if (!n) return;
      for (const a of [mesh.instanceMatrix, mesh.instanceColor]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    },
  };
}

export function createCrowd(parent, { tokens, manifest, standsOut = (m) => m }) {
  const { least, most } = tokens.body.heights, tallOf = ({ size }) => least + (most - least) * size;       // as a share of everybody else's
  const scaleOf = (entry) => entry.scale ?? tokens.scale[entry.class];
  const figure = (role) => { const { key, entry } = resolveVisual(manifest, role); return { group: buildProcedural(key), scale: scaleOf(entry) }; };
  const paint = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: tokens.materials.paintedMatte.roughness, metalness: tokens.materials.paintedMatte.metalness });
  const plain = standsOut(paint()), dyed = standsOut(paint());
  // His own colour goes on what he wears and not on his face.
  dyed.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float worn;")
      .replace("#include <color_vertex>", "vColor = color * mix(vec3(1.0), instanceColor, worn);");
  };
  dyed.customProgramCacheKey = () => "crowd-dyed";
  const batches = [];
  const batch = (geometry, role, part, material = geometry.userData.tinted ? dyed : plain) => {
    const b = createBatch(parent, geometry, material, role, part);
    batches.push(b);
    return b;
  };

  const puppets = SHAPES.map((role) => figure(role)), first = puppets[0].group;
  const of = (joint, part) => batch(bake(joint), "civilian", part);
  const everybody = ["armL", "armDown"].map((name) => [name, of(first.getObjectByName(name), name)]);
  const legs = of(first.getObjectByName("legL"), "leg");           // the right one is the same
  const made = new Map();
  const ofRole = (role, name) => { const key = `${role} ${name}`; if (!made.has(key)) made.set(key, of(puppets[SHAPES.indexOf(role)].group.getObjectByName(name), name)); return made.get(key); };
  for (const [i, p] of puppets.entries()) {
    const role = SHAPES[i], like = LIKE[role] ?? role, hem = HEM_OF[role] ?? role;
    p.own = [["upper", like], ["head", like], ["skirt", hem]].map(([name, whose]) => [p.group.getObjectByName(name), ofRole(whose, name)]);
    p.shared = [...everybody, ["legL", legs], ["legR", legs]].map(([name, b]) => [p.group.getObjectByName(name), b]);
    p.group.userData.held = 0;
  }
  const umbrella = figure("umbrella"), umbrellas = batch(bake(umbrella.group), "umbrella", "umbrella");
  for (const { group } of [...puppets, umbrella]) {
    const meshes = [];
    group.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) o.removeFromParent();
  }
  const { color, opacity, radius } = tokens.ground.shade;
  const shades = batch(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), "shade", "shade", new THREE.MeshBasicMaterial({
    color, opacity, alphaMap: softDisc(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));

  const colours = new Map(), at = new THREE.Matrix4(), where = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  const colourOf = (hex) => { if (!colours.has(hex)) colours.set(hex, new THREE.Color(hex)); return colours.get(hex); };
  // What can be seen this frame: a figure and his umbrella, or a little more.
  const lens = new THREE.Frustum(), view = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 0.3);
  return {
    begin(camera) {
      for (const b of batches) b.clear();
      camera.updateMatrixWorld();
      lens.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    },
    seen(x, y, z) { ball.center.set(x, y + 0.1, z); return lens.intersectsSphere(ball); },
    // To be posed like any figure, and then added.
    tallOf,
    puppet(look) { const { group, scale } = puppets[look.shape]; group.scale.setScalar(scale * tallOf(look)); return group; },
    add({ shape, coat }, x, y, z) {
      const { group, own, shared } = puppets[shape], dye = colourOf(tokens.body.streetwear[coat]);
      group.updateMatrixWorld(true);
      for (const [joint, b] of own) b.add(joint.matrixWorld, dye);
      for (const [joint, b] of shared) b.add(joint.matrixWorld, dye);
      shades.add(at.compose(where.set(x, y + 0.004, z), turn.identity(), size.setScalar(radius)));
    },
    umbrella(x, y, z, open, heading, hex) {
      umbrellas.add(at.compose(where.set(x, y, z), turn.setFromAxisAngle(UP, heading), size.setScalar(umbrella.scale * open)), colourOf(hex));
    },
    // In a compound the few guests stand in their rings as everybody else does: what is drawn of them keeps a ring off (scene.js, STOOD_ON).
    // In the street there are so many that they would hide a patrol's.
    inRings(on) { for (const m of [plain, dyed]) m.stencilWrite = on; },
    send() { for (const b of batches) b.send(); },
  };
}
