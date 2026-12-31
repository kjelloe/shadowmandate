// test/room_behind_menu.test.js — the room behind the menu (IN-5, S15): a picture that costs less than the street it
// stands for, leaves nothing behind, gives the street back at once, and tells what goes on at the door meanwhile.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { json, openScene, operative, streetView } from "./feel_scene.js";
import { ROOMS, ROOM_KINDS } from "../client/js/roombuild.js";
import { ROOM_ROLES, heartOf, outlineOf, placeRoom } from "../client/js/rooms.js";
import { buildProcedural, setStyleTokens } from "../client/js/asset_factory.js";
import { buildingRole } from "../client/js/models.js";
import { AT_DOOR, createDoorWatch } from "../client/js/controls.js";
import { isAside, pictureShift } from "../client/js/panes.js";
import { gradeAt } from "../client/js/grade.js";
import { lightFrom } from "../client/js/lighting.js";
import { brightnessOf, colourApart, onScreen, paintColour, shownColour, shownPaint } from "../debugging/feel_lib.mjs";

const tokens = json("client/assets/metadata/style_tokens.json"), manifest = json("client/assets/metadata/asset_manifest.json");
setStyleTokens(tokens);
const SIZE = 24, tiles = Array.from({ length: SIZE * SIZE }, (_, i) => (i % 6 === 0 || Math.floor(i / SIZE) % 6 === 0 ? 1 : 4));
const inside = (kind, more = {}) => streetView(SIZE, { agents: [operative(12, 12, { id: 5, state: 4, insideBuildingId: 3, ...more })], inside: { id: 3, kind, districtId: 0, agentId: 5 } });
const opened = async (size = {}) => {
  const stage = await openScene({ tiles, size: SIZE, ...size }), { renderer, rooms, scene } = stage.client.inspect(), drawn = [], real = renderer.render.bind(renderer);
  renderer.render = (what, by) => { drawn.push(what); real(what, by); };
  stage.client.setQuality("medium");
  return { ...stage, renderer, rooms, street: scene, drawn, last: () => drawn.at(-1) };
};
const meshes = (group) => { const out = []; group.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };

test("every kind of house one can go into has a room, and the manifest has it", () => {
  const kinds = json("data/buildings/payloads.json"), seen = [0, 1, 2, 3].map(buildingRole);
  assert.ok(Object.keys(kinds).length > 0);
  assert.equal(new Set(seen).size, 4);
  for (const role of seen) {
    assert.ok(ROOMS[role], role);
    assert.ok(manifest.rooms[ROOM_ROLES[role]], ROOM_ROLES[role]);
  }
  assert.deepEqual([Object.keys(ROOM_ROLES).sort(), Object.values(ROOM_ROLES).sort()], [[...seen].sort(), Object.keys(manifest.rooms).sort()], "and no room that nobody can be in");
  assert.deepEqual([...ROOM_KINDS].sort(), [...seen].sort());
});

test("the room is drawn instead of the street, and the street again in the very next frame", async () => {
  const s = await opened(), view = inside(0);
  s.draw(view);
  assert.ok(s.last() === s.street);
  assert.equal(s.client.showRoom("informant"), true);
  assert.equal(s.client.showRoom("informant"), false, "the same room twice is one room");
  s.drawn.length = 0;
  s.draw(view);
  assert.ok(s.drawn.length === 1 && s.drawn[0] === s.rooms.scene, "the street costs nothing while it is hidden");
  s.client.showRoom(null);
  s.draw(view);
  assert.ok(s.last() === s.street);
});

test("the street goes on under the room: whoever walks there has got on when he comes out", async () => {
  const s = await opened(), at = (x) => ({ ...inside(1), patrols: [{ id: 1, x, y: 12, offX: 0, offY: 0, facing: 0, alerted: 0, disabled: 0 }] });
  s.client.showRoom("market");
  for (let i = 0; i < 40; i++) s.draw(at(6), 0.1);
  const before = s.client.figureOnScreen("patrol:1").feet.sx;
  for (let i = 0; i < 40; i++) s.draw(at(8), 0.1);
  assert.notEqual(Math.round(s.client.figureOnScreen("patrol:1").feet.sx), Math.round(before));
});

