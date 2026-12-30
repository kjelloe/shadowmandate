// test/traffic.test.js — vehicles on the streets (CF-4, specs/10 3.5).
//
// Nobody steers these cars and none of them looks at another, so everything that would
// look like a crash, a jam or a jump has to be impossible by construction. It is
// checked on whole cities over whole timetables.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { trafficRounds, trafficFleet, carAt, trainAt, LANE, CYCLE, TRAIN } from "../client/js/traffic.js";
import { transitLanes } from "../client/js/models.js";
import { createTrafficView } from "../client/js/trafficview.js";
import { createSurface, roadFeatures, setTerrainTokens, surfaceHeightAt } from "../client/js/terrain3d.js";
import { setStyleTokens } from "../client/js/asset_factory.js";
import { makeWorld } from "./helpers.js";
import { json, openScene, operative, streetView, at } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json");
const CITY = [4711, 90210, 1000].map((seed) => {
  const world = makeWorld({ seed }), tiles = Array.from(world.map.cells), size = world.size;
  const rounds = trafficRounds(tiles, size, seed);
  return { seed, tiles, size, rounds, cars: trafficFleet(rounds, seed, { share: tokens.traffic.share, shapes: 3, paints: 6 }) };
});
const road = ({ tiles, size }, x, y) => x >= 0 && y >= 0 && x < size && y < size && [1, 6].includes(tiles[y * size + x]);
const places = (city, tick) => city.cars.map((c) => carAt(c, tick));

test("every street has traffic, about as much as the plan asks for", () => {
  for (const city of CITY) {
    assert.ok(city.cars.length >= 90 && city.cars.length <= 160, `${city.seed}: ${city.cars.length} cars, the plan says about 100`);
    // Twenty places on the lanes: seconds from one car to the next, both ways together.
    const cells = city.tiles.map((t, i) => [i % city.size, Math.floor(i / city.size), t])
      .filter(([x, y, t]) => t === 1 && (road(city, x - 1, y) && road(city, x + 1, y)) !== (road(city, x, y - 1) && road(city, x, y + 1)));
    const spots = Array.from({ length: 20 }, (_, i) => cells[Math.floor(((i + 0.5) / 20) * cells.length)]);
    const passed = new Map(spots.map((_, i) => [i, 0])), inside = new Set();
    const ticks = 6000;
    for (let t = 0; t < ticks; t += 2) {
      places(city, t).forEach((c, k) => spots.forEach(([x, y], i) => {
        const here = Math.floor(c.x) === x && Math.floor(c.z) === y, key = `${i}:${k}`;
        if (here && !inside.has(key)) { inside.add(key); passed.set(i, passed.get(i) + 1); } else if (!here) inside.delete(key);
      }));
    }
    const mean = [...passed.values()].reduce((a, b) => a + b, 0) / spots.length, every = ticks / 10 / mean;
    assert.ok(every >= 8 && every <= 14, `${city.seed}: a car each ${every.toFixed(1)} s`);
    assert.ok([...passed.values()].filter((n) => !n).length <= 1, `${city.seed}: streets nobody drives in`);
  }
});

test("no two cars come near each other, wait inside one another or meet in a junction", () => {
  for (const city of CITY) {
    for (let t = 0; t < 10000; t += 7) {
      const now = places(city, t + 0.5);
      const junctions = new Map();
      now.forEach((a, i) => {
        const x = Math.floor(a.x), y = Math.floor(a.z);
        const both = (road(city, x - 1, y) || road(city, x + 1, y)) && (road(city, x, y - 1) || road(city, x, y + 1));
        if (both) {
          assert.ok(!junctions.has(`${x},${y}`), `${city.seed}, tick ${t}: two cars in the junction ${x},${y}`);
          junctions.set(`${x},${y}`, i);
        }
        for (let j = i + 1; j < now.length; j++) {
          const b = now[j], dx = a.x - b.x, dz = a.z - b.z;
          if (Math.abs(dx) > 0.5 || Math.abs(dz) > 0.5) continue;
          const apart = Math.hypot(dx, dz), sameWay = Math.cos(a.heading - b.heading) > 0.5;
          assert.ok(apart >= (sameWay ? 0.4 : 2 * LANE - 0.01), `${city.seed}, tick ${t}: ${apart.toFixed(2)} cells apart`);
        }
      });
    }
  }
});

