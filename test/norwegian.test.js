// test/norwegian.test.js — one Norwegian word for each thing (CF-11). The table is in S12, and
// this holds the catalogue to it, so that there is no second list to go out of step.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { json } from "./feel_scene.js";

const EN = json("client/i18n/en.json"), NO = json("client/i18n/no.json");
const SPEC = readFileSync(new URL("../specs/systems/S12_client_ui.md", import.meta.url), "utf8");
const words = (cell) => cell.split(",").map((w) => w.trim()).filter(Boolean);
const TABLE = SPEC.slice(SPEC.indexOf("## One Norwegian word for each thing")).split("\n")
  .filter((line) => /^\| [a-z]/.test(line)).map((line) => line.split("|").slice(1, 5).map((c) => c.trim()))
  .map(([english, norwegian, not]) => ({ english: words(english), norwegian: words(norwegian), not: words(not) }));
// The start of a word: "agenten" is agent, "innstillinger" is not stilling.
const starts = (word) => new RegExp(`(?<![\\p{L}])${word}`, "iu"), whole = (word) => new RegExp(`(?<![\\p{L}])${word}(?![\\p{L}])`, "iu");

// Lines where the English word means something else, or the Norwegian one goes without it.
const OTHERWISE = {
  "access.lift": "a button in a narrow stack; keys.lift has the whole word",
};

test("the table in S12 is there and says something of each thing", () => {
  assert.ok(TABLE.length >= 18, `${TABLE.length} rows`);
  for (const row of TABLE) assert.ok(row.english.length && row.norwegian.length && row.not.length, JSON.stringify(row));
});

test("no Norwegian line has a word that the table has put aside", () => {
  const found = [];
  for (const { not } of TABLE) for (const word of not) {
    // Short ones are abbreviations: only whole.
    const is = word.length <= 4 ? whole(word) : starts(word);
    for (const [key, text] of Object.entries(NO)) if (is.test(text)) found.push(`${key}: ${word}: ${text}`);
  }
  assert.deepEqual(found, []);
});

test("where the English line names the thing, the Norwegian line has its word", () => {
  const found = [];
  for (const { english, norwegian } of TABLE) for (const word of english) for (const [key, text] of Object.entries(EN)) {
    if (whole(word).test(text) && !(key in OTHERWISE) && !norwegian.some((n) => new RegExp(n, "iu").test(NO[key]))) found.push(`${key}: ${word}: ${NO[key]}`);
  }
  assert.deepEqual(found, []);
});
