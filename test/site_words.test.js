// test/site_words.test.js — a site is called by the place it is (IN-4; S12, S13, D101/Q211): on the board, at the top while a job runs, in the
// alarm; and the legend says what the furniture in a compound is good for.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLACES, kitsOf } from "../client/js/interior.js";
import { siteKinds, siteName, whereIs, placeText, offerPlaces, jobPlace } from "../client/js/places.js";
import { TRAIT_KEYS, LEGEND_COVER } from "../client/js/models.js";
import { createAlarmWatch } from "../client/js/controls.js";
import { world } from "../debugging/six_lib.mjs";
import { placeAgent } from "./helpers.js";
import { buildView } from "../engine/view.js";
import { json } from "./feel_scene.js";

const EN = json("client/i18n/en.json"), NO = json("client/i18n/no.json"), { walk, areaPalette } = json("client/assets/metadata/style_tokens.json");
const say = (texts) => (key, ...args) => { assert.ok(texts[key], `no line ${key}`); return texts[key].replace(/\{(\d+)\}/g, (_, i) => args[Number(i)] ?? ""); };
const ALL = [...new Set(PLACES.flatMap((row) => Object.values(row).flat()))];
const { state, districts } = world(4711);
placeAgent(state, { cellX: 20, cellY: 20 });
const view = buildView(state, 0, state.rules.detection), kinds = siteKinds(view, districts);
const offer = (id, site, more = {}) => ({ id, kind: 1, siteId: site.id, siteIdB: -1, goalX: site.cellX, goalY: site.cellY, ...more });

test("all seventeen places and all six districts have a name in both languages, each its own", () => {
  assert.equal(ALL.length, 17);
  for (const texts of [EN, NO]) {
    const names = ALL.map((k) => say(texts)(`site.${k}`)), at = TRAIT_KEYS.map((k) => say(texts)(`in.${k}`));
    assert.equal(new Set(names).size, 17); assert.equal(new Set(at).size, 6);
    // No longer than the line at the top has room for on the narrowest phone (the mobile gate measures it).
    for (const n of names) assert.ok(n.length <= 16, n);
  }
  // The district is told by the same word as everywhere else.
  for (const k of TRAIT_KEYS) for (const texts of [EN, NO]) assert.ok(texts[`in.${k}`].toLowerCase().includes(texts[k].toLowerCase().slice(0, 4)), k);
});

test("a site is named by what it is inside: the words ask the same function as the walls do", () => {
  const inside = kitsOf(view.sites, districts.traits);
  assert.ok(new Set(inside.values()).size >= 5);
  for (const s of view.sites) {
    assert.equal(kinds.get(s.id), inside.get(s.id));
    const trait = TRAIT_KEYS[districts.traits[s.districtId]];
    assert.equal(siteName(view, districts, s, say(EN)), `${EN[`site.${inside.get(s.id)}`]} ${EN[`in.${trait}`]}`);
  }
});

test("an offer says place and district, the walk and the direction, and where it leads on to", () => {
  const [a, b] = view.sites;
  for (const texts of [EN, NO]) {
    const t = say(texts), line = offerPlaces(view, [offer(1, a, { kind: 0, siteIdB: b.id })], districts, walk, t).get(1), first = siteName(view, districts, a, t);
    assert.ok(line.startsWith(first[0].toUpperCase() + first.slice(1)), line);
    assert.ok(line.endsWith(siteName(view, districts, b, t)), line);
    assert.match(line, texts === EN ? / walk (north|south|east|west)/ : / å gå mot (nord|sør|øst|vest)/);
  }
});

test("without a map of the city, or where no site is, only what is known is said", () => {
  const [a] = view.sites, free = { x: 20, y: 20 };
  assert.equal(siteKinds(view, null).size, 0, "no guess at the place");
  assert.doesNotMatch(placeText(whereIs(view, null, a.cellX, a.cellY, walk), say(EN)), / in /);
  const there = whereIs(view, districts, free.x, free.y, walk);
  assert.equal(there.kind, null);
  assert.match(placeText({ ...there, seconds: null }, say(EN)), /^[A-Z]\w+$/);
});

test("at the top the job at hand has its place, outside, inside and on the way back", () => {
  const [a, b] = view.sites, t = say(EN), at = (job, more = {}) => jobPlace({ ...view, ...more }, districts, job, walk, t), name = siteName(view, districts, a, t), other = siteName(view, districts, b, t);
  assert.match(at(offer(1, a)), new RegExp(`^${name}, .* walk$`));
  assert.equal(at(offer(1, a), { agents: [{ ...view.agents[0], insideAreaId: 3 }] }), name, "inside there is no walk to it");
  assert.equal(jobPlace(view, districts, offer(1, a), walk, t, true), name, "in a small window the arrow says how far");
  // To his HQ with the goods: that is no site, and the line says where that is.
  const home = at(offer(1, a, { goalX: 20, goalY: 26 }));
  assert.doesNotMatch(home, new RegExp(EN[`site.${kinds.get(a.id)}`]));
  assert.match(at(offer(1, a, { goalX: b.cellX, goalY: b.cellY })), new RegExp(`^${other}, `), "a courier's second place");
  // One who is owed is where he is held: no contract site at all.
  assert.match(at({ id: 2, kind: 2, recovery: true, siteId: -1, siteIdB: -1, goalX: 20, goalY: 26 }), /^[A-Z]\w+, /);
});

test("an alarm says at which place it is", () => {
  const site = view.sites[2], news = createAlarmWatch(), on = (stage, active = []) => news({ ...view, active, tick: 10, sites: [{ ...site, alarmStage: stage }] });
  const [up] = on(1), [more] = on(2);
  assert.deepEqual([up.site.id, more.site.id], [site.id, site.id]);
  for (const key of ["toast.alarmRaised", "toast.alarmEscalated", "toast.alarmOnJob"]) for (const texts of [EN, NO]) assert.match(texts[key], /\{0\}/, key);
  const own = createAlarmWatch()({ ...view, active: [offer(1, site)], sites: [{ ...site, alarmStage: 1 }] });
  assert.deepEqual([own[0].key, own[0].site.id], ["toast.alarmOnJob", site.id]);
});

test("the legend says that furniture inside a painted edge is cover, with its picture", () => {
  const { group, labelKey, shape, colours } = LEGEND_COVER;
  assert.equal(group, "legend.group.threat");
  assert.equal(shape, "cover");
  assert.match(EN[labelKey], /painted edge/i); assert.match(EN[labelKey], /cover/i);
  assert.match(NO[labelKey], /malt kant/i); assert.match(NO[labelKey], /dekning/i);
  // Its colours are those of the places themselves.
  for (const name of colours) assert.match(areaPalette.interiors.common[name] ?? "", /^#/, name);
});

test("the legend draws the row on cover, and in its own group", () => {
  const page = readFileSync(new URL("../client/js/main.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.match(page, /if \(group\.groupKey === LEGEND_COVER\.group\) list\.appendChild\(coverRow\(\)\)/);
});

test("the way home is no extraction, and the button after it does not promise the world (D93, D94)", () => {
  for (const [texts, extraction, on] of [[EN, /extraction/i, "CONTINUE"], [NO, /uthenting/i, "FORTSETT"]]) {
    assert.doesNotMatch(texts["debrief.title"], extraction);
    assert.equal(texts["debrief.returnToWorld"], on);
  }
});
