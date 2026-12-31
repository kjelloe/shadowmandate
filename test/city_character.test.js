// test/city_character.test.js — what tells one city from the next (CV-1; specs/14, D103; S12, S15).
//
// Three sets of colours for each kind of district, a height, a mix of lamps, a glyph and a name, all from the
// seed that every page is told. Whatever a city draws, a kind stays that kind and a mark a mark.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { rawColour, paintColour, shownColour, onScreen, brightnessOf, chromaOf, hueOf, hueApart, colourApart, hexParts } from "../debugging/feel_lib.mjs";
import { lightFrom } from "../client/js/lighting.js";
import { azimuthFor, RING_DARK } from "../client/js/scene.js";
import { gradeAt } from "../client/js/grade.js";
import { cityOf, cityTokens, paler } from "../client/js/citylook.js";
import { blockMassing, setTerrainTokens, roadFeatures, TRAIT_STYLES } from "../client/js/terrain3d.js";
import { buildCity } from "../client/js/cityscape.js";
import { buildSignData, pictureTile } from "../client/js/signs.js";
import { massIndex, massBefore } from "../client/js/cutaway.js";
import { cityPanel } from "../client/js/models.js";
import { makeWorld } from "./helpers.js";
import { json } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), manifest = json("client/assets/metadata/asset_manifest.json"), { terrain, look, lighting, lightingDay, marks, body } = tokens;
const KINDS = Object.keys(terrain.districtStyles), SEEDS = Array.from({ length: 300 }, (_, i) => 1000 + i * 37);
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
// One city for each number of a set, the same number for every kind.
const wearing = (n) => cityTokens(tokens, { ...cityOf(1, tokens), sets: Object.fromEntries(KINDS.map((k) => [k, n])) }).terrain.districtStyles;
const SETS = [0, 1, 2].map(wearing), ALL = KINDS.flatMap((kind) => SETS.map((s, n) => ({ kind, n, style: s[kind] })));
const VIEWS = [0, 1, 2, 3].flatMap((quarter) => [["night", lighting, 1], ["day", lightingDay, 0]].map(([hour, light, dark]) => ({ name: `view ${quarter}, ${hour}`, dark, light, angles: lighting, azimuth: azimuthFor(quarter), place: lightFrom })));
const facing = ({ azimuth }) => [[Math.sign(Math.sin(azimuth)), 0, 0], [0, 0, Math.sign(Math.cos(azimuth))]];
const graded = (view, kind) => ({ ...view, grade: gradeAt(look.grade, { [kind]: 1 }, view.dark) });
const wallOf = (style, i, view) => paler(rawColour(style.walls[i]), view.dark ? 0 : 1 - style.dayChroma);

test("a city draws one of three sets for each kind, by its seed alone, each as often, and one kind's draw says nothing of another's", () => {
  assert.deepEqual(cityOf(4711, tokens), cityOf(4711, tokens));
  const drawn = SEEDS.map((s) => cityOf(s, tokens).sets);
  for (const kind of KINDS) {
    assert.equal(terrain.districtStyles[kind].sets.length, 3);
    assert.deepEqual(terrain.districtStyles[kind].sets[0], {}, "the first is the one there was");
    for (const n of [0, 1, 2]) { const share = drawn.filter((d) => d[kind] === n).length / drawn.length; assert.ok(share > 0.24 && share < 0.43, `${kind} ${n}: ${share}`); }
  }
  KINDS.forEach((a, i) => KINDS.slice(i + 1).forEach((b) => { const same = drawn.filter((d) => d[a] === d[b]).length / drawn.length; assert.ok(same > 0.23 && same < 0.44, `${a} and ${b}: ${same}`); }));
  assert.ok(new Set(drawn.map((d) => JSON.stringify(d))).size > 200);
});

