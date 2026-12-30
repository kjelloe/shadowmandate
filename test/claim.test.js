// test/claim.test.js — getting a Firm back with its recovery code, from the page's
// side (S10, S12). The server's side is limits.test.js and whose_firm.test.js.

import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { createRemoteSession } from "../client/js/session.js";
import { json } from "./feel_scene.js";

const EN = json("client/i18n/en.json"), NO = json("client/i18n/no.json");

function page(t, { welcome = true } = {}) {
  const sockets = [], kept = { "sm.token": "old" };
  class FakeSocket {
    static OPEN = 1;
    constructor() { this.readyState = 0; this.on = {}; this.sent = []; sockets.push(this); }
    addEventListener(type, fn) { this.on[type] = fn; }
    send(raw) { this.sent.push(JSON.parse(raw)); }
    open() { this.readyState = 1; this.on.open(); }
    say(msg) { this.on.message({ data: JSON.stringify(msg) }); }
    drop() { this.readyState = 3; this.on.close(); }
    close() {}
  }
  const had = { WebSocket: globalThis.WebSocket, localStorage: globalThis.localStorage, location: globalThis.location };
  let reloads = 0;
  Object.assign(globalThis, { WebSocket: FakeSocket, location: { reload: () => { reloads += 1; } },
    localStorage: { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; }, removeItem: (k) => { delete kept[k]; } } });
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  t.after(() => { mock.timers.reset(); Object.assign(globalThis, had); });
  const events = [];
  const session = createRemoteSession({ url: "ws://test" });
  session.onChange((s, more) => events.push(...more.map((e) => [e.type, e.reason])));
  sockets[0].open();
  if (welcome) sockets[0].say({ type: "welcome", firmId: 3, token: "old", view: { tick: 1 } });
  return { session, socket: sockets[0], sockets, events, kept, reloads: () => reloads };
}

test("a code is sent, and the right one brings the Firm back", (t) => {
  const { session, socket, kept, reloads } = page(t);
  session.claim("amber-anchor-atlas-beacon");
  assert.deepEqual(socket.sent.at(-1), { type: "claim", code: "amber-anchor-atlas-beacon" });
  socket.say({ type: "claimed", token: "his", firmId: 7 });
  assert.equal(kept["sm.token"], "his");
  assert.equal(reloads(), 1);
});

test("a refused code is told apart from every other refusal, also for somebody who was turned away", (t) => {
  for (const welcome of [true, false]) {
    const { session, socket, events } = page(t, { welcome });
    for (const reason of ["malformed_code", "unknown_code", "too_many_claims", "too_fast"]) {
      session.claim("x");
      socket.say({ type: "error", reason });
      assert.deepEqual(events.at(-1), ["claimRefused", reason]);
    }
    socket.say({ type: "error", reason: "too_fast" });
    assert.deepEqual(events.at(-1), ["serverError", "too_fast"], "one answer for one code");
    mock.timers.reset();
  }
});

test("no connection, or one that ends before the answer, is said and not waited for", (t) => {
  const { session, socket, events } = page(t);
  session.claim("x");
  socket.drop();
  assert.ok(events.some(([type, reason]) => type === "claimRefused" && reason === "offline"), JSON.stringify(events));
  const before = socket.sent.length;
  session.claim("x");
  assert.equal(socket.sent.length, before);
  assert.deepEqual(events.at(-1), ["claimRefused", "offline"]);
});

test("losing the seat while a code is out is still losing the seat", (t) => {
  const { session, socket, events } = page(t);
  session.claim("x");
  socket.say({ type: "error", reason: "seat_taken" });
  assert.deepEqual(events.at(-1), ["seatTaken", undefined]);
  assert.equal(session.elsewhere, true);
});

test("every line of the pane exists in both languages", () => {
  for (const texts of [EN, NO]) {
    for (const key of ["claim.open", "claim.title", "claim.body", "claim.label", "claim.send", "claim.wait", "claim.back", "claim.offline",
      "reject.malformed_code", "reject.unknown_code", "reject.too_many_claims"]) assert.ok(texts[key], key);
  }
});
