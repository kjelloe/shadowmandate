// client/js/trafficview.js — the traffic as it is drawn (CF-4, S15). traffic.js says
// where every car is; here they get bodies, lamps, a shade on the road, and climb over
// whoever is DRAWN in their way. Three draw calls for all cars, two for the trains.
//
// FOG: a car is scenery and goes where the timetable says. The only people it knows of
// are those this frame has drawn, which are those the view holds.

import * as THREE from "three";
import { buildProcedural } from "./asset_factory.js";
import { resolveVisual } from "./asset_resolver.js";
import { hexRgb, paintTopAt } from "./terrain3d.js";
import { transitLanes } from "./models.js";
import { trafficRounds, trafficFleet, carAt, trainAt, TRAIN } from "./traffic.js";
import { bakeStill } from "./bake.js";

export const VEHICLES = ["hoverCar", "hoverVan", "hoverPod"];

// A vehicle of the manifest as one geometry with the colours of its parts; `coach` is 1
// where the paint of the single car goes.
const bodies = new Map();
export function vehicleGeometry(manifest, role) {
  if (bodies.has(role)) return bodies.get(role);
  const { key, entry } = resolveVisual(manifest, role), group = buildProcedural(key);
  const position = [], normal = [], color = [], coach = [], v = new THREE.Vector3();
  group.scale.setScalar(entry.scale);
  group.updateMatrixWorld(true);
  const turn = new THREE.Matrix3();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, own = geo.attributes.color, tint = o.name === "tint", c = o.material.color;
    turn.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < geo.attributes.position.count; i++) {
      v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(o.matrixWorld); position.push(v.x, v.y, v.z);
      v.fromBufferAttribute(geo.attributes.normal, i).applyMatrix3(turn).normalize(); normal.push(v.x, v.y, v.z);
      if (tint) color.push(1, 1, 1); else if (own) color.push(own.getX(i), own.getY(i), own.getZ(i)); else color.push(c.r, c.g, c.b);
      coach.push(tint ? 1 : 0);
    }
  });
  const geometry = new THREE.BufferGeometry();
  for (const [name, list, width] of [["position", position, 3], ["normal", normal, 3], ["color", color, 3], ["coach", coach, 1]]) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, width));
  }
  geometry.computeBoundingBox();
  bodies.set(role, geometry);
  return geometry;
}

const paintOf = (hex) => new THREE.Color().setRGB(...hexRgb(hex));
const MOST = 40;                         // cars of one kind in one picture