test("the tokens as they were read are never changed, and every set is whole", () => {
  const before = JSON.stringify(tokens);
  for (const seed of [1, 2, 3]) cityTokens(tokens, cityOf(seed, tokens));
  assert.equal(JSON.stringify(tokens), before);
  for (const { kind, n, style } of ALL) {
    assert.ok(style.walls.length === 3 && style.paving.length === 2 && style.windows.warmShare > 0 && style.laid === terrain.districtStyles[kind].laid && style.facade === terrain.districtStyles[kind].facade, `${kind} ${n}`);
    if (n) assert.notDeepEqual(style.walls, terrain.districtStyles[kind].walls);
  }
});

test("two kinds never run together, in any combination there is; and the sets of one kind are one family", () => {
  for (const view of VIEWS) {
    const seen = ALL.map((a) => ({ ...a, shown: shownColour(wallOf(a.style, 1, view), facing(view)[0], graded(view, a.kind)) }));
    seen.forEach((a, i) => seen.slice(i + 1).forEach((b) => {
      if (a.kind === b.kind) return;
      assert.ok(colourApart(a.shown, b.shown) >= 0.03, `${a.kind} ${a.n} and ${b.kind} ${b.n}, ${view.name}: ${colourApart(a.shown, b.shown).toFixed(4)}`);
    }));
  }
  for (const { kind, n, style } of ALL) if (kind !== "government") assert.ok(hueApart(hueOf(hexParts(style.walls[1])).hue, hueOf(hexParts(terrain.districtStyles[kind].walls[1])).hue) <= 32, `${kind} ${n} is another family`);
});

test("every set differs from the others of its kind, in walls or paving, by day and night", () => {
  for (const view of [VIEWS[0], VIEWS[1]]) for (const kind of KINDS) [[0, 1], [0, 2], [1, 2]].forEach(([a, b]) => {
    const g = graded(view, kind), wall = (n) => shownColour(wallOf(SETS[n][kind], 1, view), facing(view)[0], g), floor = (n) => shownColour(rawColour(SETS[n][kind].paving[0]), [0, 1, 0], g);
    const apart = Math.hypot(colourApart(wall(a), wall(b)), colourApart(floor(a), floor(b)));
    assert.ok(apart >= 0.02, `${kind} ${a} and ${b}, ${view.name}: ${apart.toFixed(3)}`);
  });
});

test("the order of brightness, the contrast of people and the quiet day hold in every set", () => {
  for (const view of VIEWS) for (const { kind, n, style } of ALL) {
    const g = graded(view, kind), where = `${kind} ${n}, ${view.name}`, faces = facing(view);
    const walls = style.walls.map((_, i) => mean(faces.map((f) => brightnessOf(shownColour(wallOf(style, i, view), f, g))))), roofs = style.walls.map((_, i) => brightnessOf(shownColour(wallOf(style, i, view).map((c) => c * terrain.facade.roofShade), [0, 1, 0], g)));
    const paving = brightnessOf(shownColour(rawColour(style.paving[0], mean(terrain.road.slabTones)), [0, 1, 0], g)), under = hexParts(terrain.tiles["1"]).map((c, i) => (c + hexParts(terrain.tiles["4"])[i]) / 2), road = brightnessOf(shownColour(under, [0, 1, 0], g));
    const coat = Math.max(...[body.coat, body.coatDark, ...body.streetwear].flatMap((hex) => faces.map((f) => brightnessOf(shownColour(paintColour(hex), f, g)))));
    assert.ok(paving > road + 15 && paving > Math.max(...walls) + 15, `${where}: paving ${paving.toFixed(0)}, road ${road.toFixed(0)}, walls ${walls.map((w) => w.toFixed(0))}`);
    walls.forEach((w, i) => assert.ok(w > roofs[i] + 10, `${where}: wall ${w.toFixed(0)}, roof ${roofs[i].toFixed(0)}`));
    assert.ok(road > Math.max(...roofs), where);
    assert.ok(paving - coat >= 40, `${where}: ${(paving - coat).toFixed(0)}`);
    if (view.dark) assert.ok(Math.abs(paving - 87) <= 8 && Math.abs(mean(walls) - 53) <= 8, `${where}: ${paving.toFixed(0)}, ${mean(walls).toFixed(0)}`);
    else style.walls.forEach((_, i) => faces.forEach((f) => { const c = chromaOf(shownColour(wallOf(style, i, view), f, g)); assert.ok(c <= 0.048 && (c >= 0.025 || kind === "government"), `${where}: ${c.toFixed(3)}`); }));
  }
  const warmth = (hex) => { const [r, , b] = hexParts(hex); return r / b; };
  for (const { kind, n, style } of ALL) assert.ok(hueApart(hueOf(hexParts(style.walls[1])).hue, hueOf(hexParts(style.paving[0])).hue) >= 60 && warmth(style.paving[0]) > warmth(terrain.tiles["1"]), `${kind} ${n}`);
});

