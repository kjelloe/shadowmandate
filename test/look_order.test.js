// test/look_order.test.js — light and colour (CF-3, specs/10 5.1–5.3).
//
// The order of brightness, computed for every district, view and hour from the
// tokens and the client's own light placement; and colour kept apart: walls from
// paving, district from district, decoration from anything that carries meaning.
// What a browser really draws is measured by debugging/dbg_feel.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  rawColour, paintColour, shownColour, brightnessOf, hueOf, hueApart, colourApart, chromaOf, hexParts, shownRaw, shownPaint,
} from "../debugging/feel_lib.mjs";
import { lightFrom } from "../client/js/lighting.js";
import { azimuthFor, figureRings, RING_RADIUS, RING_TUBE } from "../client/js/scene.js";
import { FIGURE_HEIGHT } from "../client/js/asset_factory.js";
import { roadFeatures, buildBlocks, buildRoads, setTerrainTokens, TRAIT_STYLES } from "../client/js/terrain3d.js";
import { createCutaway } from "../client/js/cutaway.js";
import { createEffects } from "../client/js/effects.js";
import { cityOf, cityTokens, paler } from "../client/js/citylook.js";
import { gradeAt } from "../client/js/grade.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json");
const { terrain, marks, body, lighting, lightingDay } = tokens;
const districts = Object.entries(terrain.districtStyles);
const UP = [0, 1, 0];
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

const VIEWS = [0, 1, 2, 3].flatMap((quarter) => [["night", lighting], ["day", lightingDay]].map(([hour, light]) => ({
  name: `view ${quarter}, ${hour}`, quarter, dark: hour === "night" ? 1 : 0, light, angles: lighting, azimuth: azimuthFor(quarter), place: lightFrom,
})));
// The two walls a camera on a diagonal sees.
const facing = ({ azimuth }) => [[Math.sign(Math.sin(azimuth)), 0, 0], [0, 0, Math.sign(Math.cos(azimuth))]];

// A wall's own colour at this hour: by day it has lost some of it (D83), at dusk nothing.
const wallColour = (style, hex, view, k = 1) => paler(rawColour(hex, k), view.light === lightingDay ? 1 - style.dayChroma : 0);

// With the curve and the grade of that district at that hour (grade.js).
const graded = (view, name) => ({ ...view, grade: gradeAt(tokens.look.grade, { [name]: 1 }, view.dark) });

// `ground`, `wall_`, `roof`: what weather leaves of each surface's colour.
function shades(plain, style, ground = 1, wall_ = 1, roof = 1) {
  const view = graded(plain, districts.find(([, s]) => s === style)[0]);
  const up = (hex, k) => brightnessOf(shownColour(rawColour(hex, k), UP, view));
  const [near, far] = facing(view);
  const wall = (hex, n) => brightnessOf(shownColour(wallColour(style, hex, view, wall_), n, view));
  // A street is one cell wide, so its ground is mixed half and half with the
  // tile under the buildings.
  const asphalt = hexParts(terrain.tiles["1"]).map((c, i) => (c + hexParts(terrain.tiles["4"])[i]) / 2);
  const coat = (hex) => Math.max(...[near, far].map((n) => brightnessOf(shownColour(paintColour(hex), n, view))));
  return {
    paving: up(style.paving[0], ground * mean(terrain.road.slabTones)),
    road: brightnessOf(shownColour(asphalt.map((c) => c * ground), UP, view)),
    walls: style.walls.map((w) => mean([wall(w, near), wall(w, far)])),
    faces: style.walls.map((w) => [wall(w, near), wall(w, far)].sort((a, b) => b - a)),
    roofs: style.walls.map((w) => brightnessOf(shownColour(wallColour(style, w, view, roof * terrain.facade.roofShade), UP, view))),
    people: Math.max(coat(body.coat), coat(body.coatDark)),
  };
}