test("fifty visits leave no geometry and no texture behind", async () => {
  const s = await opened(), { memory } = s.renderer.info;
  const visit = (n) => { const kind = ROOM_KINDS[n % ROOM_KINDS.length]; s.client.showRoom(kind); s.draw(inside(0)); const most = memory.geometries; s.client.showRoom(null); s.draw(inside(0)); return most; };
  for (let i = 0; i < 5; i++) visit(i);
  const { geometries, textures } = memory;
  let most = 0;
  for (let i = 0; i < 50; i++) most = Math.max(most, visit(i));
  assert.ok(most > geometries + 10, "the count sees a room at all");
  assert.deepEqual([memory.geometries, memory.textures], [geometries, textures]);
  assert.equal(s.rooms.scene.children.length, 3, "its three lights");
});

test("a room is cheap: under 40 meshes with both people, from each of the four sides, on a tall phone", async () => {
  const s = await opened({ width: 390, height: 844 });
  for (const kind of ROOM_KINDS) {
    s.client.showRoom(kind);
    for (let turn = 0; turn < 4; turn++) {
      s.draw(inside(0));
      const { calls } = s.renderer.info.render;
      assert.ok(calls > 5 && calls <= 40, `${kind}: ${calls}`);
      s.client.rotateBy(1);
      for (let i = 0; i < 12; i++) s.draw(inside(0), 0.2);
    }
  }
});

test("the walls on the camera's side are put away, two and two, whichever way he looks", async () => {
  const s = await opened(), seen = new Set();
  s.client.showRoom("market");
  for (let turn = 0; turn < 4; turn++) {
    for (let i = 0; i < 20; i++) s.draw(inside(1), 0.2);
    const up = [0, 1, 2, 3].filter((n) => s.rooms.scene.getObjectByName(`wall${n}`).visible);
    assert.equal(up.length, 2, `${up}`);
    seen.add(`${up}`);
    let halo = s.rooms.scene.getObjectByName("halo");
    for (; halo && halo.visible; halo = halo.parent);
    assert.equal(!halo, up.includes(0), "the shine of a lamp is there as long as its wall is");
    s.client.rotateBy(1);
  }
  assert.equal(seen.size, 4);
  s.client.showRoom(null); s.client.rotateBy(1); s.client.showRoom("market");
  for (let i = 0; i < 20; i++) s.draw(inside(1), 0.2);
  assert.deepEqual([0, 1, 2, 3].filter((n) => s.rooms.scene.getObjectByName(`wall${n}`).visible), [0, 3], "furnished walls first, from wherever he came");
});

test("he is known by his mark in there too, and the one he talks to has none", async () => {
  const s = await opened();
  s.client.showRoom("informant");
  for (const [detection, mark] of [[0, "agentUnseen"], [1, "agentNoticed"], [2, "agentBurned"]]) {
    s.draw(inside(0, { detection }));
    const ring = s.rooms.scene.getObjectByName("ring");
    assert.equal(ring.material.color.getHexString(), new THREE.Color(tokens.marks[mark]).getHexString());
  }
  assert.equal(meshes(s.rooms.scene).filter((o) => o.name === "ring").length, 1);
});

