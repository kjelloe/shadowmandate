// client/js/cityscape.js — the whole standing city as one thing (S12, S15): ground,
// buildings, dressing, signs, light, air and traffic, built from tiles, seed and
// districts, and driven by a clock, an hour, a weather and a place to look at. The
// diorama and the title picture both use it, so the title cannot promise another city.
//
// IT IS NEVER HANDED A VIEW. `sites`: where jobs are, which is the city's plan and the same for everybody; whose job is where is not in it. The one thing it learns of people is where this frame has
// drawn them (`people`), so that cars climb over them.

import * as THREE from "three";
import { buildGround, buildBlocks, buildClutter, buildRoads, buildParks, createSurface, surfaceHeightAt, roadFeatures, lampReach, parkPlacements, looseIn, TRAIT_STYLES, SHEET_SLOTS, SLOT_TEX, WIN_TEX, DARK_UV, baysOn, paintOf, setTerrainTokens } from "./terrain3d.js";
import { bakeStill, splitMesh } from "./bake.js";
import { createCityLook, cityOf, cityTokens, lampMap, mistMap, WALL_KINDS } from "./citylook.js";
import { dressingPlan, buildDressing, buildFoot } from "./dressing.js";
import { createGlow, createSprites } from "./glow.js";
import { createAtmosphere } from "./atmosphere.js";
import { createTrafficView, vehicleGeometry, VEHICLES } from "./trafficview.js";
import { massIndex } from "./cutaway.js";
import { roadworkPlan, buildRoadwork } from "./roadwork.js";
import { capShape, frameShape, manySided, patchShape } from "./housetops.js";
import { outShape, footShape, outAt } from "./fronts.js";
import { FACES as SIDES, addRelief, hungOn, showRelief } from "./relief.js";

const painted = (geometry, hex) => {
  const c = new THREE.Color(hex), g = geometry.clone(), { color, coach } = g.attributes;
  for (let i = 0; i < color.count; i++) if (coach.getX(i) > 0.5) color.setXYZ(i, c.r, c.g, c.b);
  return g;
};

const FACES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const onStreet = (tiles, size, x, z) => x >= 0 && z >= 0 && x < size && z < size && [1, 6].includes(tiles[z * size + x]);

// The lit windows of the lower two storeys over a street, read off the walls as they were built, so that
// nothing shines in the water or on the pavement before a dark wall: [{ x, y, z, wall, wide, warm, first, pane }]. `pane`:
// its place on the sheet, from which citylook.js and glow.js both work out whether somebody is at home.
export function litWindows(masses, tiles, size, storey) {
  const out = [], SLOTS = SHEET_SLOTS, slot = (v) => ((Math.floor(v * SLOTS + 1e-4) % SLOTS) + SLOTS) % SLOTS;
  for (const { geometry, material } of masses) {
    const { position: at, normal, uv } = geometry.attributes, sheet = material.emissiveMap?.image.data;
    if (!sheet) continue;
    // Four corners to a stretch of wall: two below, two above (buildFacade in terrain3d.js).
    for (let i = 0; i + 3 < at.count; i += 4) {
      const dx = Math.round(normal.getX(i)), dz = Math.round(normal.getZ(i)), low = at.getY(i), bays = Math.round((uv.getX(i + 1) - uv.getX(i)) * SLOTS);
      if (dx + dz === 0 || bays < 1 || low < storey * 0.9 || low > storey * 2.2) continue;
      const [ax, az, bx, bz] = [at.getX(i), at.getZ(i), at.getX(i + 1), at.getZ(i + 1)];
      if (!onStreet(tiles, size, Math.floor((ax + bx) / 2 - dx * 0.02) + dx, Math.floor((az + bz) / 2 - dz * 0.02) + dz)) continue;
      const row = slot((uv.getY(i) + uv.getY(i + 2)) / 2);
      let first = true;
      for (let k = 0; k < bays; k++) {
        const o = ((row * SLOT_TEX + SLOT_TEX / 2) * WIN_TEX + slot(uv.getX(i) + (k + 0.5) / SLOTS) * SLOT_TEX + SLOT_TEX / 2 - 3) * 4, t = (k + 0.5) / bays;
        if (sheet[o + 3] < 255) continue;
        out.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, y: low + storey * 0.52, wall: [dx, dz], wide: Math.hypot(bx - ax, bz - az) / bays, warm: sheet[o] > sheet[o + 2], first,
          pane: [Math.floor((uv.getX(i) + (k + 0.5) / SLOTS) * SLOTS), Math.floor(((uv.getY(i) + uv.getY(i + 2)) / 2) * SLOTS)] });
        first = false;
      }
    }
  }
  return out;
}