test("paving is lightest, then road, walls and roofs, in every district, view and hour", () => {
  for (const view of VIEWS) {
    for (const [name, style] of districts) {
      const s = shades(view, style), where = `${name}, ${view.name}: ${JSON.stringify(s)}`;
      assert.ok(s.paving > s.road + 15, `paving hardly stands out from the road — ${where}`);
      assert.ok(s.paving > Math.max(...s.walls) + 15, `a wall is as light as the paving — ${where}`);
      s.walls.forEach((w, i) => assert.ok(w > s.roofs[i] + 10, `a roof as light as its walls — ${where}`));
      assert.ok(s.road > Math.max(...s.roofs), `a roof lighter than the road — ${where}`);
    }
  }
});

test("a person is at least 40 steps darker than the paving, day and night", () => {
  for (const view of VIEWS) {
    for (const [name, style] of districts) {
      const { paving, people } = shades(view, style);
      assert.ok(paving - people >= 40, `${name}, ${view.name}: paving ${paving.toFixed(0)}, coat ${people.toFixed(0)}`);
    }
  }
});

// What the surface shaders do on top (citylook.js): water darkens all ground alike and
// walls and roofs less, haze lies over everything by the same share.
test("the order and the person's contrast hold at dusk, in the rain and in the haze", () => {
  const { wet, haze } = tokens.look, dusk = tokens.lightingDusk;
  for (const quarter of [0, 1, 2, 3]) {
    for (const [hour, light, mist, dark] of [["dusk", dusk, haze.night, 0.5], ["night", lighting, haze.night, 1], ["day", lightingDay, haze.day, 0]]) {
      const view = { dark, light, angles: lighting, azimuth: azimuthFor(quarter), place: lightFrom };
      for (const [name, style] of districts) {
        for (const rain of [0, 1]) {
          const ground = 1 - wet.darker * rain * 0.75, fog = haze.most * (rain ? haze.inRain : 1), veil = hexParts(mist).map((c) => 255 * c);
          const s = shades(view, style, ground, 1 - 0.14 * rain, 1 - 0.3 * rain), where = `${name}, ${hour}, view ${quarter}, rain ${rain}: ${JSON.stringify(s)}`;
          const mean3 = (v) => v * (1 - fog) + brightnessOf(veil) * fog;
          assert.ok(mean3(s.paving) > mean3(s.road) + 10, where);
          assert.ok(mean3(s.paving) > mean3(Math.max(...s.walls)) + 5, where);
          s.walls.forEach((w, i) => assert.ok(mean3(w) > mean3(s.roofs[i]) + 6, where));
          assert.ok(mean3(s.paving) - mean3(s.people) >= 28 && (rain || mean3(s.paving) - s.people >= 40), `paving ${mean3(s.paving).toFixed(0)}, coat ${mean3(s.people).toFixed(0)} — ${where}`);
        }
      }
    }
  }
});

test("everybody's clothes are as dark as a coat, by day and night", () => {
  for (const view of VIEWS) {
    for (const [name, style] of districts) {
      const { paving } = shades(view, style);
      for (const hex of body.streetwear) {
        const shown = Math.max(...facing(view).map((n) => brightnessOf(shownColour(paintColour(hex), n, graded(view, name)))));
        assert.ok(paving - shown >= 40, `${hex} at ${shown.toFixed(0)} on ${paving.toFixed(0)}, ${name}, ${view.name}`);
      }
    }
  }
});

test("the folds keep it so: the palest is 40 steps darker than the paving, and the deepest is no black hole at night (FD-2)", () => {
  for (const view of VIEWS) {
    for (const [name, style] of districts) {
      const { paving } = shades(view, style), v = graded(view, name), as = (hex, k) => facing(view).map((n) => brightnessOf(shownColour(paintColour(hex).map((c) => c * k), n, v)));
      const rim = Math.max(...as(body.rim, 1));
      for (const [hex, cloth] of [[body.coat, "coat"], [body.coatDark, "coat"], ...body.streetwear.map((h) => [h, "street"])]) {
        const { deep, high, top, foot, behind } = body.folds[cloth], half = (top + foot) / 2;
        const pale = Math.max(...as(hex, high * half)), dark = Math.max(...as(hex, deep * foot * behind));
        assert.ok(paving - pale >= 40, `${hex}: folds ${pale.toFixed(0)}, on ${paving.toFixed(0)}, ${name}, ${view.name}`);
        assert.ok(dark > rim + 1.5, `${hex}: the depth of a fold is ${dark.toFixed(1)}, its rim ${rim.toFixed(1)}, ${name}, ${view.name}`);
      }
    }
  }
});

