// test/limits.test.js — what one connection and one address may ask of the server
// (S11, D79/Q105). The real sockets are in socket.test.js.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Allowance, addressOf, ClaimWait, NewIdentities, serverLimits } from "../server/limits.js";
import { World } from "../server/world.js";
import { admitCommand, CLIENT_FIELDS } from "../server/admit.js";
import * as COMMANDS from "../engine/commands.js";
import { RULES, SEATS } from "./helpers.js";

const LIMITS = serverLimits(RULES, {});
const HOUR = 3_600_000;

test("Q105: an address gets so many new identities a day, and other addresses are not counted with it", () => {
  let clock = 0;
  const fresh = new NewIdentities({ ...LIMITS, identitiesPerAddress: 2 }, () => clock);
  for (const address of ["a", "a", "b"]) { assert.ok(fresh.room(address)); fresh.count(address); }
  assert.equal(fresh.room("a"), false);
  assert.ok(fresh.room("b"));
  clock = 24 * HOUR - 1;
  assert.equal(fresh.room("a"), false);
  clock += 1;
  assert.ok(fresh.room("a"));
  fresh.count("c");
  assert.equal(fresh.given.size, 1, "addresses are forgotten once they no longer matter");
  const none = new NewIdentities({ ...LIMITS, identitiesPerAddress: 0 }, () => clock);
  for (let i = 0; i < 50; i++) none.count("a");
  assert.ok(none.room("a"), "0 is no limit");
});

test("the wait after a recovery code doubles, for the address, and is forgotten a day after the last", () => {
  let clock = 0;
  const wait = new ClaimWait(LIMITS, () => clock);
  const waits = [];
  for (let i = 0; i < 14; i++) {
    assert.ok(wait.ready("a", {}));
    wait.count("a", {});
    const from = clock;
    while (!wait.ready("a", {})) clock += 1000;
    waits.push((clock - from) / 1000);
  }
  assert.deepEqual(waits, [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 3600, 3600]);
  assert.ok(wait.ready("b", {}));
  wait.count("a", {});
  clock += LIMITS.claimMemoryHours * HOUR;
  wait.count("b", {});
  assert.equal(wait.tried.size, 1);
  assert.ok(wait.ready("a", {}));
  wait.count("a", {});
  clock += 1000;
  assert.ok(wait.ready("a", {}), "it begins at one second again");
});

test("a connection has only so many tries, however long it waits", () => {
  let clock = 0;
  const wait = new ClaimWait(LIMITS, () => clock), connection = {};
  for (let i = 0; i < LIMITS.claimsPerConnection; i++) {
    assert.ok(wait.ready("a", connection), `try ${i + 1}`);
    wait.count("a", connection);
    clock += LIMITS.claimWaitMaxSeconds * 1000;
  }
  assert.equal(wait.ready("a", connection), false);
  assert.ok(wait.ready("a", {}));
});

test("an allowance lets a burst through, then the rate, then nothing", () => {
  let clock = 0;
  const a = new Allowance(20, 40, () => clock), taken = (n) => [...Array(n)].filter(() => a.take()).length;
  assert.equal(taken(100), 40);
  clock = 500;
  assert.equal(taken(100), 10);
  clock = 100_000;
  assert.equal(taken(100), 40, "a quiet minute does not save up more than one burst");
  const none = new Allowance(0, 40, () => clock);
  assert.ok([...Array(500)].every(() => none.take()));
});