// A window that a board hangs over lights nothing. `signs`: of dressing.js's plan.
const FLAT = ["grand", "banner", "screen"];
export function uncovered(windows, signs) {
  const boards = signs.filter((s) => FLAT.includes(s.kind)).map((s) => ({ ...s, halfWide: (s.wide ?? s.count * s.cell) / 2, halfHigh: (s.high ?? s.cell) / 2 }));
  return windows.filter(({ x, y, z, wall: [dx, dz] }) => !boards.some((s) => s.nx === dx && s.nz === dz && Math.abs(y - s.y) < s.halfHigh
    && Math.abs(dx ? z - s.z : x - s.x) < s.halfWide && Math.abs(dx ? x - s.x : z - s.z) < 0.1));
}

// A window of a floor that stands out stands out with it.
export function onFront(w, outs) {
  const [nx, nz] = w.wall, t = outAt(outs.filter((o) => o.nx === nx && o.nz === nz && Math.abs(nx ? w.x - o.x : w.z - o.z) < 0.01), nx ? w.z : w.x, w.y);
  return t ? { ...w, x: w.x + nx * t.by, z: w.z + nz * t.by } : w;
}

// What lights the ground: the lamps, a little from every lit window near it, and what falls out from under a floor or a canopy (`bases`, fronts.js).
export function lightsOf(lamps, windows, bases, { look, terrain, dressing }) {
  const { reach, warm, cool, rooms, spill = 1 } = look.lamps;
  const posts = lamps.filter((l) => l.state !== "off").map((l) => { const { ax, az } = lampReach(l); return { x: l.x + 0.5 + l.dx + ax, z: l.y + 0.5 + l.dz + az, reach, blinks: { blinkA: "A", blinkB: "B" }[l.state], cool: !l.warm, ...(l.warm ? warm : cool) }; });
  const panes = windows.filter((w) => w.y < 2 * terrain.facade.storey).map(({ x, z, wall: [dx, dz], wide, warm: w }) => {
    const hx = dz ? wide * 0.35 : 0, hz = dx ? wide * 0.35 : 0;
    return { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, reach: rooms.reach, core: w ? rooms.core : cool.core, strength: rooms.strength * spill };
  });
  const { depth } = dressing, under = bases.map(({ a, c, tone, strength }) => ({ x0: Math.min(a.x, c.x), x1: Math.max(a.x, c.x), z0: Math.min(a.z, c.z), z1: Math.max(a.z, c.z), reach: depth.reach, core: depth.tones[tone], strength: strength * spill }));
  return [posts, [...panes, ...under]];
}
// And the same windows as they stand in wet ground.
const inWater = (windows, { look, terrain }) => windows.map(({ x, y, z, wall, wide, warm, first, pane }) => ({ pane, far: !first, x, y, z, wall, tall: 0.06, radius: 0.06, width: Math.min(0.08, wide * 0.25), floor: 0.045,
  color: warm ? look.glow.rooms.warm : terrain.windows.cool, strength: look.glow.rooms.strength }));

