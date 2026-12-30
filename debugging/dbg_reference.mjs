// debugging/dbg_reference.mjs — every screen there is, the districts, the compounds and the action,
// as a set to look at and to hold a later one against (CF-12). Seven folders, a sheet of each.
//
//   node debugging/dbg_reference.mjs reports/reference-era15      # about ten minutes, on the CPU
//   ONLY=3,5 node debugging/dbg_reference.mjs <folder>            # some of the seven
//
// The pictures are taken by dbg_layout.mjs and dbg_photos.mjs, which wait until nothing moves;
// this only says which and puts them in order. ImageMagick makes the sheets.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";

const ROOT = new URL("../", import.meta.url).pathname, TO = process.argv[2];
if (!TO) { console.error("say where to: node debugging/dbg_reference.mjs reports/reference-<era>"); process.exit(1); }
const HOME = isAbsolute(TO) ? TO : join(ROOT, TO), only = process.env.ONLY?.split(",");
const PORT = process.env.PROBE_PORT ?? "8996", TABS = JSON.parse(readFileSync(join(ROOT, "client/i18n/en.json"), "utf8"));

function probe(file, env) {
  const { status } = spawnSync(process.execPath, [`debugging/${file}`], { cwd: ROOT, stdio: "inherit", env: { ...process.env, PROBE_PORT: PORT, ...env } });
  if (status) throw new Error(`${file} ended with ${status}`);
}
// `city-3` is a place in a row; the name of the tab says more.
const { CITY_TABS } = await import("../client/js/models.js");
const named = (state) => state.replace(/^city-(\d+)$/, (_, n) => `city-${n.padStart(2, "0")}-${TABS[`city.tab.${CITY_TABS[n]}`].toLowerCase()}`);

// `pick`: which states go into which folder.
function screens(env, folders) {
  const dir = mkdtempSync(join(tmpdir(), "sm-ref-"));
  probe("dbg_layout.mjs", { ...env, OUT: dir, LABEL: "ref" });
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".png"))) {
    const state = named(file.replace(/^ref-(window-\d+x\d+|phone-\d+x\d+|sideways-\d+x\d+)-/, "").replace(/\.png$/, ""));
    const folder = folders.find(([, pick]) => pick(state))[0];
    // One file system to another: a copy.
    execFileSync("mv", [join(dir, file), join(HOME, folder, `${state}.png`)]);
  }
  rmSync(dir, { recursive: true });
}
function photos(folder, env, name) {
  const dir = relative(ROOT, join(HOME, folder));
  probe("dbg_photos.mjs", { W: "1280", H: "720", ...env, OUT: `${dir}/ref` });
  for (const file of readdirSync(join(HOME, folder)).filter((f) => f.startsWith("ref-"))) renameSync(join(HOME, folder, file), join(HOME, folder, name(file.slice(4))));
}

const city = (s) => s.startsWith("city-"), all = () => true;
const SETS = [
  { folders: ["1-screens-desktop", "2-city-info"], take: ([a, b]) => screens({ WIDTH: "1280", HEIGHT: "720" }, [[b, city], [a, all]]) },
  { folders: ["3-districts"], take: ([a]) => photos(a, {}, (f) => f) },
  { folders: ["4-compounds"], take: ([a]) => photos(a, { AREA: "1" }, (f) => f.replace("area", "compound-")) },
  { folders: ["5-action"], take: ([a]) => {
    photos(a, { MOMENTS: "1", ONLY: "industrial" }, (f) => f.replace("moment-", ""));
    photos(a, { FACES: "1", ONLY: "commercial,government", HOURS: "day,night" }, (f) => `patrols-${f}`);
  } },
  { folders: ["6-phone-upright"], take: ([a]) => screens({ SCREEN: "phone-390x844" }, [[a, all]]) },
  { folders: ["7-phone-sideways"], take: ([a]) => screens({ SCREEN: "sideways-844x390" }, [[a, all]]) },
];
// How wide a picture is on its sheet, and how many stand beside each other.
const SHEET = { 1: [480, 5], 2: [480, 4], 3: [440, 4], 4: [800, 2], 5: [440, 4], 6: [200, 11], 7: [380, 6] };
for (const { folders, take } of SETS) {
  if (only && !folders.some((f) => only.includes(f[0]))) continue;
  for (const f of folders) { rmSync(join(HOME, f), { recursive: true, force: true }); mkdirSync(join(HOME, f), { recursive: true }); }
  take(folders);
  for (const f of folders) {
    const [wide, across] = SHEET[f[0]], files = readdirSync(join(HOME, f)).sort();
    execFileSync("montage", ["-label", "%t", ...files.map((x) => join(HOME, f, x)), "-tile", `${across}x`, "-geometry", `${wide}x+5+5`, "-background", "#111", "-fill", "white", join(HOME, `sheet-${f}.jpg`)]);
    console.log(`${f}: ${files.length} pictures`);
  }
}