test("cars stay on the road, never jump, and stand at a red light", () => {
  for (const city of CITY) {
    let stood = 0, seen = 0;
    const last = city.cars.map(() => null);
    for (let t = 0; t < 3000; t++) {
      places(city, t).forEach((c, i) => {
        assert.ok(road(city, Math.floor(c.x), Math.floor(c.z)), `${city.seed}: off the road at ${c.x.toFixed(2)},${c.z.toFixed(2)}`);
        if (last[i]) assert.ok(Math.hypot(c.x - last[i][0], c.z - last[i][1]) <= 0.1001, `${city.seed}: a jump`);
        last[i] = [c.x, c.z];
        seen++; if (c.speed < 0.02) stood++;
      });
    }
    assert.ok(stood / seen > 0.05 && stood / seen < 0.6, `${city.seed}: standing ${(100 * stood / seen).toFixed(0)}% of the time`);
  }
});

test("a timetable closes on itself, and everybody works out the same one", () => {
  const [city] = CITY;
  for (const round of city.rounds) assert.equal(round.period % CYCLE, 0);
  assert.deepEqual(trafficRounds(city.tiles, city.size, city.seed), city.rounds);
  const far = 28 * 864000;
  for (const c of city.cars.slice(0, 20)) {
    const a = { ...carAt(c, 1234.25) }, b = { ...carAt(c, 1234.25 + c.round.period * 40) };
    assert.ok(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z - b.z) < 1e-6);
    assert.ok(Number.isFinite(carAt(c, far).x));
  }
  // A map without streets, or with one street and nowhere to turn off it.
  assert.deepEqual(trafficRounds(new Array(256).fill(4), 16, 1), []);
  const one = new Array(256).fill(4);
  for (let x = 0; x < 16; x++) one[7 * 16 + x] = 1;
  const [round] = trafficRounds(one, 16, 1);
  assert.ok(round.period > 0 && round.period % CYCLE === 0);
});

test("a train a minute over each avenue, on it from end to end", () => {
  const [city] = CITY, lanes = transitLanes(city.tiles, city.size, 8);
  assert.ok(lanes.length > 0);
  lanes.forEach((lane, i) => {
    let ticks = 0;
    for (let t = 0; t < TRAIN.every; t++) {
      const cars = trainAt(t, lane, i);
      if (cars.length) ticks++;
      for (const c of cars) assert.equal(city.tiles[Math.floor(c.z) * city.size + Math.floor(c.x)], 6, "off its rail");
    }
    assert.ok(ticks > 0 && ticks < TRAIN.every, `lane ${i}: ${ticks} of ${TRAIN.every} ticks`);
  });
});

// ── In the real scene ──────────────────────────────────────────────────────

const SIZE = 24;
const avenue = () => { const t = new Array(SIZE * SIZE).fill(4); for (let x = 0; x < SIZE; x++) t[10 * SIZE + x] = 1; return t; };

test("SCENE: FOG — a car climbs over somebody it can be seen climbing over, and over nobody else", async () => {
  const tiles = avenue(), stage = await openScene({ tiles, size: SIZE });
  const { city } = stage.client.inspect(), [car] = city.traffic.cars;
  assert.ok(car, "no car to watch");
  // A tick at which the car drives in the middle of the map, and somebody under it.
  let tick = 0;
  while (!(Math.abs(carAt(car, tick).x - 12) < 0.05)) tick++;
  const c = carAt(car, tick), here = { id: 5, x: Math.round(c.x * 256), y: Math.round(c.z * 256), facing: 0, state: 1, detection: 0 };
  const own = operative(12, 12);
  const highest = (rivals) => {
    for (let i = 0; i < 40; i++) stage.draw(streetView(SIZE, { tick, agents: [own], rivals }));
    return Math.max(...stage.cars().map((p) => p.y));
  };
  const empty = highest([]), over = highest([here]), gone = highest([]);
  assert.ok(over > empty + tokens.traffic.climb * 0.8, `it drove through him: ${over} against ${empty}`);
  assert.ok(Math.abs(gone - empty) < 0.01, "it still climbs over somebody the view no longer holds");
});