export function createTrafficView({ tiles, size, seed, tokens, manifest, patch, patchStill }) {
  const T = tokens.traffic, group = new THREE.Group();
  const rounds = trafficRounds(tiles, size, seed);
  const cars = trafficFleet(rounds, seed, { share: T.share, shapes: VEHICLES.length, paints: T.paints.length });
  for (const c of cars) { c.lift = 0; c.now = {}; }
  const paints = T.paints.map(paintOf), body = tokens.body;
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float coach;")
      .replace("#include <color_vertex>", "#include <color_vertex>\nvColor.xyz = mix(color, vColor.xyz, coach);");
  };
  material.customProgramCacheKey = () => "vehicle";
  patch?.(material);
  const kinds = cars.length ? VEHICLES.map((role) => {
    // The geometry belongs to the page, not to this city: a copy is what may be freed.
    const mesh = new THREE.InstancedMesh(vehicleGeometry(manifest, role).clone(), material, MOST);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
    mesh.userData.role = role; mesh.userData.live = true;
    mesh.frustumCulled = false; mesh.count = 0;
    group.add(mesh);
    return { mesh, half: mesh.geometry.boundingBox.max.z };
  }) : [];

  const lanes = transitLanes(tiles, size, 8);
  const train = lanes.length ? buildTrain(T.train, lanes.length * TRAIN.cars) : null;
  if (train) group.add(train, bakeStill(buildRail(lanes, T.train, tiles, size), (kind) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true }); patchStill?.(m, kind); return m; }));

  const at = new THREE.Matrix4(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), quat = new THREE.Quaternion(), turn = new THREE.Euler(0, 0, 0, "YXZ");
  const counts = [0, 0, 0];
  return {
    group, cars, lanes,
    // `people`: Map of who was drawn this frame ({ x, y, z }); `glow`, `shade`: sprite
    // batches; `near`: cells from the focus that can be in the picture.
    frame({ tick, dt, dark, focus, near, people, groundAt, glow, shade, lamps, wet = 0, toward = { x: 0, z: 1 } }) {
      counts.fill(0);
      for (const car of cars) {
        const c = carAt(car, tick, car.now);
        if (Math.abs(c.x - focus.x) > near || Math.abs(c.z - focus.z) > near) { car.lift = 0; continue; }
        const kind = kinds[car.shape], i = counts[car.shape];
        if (i >= MOST) continue;
        counts[car.shape]++;
        let over = 0;
        const sx = Math.sin(c.heading), sz = Math.cos(c.heading);
        for (const p of people.values()) {
          const dx = p.x - c.x, dz = p.z - c.z, along = dx * sx + dz * sz, side = Math.abs(dx * sz - dz * sx);
          // He is under the car, or will be in half a second.
          if (side < 0.13 && along > -0.3 && along < 0.3 + c.speed * 0.5) over = 1;
        }
        car.lift += (over * T.climb - car.lift) * (1 - Math.exp(-dt / 0.13));
        const ground = groundAt(c.x, c.z), ride = ground + T.hover + car.lift + 0.004 * Math.sin(tick * 0.21 + car.sway * 40);
        turn.set(c.braking ? 0.035 : c.speed < 0.95 ? -0.03 : 0, c.heading, 0);
        at.compose(pos.set(c.x, ride, c.z), quat.setFromEuler(turn), one);
        kind.mesh.setMatrixAt(i, at);
        kind.mesh.setColorAt(i, paints[car.paint]);
        shade.push(c.x, ground + 0.006, c.z, T.shade, 0.55, 0.085, 0.21, c.heading, { flat: true });
        if (!lamps) continue;
        const bright = 0.18 + 0.82 * dark, h = kind.half, y = ride + 0.04, red = T.tail.strength * (c.braking ? T.tail.brake : 1) * bright;
        for (const side of [-0.033, 0.033]) {
          const ox = sz * side, oz = -sx * side;
          glow.push(c.x + sx * h + ox, y, c.z + sz * h + oz, body.headlight, T.head.strength * bright, T.head.radius);
          glow.push(c.x - sx * h + ox, y + 0.005, c.z - sz * h + oz, body.taillight, red, T.tail.radius);
        }
        const pool = h + T.head.reach * 0.85;
        // Over the stripes and lines it falls on, or they would lie in it dark.
        glow.push(c.x + sx * pool, Math.max(ground + 0.008, paintTopAt({ tiles, size }, c.x + sx * h, c.z + sz * h) + 0.003), c.z + sz * pool, body.headlight, T.head.pool * dark, 0.13, T.head.reach, c.heading, { flat: true });
        if (wet > 0.05 && dark > 0.05) {
          // His lamps in the wet road, drawn out toward the camera wherever he drives.
          const { long, wide, share } = T.wet, turned = Math.atan2(toward.x, toward.z), off = y - ground + long * 0.3;
          for (const [end, hex, bright_] of [[1, body.headlight, T.head.strength], [-1, body.taillight, red]]) for (const side of [-0.033, 0.033]) {
            glow.push(c.x + end * sx * h + sz * side + toward.x * off, ground + 0.009, c.z + end * sz * h - sx * side + toward.z * off, hex, bright_ * share * wet * dark, wide, long, turned, { flat: true, wet: true });
          }
        }
        const back = h + 0.08;
        glow.push(c.x - sx * back, ground + 0.008, c.z - sz * back, body.taillight, red * 0.35 * dark, 0.1, 0.12, c.heading, { flat: true });
      }
      kinds.forEach(({ mesh }, k) => {
        mesh.count = counts[k]; mesh.visible = counts[k] > 0;
        if (counts[k]) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
      });
      if (!train) return;
      let n = 0;
      lanes.forEach((lane, index) => {
        for (const t of trainAt(tick, lane, index)) {
          if (Math.abs(t.x - focus.x) > near + 1 || Math.abs(t.z - focus.z) > near + 1) continue;
          turn.set(0, t.heading, 0);
          at.compose(pos.set(t.x, TRAIN.high, t.z), quat.setFromEuler(turn), one);
          train.setMatrixAt(n++, at);
          if (!lamps || !(t.first || t.last)) continue;
          const s = t.first ? 0.29 : -0.29;
          glow.push(t.x + Math.sin(t.heading) * s, TRAIN.high + 0.07, t.z + Math.cos(t.heading) * s, t.first ? body.headlight : body.taillight, 0.8, t.first ? 0.16 : 0.08);
        }
      });
      train.count = n; train.visible = n > 0;
      if (n) train.instanceMatrix.needsUpdate = true;
    },
  };
}

