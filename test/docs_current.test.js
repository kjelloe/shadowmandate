// The documents say which ruling and which era are the latest in several places, and three audits
// found one of them forgotten.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const rulings = [...read("specs/01_design_of_record.md").matchAll(/^\| \*\*D(\d+)\*\*/gm)].map((m) => Number(m[1]));
const last = Math.max(...rulings);

test("every range of rulings in the entry documents ends with the last ruling", () => {
  for (const path of ["README.md", "CLAUDE.md"]) {
    const ends = [...read(path).matchAll(/\bD1–D(\d+)/g)].map((m) => Number(m[1]));
    assert.ok(ends.length > 0, `${path} names no range`);
    assert.deepEqual(ends, ends.map(() => last), path);
  }
  assert.ok(read("specs/07_spec_map.md").includes(`(D1–D${last})`), "specs/07: the row of the design of record");
});

test("the index has a row for the last ruling", () => {
  assert.match(read("specs/00_document_index.md"), new RegExp(`^\\| D${last} \\|`, "m"));
});

test("the era that ships is the status and the last row of the era table in CLAUDE.md", () => {
  const { version } = JSON.parse(read("data/ruleset.json")), guide = read("CLAUDE.md");
  assert.match(version, /^sm-era-\d+$/);
  assert.ok(guide.slice(0, guide.indexOf("## The eras")).includes(`\`${version}\``), "status");
  assert.equal([...guide.matchAll(/^\| `(sm-era-\d+)`/gm)].at(-1)[1], version);
});

test("the three documents that count the suite and name the era agree with each other", () => {
  const { version } = JSON.parse(read("data/ruleset.json"));
  const counts = [["CLAUDE.md", /`npm test` = (\d+) green/], ["specs/00_document_index.md", /, (\d+) tests \(updated/], ["plan-implementation-order.md", /Suite (\d+), era/]]
    .map(([path, count]) => Number(read(path).match(count)?.[1]));
  assert.deepEqual(counts, counts.map(() => counts[0]));
  assert.match(read("specs/00_document_index.md").slice(0, 900), new RegExp(`\`${version}\``));
  assert.match(read("plan-implementation-order.md").slice(0, 1200), new RegExp(`era \`${version}\``));
});

test("the plan names no slice as not built that its own list has as built, and ends with the last ruling", () => {
  const plan = read("specs/10_reference_city_feel_plan.md"), head = plan.slice(0, 1500);
  assert.equal(Number(head.match(/rulings are D75–D(\d+)/)[1]), last);
  const open = head.match(/\*\*Not built:\*\* ([^.]+)\./)[1].split(", ");
  assert.ok(open.length > 0);
  const built = plan.slice(plan.indexOf("### 12.1"), plan.indexOf("### 12.2"));
  for (const slice of open) assert.ok(!built.includes(`| **${slice}** |`), slice);
});

test("every probe is named in the guide or in a spec, so that somebody finds it", () => {
  const specs = readdirSync(new URL("../specs", import.meta.url), { recursive: true }).filter((f) => f.endsWith(".md"));
  const said = [read("CLAUDE.md"), ...specs.map((f) => read(`specs/${f}`))].join("\n");
  for (const file of readdirSync(new URL("../debugging", import.meta.url)).filter((f) => /^dbg_.*\.mjs$/.test(f))) assert.ok(said.includes(file), file);
});