test("the plan's night values hold, and the two visible walls differ by about a sixth", () => {
  const night = VIEWS[0];
  for (const [name, style] of districts) {
    const s = shades(night, style);
    for (const [what, value, want] of [["paving", s.paving, 87], ["road", s.road, 53], ["walls", mean(s.walls), 53], ["roofs", mean(s.roofs), 35], ["people", s.people, 27]]) {
      assert.ok(Math.abs(value - want) <= 8, `${name}: ${what} at ${value.toFixed(0)}, the plan says ${want}`);
    }
    for (const [light, dark] of s.faces) assert.ok(Math.abs(dark / light - 0.83) < 0.06, `${name}: ${(dark / light).toFixed(2)}`);
  }
});

test("SCENE: the key light goes round with the camera", async () => {
  const size = 16, tiles = new Array(size * size).fill(3);
  const stage = await openScene({ tiles, size });
  const { camera } = stage.client.inspect();
  const keyLight = stage.scene.children.find((o) => o.isDirectionalLight);
  const seen = [];
  for (let quarter = 0; quarter < 4; quarter++) {
    for (let i = 0; i < 200; i++) stage.draw(streetView(size, { agents: [operative(8, 8)] }));
    const toCamera = camera.getWorldDirection(new THREE.Vector3()).negate();
    const at = (v) => Math.atan2(v.x, v.z);
    seen.push([at(toCamera), at(keyLight.position) - at(toCamera)]);
    stage.client.rotateBy(1);
  }
  assert.equal(new Set(seen.map(([az]) => az.toFixed(2))).size, 4, "the camera did not turn");
  for (const [, apart] of seen) {
    const degrees = (Math.atan2(Math.sin(apart), Math.cos(apart)) * 180) / Math.PI;
    assert.ok(Math.abs(degrees - lighting.key.offset) < 0.5, `the key stands ${degrees.toFixed(0)} degrees from the camera`);
  }
});

// ── Colour ─────────────────────────────────────────────────────────────────

const apart = (a, b) => hueApart(hueOf(hexParts(a)).hue, hueOf(hexParts(b)).hue);

test("walls and paving differ in hue, and paving is warmer than the road", () => {
  const warmth = (hex) => { const [r, , b] = hexParts(hex); return r / b; };
  for (const [name, style] of districts) {
    assert.equal(style.walls.length, 3, `${name}: three wall colours`);
    assert.equal(style.paving.length, 2, `${name}: two paving colours`);
    assert.ok(style.accent, `${name}: no accent`);
    assert.ok(apart(style.walls[1], style.paving[0]) >= 60, `${name}: walls and paving share a hue`);
    assert.ok(warmth(style.paving[0]) > warmth(terrain.tiles["1"]), `${name}: paving colder than the road`);
  }
});

test("any two districts can be told apart by their walls alone, day and night", () => {
  for (const view of VIEWS) {
    const shown = districts.map(([name, s]) => [name, shownColour(wallColour(s, s.walls[1], view), facing(view)[0], graded(view, name))]);
    shown.forEach(([a, p], i) => shown.slice(i + 1).forEach(([b, q]) => {
      assert.ok(colourApart(p, q) >= 0.03, `${a} and ${b} look alike in ${view.name} (${colourApart(p, q).toFixed(4)})`);
    }));
  }
});

// D83: the owner found the day walls too strong. Before, residential, commercial and port
// stood at 0.053 to 0.071; now no wall is above 0.048, and none has gone grey but
// government's. The test above keeps any two districts 0.03 apart.
const DAY_CHROMA = 0.048;
test("by day no wall is strongly coloured, and at night each keeps the colour it was given", () => {
  for (const view of VIEWS) {
    for (const [name, style] of districts) {
      for (const hex of style.walls) for (const wall of facing(view)) {
        const seen = graded(view, name), shown = chromaOf(shownColour(wallColour(style, hex, view), wall, seen)), full = chromaOf(shownColour(rawColour(hex), wall, seen));
        const where = `${name} ${hex}, ${view.name}: ${shown.toFixed(3)} of ${full.toFixed(3)}`;
        if (view.light !== lightingDay) { assert.equal(shown, full, where); continue; }
        assert.ok(shown <= DAY_CHROMA, `too strong by day — ${where}`);
        if (name !== "government") assert.ok(shown >= 0.025, `a grey city — ${where}`);
      }
    }
  }
});