test("every ring stands out on every paving there can be, by its colour or by its edge", () => {
  for (const [light, dark, wets] of [[lightingDay, 0, [0, 1]], [tokens.lightingDusk, 0.5, [0, 1]], [lighting, 1, [look.wet.night, 1]]]) for (const { kind, n, style } of ALL) for (const hex of style.paving) for (const wet of wets) {
    const grade = gradeAt(look.grade, { [kind]: 1 }, dark), ground = shownColour(rawColour(hex, 1 - look.wet.darker * wet * 0.75), [0, 1, 0], { light, angles: lighting, azimuth: azimuthFor(0), place: lightFrom, grade }), edge = onScreen([RING_DARK, RING_DARK, RING_DARK], grade);
    for (const mark of ["agentUnseen", "agentNoticed", "agentBurned", "protected", "rival", "patrol", "patrolAlert", "patrolDown", "objective", "pinned", "aimClear"]) {
      assert.ok(colourApart(onScreen(paintColour(marks[mark]), grade), ground) >= 0.10 || colourApart(edge, ground) >= 0.20, `${mark} on ${hex}, ${kind} ${n}`);
    }
  }
});

test("no light of any set has the hue of a mark, and every one of them has its weight or is pale", () => {
  const signs = ALL.flatMap(({ kind, n, style }) => { const own = cityTokens(tokens, { ...cityOf(1, tokens), sets: Object.fromEntries(KINDS.map((k) => [k, n])) }).dressing; return [...(style.neon ?? []), style.shopfront, ...(own.signage[kind].hues ?? []), ...(own.grand.hues[kind] ?? [])].filter(Boolean); });
  const strong = [...new Set(signs)].filter((hex) => hueOf(hexParts(hex)).saturation >= 0.3);
  assert.ok(strong.length >= 6);
  for (const hex of strong) for (const [mark, m] of Object.entries(marks)) if (hueOf(hexParts(m)).saturation >= 0.3) assert.ok(hueApart(hueOf(hexParts(hex)).hue, hueOf(hexParts(m)).hue) >= 20, `${hex} and ${mark}`);
});