test("Q105: the address is the socket's own unless a header is configured, and then the proxy's entry", () => {
  const from = (remoteAddress, headers = {}) => ({ socket: { remoteAddress }, headers });
  const said = { "x-forwarded-for": "9.9.9.9, 8.8.8.8" };
  assert.equal(addressOf(from("1.2.3.4", said)), "1.2.3.4", "a header anybody can send was believed");
  assert.equal(addressOf(from("127.0.0.1", said), "x-forwarded-for"), "8.8.8.8", "the proxy adds its entry at the end");
  assert.equal(addressOf(from("127.0.0.1", { "x-real-ip": "7.7.7.7" }), "x-real-ip"), "7.7.7.7");
  for (const bad of [{}, { "x-forwarded-for": "" }, { "x-forwarded-for": "8.8.8.8, unknown" }]) {
    assert.equal(addressOf(from("127.0.0.1", bad), "x-forwarded-for"), "127.0.0.1");
  }
  assert.equal(addressOf(from("::ffff:1.2.3.4")), "1.2.3.4");
  // A household has a whole IPv6 network, so that is one address: the first 56 bits.
  assert.equal(addressOf(from("2001:db8:1:2:aaaa::1")), addressOf(from("2001:db8:1:ff:bbbb:1:2:3")));
  assert.equal(addressOf(from("2001:db8::1")), addressOf(from("2001:0db8:0:0:5::")));
  assert.notEqual(addressOf(from("2001:db8:1:2::1")), addressOf(from("2001:db8:1:102::1")));
  assert.equal(addressOf(from(undefined)), "unknown", "a socket that is already gone");
});

test("the limits come from the data, a server may set its own, and a misspelt one stops it", () => {
  assert.equal(LIMITS.identitiesPerAddress, RULES.server.identitiesPerAddress);
  assert.ok(LIMITS.identitiesPerAddress * 3 < 13, "one address can take a third of a world");
  assert.equal(LIMITS.addressHeader, null);
  const own = serverLimits(RULES, { IDENTITIES_PER_ADDRESS: "40", CONNECTIONS_PER_ADDRESS: "0", FRAMES_PER_SECOND: "5",
    FRAME_BYTES: "100", ADDRESS_HEADER: "X-Forwarded-For" });
  assert.deepEqual([own.identitiesPerAddress, own.connectionsPerAddress, own.framesPerSecond, own.frameBytes, own.addressHeader],
    [40, 0, 5, 100, "x-forwarded-for"]);
  for (const wrong of ["many", "-1", "2.5", " "]) {
    assert.throws(() => serverLimits(RULES, { IDENTITIES_PER_ADDRESS: wrong }), /IDENTITIES_PER_ADDRESS/);
  }
});

test("no well-formed command, whatever its numbers, stops a world", () => {
  const world = new World({ id: "odd", seed: 4711, size: 48, rules: RULES, ledger: null, ...SEATS(3) });
  world.start = () => {};
  world.seat(5, () => {});
  const [zone] = world.dropZones();
  world.submit({ type: COMMANDS.CMD_DROP_IN, firmId: 5, cellX: zone.cellX, cellY: zone.cellY });
  world.tick();
  const agentId = world.state.agents.findIndex((a) => a.firmId === 5 && a.state === 1), landed = world.state;
  const odd = [-1, 0, 3, 99, 2 ** 31, Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER];
  let sent = 0;
  for (const type of Object.values(COMMANDS).filter(Number.isInteger)) {
    for (const v of odd) {
      const raw = { type, ...Object.fromEntries(CLIENT_FIELDS.slice(1).map((f) => [f, v])), firmId: 5, agentId };
      const { command } = admitCommand(raw, 5, world, null);
      if (!command) continue;
      sent++;
      COMMANDS.validate(command);
      world.submit(command);
      world.tick();
      world.state = landed;
    }
  }
  assert.ok(sent > 150, `${sent} commands`);
});

test("a command the engine cannot play is left out, and the world goes on", (t) => {
  t.mock.method(console, "error", () => {});
  const world = new World({ id: "odd", seed: 4711, size: 48, rules: RULES, ledger: null, ...SEATS(3) });
  world.start = () => {};
  world.seat(5, () => {});
  const poison = { type: COMMANDS.CMD_MOVE, get agentId() { throw new Error("cannot be read"); } };
  world.queue.push(poison, { type: COMMANDS.CMD_DISCONNECT, firmId: 5 });
  const { tick } = world.state;
  world.tick();
  assert.equal(world.state.tick, tick + 1);
  assert.equal(world.state.firms[5].graceTicks > 0, true, "the command after it was lost");
  assert.ok(!world.commandLog.includes(poison), "a replay would stop on it");
  assert.equal(console.error.mock.callCount(), 1, "and nobody was told");
});