// Where the shipped page has its buttons, its radar, the line about the door and its menus, [left, top, right, bottom],
// measured in English on each screen (the `mobile` gate asks the page itself, in both languages: `covered`).
const PAGES = {
  "1280x720": { on: [[8,532,188,712],[8,8,102,35],[107,8,179,35],[184,8,263,35],[1058,8,1168,35],[1172,8,1272,35],[8,46,118,90],[123,46,225,90],[230,46,341,90],[1124,46,1170,90],[1175,46,1221,90],[1124,95,1170,139],[1175,95,1221,139],[1124,144,1272,188],[1124,193,1272,237],[8,95,341,139]],
    menu: { informant: [677, 46, 1114, 403], market: [677, 46, 1114, 547], coverShop: [677, 46, 1114, 281], cubby: [677, 46, 1114, 220] } },
  "390x844": { on: [[8,8,70,30],[74,8,121,30],[125,8,176,30],[242,8,313,30],[317,8,382,30],[8,83,78,127],[82,83,152,127],[156,83,226,127],[234,83,281,127],[285,83,331,127],[234,131,281,175],[285,131,331,175],[234,179,382,223],[8,132,226,176]],
    menu: { informant: [8, 448, 382, 836], market: [8, 448, 382, 836], coverShop: [8, 448, 382, 836], cubby: [8, 448, 382, 836] } },
  "360x640": { on: [[8,8,70,30],[74,8,121,30],[125,8,176,30],[212,8,283,30],[287,8,352,30],[8,83,68,127],[72,83,132,127],[136,83,196,127],[204,83,251,127],[255,83,301,127],[204,131,251,175],[255,131,301,175],[204,179,352,223],[8,132,196,176]],
    menu: { informant: [8, 346, 352, 632], market: [8, 346, 352, 632], coverShop: [8, 346, 352, 632], cubby: [8, 346, 352, 632] } },
  "844x390": { on: [[8,8,70,28],[74,8,122,28],[126,8,178,28],[695,8,767,28],[771,8,836,28],[8,46,55,90],[59,46,105,90],[109,46,156,90],[279,46,427,90],[8,338,52,382],[56,338,100,382],[335,338,379,382],[383,338,427,382],[8,94,188,116]],
    menu: { informant: [435, 46, 836, 382], market: [435, 46, 836, 382], coverShop: [435, 46, 836, 259], cubby: [435, 46, 836, 259] } },
  "740x360": { on: [[8,8,70,28],[74,8,122,28],[126,8,178,28],[591,8,663,28],[667,8,732,28],[8,46,55,90],[59,46,105,90],[109,46,156,90],[227,46,375,90],[8,308,52,352],[56,308,100,352],[283,308,327,352],[331,308,375,352],[8,94,188,116]],
    menu: { informant: [383, 46, 732, 352], market: [383, 46, 732, 352], coverShop: [383, 46, 732, 259], cubby: [383, 46, 732, 259] } },
  "640x360": { on: [[8,8,70,28],[74,8,122,28],[126,8,178,28],[491,8,563,28],[567,8,632,28],[8,46,55,90],[59,46,105,90],[109,46,156,90],[177,46,325,90],[8,308,52,352],[56,308,100,352],[233,308,277,352],[281,308,325,352],[8,94,188,116]],
    menu: { informant: [333, 46, 632, 352], market: [333, 46, 632, 352], coverShop: [333, 46, 632, 275], cubby: [333, 46, 632, 275] } },
};
const asBox = ([left, top, right, bottom]) => ({ left, top, right, bottom });
const pageOf = (name, kind) => { const [width, height] = name.split("x").map(Number); return { width, height, boxes: [...PAGES[name].on, PAGES[name].menu[kind]].map(asBox) }; };
const standing = (outline, { x, y, scale }) => outline.map(([u, v]) => [x + u * scale, y + v * scale]);
// Two convex shapes, asked in the plain way: is a point of the one in the other, or do two of their sides cross?
const side = ([a, b], [c, d], [x, y]) => (c - a) * (y - b) - (d - b) * (x - a);
const inShape = (shape, p) => shape.every((q, i) => side(q, shape[(i + 1) % shape.length], p) >= 0);
const meets = (shape, { left, top, right, bottom }) => {
  const box = [[left, top], [right, top], [right, bottom], [left, bottom]], sidesOf = (s) => s.map((p, i) => [p, s[(i + 1) % s.length]]);
  return shape.some((p) => inShape(box, p)) || box.some((p) => inShape(shape, p)) || sidesOf(shape).some(([a, b]) => sidesOf(box).some(([c, d]) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0));
};
const clear = (shape, { width, height, boxes }) => shape.every(([x, y]) => x >= 0 && y >= 0 && x <= width && y <= height) && !boxes.some((b) => meets(shape, b));