test("SCENE: the paler wall reaches the buildings and the rims of their roofs, on a full day only", async () => {
  for (const [trait, name] of TRAIT_STYLES.entries()) {
    const stage = await openScene({ tiles: street(), size: SIZE, districts: { owner: new Array(SIZE * SIZE).fill(0), traits: [trait] } });
    const want = 1 - cityTokens(tokens, cityOf(4711, tokens)).terrain.districtStyles[name].dayChroma, { city } = stage.client.inspect();
    const programs = {};
    let rims = 0;
    city.group.traverse((o) => {
      if (!o.isMesh || (o.userData.role !== "mass" && !o.userData.dressing)) return;
      const shader = { ...THREE.ShaderLib.lambert, uniforms: {} };
      o.material.onBeforeCompile(shader);
      programs[o.userData.role] = shader;
      if (o.userData.dressing) for (const v of o.geometry.attributes.pale.array) { assert.ok(v === 0 || v === -1 || Math.abs(v - want) < 1e-6); if (v > 0) rims++; }
    });
    assert.ok(Math.abs(programs.mass.uniforms.cityPale.value - want) < 1e-9, `${name}: the walls`);
    assert.match(programs.mass.fragmentShader, /diffuseColor\.rgb = cityByDay\(diffuseColor\.rgb, vCityUp\.y > 0\.5 \|\| vDeck > 9\.5 \? cityPale \* \(1\.0 - cityWalls\.y\) : 1\.0 - \(1\.0 - cityPale\) \* cityWalls\.x\)/);
    assert.match(programs.fitting.vertexShader, /vPale = pale/);
    assert.match(programs.fitting.fragmentShader, /diffuseColor\.rgb = cityByDay\(diffuseColor\.rgb, vPale\)/);
    assert.equal(rims > 0, want > 0, `${name}: ${rims} corners of rims`);
    const daylight = (hour) => { stage.client.stage({ hour }); for (let i = 0; i < 80; i++) stage.draw(streetView(SIZE), 0.25); return programs.mass.uniforms.cityDaylight.value; };
    assert.ok(daylight({ dark: 0, dusk: 0 }) > 0.99, "a full day");
    assert.ok(daylight({ dark: 0.5, dusk: 1 }) < 0.01, "dusk keeps its colours");
    assert.ok(daylight({ dark: 1, dusk: 0 }) < 0.01, "night keeps its colours");
  }
});

// The stated distances. A sign must be at least 20 degrees of hue from every mark
// that has a hue. Lamps and windows are pale and mean nothing; they must differ
// from every mark by 0.06 in Oklab, three times what the eye can just tell apart.
// (The nearest is always the bone white of an unseen operative.)
const SIGN_HUE = 20, GLOW_APART = 0.06, PALE_APART = 0.03;
const FRONT_SIGNS = Object.entries(tokens.dressing.fronts.kinds).map(([kind, own]) => [`the sign of a ${kind}`, own.sign]);
const SIGNS = [
  ...districts.flatMap(([name, s]) => [...(s.neon ?? []), s.shopfront, ...(tokens.dressing.signage[name].hues ?? []).filter((hex) => hueOf(hexParts(hex)).saturation >= 0.3)].filter(Boolean).map((hex) => [`${name} sign`, hex])),
  ["roof beacon", terrain.roofDecor.beacon],
  ["tail light", body.taillight], ["port lamp", tokens.effects.ship.port], ["starboard lamp", tokens.effects.ship.starboard],
  ...tokens.dressing.vending.concat(tokens.dressing.lanterns).filter((hex) => hueOf(hexParts(hex)).saturation >= 0.3).map((hex) => ["dressing", hex]),
  ["compound screen", tokens.areaPalette.interiors.common.screen], ...tokens.dressing.holo.hues.map((hex) => ["hologram", hex]),
  ...FRONT_SIGNS.filter(([, hex]) => hueOf(hexParts(hex)).saturation >= 0.3),
];
const GLOWS = [
  ["lit window", terrain.windows.lit], ["cool window", terrain.windows.cool],
  ["warm lamp", terrain.road.lampWarm], ["cool lamp", terrain.road.lampCool],
];
// Pale lights that show their hex: head lights, stalls, lit columns, painted numbers.
const PALE = [
  ["the card of a restaurant", tokens.dressing.fronts.kinds.restaurant.paperLight], ...FRONT_SIGNS.filter(([, hex]) => hueOf(hexParts(hex)).saturation < 0.3),
  ["head light", body.headlight], ["stall", tokens.dressing.stallLight], ["column", tokens.dressing.columnLight],
  ["badge", tokens.dressing.badge], ...districts.flatMap(([name]) => (tokens.dressing.signage[name].hues ?? []).map((hex) => [`${name} light`, hex])), ["train window", tokens.traffic.train.window], ["behind a door", body.indoors],
  ["ship's engine", tokens.effects.ship.engine], ["ship's lamp", tokens.effects.ship.lamp], ["spray", tokens.effects.ship.spray.color], ["paper", tokens.effects.ship.paperColor],
  ["strip over a door", tokens.dressing.trim.hex], ["stud", tokens.dressing.stud.hex], ["compound strip", tokens.areaPalette.interiors.shop.strip], ...Object.entries(tokens.areaPalette.interiors).filter(([, own]) => own.cap).map(([kit, own]) => [`wall edge of a ${kit}`, own.cap]),
];

