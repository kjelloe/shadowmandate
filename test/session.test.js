// test/session.test.js — the client's connection (S12): when it comes back by
// itself, and when it waits to be asked (D78/Q100).

import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { createRemoteSession } from "../client/js/session.js";

function connected(t) {
  const sockets = [];
  class FakeSocket {
    static OPEN = 1;
    constructor() { this.readyState = 0; this.on = {}; this.sent = []; sockets.push(this); }
    addEventListener(type, fn) { this.on[type] = fn; }
    send(raw) { this.sent.push(JSON.parse(raw)); }
    open() { this.readyState = 1; this.on.open(); }
    say(msg) { this.on.message({ data: JSON.stringify(msg) }); }
    drop() { this.readyState = 3; this.on.close(); }
    close() { this.closing = true; }
  }
  const had = { WebSocket: globalThis.WebSocket, localStorage: globalThis.localStorage };
  const kept = { "sm.token": "mine" };
  globalThis.WebSocket = FakeSocket;
  globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } };
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => { mock.timers.reset(); Object.assign(globalThis, had); });

  const events = [];
  const session = createRemoteSession({ url: "ws://test" });
  session.onChange((s, more) => events.push(...more.map((e) => e.type)));
  sockets[0].open();
  sockets[0].say({ type: "welcome", firmId: 3, token: "mine", view: { tick: 1 } });
  return { session, sockets, events, wait: (ms) => mock.timers.tick(ms) };
}
const taken = { type: "error", reason: "seat_taken" };

test("a dropped connection comes back by itself", (t) => {
  const { sockets, session, wait } = connected(t);
  sockets[0].drop();
  wait(500);
  assert.equal(sockets.length, 2);
  sockets[1].drop();
  wait(999);
  assert.equal(sockets.length, 2, "the second wait is longer");
  wait(1);
  sockets[2].open();
  assert.deepEqual(sockets[2].sent, [{ type: "hello", token: "mine" }]);
  assert.equal(session.elsewhere, false);
});

test("a tab whose seat was taken stays away, however long and however it is closed", (t) => {
  const { session, sockets, events, wait } = connected(t);
  sockets[0].say(taken);
  assert.equal(session.elsewhere, true);
  assert.deepEqual(events, ["seatTaken"]);
  sockets[0].drop();
  wait(3_600_000);
  assert.equal(sockets.length, 1, "it went back for the seat");
  assert.equal(session.elsewhere, true);
});

test("asked to, it takes the seat back, and is elsewhere until the welcome", (t) => {
  const { session, sockets, wait } = connected(t);
  sockets[0].say(taken);
  sockets[0].drop();
  session.takeOver();
  session.takeOver();
  assert.equal(sockets.length, 2, "one press, one connection");
  sockets[1].open();
  assert.deepEqual(sockets[1].sent, [{ type: "hello", token: "mine" }]);
  assert.equal(session.elsewhere, true);
  sockets[1].say({ type: "welcome", firmId: 3, token: "mine", view: { tick: 9 } });
  assert.equal(session.elsewhere, false);
  sockets[1].drop();
  wait(500);
  assert.equal(sockets.length, 3, "back in the seat, it reconnects like any other tab");
});

test("a take-over that finds no server keeps trying", (t) => {
  const { session, sockets, wait } = connected(t);
  sockets[0].say(taken);
  sockets[0].drop();
  session.takeOver();
  sockets[1].drop();
  wait(500);
  assert.equal(sockets.length, 3);
  assert.equal(session.elsewhere, true);
});

test("the old connection closing after the take-over opens nothing", (t) => {
  const { session, sockets, wait } = connected(t);
  sockets[0].say(taken);
  session.takeOver();
  assert.equal(sockets[0].closing, true);
  sockets[1].open();
  sockets[1].say({ type: "welcome", firmId: 3, token: "mine", view: { tick: 9 } });
  sockets[0].say(taken);
  sockets[0].drop();
  wait(60_000);
  assert.equal(sockets.length, 2);
  assert.deepEqual([session.connected, session.elsewhere], [true, false]);
});

test("nobody can take over a seat he has", (t) => {
  const { session, sockets } = connected(t);
  session.takeOver();
  assert.equal(sockets.length, 1);
});

test("a connection that is opened and refused is tried again less and less often", (t) => {
  const { sockets, wait } = connected(t);
  sockets[0].drop();
  for (const [i, pause] of [500, 1000, 2000, 4000, 8000, 8000].entries()) {
    wait(pause - 1);
    assert.equal(sockets.length, i + 1, `came back within ${pause} ms`);
    wait(1);
    sockets[i + 1].open();
    sockets[i + 1].say({ type: "error", reason: "too_many_connections" });
    sockets[i + 1].drop();
  }
});

test("once he is let in, the next wait is the short one again", (t) => {
  const { sockets, wait } = connected(t);
  sockets[0].drop();
  wait(500);
  sockets[1].drop();
  wait(1000);
  sockets[2].open();
  sockets[2].say({ type: "welcome", firmId: 3, token: "mine", view: { tick: 5 } });
  sockets[2].drop();
  wait(500);
  assert.equal(sockets.length, 4);
});