test("on every screen the room is clear of the menu, the radar and every button, or at least what matters in it is", () => {
  for (const name of Object.keys(PAGES)) for (const kind of ROOM_KINDS) {
    const page = pageOf(name, kind), at = placeRoom(page, ROOMS[kind]), most = name !== "360x640" && !(name === "640x360" && kind === "cubby"), [w, d] = ROOMS[kind].size, wide = (w + d) * Math.SQRT1_2 * at.scale;
    assert.equal(at.whole, most, `${kind} at ${name}`);      // the cubby there is behind nothing either, but nearer to it than the margin
    assert.ok(clear(standing(at.whole ? outlineOf(ROOMS[kind].size) : heartOf(ROOMS[kind]), at), page), `${kind} at ${name}: something lies over it`);
    assert.ok(standing(outlineOf(ROOMS[kind].size), at).every(([x, y]) => x >= 0 && x <= page.width && y >= 0 && y <= page.height), `${kind} at ${name}: over the edge`);
    assert.ok(wide >= { "1280x720": 505, "390x844": 230, "844x390": 265, "740x360": 205, "640x360": 200 }[name] || name === "360x640" && wide >= 185, `${kind} at ${name}: ${wide.toFixed(0)} px`);
    assert.ok(0.18 * Math.SQRT1_2 * at.scale > 17, `${kind} at ${name}: he is too small`);
  }
});
test("on a phone held sideways a house's menu is at the right edge, and nowhere else is", () => {
  const at = (width, height, pane = "building") => isAside(pane, { width, height });
  for (const [w, h] of [[844, 390], [740, 360], [640, 360], [932, 430], [956, 440], [568, 320], [560, 320]]) assert.ok(at(w, h), `${w}x${h}`);
  for (const [w, h] of [[390, 844], [360, 640], [1280, 720], [1024, 600], [1280, 460], [844, 481], [559, 320], [480, 400]]) assert.ok(!at(w, h), `${w}x${h}`);
  for (const pane of ["cityinfo", "captured", null]) assert.ok(!at(844, 390, pane), `${pane}`);
  // Whoever stands in the street behind it, as in an encounter of another man, stands in the free half.
  for (const name of ["844x390", "740x360", "640x360"]) {
    const { width, height } = pageOf(name, "market"), pane = asBox(PAGES[name].menu.market), { x } = pictureShift({ width, height, left: 0, pane });
    assert.ok(Math.abs(width / 2 + x - pane.left / 2) <= 1, `${name}: ${x}`);
  }
});
test("a whole room is as large as the page allows: 3% more fits nowhere", () => {
  for (const name of ["1280x720", "390x844"]) for (const kind of ROOM_KINDS) {
    const page = pageOf(name, kind), at = placeRoom(page, ROOMS[kind]), outline = outlineOf(ROOMS[kind].size), withRoom = (by) => ({ ...page, boxes: page.boxes.map((b) => ({ left: b.left - by, top: b.top - by, right: b.right + by, bottom: b.bottom + by })) }), wider = withRoom(8);
    assert.ok(clear(standing(outline, at), withRoom(5)), `${kind} at ${name}: no margin`);
    for (let y = 0; y < page.height; y += 5) for (let x = 0; x < page.width; x += 5) assert.ok(!clear(standing(outline, { x, y, scale: at.scale * 1.03 }), wider), `${kind} at ${name}: room for more at ${x}, ${y}`);
  }
});
test("the outlines are those of what is drawn, from all four sides", async () => {
  const page = pageOf("1280x720", "market"), s = await opened({ width: 1280, height: 720 }), p = new THREE.Vector3();
  for (const kind of ROOM_KINDS) {
    s.client.showRoom(kind, page.boxes);
    const { outline, heart, ...at } = (s.draw(inside(0)), s.rooms.place()), near = (shape, by) => standing(shape.map(([x, y]) => [x * by, y * by]), at);
    for (let turn = 0; turn < 4; turn++) {
      for (let i = 0; i < 20; i++) s.draw(inside(0), 0.2);
      const drawn = (o) => { const out = [], { position } = o.geometry.attributes; o.updateWorldMatrix(true, false); for (let i = 0; i < position.count; i++) { p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).project(s.rooms.camera); out.push([(p.x + 1) * 640, (1 - p.y) * 360]); } return out; };
      s.rooms.scene.updateMatrixWorld(true); s.rooms.camera.updateMatrixWorld(true);
      const all = meshes(s.rooms.scene).filter((o) => { for (let up = o; up; up = up.parent) if (!up.visible || up.name === "halo") return false; return true; });
      const built = all.filter((o) => /^(floor|wall\d|things|glass)$/.test(o.name)).flatMap(drawn), people = all.filter((o) => !/^(floor|wall\d|things|glass|ring)$/.test(o.name)).flatMap(drawn);
      assert.ok(built.length > 500 && people.length > 100);
      for (const q of built) assert.ok(inShape(near(outline, 1.01), q), `${kind}: ${q} is outside`);
      for (const q of people) assert.ok(inShape(near(heart, 1.05), q), `${kind}: a person at ${q}`);
      assert.ok(Math.max(...built.map(([x]) => x)) - Math.min(...built.map(([x]) => x)) > 0.98 * (Math.max(...near(outline, 1).map(([x]) => x)) - Math.min(...near(outline, 1).map(([x]) => x))), "and not larger than that");
      s.client.rotateBy(1);
    }
  }
});
test("a menu that grows moves the room over, and it does not jump; for whoever wants less motion it is there at once", async () => {
  const { matchMedia } = globalThis, went = [];
  for (const less of [false, true]) {
    globalThis.matchMedia = (q) => ({ matches: less && /reduced-motion/.test(q), addEventListener() {} });
    const s = await opened({ width: 1280, height: 720 }), x = () => s.rooms.place().x;
    s.client.showRoom("cubby", pageOf("1280x720", "cubby").boxes); s.draw(inside(3), 0.02);
    const from = x(), to = placeRoom(pageOf("1280x720", "market"), ROOMS.cubby).x;
    assert.equal(s.client.showRoom("cubby", pageOf("1280x720", "market").boxes), false);
    s.draw(inside(3), 0.02); const first = Math.abs(x() - from);
    for (let i = 0; i < 80; i++) s.draw(inside(3), 0.02);
    assert.ok(Math.abs(to - from) > 20 && Math.abs(x() - to) < 1);
    went.push(first < Math.abs(to - from) * 0.4);
  }
  globalThis.matchMedia = matchMedia;
  assert.deepEqual(went, [true, false]);
});

