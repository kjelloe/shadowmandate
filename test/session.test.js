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
    say(msg) { this.seated ||= msg.type === "welcome"; this.on.message({ data: JSON.stringify(msg) }); }
    drop() { this.readyState = 3; this.on.close(); }
    close() { this.closing = true; }
  }
  const had = { WebSocket: globalThis.WebSocket, localStorage: globalThis.localStorage };
  const kept = { "sm.token": "mine" };
  globalThis.WebSocket = FakeSocket;
  globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; }, removeItem: (k) => { delete kept[k]; } };
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  t.after(() => { mock.timers.reset(); Object.assign(globalThis, had); });

  const events = [];
  const session = createRemoteSession({ url: "ws://test" });
  session.onChange((s, more) => events.push(...more.map((e) => e.type)));
  sockets[0].open();
  sockets[0].say({ type: "welcome", firmId: 3, token: "mine", view: { tick: 1 } });
  // The city goes on and is heard, as long as he has a seat and a connection.
  const wait = (ms) => {
    for (let left = ms; left > 0; left -= 1000) {
      const on = sockets.at(-1);
      if (on.seated && on.readyState === 1 && !on.closing && !session.elsewhere) on.say({ type: "view", view: { tick: 2 }, events: [] });
      mock.timers.tick(Math.min(left, 1000));
    }
  };
  return { session, sockets, events, kept, wait, silence: (ms) => mock.timers.tick(ms) };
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
  wait(60_000);
  sockets[0].drop();
  wait(3_600_000);
  assert.equal(sockets.length, 1, "it went back for the seat");
  assert.equal(session.lost, false, "it is parked, not lost");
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

test("from the loss of the connection to the welcome after it the page can say that it is lost", (t) => {
  const { session, sockets, events, wait } = connected(t);
  assert.equal(session.lost, false);
  assert.equal(session.send({ type: 20 }), true);
  sockets[0].drop();
  assert.equal(session.lost, true);
  assert.deepEqual(events, ["disconnected"]);
  assert.equal(session.send({ type: 20 }), false, "an order that goes nowhere has to be told");
  wait(500);
  sockets[1].open();
  assert.equal(session.lost, true, "an open line is no seat");
  assert.equal(session.send({ type: 20 }), false);
  sockets[1].say({ type: "welcome", firmId: 3, token: "mine", view: { tick: 5 } });
  assert.equal(session.lost, false);
  assert.equal(session.send({ type: 20 }), true);
});

test("a line on which nothing comes any more is given up, though nobody closed it", (t) => {
  const { session, sockets, events, silence, wait } = connected(t);
  wait(3_600_000);
  assert.equal(sockets.length, 1, "it hung up on a city that was talking");
  silence(7000);
  assert.equal(session.lost, false, "a slow moment is no loss");
  silence(3000);
  assert.deepEqual([session.lost, sockets[0].closing, events.filter((e) => e === "disconnected").length], [true, true, 1]);
  silence(500);
  assert.equal(sockets.length, 2);
  sockets[0].drop();
  assert.equal(events.filter((e) => e === "disconnected").length, 1, "its late good-bye is no second loss");
  sockets[1].open();
  silence(3_600_000);
  assert.equal(sockets.length, 2, "without a seat there is nothing to wait for");
});

test("the server closes a connection it takes for dead: he comes back like after any other loss", (t) => {
  const { session, sockets, wait } = connected(t);
  sockets[0].drop();
  wait(500);
  sockets[1].open();
  sockets[1].say({ type: "welcome", firmId: 3, token: "mine", view: { tick: 9 } });
  assert.deepEqual([session.lost, session.connected, sockets.length], [false, true, 2]);
});