test("a city is up to a fifth lower or higher, no street front is higher than today's highest, and no house grows over the cap", () => {
  const rises = SEEDS.map((s) => cityOf(s, tokens).rise);
  assert.ok(Math.min(...rises) >= 0.8 && Math.max(...rises) <= 1.2 && Math.max(...rises) - Math.min(...rises) > 0.38);
  const world = makeWorld({ seed: 4711 }), tiles = Array.from(world.map.cells), { size } = world, districts = { owner: Array.from(world.districtOwner), traits: world.districts.map((d) => d.trait) };
  const at = (rise) => { setTerrainTokens({ ...terrain, facade: { ...terrain.facade, rise } }); return blockMassing(tiles, size, 4711, districts).instances; };
  const road = (x, y) => [1, 6].includes(tiles[y * size + x]), fronts = (list) => list.filter((b) => !b.sub && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => road(b.x + dx, b.y + dy)));
  const [low, same, high] = [0.8, 1, 1.2].map(at), tall = (list) => mean(list.filter((b) => !b.sub).map((b) => b.h));
  setTerrainTokens(terrain);
  assert.deepEqual(blockMassing(tiles, size, 4711, districts).instances, same, "a city of one is the city there was");
  assert.ok(tall(low) < tall(same) * 0.92 && tall(high) > tall(same) * 1.06, `${tall(low).toFixed(2)}, ${tall(same).toFixed(2)}, ${tall(high).toFixed(2)}`);
  for (const list of [low, same, high]) { assert.ok(Math.max(...fronts(list).map((b) => b.storeys)) <= 5); assert.ok(Math.max(...list.map((b) => b.h)) <= 2.4); assert.ok(Math.min(...list.filter((b) => b.storeys).map((b) => b.storeys)) >= 1); }
  // How much of the streets a house stands before, in all four views: the highest city hides little more than today's.
  const hidden = (list) => { const index = massIndex(list, size); let n = 0, all = 0; for (let y = 2; y < size - 2; y++) for (let x = 2; x < size - 2; x++) if (road(x, y)) for (let q = 0; q < 4; q++) { all++; if (massBefore(index, x + 0.5, 0.1, y + 0.5, azimuthFor(q), Math.PI / 4)) n++; } return n / all; };
  const [a, b, c] = [low, same, high].map(hidden);
  assert.ok(a <= b && c <= b + 0.06, `${a.toFixed(3)}, ${b.toFixed(3)}, ${c.toFixed(3)}`);
});

test("the lamps of a city are more of one kind or of the other, and all of them stand where they stood", () => {
  const tiles = new Array(24 * 24).fill(4); for (let i = 0; i < 24; i++) tiles[10 * 24 + i] = 1;
  const at = (warmShare) => roadFeatures(tiles, 24, 7, { ...terrain.road, warmShare }).lamps, [cold, gold] = [0.35, 0.95].map(at), places = (l) => l.map(({ x, y, dx, dz, state }) => [x, y, dx, dz, state]);
  assert.deepEqual(places(cold), places(gold));
  assert.ok(cold.filter((l) => l.warm).length < gold.filter((l) => l.warm).length);
  assert.equal(new Set(SEEDS.map((s) => cityOf(s, tokens).warmLamps)).size, tokens.city.warmLamps.length);
});

test("a glyph is mirror-symmetric, inside its tile, and hardly ever the same in two cities", () => {
  const glyphs = SEEDS.map((s) => cityOf(s, tokens).glyph);
  assert.ok(new Set(glyphs.map((g) => JSON.stringify(g))).size >= 90, `${new Set(glyphs.map((g) => JSON.stringify(g))).size} kinds`);
  for (const strokes of glyphs) {
    assert.ok(strokes.length >= 4);
    const key = ([a, b, c, d]) => [[a, b].join(), [c, d].join()].sort().join("|"), all = new Set(strokes.map(key));
    for (const [a, b, c, d] of strokes) { assert.ok([a, b, c, d].every((v) => v >= 6 && v <= 58)); assert.ok(all.has(key([64 - a, b, 64 - c, d])), `${[a, b, c, d]} has no mirror image`); }
  }
  // And it is on a tile of the sheet that nothing else has; everything else on the sheet is as it was.
  const plain = buildSignData(), own = buildSignData(glyphs[0]), tile = pictureTile("city"), [tx, ty] = [(tile % 8) * 64, Math.floor(tile / 8) * 64];
  assert.equal(own.length, plain.length);
  let lit = 0, else_ = 0, before = 0;
  for (let y = 0; y < 1024; y++) for (let x = 0; x < 512; x++) { const i = (y * 512 + x) * 4, inside = x >= tx && x < tx + 64 && y >= ty && y < ty + 64; if (inside) { if (own[i] > 128) lit++; if (plain[i]) before++; } else if (own[i] !== plain[i]) else_++; }
  assert.ok(lit > 250 && lit < 2200 && else_ === 0 && before === 0, `${lit} lit, ${else_} changed elsewhere, ${before} there before`);
});

