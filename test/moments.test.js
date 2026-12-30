// test/moments.test.js — the dropship, a shot, what it leaves (NV-5; specs/11; S15).

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createEffects } from "../client/js/effects.js";
import { createHandLayer } from "../client/js/handlayer.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { ship, bursts } = tokens.effects, lamp = tokens.look.lamps.warm.glow;
const SOUTH = { x: 0, z: 1 }, DRY = { wet: 0, toward: SOUTH }, WET = { wet: 1, toward: SOUTH };      // and `water`, below
function batch() {
  const all = [];
  return { all, push(x, y, z, hex, share, wide, long = wide, turn = 0, more = {}) { if (share > 0.002) all.push({ x, y, z, hex, share, wide, long, turn, ...more }); } };
}
const near = (a, b) => Math.abs(a - b) < 1e-6;

const hovering = { x: 5, z: 5, height: 0.9, floor: 0.03, turn: 0, hover: true };
function shipAt(ground, { still = false, now = 5000, at = hovering } = {}) {
  const light = batch(), dust = batch(), shade = batch(), water = batch();
  createEffects(tokens.effects, { still }).ship({ ...at, ground: { ...ground, water } }, now, light, dust, shade);
  return { light: light.all, dust: dust.all, water: water.all };
}

test("the ship's light is cold and has an edge, and lies in the wet street under it", () => {
  const dry = shipAt(DRY).light, column = dry.filter((p) => p.hex === ship.lamp && !p.flat && p.x === 5 && p.z === 5);
  assert.ok(column.length >= 5);
  const down = [...column].sort((a, b) => b.y - a.y);
  down.slice(1).forEach((p, i) => assert.ok(p.wide > down[i].wide, "a cone opens downward"));
  const lying = dry.filter((p) => p.flat && [ship.lamp, ship.pale].includes(p.hex)), [edge] = lying.filter((p) => p.hard), middle = lying.find((p) => p.hex === ship.pale), round = lying.find((p) => !p.hard && p.hex === ship.lamp);
  assert.ok(edge && middle.wide < round.wide * 0.7, "pale in the middle, coloured outside, with an edge");
  assert.ok(lying.reduce((n, p) => n + p.share, 0) < 0.35, "the street is lost under it");
  assert.ok(Math.max(...column.map((p) => p.wide)) < round.wide * 0.6, "the column is narrower than the pool");
  assert.equal(shipAt(DRY).water.length, 0, "a dry street is no mirror");
  // A mirror image begins as far toward the camera as the light is high, and is drawn out from there.
  const image = shipAt(WET).water;
  assert.ok(image.length === 2 && image.every((p) => p.wet && p.flat && p.hex === ship.engine && near(p.z - (5 - 0.03), hovering.height - hovering.floor + p.long * 0.3) && p.long > p.wide));
});

test("it sweeps paper off a dry street and spray off a wet one, and nothing under reduced motion", () => {
  const paper = (o) => o.dust.filter((p) => p.hex === ship.paperColor), spray = (o) => o.light.filter((p) => p.hex === ship.spray.color);
  const dry = shipAt(DRY), wet = shipAt(WET), still = shipAt(DRY, { still: true });
  assert.ok(paper(dry).length >= 3 && !spray(dry).length);
  assert.ok(spray(wet).length >= 6 && !paper(wet).length);
  assert.deepEqual([paper(still).length, spray(still).length, still.dust.length], [0, 0, 0]);
  // Outward: the same scrap is further off a little later.
  const far = (now) => paper(shipAt(DRY, { now })).map((p) => Math.hypot(p.x - 5, p.z - 5)), [before, after] = [far(5000), far(5030)];
  assert.ok(Math.max(...before) < 1.4 && before.length === after.length && before.filter((r, i) => after[i] > r).length >= before.length - 1, `${before} then ${after}`);
  assert.ok(!paper(shipAt(DRY, { at: { ...hovering, height: 3 } })).length, "from high above it moves nothing");
});

// ── A shot ─────────────────────────────────────────────────────────────────

const places = { "agent:0": { x: 2, y: 0.03, z: 2 }, "rival:1": { x: 4, y: 0.03, z: 2 } }, placeOf = (key) => places[key] ?? null;
function fire(event, { ground = DRY, still = false, ages = [10] } = {}) {
  const scene = new THREE.Scene(), out = [], burst = [], water = batch(), hand = createHandLayer(scene, tokens, { still, light: { push: (...a) => out.at(-1).light.push(...a) }, effects: { burst: (kind, at) => burst.push({ kind, ...at }) } });
  hand.shot({ hit: 0, ...event }, { by: "agent:0", target: "rival:1", from: null, spot: { x: 4, y: 0.03, z: 2 } }, 1000);
  for (const age of ages) {
    const light = batch();
    out.push({ light });
    hand.draw(1000 + age, { me: null, aims: [], pixel: 0.005, placeOf, ground: { ...ground, water } });
    out.at(-1).lines = scene.children.filter((o) => o.isMesh && o.visible && o.scale.x > 1).map((o) => ({ color: `#${o.material.color.getHexString().toUpperCase()}`, wide: o.scale.y, opacity: o.material.opacity, from: o.position.x - o.scale.x / 2, adds: o.material.blending === THREE.AdditiveBlending }));
    out.at(-1).lit = scene.children.filter((o) => o.isPointLight && o.intensity > 0);
  }
  return { frames: out.map((o) => ({ ...o, light: o.light.all })), burst, water: water.all };
}

