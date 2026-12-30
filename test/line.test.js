// test/line.test.js — what is sent on one connection, and when it is given up, by the
// numbers (S11, server/line.js). Real connections are in silent_line.test.js.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Line, Lines } from "../server/line.js";
import { serverLimits } from "../server/limits.js";
import { RULES } from "./helpers.js";

const LIMITS = serverLimits(RULES, {});

function line(more = {}) {
  let clock = 0;
  const lines = more.lines ?? new Lines({ ...LIMITS, ...more.limits });
  const socket = { OPEN: 1, readyState: 1, bufferedAmount: 0, sent: [], cut: false,
    send(text) { this.sent.push(JSON.parse(text)); }, ping(n) { this.pinged = n; }, terminate() { this.cut = true; this.readyState = 3; } };
  return { socket, line: new Line(socket, more.address ?? "a", lines, () => clock), later: (s) => { clock += s * 1000; } };
}
const view = (tick, ...events) => ({ type: "view", view: { tick }, events });

test("a line that is behind is sent no more pictures, and the next one it gets is the newest, with all that happened", () => {
  const { socket, line: his } = line();
  his.send(view(1, "a"));
  socket.bufferedAmount = LIMITS.behindBytes + 1;
  his.send(view(2, "b")); his.send(view(3, "c"));
  assert.equal(socket.sent.length, 1);
  his.send({ type: "error", reason: "x" });
  assert.equal(socket.sent.length, 2, "an answer is not a picture");
  socket.bufferedAmount = 0;
  his.send(view(4, "d")); his.send(view(5));
  assert.deepEqual(socket.sent.slice(2), [view(4, "b", "c", "d"), view(5)]);
});

test("behind for too long, or by too much, and it is cut; one that reads slowly is not", () => {
  const slow = line();
  for (let i = 0; i < 200; i++) {
    slow.socket.bufferedAmount = i % 20 ? LIMITS.behindBytes * 2 : LIMITS.behindBytes / 2;
    slow.later(1);
    slow.line.send(view(i));
  }
  assert.ok(!slow.socket.cut || LIMITS.behindSeconds < 20, "it did read");

  const stuck = line();
  stuck.socket.bufferedAmount = LIMITS.behindBytes + 1;
  stuck.line.send(view(1));
  stuck.later(LIMITS.behindSeconds - 1);
  stuck.line.send(view(2));
  assert.ok(!stuck.socket.cut);
  stuck.later(1);
  stuck.line.send(view(3));
  assert.ok(stuck.socket.cut);
  assert.equal(stuck.line.send(view(4)), false);

  const much = line();
  much.socket.bufferedAmount = LIMITS.sendBufferBytes + 1;
  much.line.send({ type: "error", reason: "x" });
  assert.ok(much.socket.cut);
});

test("what happened while it was behind is kept up to a bound", () => {
  const { socket, line: his } = line();
  socket.bufferedAmount = LIMITS.behindBytes + 1;
  for (let i = 0; i < 1000; i++) his.send(view(i, `event ${i}`));
  socket.bufferedAmount = 0;
  his.send(view(1000));
  const { events } = socket.sent.at(-1);
  assert.ok(events.length <= 200);
  assert.equal(events.at(-1), "event 999", "the newest are the ones to keep");
});

test("an address has a total: over it the line that is furthest behind is cut, and another address is left alone", () => {
  const lines = new Lines({ ...LIMITS, sendBufferPerAddress: 1000, behindBytes: 500 });
  const [a, b, c] = [line({ lines }), line({ lines }), line({ lines, address: "b" })];
  a.socket.bufferedAmount = 450; b.socket.bufferedAmount = 400; c.socket.bufferedAmount = 480;
  for (const x of [a, b, c]) x.line.send(view(1));
  assert.ok(![a, b, c].some((x) => x.socket.cut));
  b.socket.bufferedAmount = 560;
  a.line.send(view(2));
  assert.deepEqual([a, b, c].map((x) => x.socket.cut), [false, true, false]);
});

test("a line that answers no ping is cut, one that sends anything is not", () => {
  const { socket, line: his } = line();
  for (let i = 0; i < LIMITS.pingsMissed; i++) { his.round(); assert.ok(!socket.cut, `round ${i}`); }
  his.heard();
  for (let i = 0; i < LIMITS.pingsMissed; i++) his.round();
  assert.ok(!socket.cut);
  his.round();
  assert.ok(socket.cut);
});

test("a debrief counts as told when a ping sent after it is answered", () => {
  const { line: his } = line(), debrief = { firmId: 3 };
  his.round();
  his.send({ type: "debrief", debrief });
  his.heard("1");
  assert.equal(his.unheard?.debrief, debrief, "that was the answer to an older ping");
  his.round();
  his.heard("2");
  assert.equal(his.unheard, null);
});


test("an answer that has no room now is kept, the newest of each kind, and given when there is", () => {
  const { socket, line: his } = line(), flushed = [];
  const send = socket.send;
  socket.send = function (text, then) { send.call(this, text); if (then) flushed.push(then); };
  const said = (what) => () => his.send({ type: what });
  his.later("dropZones", said("now"));
  assert.deepEqual(socket.sent.map((m) => m.type), ["now"], "with room it waits for nothing");
  socket.bufferedAmount = LIMITS.behindBytes + 1;
  his.later("dropZones", said("old")); his.later("hello", said("welcome")); his.later("dropZones", said("new"));
  his.round(); flushed.splice(0).forEach((then) => then());
  assert.equal(socket.sent.length, 1);
  socket.bufferedAmount = 0;
  flushed.push(() => {}); his.round();
  assert.deepEqual(socket.sent.map((m) => m.type), ["now", "welcome", "new"], "once each, and not what was asked before");
  his.round();
  assert.equal(socket.sent.length, 3);
});

test("what is owed goes out as soon as the line has been read, one at a time while it fills again", () => {
  const { socket, line: his } = line();
  let then = null;
  socket.send = function (text, done) { this.sent.push(JSON.parse(text).type); then = done; };
  his.send(view(1));
  socket.bufferedAmount = LIMITS.behindBytes + 1;
  for (const kind of ["a", "b"]) his.later(kind, () => { his.send({ type: kind }); socket.bufferedAmount = LIMITS.behindBytes + 1; });
  socket.bufferedAmount = 0; then();
  assert.deepEqual(socket.sent, ["view", "a"]);
  socket.bufferedAmount = 0; then();
  assert.deepEqual(socket.sent, ["view", "a", "b"]);
  socket.bufferedAmount = LIMITS.behindBytes + 1; his.later("c", () => his.send({ type: "c" }));
  socket.readyState = 3; socket.bufferedAmount = 0; then();
  assert.equal(socket.sent.length, 3, "nobody is there any more");
});