test("some of the boards there are carry the city's glyph, and there is no board more", () => {
  const world = makeWorld({ seed: 4711 }), city = (own) => buildCity({ tiles: Array.from(world.map.cells), size: world.size, seed: 4711, districts: { owner: Array.from(world.districtOwner), traits: world.districts.map((d) => d.trait) }, tokens: { ...tokens, city: { ...tokens.city, boards: own } }, manifest });
  const boards = (c) => c.plan.signs.filter((s) => s.kind === "grand"), [none, some] = [0, tokens.city.boards].map((share) => boards(city(share)));
  assert.deepEqual(some.map((s) => [s.x, s.y, s.z, s.wide, s.high, s.hex, s.name]), none.map((s) => [s.x, s.y, s.z, s.wide, s.high, s.hex, s.name]));
  assert.equal(none.filter((s) => s.picture === "city").length, 0);
  const share = some.filter((s) => s.picture === "city").length / some.length;
  assert.ok(share > 0.3 && share < 0.7, `${share}`);
});

// Words that no part of a name may hold, in English or Norwegian, and names there are already.
const RUDE = "anal anus arse ass bitch cock cum cunt dick fag fuck homo hore jew kuk kike klan nazi nig paki penis piss porn prick puke pule pung pikk fitte fis fisse faen drit dritt bæsj skit ræv rass rump runk sperm sex shit slut spic spast tit tiss turd twat vag wank whore rape negr neger svarting syndic mandate".split(" ");
const REAL = "athens berlin bergen bristol calais caldera corvallis dresden dundee fargo halden halmstad hamar helsinki kalmar keld kelso lorne lorient molde narvik orlando orleans pella quito riga ryazan stryn tampere thames ulvik ulster vandalia vesalius wendover zell selma verona vienna ostrava odessa sarnath gondor mordor gotham arkham rapture midgar".split(" ");
test("a name is put together from our own parts, in letters both languages have, is no city's and says nothing rude", () => {
  const { first, last } = tokens.city.names, all = first.flatMap((a) => last.map((b) => a + b));
  assert.ok(all.length >= 200 && new Set(all).size === all.length);
  for (const name of all) {
    assert.match(name, /^[A-Z][a-z]{5,10}$/);
    assert.doesNotMatch(name, /(.)\1\1/);
    for (const word of RUDE) assert.ok(!name.toLowerCase().includes(word), `${name}: ${word}`);
    assert.ok(!REAL.includes(name.toLowerCase()), name);
  }
  const drawn = SEEDS.map((s) => cityOf(s, tokens).name);
  assert.ok(drawn.every((n) => all.includes(n)) && new Set(drawn).size > 120, `${new Set(drawn).size} names`);
});

