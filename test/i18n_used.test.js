// test/i18n_used.test.js — every line in the catalogues can reach a screen, and none
// promises a key nobody listens to (S13).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { STEPS } from "../client/js/steps.js";
import { CITY_TABS, LEGEND_GROUPS, LEGEND_STANCES, TRAIT_KEYS, buildingRole } from "../client/js/models.js";
import { PLACES } from "../client/js/interior.js";
import { itemCatalog } from "../engine/combat.js";
import { RULES } from "./helpers.js";
import { json } from "./feel_scene.js";

const root = new URL("../", import.meta.url);
const EN = json("client/i18n/en.json"), NO = json("client/i18n/no.json");
const read = (path) => readFileSync(new URL(path, root), "utf8");
const client = readdirSync(new URL("client/js", root)).map((f) => read(`client/js/${f}`).replace(/^\s*\/\/.*$/gm, "")).join("\n");

// Keys put together in code, and where their last part comes from. Refusals and the
// reasons a contract failed are checked against the engine in client_hand.test.js.
const PUT_TOGETHER = [
  ["`city.tab.${", CITY_TABS.map((t) => `city.tab.${t}`)],
  ["`${cityTab}.none`", ["history.none"]],
  ["`legend.mark.${", LEGEND_GROUPS.flatMap((g) => g.marks).map((m) => `legend.mark.${m}`)],
  ["`legend.stance.${", LEGEND_STANCES.map((s) => s.noteKey)],
  ["`places.${", [0, 1, 2, 3].map((k) => `places.${buildingRole(k)}`)],
  ["`site.${", [...new Set(PLACES.flatMap((row) => Object.values(row).flat()))].map((k) => `site.${k}`)],
  ["`in.${", TRAIT_KEYS.map((k) => `in.${k}`)],
  ["`item.${", itemCatalog(RULES.combat).map((i) => `item.${i.key}`)],
  ["`aim.${", ["out_of_range", "no_line_of_fire", "street_attacks_off", "target_protected", "blocked"].map((r) => `aim.${r}`)],
  ["`population.${", ["empty", "few", "busy", "full"].map((b) => `population.${b}`)],
  ["`toast.standoffEnded.${", ["withdrawn", "left", "shot"].map((r) => `toast.standoffEnded.${r}`)],
  ["`toast.letGo.${", ["hit", "step", "gone", "protected"].map((r) => `toast.letGo.${r}`)],
  ["`captured.why.${", ["captor", "patrol", "found", "surrendered", "left"].map((w) => `captured.why.${w}`)],
  ["t(`step.${id}.name`)", STEPS.map((s) => `step.${s.id}.name`)],
  ["t(`step.${step.id}`)", STEPS.map((s) => `step.${s.id}`)],
  ['${short ? "Short" : ""}`', ["down.leftShort", "down.heldShort"]],
  ["`hands.${", ["rescue", "capture"].map((a) => `hands.${a}`)],
  ["`${item.key}.what`", RULES.payloads.shops.flatMap((s) => s.catalog).filter((i) => i.effect.type === "upgrade").map((i) => `${i.key}.what`)],
  ["`alarm.site${", [1, 2, 3].map((n) => `alarm.site${n}`)],
  ["`alarm.compound${", [1, 2].map((n) => `alarm.compound${n}`)],
  ["`arrow.${", ["ring", "door"].map((n) => `arrow.${n}`)],
  ["`wind.${", ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"].map((w) => `wind.${w}`)],
  ["`reject.${", Object.keys(EN).filter((k) => k.startsWith("reject."))],
  ["`failed.${", Object.keys(EN).filter((k) => k.startsWith("failed."))],
];

function used() {
  const out = new Set();
  for (const [code, keys] of PUT_TOGETHER) {
    assert.ok(client.includes(code), `no code puts ${code} together any more`);
    for (const key of keys) out.add(key);
  }
  for (const m of client.matchAll(/"([a-z][\w]*(?:\.\w+)+)"/g)) out.add(m[1]);
  for (const m of read("client/index.html").matchAll(/data-i18n(?:-label)?="([^"]+)"/g)) out.add(m[1]);
  for (const file of ["payloads", "disguises"]) {
    for (const m of read(`data/buildings/${file}.json`).matchAll(/"(?:key|greetKey|quietKey)":\s*"([^"]+)"/g)) out.add(m[1]);
  }
  return out;
}

test("no line in the catalogues is one that nobody can see", () => {
  const seen = used();
  assert.ok(seen.size > 300, `the scan found only ${seen.size}`);
  assert.deepEqual(Object.keys(EN).filter((key) => !seen.has(key)), []);
});

// Which key it is stands in keys.js alone; the page prints it beside the word, and only
// where there is a keyboard. In a line it could not be taken away on a phone.
test("no line names a key of the keyboard", () => {
  for (const [lang, texts] of Object.entries({ EN, NO })) {
    for (const [key, text] of Object.entries(texts)) {
      assert.ok(!/\((ENTER|ESC|SPACE|MELLOMROM|TAB|[A-Z])\)/.test(text), `${lang} ${key}: ${text}`);
    }
  }
});