test("zoom and drag in a room are the room's: the street is as he left it", async () => {
  const s = await opened();
  s.draw(inside(0));
  s.client.zoomBy(1.1); s.draw(inside(0));                          // between two steps
  const cells = s.client.inspect().shownCells, across = () => s.rooms.camera.right - s.rooms.camera.left;
  s.client.showRoom("cubby"); s.draw(inside(3));
  const before = across();
  s.client.zoomStep(-1); s.draw(inside(3));
  assert.ok(across() < before * 0.9, "closer");
  s.client.zoomStep(1); s.client.zoomStep(1); s.draw(inside(3));
  assert.ok(across() > before * 1.1, "and further");
  s.client.settleZoom(); s.client.panByPixels(90, 40);
  assert.equal(s.client.isPanned(), false);
  s.client.showRoom(null); s.draw(inside(3));
  assert.equal(s.client.inspect().shownCells, cells);
});

test("nothing written over people in the street is left hanging in the room", async () => {
  const s = await opened(), view = inside(0);
  view.agents.push(operative(13, 12, { id: 6 }));                   // another man of his, in the street
  s.draw(view);
  s.client.word({ key: "x", agentId: 6 }, {});
  assert.ok(s.client.overlay().words.length > 0);
  s.client.showRoom("informant"); s.draw(view);
  assert.deepEqual(s.client.overlay(), { aims: [], words: [] });
});

test("the pixel look and the highest level draw the room as well", async () => {
  const s = await opened({ floats: true });
  s.client.showRoom("coverShop");
  s.client.setPixelLook(true); s.drawn.length = 0; s.draw(inside(2));
  assert.ok(s.drawn.includes(s.rooms.scene) && !s.drawn.includes(s.street));
  s.client.setPixelLook(false);
  for (const level of ["low", "medium", "high"]) { s.client.setQuality(level); s.drawn.length = 0; s.draw(inside(2)); assert.ok(s.drawn.includes(s.rooms.scene) && !s.drawn.includes(s.street), level); }
});

// ── What it looks like ─────────────────────────────────────────────────────

