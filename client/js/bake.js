// client/js/bake.js — the standing city in few, near pieces (S15).
//
// The builders in terrain3d.js and dressing.js place things one kind at a time, which
// is how they are read and tested. Drawn that way, every frame pays for the whole
// city: one draw call per kind, and every lamp post of the map though the picture
// holds four. Here whatever stands still is poured into one mesh per kind of surface
// and CHUNK of ground, so that the card skips what is not in the picture.

import * as THREE from "three";

export const CHUNK = 24;                 // cells: 16 took ten more draw calls on a tall phone, 32 twice the triangles

function inFours(Type, list, scale, fourth) {
  const out = new Type((list.length / 3) * 4);
  for (let i = 0, k = 0; i < list.length; i += 3) {
    for (let c = 0; c < 3; c++) out[k++] = Math.round(Math.min(1, list[i + c]) * scale);
    out[k++] = fourth;
  }
  return out;
}

// Triangles of one kind, sorted by the piece of ground they stand on.
export function createPiles(chunk = CHUNK) {
  const piles = new Map();
  const pileAt = (x, z) => {
    const key = `${Math.floor(x / chunk)},${Math.floor(z / chunk)}`;
    let p = piles.get(key);
    if (!p) { p = { position: [], normal: [], color: [], extra: [], uv: [], index: [] }; piles.set(key, p); }
    return p;
  };
  return {
    pileAt,
    // One vertex-coloured geometry each. `extra`: name of a one-number attribute.
    geometries({ extra = null, uv = false } = {}) {
      return [...piles.values()].map((p) => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(p.position, 3));
        // A byte a part: the whole city's furniture is some hundred thousand corners.
        // Four of them to a corner, because a card reads nothing that starts between.
        geo.setAttribute("normal", new THREE.BufferAttribute(inFours(Int8Array, p.normal, 127, 0), 4, true));
        geo.setAttribute("color", new THREE.BufferAttribute(inFours(Uint8Array, p.color, 255, 255), 4, true));
        if (extra) geo.setAttribute(extra, new THREE.Float32BufferAttribute(p.extra, 1));
        if (uv) geo.setAttribute("uv", new THREE.Float32BufferAttribute(p.uv, 2));
        geo.setIndex(p.index);
        geo.computeBoundingSphere();
        return geo;
      });
    },
  };
}

const v = new THREE.Vector3(), n = new THREE.Vector3(), normals = new THREE.Matrix3();
// One geometry under one matrix, in one colour (or its own, without one), into the
// pile where it stands.
export function pour(piles, geometry, matrix, color, extra = 0) {
  const { position, normal, color: own } = geometry.attributes, index = geometry.index;
  normals.getNormalMatrix(matrix);
  v.setFromMatrixPosition(matrix);
  const p = piles.pileAt(v.x, v.z), base = p.position.length / 3;
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(matrix);
    n.fromBufferAttribute(normal, i).applyMatrix3(normals).normalize();
    p.position.push(v.x, v.y, v.z); p.normal.push(n.x, n.y, n.z);
    if (color) p.color.push(color.r, color.g, color.b); else p.color.push(own.getX(i), own.getY(i), own.getZ(i)); p.extra.push(extra);
  }
  if (index) for (let i = 0; i < index.count; i++) p.index.push(base + index.getX(i));
  else for (let i = 0; i < position.count; i++) p.index.push(base + i);
}

// Can this mesh be poured with others? What the scene moves, blinks or fades cannot.
const still = (o) => o.isMesh && !o.material.transparent && !o.material.map && !o.material.emissiveMap
  && !o.geometry.attributes.color && !o.userData.live;
const kindOf = (o) => o.userData.bake ?? o.userData.role ?? (o.material.isMeshBasicMaterial ? "sign" : "fitting");

// Every still, plain mesh of `group` out, and what replaces them in. `material(kind)`
// gives each kind its material. The originals are freed.
export function bakeStill(group, material, chunk = CHUNK) {
  const kinds = new Map(), gone = [], m = new THREE.Matrix4();
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (!still(o)) return;
    const kind = kindOf(o);
    if (!kinds.has(kind)) kinds.set(kind, createPiles(chunk));
    // The number of each corner: what kind of paving it is, -1 for none; in a park, whether it is leaves.
    const piles = kinds.get(kind), extra = kind === "park" && !o.userData.leaves ? 0 : -1;
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m);
        pour(piles, o.geometry, m.premultiply(o.matrixWorld), o.material.color, extra);
      }
    } else pour(piles, o.geometry, o.matrixWorld, o.material.color, extra);
    gone.push(o);
  });
  for (const o of gone) {
    o.removeFromParent();
    o.geometry.dispose(); o.material.dispose();
    if (o.isInstancedMesh) o.dispose();
  }
  for (const [kind, piles] of kinds) {
    const mat = material(kind);
    for (const geo of piles.geometries({ extra: kind === "park" ? "pale" : "paving" })) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.role = kind === "post" ? "fitting" : kind;
      group.add(mesh);
    }
  }
  return group;
}

// A mesh as big as the map, cut into chunks that share its material. Whole triangles
// go where their middle is, a hair behind their face: a wall on the line between two
// chunks belongs to its house.
export function splitMesh(mesh, chunk = CHUNK) {
  const { geometry } = mesh, { position, normal } = geometry.attributes, index = geometry.index;
  const parts = new Map();
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    const middle = (axis) => (position[axis](a) + position[axis](b) + position[axis](c)) / 3 - normal[axis](a) * 0.01;
    const key = `${Math.floor(middle("getX") / chunk)},${Math.floor(middle("getZ") / chunk)}`;
    if (!parts.has(key)) parts.set(key, []);
    parts.get(key).push(a, b, c);
  }
  if (parts.size < 2) { mesh.userData.chunk = [...parts.keys()][0]; return [mesh]; }
  const out = [...parts].map(([key, list]) => {
    const renamed = new Map(), order = [];
    const next = list.map((k) => {
      if (!renamed.has(k)) { renamed.set(k, order.length); order.push(k); }
      return renamed.get(k);
    });
    const geo = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      const { itemSize, array } = attribute, data = new Float32Array(order.length * itemSize);
      order.forEach((k, i) => { for (let c = 0; c < itemSize; c++) data[i * itemSize + c] = array[k * itemSize + c]; });
      geo.setAttribute(name, new THREE.BufferAttribute(data, itemSize));
    }
    geo.setIndex(next);
    geo.computeBoundingSphere();
    const part = new THREE.Mesh(geo, mesh.material);
    part.userData = { ...mesh.userData, chunk: key };
    return part;
  });
  mesh.parent?.add(...out);
  mesh.removeFromParent();
  geometry.dispose();
  return out;
}