test("no sign or light is close to a colour that means something", () => {
  assert.ok(SIGNS.length > 6);
  for (const [mark, hex] of Object.entries(marks)) {
    const m = hueOf(hexParts(hex));
    if (m.saturation >= 0.3) {
      for (const [what, sign] of SIGNS) {
        const d = apart(sign, hex);
        assert.ok(d >= SIGN_HUE, `${what} ${sign} is ${d.toFixed(0)} degrees from the mark ${mark} ${hex}`);
      }
    }
    // These are written raw, so the screen shows them lighter than their hex.
    for (const [what, glow] of GLOWS) {
      const d = colourApart(shownRaw(glow), shownPaint(hex));
      assert.ok(d >= GLOW_APART, `${what} is ${d.toFixed(3)} from the mark ${mark}`);
    }
    for (const [what, pale] of PALE) {
      const d = colourApart(shownPaint(pale), shownPaint(hex));
      assert.ok(d >= PALE_APART, `${what} is ${d.toFixed(3)} from the mark ${mark}`);
    }
  }
});

// ── Lamps and rings ────────────────────────────────────────────────────────

test("lamps stand at one distance along a street, on alternating sides", () => {
  setTerrainTokens(terrain);
  const size = 32, tiles = new Array(size * size).fill(4);
  for (let x = 0; x < size; x++) tiles[10 * size + x] = 1;
  const { lamps } = roadFeatures(tiles, size, 4711, terrain.road);
  const line = lamps.map((l) => ({ at: l.x + 0.5 + l.dx, side: Math.sign(l.dz) })).sort((a, b) => a.at - b.at);
  assert.ok(line.length >= 20, `${line.length} lamps`);
  for (let i = 1; i < line.length; i++) {
    assert.ok(Math.abs(line[i].at - line[i - 1].at - terrain.road.lampGap) < 1e-9);
    assert.equal(line[i].side, -line[i - 1].side);
  }
  assert.ok(Math.abs(1 - terrain.road.litShare - terrain.road.blinkShare - 0.1) < 1e-9, "one lamp in ten is dead");
});

test("the operative's ring stays below his shoulders at street zoom", () => {
  const pitch = Math.PI / 4, scale = tokens.scale.figure;
  const shoulders = 0.99 * scale * Math.cos(pitch);        // the lower edge of the yoke
  for (const zoom of [1.5, 3.5, 6]) {
    const { own, npc } = figureRings(scale, zoom);
    const top = (RING_RADIUS + RING_TUBE) * own * Math.sin(pitch);
    assert.ok(top < shoulders * 0.8, `zoom ${zoom}: the ring reaches ${(top / (FIGURE_HEIGHT * scale * Math.cos(pitch))).toFixed(2)} of him`);
    assert.ok(npc < own, "his own ring is the bigger one");
  }
  assert.ok(figureRings(scale, 30).own > figureRings(scale, 3.5).own, "zoomed out the ring has to grow");
});