const grade = gradeAt({ ...tokens.look.grade, districts: { room: tokens.rooms.grade } }, { room: 1 }, 1);
test("the floor round his feet is at least 15 brighter than his coat, in every room", () => {
  const coat = brightnessOf(shownColour(paintColour(tokens.body.coat), [0, 0.5, 0.866], { light: tokens.rooms.light, angles: tokens.rooms.light, azimuth: Math.PI / 4, place: lightFrom, grade }));
  for (const kind of ROOM_KINDS) {
    const { x, z } = ROOMS[kind].him, room = buildProcedural(ROOM_ROLES[kind]), roundHim = (name, from = 0.06) => {
      const { position: p, color: c } = room.getObjectByName(name).geometry.attributes, out = [];
      for (let i = 0; i < p.count; i++) { const far = Math.hypot(p.getX(i) - x, p.getZ(i) - z); if (p.getY(i) >= 0 && p.getY(i) < 0.004 && far >= from && far < 0.12) out.push(brightnessOf(onScreen([c.getX(i), c.getY(i), c.getZ(i)], grade))); }
      return out;
    };
    // Where a rug lies he stands on that.
    const near = roundHim("things", 0).length > roundHim("things").length ? roundHim("things") : roundHim("floor");
    assert.ok(near.length > 20);
    const mean = near.reduce((a, b) => a + b) / near.length;
    assert.ok(mean - coat >= 15, `${kind}: floor ${mean.toFixed(0)}, coat ${coat.toFixed(0)}`);
  }
});

test("no lamp in a room has the colour of a mark, and nobody in it wears one", () => {
  const MARKS = ["agentNoticed", "agentBurned", "rival", "protected", "patrolAlert", "keyMark", "ownHq", "objective"];
  const lit = [...ROOM_KINDS.map((kind) => tokens.rooms.own[kind].lamp ?? tokens.panes.rooms[kind].lamp), ...Object.values(tokens.rooms.wears)];
  assert.equal(lit.length, 7);
  for (const hex of lit) for (const m of MARKS) assert.ok(colourApart(shownPaint(hex), shownPaint(tokens.marks[m])) >= 0.08, `${hex} is like ${m}`);
});

test("the window and the room have the same things: a colour both have is written once", () => {
  for (const [kind, own] of Object.entries(tokens.rooms.own)) for (const name of Object.keys(own)) assert.ok(!(name in (tokens.panes.rooms[kind] ?? {})), `${kind}.${name}`);
  // And the room paints with the window's: with another counter in the window there is another counter in the room.
  const colours = () => Array.from(buildProcedural("roomMarket").getObjectByName("things").geometry.attributes.color.array), before = colours();
  setStyleTokens({ ...tokens, panes: { ...tokens.panes, rooms: { ...tokens.panes.rooms, market: { ...tokens.panes.rooms.market, harness: "#FFFFFF" } } } });
  const after = colours();
  setStyleTokens(tokens);
  assert.notDeepEqual(after, before);
});

test("for whoever wants less motion nobody in there moves", async () => {
  const { matchMedia } = globalThis, turns = [];
  for (const less of [false, true]) {
    globalThis.matchMedia = (q) => ({ matches: less && /reduced-motion/.test(q), addEventListener() {} });
    const s = await opened(), pose = () => { const out = []; s.rooms.scene.traverse((o) => { if (o.isGroup && o.name === "upper") out.push(o.rotation.x, o.rotation.z); }); return out; };
    s.client.showRoom("market");
    s.draw({ ...inside(1), tick: 0 }); const first = pose();
    for (let i = 1; i < 12; i++) s.draw({ ...inside(1), tick: i * 4 }, 0.2);
    turns.push(first.length >= 4 && first.some((v, i) => v !== pose()[i]));
  }
  globalThis.matchMedia = matchMedia;
  assert.deepEqual(turns, [true, false]);
});

// ── What he must not miss ──────────────────────────────────────────────────