const add = (group, geometry, hex, x, y, z) => {
  const m = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: paintOf(hex) }));
  m.position.set(x, y, z);
  group.add(m);
};
// One car of the train, hung over its beam. Windows on both sides are lit.
function buildTrain(cfg, most) {
  const position = [], normal = [], color = [], glowing = [], v = new THREE.Vector3();
  const put = (w, h, l, y, hex, lit = 0, z = 0) => {
    const g = new THREE.BoxGeometry(w, h, l).toNonIndexed(), c = lit ? new THREE.Color(hex) : paintOf(hex);
    for (let i = 0; i < g.attributes.position.count; i++) {
      v.fromBufferAttribute(g.attributes.position, i); position.push(v.x, v.y + y, v.z + z);
      v.fromBufferAttribute(g.attributes.normal, i); normal.push(v.x, v.y, v.z);
      color.push(c.r, c.g, c.b); glowing.push(lit);
    }
  };
  put(0.15, 0.10, 0.57, 0.075, cfg.body); put(0.13, 0.03, 0.54, 0.138, cfg.beam); put(0.09, 0.03, 0.5, 0.012, cfg.beam);
  put(0.153, 0.012, 0.572, 0.04, cfg.band);
  for (let i = -3; i <= 3; i++) put(0.154, 0.042, 0.055, 0.092, cfg.window, 1, i * 0.075);
  const geometry = new THREE.BufferGeometry();
  for (const [name, list, width] of [["position", position, 3], ["normal", normal, 3], ["color", color, 3], ["glowing", glowing, 1]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, width));
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float glowing; varying float vGlowing;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlowing = glowing;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vGlowing;")
      .replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, diffuseColor.rgb, vGlowing);\n#include <opaque_fragment>");
  };
  material.customProgramCacheKey = () => "train";
  const mesh = new THREE.InstancedMesh(geometry, material, most);
  mesh.userData.role = "train"; mesh.userData.live = true;
  mesh.frustumCulled = false; mesh.count = 0;
  return mesh;
}
// A post of four legs with braces between them; it stands on the kerb line, outside the 0.2 ring.
export const RAIL_HALF = 0.055, POST_HALF = 0.03;
function lattice(group, box, cfg, x, z) {
  const h = POST_HALF, floors = 5, up = TRAIN.high / floors;
  for (const sx of [-h, h]) for (const sz of [-h, h]) add(group, box(0.01, TRAIN.high, 0.01), cfg.beam, x + sx, TRAIN.high / 2, z + sz);
  add(group, box(2 * h + 0.02, 0.03, 2 * h + 0.02), cfg.beam, x, 0.05, z);
  const long = Math.hypot(up, 2 * h), lean = Math.atan2(2 * h, up);
  for (let i = 0; i < floors; i++) for (const s of [-1, 1]) {
    const a = box(0.007, long, 0.007), b = box(0.007, long, 0.007), way = i % 2 ? 1 : -1;
    a.rotateZ(way * lean); b.rotateX(way * lean);
    add(group, a, cfg.tie, x, (i + 0.5) * up, z + s * h); add(group, b, cfg.tie, x + s * h, (i + 0.5) * up, z);
  }
}
// The beam and what carries it: a post on the kerb every other cell with an arm over
// the road, never on a cell's middle and never on a junction.
function buildRail(lanes, cfg, tiles, size) {
  const group = new THREE.Group(), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const road = (x, y) => x >= 0 && y >= 0 && x < size && y < size && (tiles[y * size + x] === 1 || tiles[y * size + x] === 6);
  lanes.forEach((lane) => {
    const { dx, dy, len } = lane;
    for (let i = 0; i < len; i++) {
      const x = lane.x + dx * i, y = lane.y + dy * i;
      // Two girders with ties between them, no wider than the train that runs on them.
      for (const side of [-1, 1]) add(group, box(dx || 0.016, 0.042, dy || 0.016), cfg.beam, x + 0.5 + dy * side * RAIL_HALF, TRAIN.high - 0.022, y + 0.5 + dx * side * RAIL_HALF);
      for (let k = 0; k < 5; k++) { const along = (k + 0.5) / 5 - 0.5; add(group, box(dx ? 0.022 : 2 * RAIL_HALF, 0.012, dy ? 0.022 : 2 * RAIL_HALF), k ? cfg.tie : cfg.band, x + 0.5 + dx * along, TRAIN.high - 0.012, y + 0.5 + dy * along); }
      if (i % 2 || road(x + dy, y + dx) || road(x - dy, y - dx)) continue;
      lattice(group, box, cfg, x + 0.5 + dy * 0.36, y + 0.5 + dx * 0.36);
      for (const up of [0.052, 0.1]) add(group, box(dy ? 0.38 : 0.02, 0.014, dx ? 0.38 : 0.02), cfg.beam, x + 0.5 + dy * 0.18, TRAIN.high - up, y + 0.5 + dx * 0.18);
      for (const at of [0.1, 0.2]) add(group, box(0.012, 0.05, 0.012), cfg.tie, x + 0.5 + dy * at, TRAIN.high - 0.076, y + 0.5 + dx * at);
    }
  });
  return group;
}