test("a shot is a white core in the lamps' colour, and goes on saying who fired", () => {
  const { frames: [first, late] } = fire({ hit: 1 }, { ages: [5, tokens.shot.lineMs - 5] }), [core, glow] = [...first.lines].sort((a, b) => a.wide - b.wide);
  assert.equal(first.lines.length, 2);
  const white = new THREE.Color(core.color);
  assert.ok(Math.min(white.r, white.g, white.b) > 0.8, `the core is ${core.color}`);
  assert.equal(glow.color, lamp.toUpperCase(), "its falloff is the lamps'");
  assert.ok(glow.adds && !core.adds, "light, not a plank");
  assert.ok(glow.wide > core.wide * 2 && glow.opacity < 0.5);
  for (const { lines, light } of [first, late]) {
    for (const l of lines) assert.ok(l.from > 2.05 && l.from < 2.2, "it begins at his weapon");
    // Whatever shines near him leaves his body to be seen.
    for (const p of light.filter((q) => !q.flat && Math.hypot(q.x - 2, q.z - 2) < 0.2)) assert.ok(p.share * p.wide < 0.06, JSON.stringify(p));
  }
});

test("on a wet street the flash lies in the street too, toward the camera", () => {
  const seen = (ground, more) => fire({ hit: 1 }, { ground, ...more }).water;
  assert.equal(seen(DRY).length, 0);
  const [image, ...more] = seen(WET);
  assert.ok(!more.length && image.wet && image.flat && image.hex === tokens.shot.flash && image.long > image.wide);
  assert.ok(near(image.z - 2.021, 0.124 + image.long * 0.3));
  assert.equal(seen(WET, { still: true }).length, 0);
});

test("where it lands: a puff for a hit as well, and a mark that is gone in seconds", () => {
  for (const hit of [0, 1]) {
    const { burst } = fire({ hit }, { ages: [10, 100, 400] });
    assert.deepEqual(burst.map((b) => b.kind).sort(), [hit ? "hit" : "miss", "mark", "puff"].sort(), "once each");
    assert.ok(burst.find((b) => b.kind === "mark").y < 0.05, "a mark lies on the ground");
    const [puff, mark] = ["puff", "mark"].map((k) => burst.find((b) => b.kind === k));
    // A sprite faces the camera, so its lower half leans toward it: at its widest it must still be behind his legs.
    const leans = (size) => size * Math.SQRT1_2;
    assert.ok(mark.z - puff.z > leans(bursts.puff.size * 3.5) && Math.abs(mark.x - puff.x) < 1e-6, "its dust stands before his legs");
    if (hit) {
      const effects = createEffects(tokens.effects), light = batch(), b = burst.find((o) => o.kind === "hit");
      effects.burst("hit", b, 1000); effects.draw(1010, light, batch());
      const [flash] = light.all.filter((p) => !p.hard), sparks = light.all.filter((p) => p.hard);
      assert.ok(mark.z - flash.z > leans(flash.wide), "the flash of a hit washes out his legs");
      assert.ok(sparks.length > 5 && sparks.every((p) => Math.abs(p.z - mark.z) < 0.03), "the sparks fly from him");
    }
  }
  assert.ok(bursts.mark.seconds >= 2 && bursts.mark.seconds <= 6);
  for (const still of [false, true]) {
    const effects = createEffects(tokens.effects, { still }), shown = (now) => { const dust = batch(), light = batch(); effects.draw(now, light, dust); assert.equal(light.all.length, 0); return dust.all; };
    effects.burst("mark", { x: 4, y: 0.03, z: 2 }, 1000);
    const [soon] = shown(1100), [later] = shown(1000 + bursts.mark.seconds * 700);
    assert.ok(soon.flat && soon.share > later.share && later.share > 0, "it does not fade");
    assert.equal(shown(1000 + bursts.mark.seconds * 1000 + 1).length, 0, "it stays and tells of a fight nobody saw");
  }
});

test("SCENE: in the rain ship and shot are seen in the street, in the dry they are not", async () => {
  const SIZE = 16, stage = await openScene({ tiles: new Array(SIZE * SIZE).fill(1), size: SIZE });
  const view = streetView(SIZE, { agents: [operative(6, 6, { drawn: 3, aim: [] })] });
  // Flat lights of this colour in the picture: they lie on the ground.
  const lying = (hex) => {
    const { r, g, b } = new THREE.Color(hex), want = [r, g, b].map((v) => v.toFixed(3)).join();
    let n = 0;
    stage.scene.traverseVisible((o) => {
      const { sprite_shine: shine, sprite_shape: shape } = o.geometry?.attributes ?? {};
      if (shine) for (let i = 0; i < o.geometry.instanceCount; i++) if (shape.getW(i) % 2 === 1 && [shine.getX(i), shine.getY(i), shine.getZ(i)].map((v) => v.toFixed(3)).join() === want) n++;
    });
    return n;
  };
  const seen = (rain) => {
    stage.client.stage({ hour: { dark: 0, dusk: 0 }, rain });
    for (let i = 0; i < 80; i++) stage.draw(view, 0.25);
    stage.client.drawDropship({ offsetCells: 0, height: 0.9, phase: "hover" }, { x: 6, y: 6 });
    stage.client.shot({ type: "shotFired", agentId: 0, slot: 2, fromX: 6 * 256 + 128, fromY: 6 * 256 + 128, cellX: 8, cellY: 6, hit: 0, targetAgentId: -1 }, view);
    stage.draw(view, 0.02);
    return [lying(ship.engine), lying(tokens.shot.flash)];
  };
  assert.deepEqual(seen(0), [0, 1]);
  assert.deepEqual(seen(1), [2, 2], "in the batch that glow.js breaks up on the ground");
});