test("the page works all of it out of the view's own seed, and shows the name on the splash and in City Info", () => {
  const main = readFileSync(new URL("../client/js/main.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, ""), view = readFileSync(new URL("../engine/view.js", import.meta.url), "utf8");
  assert.match(view, /worldSeed: state\.worldSeed|worldSeed/, "the seed is sent to everybody already");
  assert.match(main, /cityOf\(session\.view\.worldSeed, /);
  // That it is there to be seen is the business of `ui` (tools/ui_acceptance.mjs); here, that nothing of it was taken out.
  assert.match(main, /pad\(t\("splash\.city"\), thisCity\(\)\?\.name \?\? /);
  assert.match(main, /if \(city\) \$\("#splash-terminal"\)\.append\(cityGlyph\(city\)\)/);
  assert.match(main, /cityPanel\(view, session\.briefing, thisCity\(\)\?\.name\)/);
  assert.match(main, /if \(cityTab === "city" && view\) [^;]*prepend\(cityGlyph\(thisCity\(\)\)\)/);
  assert.deepEqual(cityPanel({ districts: [] }, null, "Vessavane")[0], ["city.city.name", "Vessavane"]);
  assert.deepEqual(cityPanel(null, null)[0], ["city.city.name", "—"]);
  const [en, no] = ["en", "no"].map((l) => json(`client/i18n/${l}.json`));
  assert.ok(en["splash.city"] && no["splash.city"] && en["city.city.name"] && no["city.city.name"]);
});

test("the city as it is built wears what its seed drew, whoever asked before", () => {
  const world = makeWorld({ seed: 1000 }), make = (seed) => buildCity({ tiles: Array.from(world.map.cells), size: world.size, seed, districts: { owner: Array.from(world.districtOwner), traits: world.districts.map((d) => d.trait) }, tokens, manifest });
  const paleOf = (c) => Object.fromEntries(c.windowed.map((m) => { const shader = { ...THREE.ShaderLib.lambert, uniforms: {} }; m.onBeforeCompile(shader); return [m.userData.style, shader.uniforms.cityPale.value]; }));
  const other = SEEDS.find((s) => KINDS.every((k) => cityOf(s, tokens).sets[k] !== cityOf(1000, tokens).sets[k]));
  for (const seed of [1000, other, 1000]) { const own = cityTokens(tokens, cityOf(seed, tokens)).terrain.districtStyles; for (const [style, pale] of Object.entries(paleOf(make(seed)))) assert.ok(Math.abs(pale - (1 - own[style].dayChroma)) < 1e-9, `${seed}: ${style}`); }
  // Not only in its uniforms: walls, height and the sheet of the signs too.
  const coloursOf = (c) => { const all = []; c.group.traverse((o) => { if (o.userData.role === "mass") { const list = o.instanceColor ?? o.geometry.attributes.color; let sum = 0; for (let i = 0; i < list.array.length; i++) sum += list.array[i] * (1 + i % 3); all.push(sum); } }); return all; };
  const tallest = (c) => { let top = 0; c.group.traverse((o) => { if (o.userData.role === "mass") top = Math.max(top, new THREE.Box3().setFromObject(o).max.y); }); return top; };
  const own = make(1000), low = make(1000);
  assert.deepEqual(coloursOf(own), coloursOf(low), "the same city twice");
  setTerrainTokens(terrain);
  const dressedAs = (sets, rise) => { const drawn = { ...tokens, city: { ...tokens.city, rise: [rise, rise] }, terrain: { ...terrain, districtStyles: Object.fromEntries(Object.entries(terrain.districtStyles).map(([k, s]) => [k, { ...s, sets: [s.sets[sets]] }])) } };
    setTerrainTokens(terrain);
    return buildCity({ tiles: Array.from(world.map.cells), size: world.size, seed: 1000, districts: { owner: Array.from(world.districtOwner), traits: world.districts.map((d) => d.trait) }, tokens: drawn, manifest }); };
  const [first, second, high] = [dressedAs(0, 0.8), dressedAs(1, 0.8), dressedAs(0, 1.2)];
  assert.ok(coloursOf(first).length > 0);
  assert.notDeepEqual(coloursOf(first), coloursOf(second), "another set, the same walls");
  assert.ok(tallest(high) > tallest(first) + 0.1, `${tallest(high)} over ${tallest(first)}`);
  const sheets = []; own.group.traverse((o) => { const image = o.material?.map?.image; if (image?.width === 512 && image.height === 1024) sheets.push(image.data); });
  assert.ok(sheets.length >= 1, "no sheet of signs");
  for (const data of sheets) assert.deepEqual(Buffer.compare(Buffer.from(data), Buffer.from(buildSignData(cityOf(1000, tokens).glyph))), 0, "the glyph is not on the sheet");
  assert.ok(TRAIT_STYLES.every((k) => KINDS.includes(k)));
});