// The bins before the houses, as buildBlocks sets them out (terrain3d.js).
const standingBins = (decor) => decor.filter((d) => d.kind === "bin").map((d) => ({ kind: "bin", x: d.x + 0.5 + (d.dirX ? d.dirX * (d.wall + 0.04) : d.along), z: d.y + 0.5 + (d.dirZ ? d.dirZ * (d.wall + 0.04) : d.along), turn: d.dirX ? Math.PI / 2 : 0 }));

// What dressing.js needs of the tokens, in one place.
function dressingTokens({ terrain, dressing, traffic, look }) {
  return { ...dressing, relief: terrain.relief, door: terrain.facade.door, styles: terrain.districtStyles, walls: terrain.walls, beacon: terrain.roofDecor.beacon,
    lampWarm: look.lamps.warm.glow, lampCool: look.lamps.cool.glow, storey: terrain.facade.storey, paints: traffic.paints };
}

// `cutWalls` opens buildings when one hides him, `cutThings` opens everything else
// round him at all times, `cutPosts` a lamp post only right in front of him (cutaway.js).
export function buildCity({ tiles, size, seed, districts = null, sites = null, tokens: plain, manifest, cutWalls = null, cutThings = null, cutPosts = null, cutSmoke = cutThings, still = false }) {
  // What this city is like, of all it could be (CV-1).
  const tokens = cityTokens(plain, cityOf(seed, plain)), { terrain } = tokens;
  setTerrainTokens(terrain);
  const look = createCityLook(tokens.look), noise = look.uniforms.cityNoise.value;
  const group = new THREE.Group(), surface = createSurface(tiles, size, seed, districts);
  const groundAt = (x, z) => surfaceHeightAt(surface, x, z);
  const windowed = [], houses = [];

  const thing = (material, more) => { cutThings?.patch(material); return look.patch(material, "thing", more); };
  const surfaceOf = { paint: "ground", park: "thing" };
  const bake = (part) => bakeStill(part, (kind) => {
    if (kind === "sign") { const m = new THREE.MeshBasicMaterial({ vertexColors: true }); cutThings?.patch(m); return m; }
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    if (kind === "post") { cutPosts?.patch(m); return look.patch(m, "thing"); }
    return surfaceOf[kind] === "ground" ? look.patch(m, "ground") : thing(m, { mist: kind === "park" });
  });

  const ground = buildGround(tiles, size, seed);
  look.patch(ground.material, "ground");
  group.add(ground);
  splitMesh(ground);

  const blocks = buildBlocks(tiles, size, seed, districts), boxes = blocks?.userData.boxes ?? [], decor = blocks?.userData.decor ?? [];
  // Whatever only stands there is poured into a few meshes at the end, all together.
  const standing = new THREE.Group();
  group.add(standing);
  const lit = litWindows(blocks?.children.filter((o) => o.userData.role === "mass") ?? [], tiles, size, terrain.facade.storey);
  if (blocks) {
    standing.add(blocks);
    for (const mesh of blocks.children.filter((o) => o.userData.role === "mass")) {
      const { material } = mesh, style = material.userData.style;
      cutWalls?.patch(material);
      look.patch(material, "mass", { kind: WALL_KINDS[terrain.districtStyles[style]?.facade] ?? 0, pale: 1 - (terrain.districtStyles[style]?.dayChroma ?? 1) });
      if (material.userData.windows) windowed.push(material);
      houses.push(...splitMesh(mesh));
    }
  }
  const parks = buildParks(tiles, size, seed, districts);
  if (parks) standing.add(parks);
  const roads = buildRoads(tiles, size, seed, districts);
  if (roads) {
    standing.add(roads);
    for (const mesh of roads.children.filter((o) => ["pavement", "frontage"].includes(o.userData.role))) { look.patch(mesh.material, "ground"); splitMesh(mesh); }
  }
  const features = roadFeatures(tiles, size, seed, terrain.road);
  if (terrain.roadwork) standing.add(buildRoadwork(roadworkPlan({ tiles, size, districts }, features, terrain.roadwork), groundAt, terrain.roadwork.colors));
  const cfg = dressingTokens(tokens);
  const plan = dressingPlan({ tiles, size, seed, districts, blocks: { instances: boxes, decor }, roads: features, sites, groundAt }, cfg);
  const clutter = buildClutter(tiles, size, seed, plan.yard);
  if (clutter) standing.add(clutter);
  bake(standing);

  // The shape of the houses, once it is known what hangs on them and stands on them.
  const tops = [...new Map(boxes.filter((b) => b.cap).map((b) => [b.cap, b]))].map(([cap, b]) => ({ b, draw: (put) => capShape(cap, terrain.relief, put) }));
  const frames = [...new Map(boxes.filter((b) => b.hall).map((b) => [b.hall, b]))].map(([hall, b]) => ({ b, draw: (put) => frameShape(hall, plan.posts, cfg.frames, terrain.relief.shades, put) }));
  const out = plan.outs.map((t) => ({ b: t.b, draw: (put) => outShape(t, { seed, upper: terrain.facade.frontTones[1] }, terrain.relief.shades, put) })), feet = [...plan.feet.map((t) => ({ b: t.b, draw: (put) => footShape(t, terrain.relief.shades, put) })), ...plan.patches.map((t) => ({ b: t.b, draw: (put) => patchShape(t, put) }))];
  addRelief(houses, { instances: boxes, details: feet, shapes: [...tops, ...frames, ...out, ...boxes.filter((b) => b.cut).map((b) => ({ b, draw: (put) => manySided(b, terrain.relief, terrain.facade.storey, put) }))], size, plan: plan.roofs, pads: plan.pads, things: plan.roof, hung: hungOn(plan, decor, terrain.facade, terrain.facade.storey), storey: terrain.facade.storey, darkUv: DARK_UV,
    colourOf: paintOf, facadeOf: (b, side) => baysOn(b, SIDES[side]) }, terrain.relief);
  const windows = uncovered(lit, plan.signs).map((w) => onFront(w, plan.outs));
  look.lampsOf(lampMap(...lightsOf(features.lamps, windows, plan.light, tokens), 0, 0, size, size));
  // Low mist lies in parks and in the port, on open ground and in the streets alike.
  const green = new Set(parkPlacements(tiles, size, seed, districts).map((p) => p.y * size + p.x)), { park, port } = tokens.look.mist;
  look.mistOf(mistMap((x, z) => (green.has(z * size + x) ? park : TRAIT_STYLES[districts?.traits?.[districts.owner[z * size + x]]] === "port" ? port : 0), size, size, (x, z) => tiles[z * size + x] === 10));
  const glowClock = { glowTick: { value: 0 }, glowNight: { value: 1 }, glowStill: { value: still ? 1 : 0 }, glowPixel: { value: 0 } };
  const dressed = buildDressing(plan, cfg, { storey: terrain.facade.storey, uniforms: glowClock, look: tokens.look,
    patchThing: thing, patchSign: (m) => cutThings?.patch(m), vehicle: (shape, hex) => painted(vehicleGeometry(manifest, VEHICLES[shape]), hex) });
  group.add(dressed.group);
  const foot = buildFoot(boxes, tiles, size, groundAt, tokens.look.foot_shade, [...plan.front, ...plan.kerb, ...plan.yard, ...standingBins(decor), ...looseIn(tiles, size, seed, terrain.clutter?.density ?? 0.55, plan.yard).map((c) => ({ kind: c.kind, x: c.x + 0.5 + c.dx, z: c.y + 0.5 + c.dz, turn: c.rot }))]);
  if (foot) group.add(foot);

  const glow = createGlow([...dressed.emitters, ...inWater(windows, tokens)], { ...tokens.look.glow, life: tokens.look.windowLife }, noise, { things: cutThings, posts: cutPosts, water: look.uniforms.cityMist.value });
  group.add(glow.group);
  const air = createAtmosphere(tokens.look, noise, { still });
  group.add(air.group);
  const litGlass = [...plan.glazing, ...plan.roof.filter((t) => t.lit)], litBelow = (t) => (litGlass.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < 1.1) ? 0.34 : 0.16);
  air.setPlumes([
    ...plan.vents.map((v) => ({ ...v, stack: 0 })),
    ...(blocks?.userData.smoke ?? []).map((s) => ({ ...s, stack: 1 })),
    // A flue on a roof lets out steam, less than a stack and all the time.
    ...plan.roof.filter((t) => t.kind === "flue").map((t) => ({ x: t.x, y: t.y + 0.24, z: t.z, phase: t.v, stack: 0.4, lit: litBelow(t) })),
  ], (m) => cutSmoke?.patch(m));
  const traffic = createTrafficView({ tiles, size, seed, tokens, manifest, patch: thing, patchStill: (m, kind) => (kind === "sign" ? cutThings?.patch(m) : thing(m)) });
  group.add(traffic.group);
  const light = createSprites(480, { noise, water: look.uniforms.cityMist.value }), shade = createSprites(96, { additive: false });
  group.add(light.mesh, shade.mesh);

  let level = { lamps: true };
  return {
    group, surface, look, glow, air, traffic, plan, windowed, windows, light, shade, groundAt,
    mass: boxes.length ? massIndex(boxes, size) : null,
    roads: roads?.userData ?? {}, emitters: dressed.emitters,
    // How much of it is drawn: 0, 1 or 2 (quality.js).
    setLevel(l, { rain = true } = {}) {
      level = { lamps: l > 0 };
      // The signs stand still and the light of roofs and ledges goes before anything else does.
      look.setRich(l > 1);
      showRelief(houses, l > 0);
      look.showMist(l > 0);
      glow.show({ halos: l > 0, mirrors: l > 0, far: l > 1, wide: l < 2, rich: l > 1 });
      glowClock.glowStill.value = still || l < 2 ? 1 : 0;
      air.show({ rainShare: rain ? [0.3, 0.55, 1][l] : 0, litters: l > 0 });
      if (air.plumes) air.plumes.visible = l > 0;
    },
    // Before the people of this frame are drawn: sprites start empty.
    begin() { light.clear(); shade.clear(); },
    // After them. `pixel`: cells to a pixel of the page, `dot`: to one of the canvas. `state`: { tick, dt, dark, dusk, wet, rain, focus, toward, tilt, span, pixel, dot, near, people, air (Color) }.
    frame(s) {
      const time = (s.tick % 36000) / 10;
      look.frame({ time, dark: s.dark, dusk: s.dusk, wet: s.wet, rain: s.rain, focus: s.focus, toward: s.toward, span: s.span, pixel: s.pixel, still });
      glow.frame({ tick: Math.max(0, s.tick % 36000), dark: s.dark, wet: s.wet, toward: s.toward, tilt: s.tilt, still: glowClock.glowStill.value > 0.5 });
      glowClock.glowTick.value = s.tick % 36000; glowClock.glowNight.value = s.dark; glowClock.glowPixel.value = s.dot;
      air.frame({ time, rain: s.rain, focus: s.focus, span: s.span, pixel: s.pixel, light: s.air, dark: s.dark });
      traffic.frame({ tick: s.tick, dt: s.dt, dark: s.dark, focus: s.focus, near: s.near, people: s.people, groundAt, glow: light, shade, lamps: level.lamps, wet: s.wet, toward: s.toward });
      light.toward(s.toward);
      light.send(); shade.send();
    },
    free() {
      const once = new Set();
      group.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        if (o.isInstancedMesh) o.dispose();
        if (once.has(o.material)) return;
        once.add(o.material);
        for (const v of Object.values(o.material)) if (v?.isTexture) v.dispose();
        o.material.dispose();
      });
      look.free();
      group.removeFromParent();
    },
  };
}
