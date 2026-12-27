// test/clock.test.js — a clock that is set, wrong, or stands still does not end a season,
// give a Firm away or stop the saves (S10, server/clock.js).

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Calendar } from "../server/clock.js";
import { World } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { SaveFile } from "../server/save.js";
import { Allowance } from "../server/limits.js";
import { TICKS_PER_DAY } from "../engine/season.js";
import { CMD_ACTIVATE_EVAC, CMD_DROP_IN } from "../engine/commands.js";
import { connect, hostedServer, tempDir, until } from "./live_server.js";
import { RULES, SEATS } from "./helpers.js";

const HOUR = 3_600_000, DAY = 24 * HOUR, START = 1_800_000_000_000;
const CONFIRM = 60_000;

// The wall clock, which people and time servers set, and the one that only counts.
function machine({ seen = null, wall = START } = {}) {
  const m = { wall, steady: 5000, said: [] };
  m.calendar = new Calendar({ seen, wall: () => m.wall, steady: () => m.steady, jumpMs: HOUR, confirmMs: CONFIRM, say: (line) => m.said.push(line) });
  m.pass = (ms, step = 1000) => { for (let left = ms; left > 0; left -= step) { m.wall += Math.min(step, left); m.steady += Math.min(step, left); m.calendar.now(); } };
  return m;
}

test("on a machine with a good clock the calendar is the clock", () => {
  const m = machine();
  m.pass(DAY, 10_000);
  m.wall += 300;                                   // a time server at work
  assert.equal(m.calendar.now(), m.wall);
  assert.deepEqual(m.said, []);
});

test("set back: the calendar never goes back, it goes on at its own pace until the clock has caught up", () => {
  const m = machine();
  m.pass(1000);
  const before = m.calendar.now();
  m.wall -= HOUR;
  assert.equal(m.calendar.now(), before);
  m.pass(10_000);
  assert.equal(m.calendar.now(), before + 10_000);
  assert.equal(m.said.length, 1, m.said.join("\n"));
  m.wall += HOUR;
  assert.equal(m.calendar.now(), m.wall);
});

test("a little ahead, as after a short sleep of the machine: it is believed", () => {
  const m = machine();
  m.wall += HOUR / 2;
  assert.equal(m.calendar.now(), m.wall);
  assert.deepEqual(m.said, []);
});

test("far ahead: one reading is not believed, nor many within the minute; a clock that is right again changes nothing", () => {
  const m = machine();
  m.wall += 40 * DAY;
  m.pass(CONFIRM - 2000);
  assert.ok(m.calendar.now() - START < HOUR);
  assert.match(m.said.join("\n"), /ahead/);
  const { doubt } = m.calendar;
  assert.ok(doubt);
  m.wall -= 40 * DAY;
  assert.equal(m.calendar.now(), m.wall);
  assert.deepEqual([m.calendar.doubt, doubt.settled], [null, 0]);
  m.pass(2 * CONFIRM);
  assert.equal(m.calendar.now(), m.wall);
});

test("far ahead and it stays so: then it is the date", () => {
  const m = machine();
  m.wall += 3 * DAY;
  m.calendar.now();
  const { doubt } = m.calendar;
  m.pass(CONFIRM + 1000);
  assert.equal(m.calendar.now(), m.wall);
  assert.equal(doubt.settled, 3 * DAY);
  assert.equal(m.said.length, 2, m.said.join("\n"));
});

test("a clock that jumps about is a new doubt at each jump", () => {
  const m = machine();
  m.wall += 3 * DAY;
  m.pass(CONFIRM - 5000);
  m.wall += 30 * DAY;
  m.pass(CONFIRM - 5000);
  assert.ok(m.calendar.now() - START < HOUR);
});

test("at a start the calendar is no earlier than when the server was last there, and a long time away is confirmed first", () => {
  const back = machine({ seen: START, wall: START - 30 * DAY });
  assert.equal(back.calendar.now(), START);
  const soon = machine({ seen: START - HOUR / 2 });
  assert.equal(soon.calendar.now(), START);
  const late = machine({ seen: START - 40 * DAY });
  assert.equal(late.calendar.now(), START - 40 * DAY);
  late.pass(CONFIRM + 1000);
  assert.equal(late.calendar.now(), late.wall);
});

// ── A world by that calendar ───────────────────────────────────────────────