// ── What the tokens promise must reach the meshes ──────────────────────────

const SIZE = 16;
function street() {
  const tiles = new Array(SIZE * SIZE).fill(4);
  for (let x = 0; x < SIZE; x++) tiles[8 * SIZE + x] = 1;
  return tiles;
}

test("the drawn city wears its district: roofs under their walls, paving in the district's colour", () => {
  setTerrainTokens(terrain);
  TRAIT_STYLES.forEach((name, trait) => {
    const style = terrain.districtStyles[name], here = { owner: new Array(SIZE * SIZE).fill(0), traits: [trait] };
    const mass = buildBlocks(street(), SIZE, 4711, here).children.find((m) => m.userData.role === "mass");
    const { normal, color } = mass.geometry.attributes;
    let roof = 0, wall = 0;
    for (let i = 0; i < color.count; i++) {
      if (normal.getY(i) > 0.5) roof = Math.max(roof, color.getX(i)); else wall = Math.max(wall, color.getX(i));
    }
    assert.ok(roof < wall * 0.7, `${name}: the lightest roof ${roof.toFixed(3)}, the lightest wall ${wall.toFixed(3)}`);
    const paved = buildRoads(street(), SIZE, 4711, here);
    for (const [role, hex] of [["pavement", style.paving[0]], ["frontage", style.paving[1]]]) {
      const got = paved.children.find((m) => m.userData.role === role).geometry.attributes.color;
      hexParts(hex).forEach((want, i) => assert.ok(Math.abs(got.array[i] - want) < 1e-6, `${name}: ${role} is not ${hex}`));
    }
  });
});

test("SCENE: everybody on foot stands on a patch of shade", async () => {
  const stage = await openScene({ tiles: new Array(SIZE * SIZE).fill(3), size: SIZE });
  const shades = (view) => {
    stage.draw(view);
    let n = 0;
    stage.scene.traverseVisible((o) => { if (o.isMesh && o.material.alphaMap && o.geometry.type === "CircleGeometry") n += o.isInstancedMesh ? o.count : 1; });
    return n;
  };
  assert.equal(shades(streetView(SIZE)), 0);
  assert.equal(shades(streetView(SIZE, {
    agents: [operative(4, 4)], civilians: [{ id: 1, x: 5, y: 4, offX: 0, offY: 0, facing: 0, fleeing: 0 }],
  })), 2);
});

test("SCENE: the street lamps' light fades by day", async () => {
  const stage = await openScene({ tiles: street(), size: SIZE });
  const glow = () => {
    let sum = 0;
    stage.scene.traverse((o) => { if (o.isInstancedMesh && o.material.alphaMap && o.userData.role !== "shade") sum += o.material.opacity; });
    return sum;
  };
  const settle = (night) => { for (let i = 0; i < 80; i++) stage.draw(streetView(SIZE, { night }), 0.25); return glow(); };
  const night = settle(true), day = settle(false);
  assert.ok(night > 0, "no lamp shines at night");
  assert.ok(Math.abs(day / night - terrain.road.dayGlow) < 0.02, `by day ${(day / night).toFixed(2)} of it is left`);
});

test("SCENE: lamp heads and windows are dimmed by day, and come back at night", async () => {
  const stage = await openScene({ tiles: street(), size: SIZE });
  const read = () => {
    let windows = null, heads = [];
    stage.scene.traverse((o) => {
      if (o.isMesh && o.material.userData?.windows) windows = o.material.emissiveIntensity;
      if (o.isInstancedMesh && o.geometry.type === "BoxGeometry" && Math.abs(o.geometry.parameters.width - 0.055) < 1e-9 && o.material.isMeshBasicMaterial) {
        for (let i = 0; i < o.count; i++) heads.push(brightnessOf(Array.from(o.instanceColor.array.slice(i * 3, i * 3 + 3))));
      }
    });
    return { windows, heads: mean(heads) };
  };
  const settle = (night) => { for (let i = 0; i < 80; i++) stage.draw(streetView(SIZE, { night }), 0.25); return read(); };
  const night = settle(true), day = settle(false), again = settle(true);
  assert.equal(night.windows, 1);
  assert.ok(Math.abs(day.windows - terrain.windows.dayGlow) < 0.01, `windows at ${day.windows} by day`);
  assert.ok(day.heads < night.heads * 0.75, `lamp heads ${night.heads.toFixed(0)} by night, ${day.heads.toFixed(0)} by day`);
  assert.ok(Math.abs(again.windows - 1) < 0.01 && Math.abs(again.heads - night.heads) < 1);
});