test("SCENE: FOG — the traffic is the same whatever the view holds", async () => {
  const at_ = async (more) => {
    const stage = await openScene({ tiles: avenue(), size: SIZE });
    const seen = [];
    for (let tick = 700; tick < 1300; tick++) {
      stage.draw(streetView(SIZE, { tick, agents: [operative(12, 12)], ...more }), 0.1);
      seen.push(...stage.cars().map((p) => [p.x, p.z]));
    }
    return seen;
  };
  const plain = await at_({});
  assert.ok(plain.length > 0);
  assert.deepEqual(await at_({ rivals: [{ id: 5, x: at(3), y: at(3), facing: 0, state: 1, detection: 2 }],
    patrols: [{ id: 1, x: 5, y: 5, offX: 0, offY: 0, facing: 0, alerted: 1 }], districts: [{ id: 0, trait: 0, heatBand: 2 }] }), plain);
});

test("SCENE: on a tall phone every car inside the picture is drawn", async () => {
  const tiles = new Array(SIZE * SIZE).fill(4);
  for (let i = 0; i < SIZE; i++) for (const k of [4, 12, 20]) { tiles[k * SIZE + i] = 1; tiles[i * SIZE + k] = 1; }
  const stage = await openScene({ tiles, size: SIZE, width: 390, height: 844 });
  const { city, camera } = stage.client.inspect(), v = new Vector3();
  let inside = 0;
  for (let tick = 0; tick < 1200; tick += 12) {
    stage.draw(streetView(SIZE, { tick, agents: [operative(12, 12)] }));
    camera.updateMatrixWorld();
    const wanted = city.traffic.cars.filter((c) => { v.set(c.now.x, 0.05, c.now.z).project(camera); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1; }).length;
    const drawn = stage.cars().filter((p) => { v.copy(p).setY(0.05).project(camera); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1; }).length;
    assert.equal(drawn, wanted, `tick ${tick}`);
    inside += wanted;
  }
  assert.ok(inside > 20, "hardly a car to look at");
});

test("headlights fall on the stripes and lines of the road, not under them", () => {
  setStyleTokens(tokens); setTerrainTokens(tokens.terrain);
  let stripes = 0, highest = 0;
  for (const { tiles, size, seed } of CITY) {
    const surface = createSurface(tiles, size, seed, null), groundAt = (x, z) => surfaceHeightAt(surface, x, z), manifest = json("client/assets/metadata/asset_manifest.json");
    const view = createTrafficView({ tiles, size, seed, tokens, manifest }), { reach } = tokens.traffic.head, none = { push() {} };
    const lines = new Map();
    for (const m of roadFeatures(tiles, size, seed, tokens.terrain.road).markings) { const key = m.y * size + m.x; if (!lines.has(key)) lines.set(key, []); lines.get(key).push([m.x + 0.5 + (m.axis ? m.lane : m.along), m.y + 0.5 + (m.axis ? m.along : m.lane), m.h + 0.004, m.crossing]); }
    for (let tick = 0; tick < 1200; tick += 60) {
      const pools = [], glow = { push(x, y, z, hex, share, wide, long, turn, more) { if (more?.flat && !more.wet && long === reach) pools.push({ x, y, z, turn, wide }); } };
      view.frame({ tick, dt: 0.1, dark: 1, focus: { x: size / 2, z: size / 2 }, near: size, people: new Map(), groundAt, glow, shade: none, lamps: true });
      assert.ok(pools.length > 40);
      for (const p of pools) {
        const [sx, sz] = [Math.sin(p.turn), Math.cos(p.turn)], cells = new Set([-1, -0.5, 0, 0.5, 1].map((k) => Math.floor(p.z + sz * reach * k) * size + Math.floor(p.x + sx * reach * k)));
        highest = Math.max(highest, p.y);
        for (const cell of cells) for (const [x, z, top, crossing] of lines.get(cell) ?? []) {
          const [dx, dz] = [x - p.x, z - p.z];
          if (Math.abs(dx * sx + dz * sz) > reach * 0.95 || Math.abs(dx * sz - dz * sx) > p.wide) continue;
          if (crossing) stripes++;
          assert.ok(p.y > top, `light at ${p.y.toFixed(3)} under paint at ${top.toFixed(3)}, at ${x},${z}`);
        }
      }
    }
  }
  assert.ok(stripes > 150, `${stripes} stripes in the light`);
  assert.ok(highest < 0.08, "over people's boots");
});
