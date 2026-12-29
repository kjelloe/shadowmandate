// test/page_cf12.test.js — small faults of the page (CF-12, S12): what can be read, what is
// said when the arrow has no place, and how far out a mark takes the picture.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { overlayRows, toastsFor, journalLine } from "../client/js/models.js";
import { createWayInWords } from "../client/js/panes.js";
import { cellsForBoth, openHalf, middleFor } from "../client/js/keymark.js";
import { firmNewsLines } from "../client/js/controls.js";
import { wayText } from "../client/js/places.js";
import { json } from "./feel_scene.js";

const EN = json("client/i18n/en.json"), NO = json("client/i18n/no.json");
const css = readFileSync(new URL("../client/style.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

test("a shop says how much is missing for what he cannot pay", () => {
  const shop = { kind: "shop", catalog: [{ key: "a", cost: 90, effect: { type: "upgrade", slot: "carry" } }, { key: "b", cost: 40, effect: { type: "cover" } }] };
  assert.deepEqual(overlayRows(shop, false, [], 50).map((r) => r.short), [40, 0]);
  assert.deepEqual(overlayRows(shop, false, [], 40).map((r) => r.short), [50, 0], "the exact price is enough");
  const talk = { kind: "dialogue", options: [{ key: "c", cost: 30 }, { key: "d" }] };
  assert.deepEqual(overlayRows(talk, false, [], 0).map((r) => r.short), [30, 0]);
  for (const texts of [EN, NO]) assert.match(texts["shop.short"], /\{0\}/);
});

test("nothing in a list is made hard to read by fading the whole row", () => {
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/\bli\b|unaffordable|locked/.test(selector)) assert.ok(!/opacity/.test(body), `${selector.trim()} {${body.trim()}}`);
  }
});

test("pay, price and button stand in the same columns all the way down a list", () => {
  const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, s, b]) => [s, b]);
  const lists = rule.find(([, b]) => /grid-template-columns: minmax\(0, 1fr\) auto auto;/.test(b)), rows = rule.find(([, b]) => /subgrid/.test(b));
  for (const id of ["#board-list", "#building-options", "#captured-options"]) assert.ok(lists[0].includes(id) && rows[0].includes(id), id);
});

test("without a place for the arrow the line at the top says the way, and does not flicker with it", () => {
  const words = createWayInWords();
  assert.equal(words(true, 0), false, "the arrow says it");
  assert.equal(words(false, 100), true);
  assert.equal(words(true, 200), true, "the arrow has a place for a moment");
  assert.equal(words(false, 2000), true);
  assert.equal(words(true, 4900), true);
  assert.equal(words(true, 5000), false);
});

test("and those words are the time and the direction, short enough for a low window", () => {
  const say = (texts) => wayText({ seconds: 90, windKey: "wind.south" }, (key, ...args) => texts[key].replace(/\{(\d)\}/g, (_, n) => args[n]));
  assert.equal(say(EN), "1\u00bd min walk south");
  assert.equal(say(NO), "1\u00bd min \u00e5 g\u00e5 mot s\u00f8r");
});

test("a few steps of the mark upwards do not take a low window far out", () => {
  // Four presses straight up the screen are four cells on the diagonal of the grid.
  const up = (presses) => ({ right: 0, down: (presses / Math.SQRT2) * Math.sin(Math.PI / 4) }), low = { width: 640, height: 360 };
  assert.ok(cellsForBoth(up(4), low) < 6, `${cellsForBoth(up(4), low)}`);
  assert.ok(cellsForBoth(up(8), low) < 11, `${cellsForBoth(up(8), low)}`);
  for (const picture of [low, { width: 1280, height: 720 }, { width: 390, height: 844 }, { ...low, shiftY: -40 }]) {
    for (const presses of [-8, -3, 5, 12]) {
      const cells = cellsForBoth(up(presses), picture), half = openHalf(cells, picture), pixel = picture.width / cells;
      const middle = middleFor(half.low, 0, up(presses).down, half.down) - half.low;
      for (const at of [0, up(presses).down]) {
        const y = picture.height / 2 + (at - middle) * pixel;
        assert.ok(y > 56 && y < picture.height - 12, `${presses} in ${picture.width}x${picture.height}: ${y.toFixed()}`);
      }
    }
  }
});

test("what happened to a tent, a raid and his Firm is said, to each side in its own words", () => {
  const said = (event) => ({ toast: toastsFor([event], 1, new Set([7]))[0]?.key ?? null, log: journalLine(event, 1)?.key ?? null });
  assert.deepEqual(said({ type: "cacheLooted", firmId: 1, byFirmId: 2, amount: 60 }), { toast: "toast.cacheLooted", log: "journal.cacheLooted" });
  assert.deepEqual(said({ type: "cacheLooted", firmId: 2, byFirmId: 1, amount: 60 }), { toast: "toast.youLooted", log: "journal.youLooted" });
  assert.deepEqual(said({ type: "raidEnded", firmId: 1, targetKind: 0 }), { toast: "raid.over", log: "raid.over" });
  assert.deepEqual(said({ type: "raidEnded", firmId: 1, targetKind: 1 }), { toast: "raid.overPost", log: "raid.overPost" });
  assert.deepEqual(said({ type: "raidSucceeded", firmId: 1, targetKind: 0 }), { toast: "raid.succeeded", log: "raid.succeeded" });
  assert.equal(said({ type: "raidIncoming", firmId: 1, targetKind: 1 }).log, "toast.raidOnPost", "the message is gone in four seconds, the log is not");
  assert.equal(said({ type: "raidIncoming", firmId: 1, targetKind: 0 }).log, "toast.raidIncoming");
  assert.equal(said({ type: "defenceNoticed", firmId: 1 }).log, "toast.defenceNoticed");
  const t = (key, ...args) => EN[key].replace("{0}", args[0]);
  assert.match(firmNewsLines("released", "Kestrel", t).join("\n"), /Yours is Kestrel now/);
});