const near = (dx) => ({ id: 1, x: 12 + dx, y: 12, alerted: 0, disabled: 0 }), rival = (dx, more = {}) => ({ id: 9, state: 1, x: (12 + dx) * 256, y: 12 * 256, ...more });
test("what goes on at the door is told, the worst of it first, and only while it does", () => {
  const says = (more, events = []) => createDoorWatch()({ ...inside(0), rivals: [], patrols: [], ...more }, events)?.key ?? null;
  assert.equal(says({}), null);
  assert.equal(says({ patrols: [near(2)] }), "outside.patrol");
  assert.equal(says({ patrols: [near(AT_DOOR + 1)] }), null);
  assert.equal(says({ patrols: [{ ...near(1), disabled: 1 }] }), null);
  assert.equal(says({ patrols: [near(1)], rivals: [rival(2)] }), "outside.rival");
  assert.equal(says({ rivals: [rival(2, { state: 2 })] }), null);
  assert.equal(says({ patrols: [near(1), { ...near(3), id: 2, alerted: 1 }], rivals: [rival(2)] }), "outside.alert");
  assert.equal(says({ inside: null, patrols: [near(1)] }), null, "in the street he sees it himself");
});
test("shots at the door are told for some seconds and not for ever", () => {
  const says = createDoorWatch(), shot = { type: "shotFired", cellX: 13, cellY: 12, fromX: 0, fromY: 0 }, at = (tick, events = []) => says({ ...inside(0), tick }, events)?.key ?? null;
  assert.equal(at(100, [shot]), "outside.shots");
  assert.equal(at(130), "outside.shots");
  assert.equal(at(141), null);
  assert.equal(at(200, [{ ...shot, cellX: 22 }]), null, "far off");
  at(210, [shot]); says({ ...inside(0), inside: null, tick: 212 });
  assert.equal(at(214), null, "he has been outside since");
});
test("D68: what is told at the door is the same for a person and an AI", () => {
  const line = (more) => createDoorWatch()({ ...inside(0), rivals: [rival(1, more)] }, []);
  assert.deepEqual(line({ firmId: 1, isAi: true }), line({ firmId: 2, isAi: false, reputation: 90 }));
});

test("the page: a room only behind an open menu, never over an encounter, and out of it at once", () => {
  const main = readFileSync(new URL("../client/js/main.js", import.meta.url), "utf8"), [, body] = main.match(/function renderRoom\(view\) \{([\s\S]*?)\n\}/);
  assert.match(body, /view\.inside && !\$\("#building"\)\.hidden && !view\.standoff \?/);
  assert.match(body, /if \(kind\) \{[^}]*area-fade/, "only the way in is a fade");
  assert.match(body, /classList\.toggle\("in-room", !!kind\)/, "the dark round a pane is the city's");
  assert.match(main, /arrowTo = [^;]*!renderer\.inspect\(\)\.rooms\.kind\(\) \? bearing : null/, "no arrow over a room");
  const paint = main.slice(main.indexOf("function paint("));
  assert.ok(paint.indexOf("renderRoom(view)") > paint.indexOf("renderBuilding(view)") && paint.indexOf("renderRoom(view)") > paint.indexOf("  arrange();"));
  assert.match(main, /say\("#outside", atTheDoor\(view, events\)\)/);
  assert.match(readFileSync(new URL("../client/index.html", import.meta.url), "utf8"), /<div id="notices">[\s\S]*?id="outside"[\s\S]*?id="man-down"/);
});

test("the window in the wall tells the hour, a man with goods has his case, and a lamp's halo faces whoever looks", async () => {
  const s = await opened(), { rooms } = s, frame = { width: 800, height: 600, boxes: [] }, seen = { glass: 0, halo: 0 };
  const draw = (more) => rooms.draw({ dark: 0, seconds: 1, dt: 1, azimuth: Math.PI / 4, frame, ...more });
  const cases = () => { let n = 0; rooms.scene.traverse((o) => { if (o.name === "case" && o.visible) n++; }); return n; };
  for (const kind of ROOM_KINDS) {
    s.client.showRoom(kind);
    draw({ carries: true }); assert.equal(cases(), 1, kind);
    draw(); assert.equal(cases(), 0, kind);
    const glass = rooms.scene.getObjectByName("glass"), halo = rooms.scene.getObjectByName("halo");
    if (glass) { seen.glass++; const day = glass.material.color.getHex(); draw({ dark: 1 }); assert.notEqual(glass.material.color.getHex(), day, kind); }
    if (halo) {
      seen.halo++;
      const way = () => halo.getWorldDirection(new THREE.Vector3());
      draw(); const before = way(); draw({ azimuth: Math.PI * 0.75 }); assert.ok(before.dot(way()) < 0.9, kind);
    }
  }
  assert.ok(seen.glass > 0 && seen.halo > 0, JSON.stringify(seen));
});