test("SCENE: smoke is cut away round the operative even where no building hides him", async () => {
  const stage = await openScene({ tiles: street(), size: SIZE, districts: { owner: new Array(SIZE * SIZE).fill(0), traits: [TRAIT_STYLES.indexOf("industrial")] } });
  const radii = (role) => {
    let out = null;
    stage.scene.traverse((o) => {
      const smoke = !!o.userData.plumes;
      if (role === "smoke" ? !smoke : o.userData.role !== "mass") return;
      const shader = { ...THREE.ShaderLib.lambert, uniforms: {} };
      o.material.onBeforeCompile(shader);
      out = shader.uniforms.cutRadii.value.y;
    });
    return out;
  };
  stage.draw(streetView(SIZE));
  assert.equal(radii("smoke"), 0, "nobody to see, nothing to cut");
  for (let i = 0; i < 60; i++) stage.draw(streetView(SIZE, { agents: [operative(8, 8)] }));
  assert.ok(Math.abs(radii("smoke") - tokens.cutaway.dither) < 1e-9);
  assert.notEqual(radii("mass"), null);
});

test("the cut-away thins out toward its rim instead of ending at a line", () => {
  assert.ok(tokens.cutaway.dither >= tokens.cutaway.clear * 2, "hardly any room to thin out in");
  const material = {};
  createCutaway(tokens.cutaway).patch(material);
  const shader = { uniforms: {}, ...THREE.ShaderLib.lambert };
  material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /cutShare = 1\.0 - smoothstep\(cutRadii\.x/);
  assert.match(shader.fragmentShader, /cutShare > cutGrain\(gl_FragCoord\.xy\)\) discard/, "the share is not what decides");
});

test("SCENE: smoke fades out round the operative; only what is solid is cut grain by grain", async () => {
  const stage = await openScene({ tiles: street(), size: SIZE, districts: { owner: new Array(SIZE * SIZE).fill(0), traits: [TRAIT_STYLES.indexOf("industrial")] } });
  const cutOf = (pick) => {
    let shader = null;
    stage.scene.traverse((o) => {
      if (shader || !o.isMesh || !pick(o)) return;
      shader = { ...THREE.ShaderLib.lambert, uniforms: {} };
      o.material.onBeforeCompile(shader);
    });
    return shader.fragmentShader;
  };
  const smoke = cutOf((o) => o.userData.plumes);
  const wall = cutOf((o) => o.userData.role === "mass");
  assert.match(smoke, /diffuseColor\.a \*= 1\.0 - cutShare/);
  assert.doesNotMatch(smoke, /discard/, "a grainy rim on something that could simply be thinner");
  assert.ok(smoke.indexOf("vec4 diffuseColor") < smoke.indexOf("diffuseColor.a *="), "three.js moved the colour below the hook");
  assert.match(wall, /cutGrain\(gl_FragCoord\.xy\)\) discard/);
});