test("a Firm that is another than last time is news, and says whether the season or a week did it", (t) => {
  const { session, sockets, wait, kept } = connected(t);
  const come = (firmId, season, more = {}) => {
    sockets.at(-1).drop();
    wait(500);
    sockets.at(-1).open();
    sockets.at(-1).say({ type: "welcome", firmId, token: "mine", view: { tick: 5 }, briefing: { worldId: "sample", standing: { season } }, ...more });
    const news = session.firmNews;
    session.firmNews = null;
    return news;
  };
  delete kept["sm.firm"];
  assert.deepEqual([come(3, 1), come(3, 1), come(5, 1), come(5, 1), come(6, 2)], [null, null, "released", null, "season"]);
  assert.equal(come(7, 2, { recoveryCode: "one-two" }), null, "a new person had no Firm before");
  sockets.at(-1).say({ type: "seasonRotated", closed: { season: 2 }, opened: {} });
  assert.equal(come(1, 3), null, "the end of the season has told him");
});

test("every view knows which cells are whose, from the welcome on, and forgets it with the city", (t) => {
  const { session, sockets } = connected(t), seen = [], say = (msg) => sockets[0].say(msg);
  session.onChange((s) => seen.push(s.view?.districtOwner));
  say({ type: "view", view: { tick: 2 }, events: [] });
  say({ type: "welcome", firmId: 3, token: "mine", view: { tick: 3 }, districtMap: { owner: [0, 1], traits: [] } });
  say({ type: "view", view: { tick: 4 }, events: [] });
  say({ type: "dropZones", zones: [], districtMap: { owner: [1, 1], traits: [] } });
  say({ type: "seasonRotated", closed: { season: 1 }, opened: {} });
  assert.deepEqual(seen, [null, [0, 1], [0, 1], [1, 1], undefined]);
});

const asks = (socket, type = "dropZones") => socket.sent.filter((m) => m.type === type).length;
test("the choice of a district is asked for until it comes, over a lost connection too, and no longer than he wants it", (t) => {
  const { session, sockets, wait } = connected(t);
  session.requestDropZones();
  wait(7000);
  assert.equal(asks(sockets[0]), 3, "at once, and every three seconds");
  sockets[0].say({ type: "dropZones", zones: [] });
  wait(9000);
  assert.equal(asks(sockets[0]), 3, "it has come");
  session.requestDropZones(); session.requestDropZones();
  sockets[0].drop();
  wait(500);
  sockets[1].open();
  wait(4000);
  assert.equal(asks(sockets[1]), 0, "not before he has a seat");
  sockets[1].say({ type: "welcome", firmId: 3, token: "mine", view: { tick: 9 } });
  wait(3000);
  assert.equal(asks(sockets[1]), 1);
  session.forgetDropZones();
  wait(9000);
  assert.equal(asks(sockets[1]), 1, "he has gone back");
  session.requestDropZones();
  sockets[1].say({ type: "error", reason: "too_fast" });
  wait(9000);
  assert.equal(asks(sockets[1]), 2, "no is an answer");
});

test("a server that takes him in and says nothing is given up, one that says no is not", (t) => {
  const { sockets, wait, silence } = connected(t);
  sockets[0].drop();
  wait(500);
  sockets[1].open();
  silence(28000);
  assert.ok(sockets.length === 2 && !sockets[1].closing, "a slow line has its time");
  silence(4000);
  assert.ok(sockets[1].closing);
  silence(1000);
  assert.equal(sockets.length, 3);
  sockets[2].open();
  sockets[2].say({ type: "error", reason: "world_full" });
  silence(60000);
  assert.equal(sockets.length, 3, "he stands at the door and has read why");
});

test("a recovery code that gets no answer is given back to him", (t) => {
  const { session, sockets, events, wait } = connected(t);
  session.claim("one two");
  wait(19000);
  assert.ok(!events.includes("claimRefused"));
  wait(2000);
  assert.equal(events.filter((e) => e === "claimRefused").length, 1);
  session.claim("one two");
  sockets[0].say({ type: "error", reason: "unknown_code" });
  wait(60000);
  assert.equal(events.filter((e) => e === "claimRefused").length, 2, "told once");
});