function host(t, seen = null) {
  const dir = mkdtempSync(join(tmpdir(), "sm-clock-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "world.json"), m = machine({ seen });
  const ledger = new LedgerStore(join(dir, "ledger.json"), { startingBank: 200 });
  const world = new World({ id: "w", seed: 4711, size: 48, rules: RULES, ledger, ...SEATS(3), saveSeconds: 60,
    calendar: m.calendar, now: () => m.calendar.now(), steady: () => m.steady, saves: new SaveFile(path, () => {}) });
  world.start = () => {};
  const he = { send() {} };
  return { m, world, ledger, path, he,
    hello: () => { he.firmId = world.join(null, he.send).firmId; },
    leave: () => world.unseat(he.firmId, he.send),
    run: (ticks) => { for (let i = 0; i < ticks; i++) { m.wall += 100; m.steady += 100; world.tick(); } } };
}

test("set back an hour: the world is saved every minute as before, and the log stays short", (t) => {
  const { m, world, path, hello, run } = host(t);
  hello();
  run(700);
  m.wall -= HOUR;
  const at = () => JSON.parse(readFileSync(path, "utf8").split("\n")[1]).state.tick;
  run(1300);
  assert.ok(existsSync(path) && world.state.tick - at() <= 600, `the last save is ${world.state.tick - at()} ticks old`);
  assert.ok(world.commandLog.length <= 700);
});

test("a wrong date for half a minute while the city sleeps ends no season and gives no Firm away", (t) => {
  const { m, world, hello, leave } = host(t);
  hello(); leave();
  m.wall += 40 * DAY;
  for (let i = 0; i < 30; i++) { m.pass(1000); world.endSeasonAsleep(); }
  assert.equal(world.seasonNumber, 1);
  assert.ok(world.standing().day < 1);
  m.wall -= 40 * DAY;
  hello();
  assert.deepEqual([world.seasonNumber, world.standing().day], [1, 0]);
});

test("a city that slept for days and is woken before the clock is believed gets the days when it is", (t) => {
  const { m, world, hello, run } = host(t, START - 3 * DAY);
  world.sleepingSince = START - 3 * DAY;
  hello();
  run(10);
  assert.equal(world.standing().day, 0);
  run(CONFIRM / 100 + 20);
  assert.equal(world.standing().day, 3);
  assert.ok(world.state.tick < 3 * TICKS_PER_DAY + 2000);
  run(3000);
  assert.ok(world.state.tick < 3 * TICKS_PER_DAY + 5000, "counted twice");
  assert.equal(m.calendar.doubt, null);
});

test("and if he has landed by then, when he has gone home and the city sleeps again", (t) => {
  const { world, hello, leave, run, he } = host(t, START - 3 * DAY);
  world.sleepingSince = START - 3 * DAY;
  hello();
  const zone = world.autoDropZone(he.firmId);
  world.submit({ type: CMD_DROP_IN, firmId: he.firmId, cellX: zone.cellX, cellY: zone.cellY });
  run(CONFIRM / 100 + 50);
  assert.equal(world.standing().day, 0, "time does not jump under his feet");
  world.submit({ type: CMD_ACTIVATE_EVAC, firmId: he.firmId });
  run(RULES.hq.evacHoldTicks + 10);
  assert.equal(world.state.firms[he.firmId].state, 0, "the test needs him at home");
  leave();
  assert.notEqual(world.sleepingSince, null);
  assert.equal(world.standing().day, 3);
});

test("a rate limit is not disturbed by a clock that is set", (t) => {
  const real = Date.now;
  let set = 0;
  t.mock.method(Date, "now", () => real() + set);
  const allowance = new Allowance(20, 2), taken = () => [...Array(5)].filter(() => allowance.take()).length;
  assert.equal(taken(), 2);
  set = DAY;
  assert.equal(taken(), 0, "a clock that is set ahead fills it");
  set = -DAY;
  assert.equal(taken(), 0);
  assert.ok(allowance.left > -1, "and one that is set back takes a day of it away");
});

// ── The real server ────────────────────────────────────────────────────────

// Its clock jumps by the days in SKIP, there at the first signal and back at the next.
const CLOCK = `--import=data:text/javascript,${encodeURIComponent(`let on = 0; const now = Date.now;
  Date.now = () => now() + on; process.on("SIGUSR2", () => { on = on ? 0 : process.env.SKIP * 864e5; });`)}`;

test("over a real server: a date far ahead ends the season only when it stays", async (t) => {
  const { port, get, server, said } = await hostedServer(t, { NODE_OPTIONS: CLOCK, SKIP: "40", CLOCK_CONFIRM_SECONDS: "3" }, tempDir(t));
  const he = await connect(port);
  he.socket.close();
  await until("the city to sleep", async () => (await get("/health")).worlds[0].sleeping);
  const season = async () => (await get("/worlds")).worlds[0].season;
  server.kill("SIGUSR2");
  await until("the server to notice", () => /ahead/.test(said()));
  assert.equal(await season(), 1);
  server.kill("SIGUSR2");
  await until("the clock to be right again", () => /right again/.test(said()));
  assert.equal(await season(), 1);
  server.kill("SIGUSR2");
  await until("the next season", async () => await season() === 2);
});