test("SCENE: a sign's light is opened with the sign, a lamp's with its post", async () => {
  const stage = await openScene({ tiles: street(), size: SIZE, districts: { owner: new Array(SIZE * SIZE).fill(0), traits: [TRAIT_STYLES.indexOf("commercial")] } });
  for (let i = 0; i < 60; i++) stage.draw(streetView(SIZE, { agents: [operative(8, 8)] }));
  const { city } = stage.client.inspect(), radii = {};
  stage.scene.traverse((o) => {
    if (!["sign", "fitting"].includes(o.userData.role) || !o.material.onBeforeCompile) return;
    const shader = { ...THREE.ShaderLib[o.material.isMeshBasicMaterial ? "basic" : "lambert"], uniforms: {} };
    o.material.onBeforeCompile(shader);
    if (o.userData.role === "sign") radii.sign = shader.uniforms.cutRadii;
    else if (shader.uniforms.cutRadii?.value.y < 0.2) radii.post = shader.uniforms.cutRadii;
  });
  assert.ok(radii.sign.value.y > 0 && radii.post.value.y > 0, "nothing is open");
  for (const [name, mesh] of Object.entries(city.glow.parts)) {
    const { uniforms, vertexShader } = mesh.material;
    assert.equal(uniforms.cutRadii, radii.sign, `${name}: a hole of its own`);
    assert.equal(uniforms.cutPostRadii, radii.post, `${name}: lamps`);
    assert.match(vertexShader, /float shine\(\) \{ return .*\* cutLeft\(glowAt\.xyz, glowWall\.w,/, `${name} shines on`);
    assert.match(vertexShader, /vShine = glowShine \* shine\(\)/);
  }
  const lamps = city.emitters.filter((e) => e.post).length, marked = city.glow.parts.halo.geometry.attributes.glowWall.array.filter((v, i) => i % 4 === 3 && v === 1).length;
  assert.ok(lamps > 0 && lamps < city.emitters.length);
  assert.equal(marked, lamps);
});

test("SCENE: the halo of a sign hangs in front of all of it, and one behind its house stays there", async () => {
  const stage = await openScene({ tiles: street(), size: SIZE, districts: { owner: new Array(SIZE * SIZE).fill(0), traits: [TRAIT_STYLES.indexOf("commercial")] } });
  const { halo } = stage.client.inspect().city.glow.parts;
  const [, base, more] = halo.material.vertexShader.match(/mv\.z \+= ([\d.]+) \+ \(dot\(glowWall\.xy, glowToward\) < 0\.0 \? 0\.0 : ([\d.]+) \* \(glowShape\.y \+ glowWall\.z\)\)/).map(Number);
  // A board `width` to each side and `tall` up and down comes toward the camera by half of
  // the one and 0.71 of the other (45 degrees round, 45 down).
  for (const [width, tall] of [[0.42, 0.07], [0.22, 0.12], [0, 0.35], [0.45, 0.075]]) assert.ok(base + more * (width + tall) > 0.5 * width + 0.71 * tall + 0.05, `${width} by ${tall}`);
});

test("SCENE: a tent on open ground is two people high and opens in front of the operative", async () => {
  const stage = await openScene({ tiles: new Array(SIZE * SIZE).fill(3), size: SIZE });
  stage.draw(streetView(SIZE, { agents: [operative(7, 7)], hq: { cellX: 8, cellY: 8 }, rivalHqs: [{ cellX: 4, cellY: 4 }] }));
  const person = FIGURE_HEIGHT * tokens.scale.figure, [own] = stage.people("agent");
  for (const role of ["ownHq", "rivalHq"]) {
    const [camp] = stage.people(role), cloth = 0.62 * camp.scale.y / person;      // the top of the tent; the masts stand higher
    assert.ok(cloth > 1.6 && cloth < 2.3, `${role}: ${cloth.toFixed(1)} people`);
    camp.traverse((o) => {
      if (!o.isMesh) return;
      const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
      o.material.onBeforeCompile(shader);
      assert.match(shader.fragmentShader, /cutShare/, `${role} covers him`);
      own.traverse((p) => assert.ok(!p.isMesh || p.material !== o.material, "the operative is cut away with it"));
    });
  }
});

test("the arcs over somebody stunned can be seen at street zoom", () => {
  const strokes = [], light = { push: (x, y, z, hex, share, wide, long, turn, more) => { if (more?.hard) strokes.push([2 * wide, 2 * long]); } };
  createEffects(tokens.effects).arcs({ x: 3, y: 0, z: 3 }, 5000, light);
  const pixel = 3.5 / 1280;                         // the usual zoom on a desktop window
  assert.ok(strokes.length >= 6, `${strokes.length} strokes`);
  for (const [wide, long] of strokes) assert.ok(wide >= 4 * pixel && long >= 20 * pixel, `${(wide / pixel).toFixed(1)} by ${(long / pixel).toFixed(0)} pixels`);
});
