// test/news.test.js — what the page says when his city or his season is another one
// (S12, D80/Q106, Q108). The browser gate goes through both with a real server.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { firmLabel, newSeasonLines, sortieLostLines } from "../client/js/controls.js";

const catalog = (l) => JSON.parse(readFileSync(new URL(`../client/i18n/${l}.json`, import.meta.url), "utf8"));
const t = (words) => (key, ...args) => {
  assert.ok(key in words, key);
  return words[key].replace(/\{(\d+)\}/g, (_, i) => String(args[i] ?? ""));
};
const content = { firms: { firms: [{ id: 0, name: "Kestrel" }, { id: 1, name: "Ember" }] } };

test("his own Firm has a name before he lands, and it is not the number", () => {
  const view = { firm: { id: 9, nameId: 1 }, firms: [{ id: 3, nameId: 0 }] };
  assert.equal(firmLabel(content, view, 9, t(catalog("en"))), "Ember");
  assert.equal(firmLabel(content, view, 3, t(catalog("en"))), "Kestrel");
});

test("the end of a season says which Firm he has now, as soon as that is known, in both languages", () => {
  for (const l of ["en", "no"]) {
    const rotated = { closed: { season: 3 } };
    const first = newSeasonLines(rotated, content, null, 2, t(catalog(l)));
    assert.ok(first[0].includes("3"));
    assert.ok(!first.join().includes("{"));
    const then = newSeasonLines(rotated, content, { firm: { id: 9, nameId: 0 }, firms: [] }, 9, t(catalog(l)));
    assert.equal(then.filter((line) => line.includes("Kestrel")).length, 1, l);
    assert.ok(!first.some((line) => line.includes("Kestrel")));
  }
});

test("a sortie that ended with its city is said on the splash, and nothing when there was none", () => {
  for (const l of ["en", "no"]) {
    const [text] = sortieLostLines({ sortieLost: true }, t(catalog(l)));
    assert.ok(text.length > 40);
    assert.match(text, /upgrades|oppgraderinger/, "he keeps what he has paid for (Q162)");
    // The terminal does not wrap, and a phone 360 pixels wide shows 43 characters of it.
    assert.ok(text.split("\n").every((line) => line.length <= 40), l);
  }
  assert.deepEqual(sortieLostLines({ sortieLost: false }, t(catalog("en"))), []);
  assert.deepEqual(sortieLostLines(null, t(catalog("en"))), []);
});
