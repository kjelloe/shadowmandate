// server/index.js — one process: static client files + the WebSocket worlds.
//
// The transport boundary (S11). Everything inbound is allowlist-validated here
// as well as in the reducer: a frame that is malformed, or that claims a Firm
// the token does not own, never reaches the engine.

import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { WebSocketServer } from "ws";
import { loadRuleset, streetAttacksSetting } from "./ruleset.js";
import { LedgerStore } from "./ledger.js";
import { claimWithCode } from "./identity.js";
import { addressOf, Allowance, ClaimWait, NewIdentities, serverLimits } from "./limits.js";
import { seatSecret } from "./seating.js";
import { SaveFile } from "./save.js";
import { serverSettings } from "./settings.js";
import { serverPaths } from "./paths.js";
import { DailyCopy } from "./copies.js";
import { hasBody, httpOptions, PROBES, RequestLimit, TOO_MANY } from "./requests.js";
import { takeLock } from "./lock.js";
import { Calendar, steady } from "./clock.js";
import { Line, Lines } from "./line.js";
import { World } from "./world.js";
import { admitCommand } from "./admit.js";
import { commitName } from "./version.js";
import { hashState } from "../engine/snapshot.js";

const ROOT = new URL("..", import.meta.url).pathname;
const CLIENT = join(ROOT, "client");
const VENDOR = join(ROOT, "node_modules");
// The one file of the engine that the page loads too: which place a site is (S17). By its name, never the folder.
const SHARED_WITH_PAGE = "/engine/places.js";

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon",
};

// Whatever stops a start is said in words, before anything is changed.
function orStop(begin) {
  try { return begin(); } catch (err) {
    console.error(`the server does not start: ${err.message}`);
    process.exit(1);
  }
}

const rules = loadRuleset();
const { port: PORT, listen: LISTEN, seed: SEED, size: SIZE, tickMs: TICK_MS, newEra: NEW_ERA } = orStop(() => serverSettings(process.env));
const COMMIT = orStop(() => commitName(process.env, ROOT));
const LIMITS = orStop(() => serverLimits(rules, process.env));
const STREET_ATTACKS = orStop(() => streetAttacksSetting(rules, process.env.STREET_ATTACKS));
const SEAT_SECRET = orStop(() => seatSecret(process.env));
// LEDGER_PATH exists for the browser gates: the ui gate BUYS things through
// the real socket (playtest 6), and against the shared ledger every run
// would debit the same persisted firm until the gate went red from poverty.
const PATHS = serverPaths(process.env), { ledger: LEDGER, worldId: WORLD_ID } = PATHS;
const giveBack = orStop(() => takeLock(LEDGER));
process.on("exit", giveBack);
const ledger = orStop(() => new LedgerStore(LEDGER, { startingBank: rules.hq.startingBank ?? 0, codeKeyPath: PATHS.key }));
for (const name of ledger.exposedCopies()) {
  console.warn(`${name}, beside the ledger, is an older one that anybody who reads it can play from. `
    + "Delete it, or keep it where you keep passwords (RUNNING.md)");
}
const calendar = new Calendar({ seen: ledger.lastSeen(), jumpMs: LIMITS.clockJumpMinutes * 60_000, confirmMs: LIMITS.clockConfirmSeconds * 1000 });
// A city that sleeps asks for no date, and a jump has to be seen to be waited out.
setInterval(() => calendar.now(), 1000).unref();
const worlds = new Map();

function getWorld(id) {
  if (!worlds.has(id)) {
    const world = new World({ id, seed: SEED, size: SIZE, rules, ledger, streetAttacks: STREET_ATTACKS, seatSecret: SEAT_SECRET,
      saves: new SaveFile(PATHS.world), saveSeconds: LIMITS.saveSeconds, keptDays: LIMITS.firmKeptDays, tickMs: TICK_MS, newEra: NEW_ERA,
      calendar, now: () => calendar.now(), steady });
    worlds.set(id, world);
    if (world.sleepingSince === null) world.start();      // somebody's agent is in the city
  }
  return worlds.get(id);
}

// The world is saved first, so that the copy is of one moment and what is in it belongs together.
const daily = new DailyCopy({ paths: PATHS, kept: LIMITS.copiesKept,
  saveAll: () => [...worlds.values()].every((w) => w.save()) && !ledger.isFailing });
setInterval(() => daily.look(calendar.now()), LIMITS.copyLookSeconds * 1000).unref();

const isHost = (host) => host === undefined || /^[\w.:[\]-]*$/.test(host);

// ── Static files ──────────────────────────────────────────────────────────
const requests = new RequestLimit(LIMITS);
const http = createServer(httpOptions(LIMITS), (req, res) => {
  if (req.headers["x-forwarded-for"] && !LIMITS.addressHeader) warnOfProxy();
  if (!PROBES.has(req.url) && !requests.take(addressOf(req, LIMITS.addressHeader))) {
    res.writeHead(TOO_MANY.code, TOO_MANY.headers); res.end(TOO_MANY.body); return;
  }
  // Nothing here is sent anything. What comes all the same is not read to its end.
  const refusal = req.method !== "GET" && req.method !== "HEAD" ? [405, "only GET"] : hasBody(req) ? [413, "no body"] : null;
  if (refusal) {
    res.writeHead(refusal[0], { connection: "close" }); res.end(refusal[1]); return;
  }
  let url;
  try {
    // The path is all that is used, so what the request says about its host is not read.
    if (!isHost(req.headers.host)) throw new Error("no such host");
    url = new URL(req.url, "http://localhost");
  } catch {
    res.writeHead(400); res.end("bad request"); return;
  }
  if (url.pathname === "/version") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ruleset: rules.version, commit: COMMIT, worlds: [...worlds.keys()] }));
    return;
  }
  // D50's disclosure surface: what a player can see about a world BEFORE
  // joining it. Day-of-season and the tier range of the Firms competing there,
  // so meeting stronger agents is an informed choice rather than an ambush.
  // Deliberately public and unauthenticated — the whole point is that you can
  // read it before you have an identity on this server.
  if (url.pathname === "/worlds") {
    // The configured world is instantiated so it can be DISCLOSED. Worlds are
    // otherwise built lazily on first connection, which meant a freshly
    // restarted host answered this route with an empty list — telling a player
    // choosing a world that there was nothing here, which is the exact opposite
    // of what D50 asks this route to do. Building it costs one citygen.
    getWorld(WORLD_ID);
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      ruleset: rules.version,
      seasonDays: rules.season.days | 0,
      defaultWorld: WORLD_ID,
      worlds: [...worlds.values()].map((w) => { w.endSeasonAsleep(); return w.standing(); }),
    }));
    return;
  }
  // The deploy guard's probe. It reports the TICK rather than a bare "ok",
  // because a wedged pump still answers HTTP and a liveness-only check would
  // call that a successful deploy. The guard curls twice and requires the tick
  // to move — see ops/DEPLOYING.md (private ops repo).
  //
  // A SLEEPING world is healthy, not broken: D16 parks an empty world so it
  // costs nothing, and the sample host is empty most of the time. Reporting
  // dormancy as unhealthy would make the runbook cry wolf every quiet night.
  // `/healthz` is the SHARED-BOX convention: every sibling serves it, the games
  // index probes it, and the down-alert monitor calls it. Ours answered only
  // `/health`, so the index's `"health": "/healthz"` would have 404'd the moment
  // this went live and fired a DOWN alert for a perfectly healthy game. Serving
  // both costs one comparison and removes the whole class of drift.
  if (url.pathname === "/health" || url.pathname === "/healthz") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      ok: true,
      uptimeSec: Math.trunc(process.uptime()),
      ruleset: rules.version,
      worlds: [...worlds.values()].map((w) => w.pulse()),
    }));
    return;
  }
  // Path traversal is the one static-server bug that actually matters.
  const rel = normalize(url.pathname === "/" ? "/index.html" : url.pathname)
    .replace(/^(\.\.[/\\])+/, "");
  // /vendor serves the pinned three.js out of node_modules — the sibling
  // project's pattern. No committed vendor tree, no CDN.
  const underVendor = rel.startsWith("/vendor/") || rel.startsWith("vendor/");
  const base = underVendor ? VENDOR : rel === SHARED_WITH_PAGE ? ROOT : CLIENT;
  const file = underVendor
    ? join(VENDOR, rel.replace(/^\/?vendor\//, ""))
    : join(base, rel);
  if (!file.startsWith(base) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404); res.end("not found"); return;
  }
  res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});

// ── The socket ────────────────────────────────────────────────────────────
// Far beyond the limit the connection ends (ws closes it with 1009); a little beyond
// it the frame is refused by name.
http.timeout = LIMITS.idleSeconds * 1000;
// A view is nearly the one before it, so what was sent before is kept to compress against: 1 to 2% is left.
// That is 256 KB for each connection. What a player sends is a tap, and nothing is kept for it.
const wss = new WebSocketServer({ server: http, path: "/ws", maxPayload: LIMITS.frameBytes * 16,
  perMessageDeflate: { clientNoContextTakeover: true },
  verifyClient: ({ req }, done) => (requests.take(addressOf(req, LIMITS.addressHeader))
    ? done(true) : done(false, TOO_MANY.code, TOO_MANY.reason, { "retry-after": TOO_MANY.headers["retry-after"] })) });
const newIdentities = new NewIdentities(LIMITS), claims = new ClaimWait(LIMITS);
const connections = new Map();             // address -> how many are open
const lines = new Lines(LIMITS);
if (LIMITS.pingSeconds > 0) setInterval(() => lines.round(), LIMITS.pingSeconds * 1000).unref();
const FLOOD = 50;                          // bursts refused before a connection is closed

wss.on("connection", (socket, req) => {
  // A frame that cannot be read is an "error" here, and ws closes the connection.
  // Without a listener it would be the whole server's error.
  socket.on("error", () => {});
  const address = addressOf(req, LIMITS.addressHeader);
  if (req.headers["x-forwarded-for"] && !LIMITS.addressHeader) warnOfProxy();
  let world = null;                        // set once he has been given a seat
  if (LIMITS.connectionsPerAddress > 0 && (connections.get(address) ?? 0) >= LIMITS.connectionsPerAddress) {
    socket.send(JSON.stringify({ type: "error", reason: "too_many_connections" }));
    return socket.close();
  }
  const line = new Line(socket, address, lines);
  const send = (msg) => line.send(msg);
  socket.on("pong", (n) => line.heard(n.toString()));
  connections.set(address, (connections.get(address) ?? 0) + 1);
  const frames = new Allowance(LIMITS.framesPerSecond, LIMITS.frameBurst);
  let refused = 0, toldAt = -Infinity;

  socket.on("message", (raw) => {
    line.heard();
    // What arrives while it is being closed gets no answer, and no seat.
    if (socket.readyState !== socket.OPEN) return;
    if (!frames.take()) {
      refused += 1;
      if (refused > LIMITS.frameBurst * FLOOD) return socket.close(1008, "too_fast");
      if (steady() - toldAt < 1000) return;
      toldAt = steady();
      return send({ type: "error", reason: "too_fast" });
    }
    if (LIMITS.frameBytes > 0 && raw.length > LIMITS.frameBytes) return send({ type: "error", reason: "frame_too_long" });
    let frame;
    try { frame = JSON.parse(raw.toString()); } catch { return send({ type: "error", reason: "bad_json" }); }
    if (!frame || typeof frame !== "object") return send({ type: "error", reason: "bad_frame" });
    // These two have large answers, and wait for a line that is behind (server/line.js).
    if (frame.type === "hello" || frame.type === "dropZones") line.later(frame.type, () => attempt(frame)); else attempt(frame);
  });

  function attempt(frame) {
    try {
      answer(frame);
    } catch (err) {
      console.error(`a "${String(frame.type).slice(0, 20)}" frame failed:`, err);
      send({ type: "error", reason: "bad_frame" });
    }
  }

  function answer(frame) {
    switch (frame.type) {
      case "hello": {
        if (frame.world !== undefined && frame.world !== WORLD_ID) return send({ type: "error", reason: "unknown_world" });
        const joined = getWorld(WORLD_ID);
        const { firmId, issued, error } = joined.join(frame.token, send, () => socket.close(),
          { room: () => newIdentities.room(address), count: () => newIdentities.count(address) });
        if (error) return send({ type: "error", reason: error });
        world = joined;
        // The recovery code is shown ONCE, on issue, and never again.
        send({ ...world.welcomeFor(firmId), token: issued?.token ?? frame.token, recoveryCode: issued?.recoveryCode ?? null });
        const missed = world.takeDebrief(firmId);
        if (missed) send(missed);
        return;
      }
      case "claim": {
        if (!claims.ready(address, socket)) return send({ type: "error", reason: "too_many_claims" });
        const claimed = claimWithCode(ledger, frame.code);
        // Something that is no code at all is a slip, not a try.
        if (claimed.error !== "malformed_code") claims.count(address, socket);
        if (claimed.error) return send({ type: "error", reason: claimed.error });
        return send({ type: "claimed", token: claimed.token, firmId: ledger.whoIs(claimed.token, WORLD_ID).firmId });
      }
      case "command": {
        if (!world) return send({ type: "error", reason: "not_seated" });
        const firmId = world.firmOf(send);
        if (firmId === null) return send({ type: "error", reason: "seat_taken" });
        // Admission is its own step (server/admit.js): well-formed is not
        // the same as allowed, and the bank and ledger come from OUR store.
        const admitted = admitCommand(frame.command, firmId, world);
        if (admitted.error) return send({ type: "error", reason: admitted.error });
        world.submit(admitted.command);
        return;
      }
      case "dropZones": {
        if (!world) return send({ type: "error", reason: "not_seated" });
        const firmId = world.firmOf(send);
        if (firmId === null) return send({ type: "error", reason: "seat_taken" });
        return send(world.dropZoneReply(firmId));
      }
      default:
        return send({ type: "error", reason: "unknown_frame" });
    }
  }

  socket.on("close", () => {
    const open = connections.get(address) - 1;
    if (open > 0) connections.set(address, open); else connections.delete(address);
    lines.remove(address, line);
    if (!world) return;
    world.unseat(world.firmOf(send), send);
    if (line.isCut && line.unheard) world.tellAgain(line.unheard.debrief);
  });
});

// Behind a proxy every player has the proxy's address, and shares one limit with all
// the others, until the server is told where to read the real one.
let warned = false;
function warnOfProxy() {
  if (warned) return;
  warned = true;
  console.warn("Connections come through a proxy (x-forwarded-for) and ADDRESS_HEADER is not set: "
    + "everybody behind it counts as one address (RUNNING.md)");
}

// The last resort. Every way in is guarded where it is; a mistake in one of them
// must not take the city away from everybody in it.
// Said once each: the pump runs ten times a second.
const said = new Set();
process.on("uncaughtException", (err) => {
  if (said.has(String(err)) || said.size > 100) return;
  said.add(String(err));
  console.error("not caught anywhere:", err);
});
// ws passes on what goes wrong with the HTTP server.
wss.on("error", (err) => {
  console.error(`cannot serve on port ${PORT}${LISTEN ? ` of ${LISTEN}` : ""}: ${err.message}`);
  process.exit(1);
});

// What this process holds and the disk does not is written before it goes. Nothing is
// awaited, so whoever is connected is cut off after the save, not before it.
let stopping = false;
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    if (stopping) process.exit(1);
    stopping = true;
    let saved = true;
    for (const world of worlds.values()) {
      world.stop();
      saved = world.save() && saved;
      console.log(`  world "${world.id}" saved at tick ${world.state.tick}, hash ${world.stateHash()}`);
    }
    process.exit(saved ? 0 : 1);
  });
}

// The world comes after the port: a server that cannot have it must not touch the files
// of the one that does.
http.listen(PORT, LISTEN, () => {
  console.log(`Shadow Mandate — ruleset ${rules.version}, commit ${COMMIT ?? "unknown"}`);
  console.log(`  http://${LISTEN && !LISTEN.includes(":") ? LISTEN : "localhost"}:${PORT}   (world "${WORLD_ID}", seed ${SEED}, ${SIZE}x${SIZE})`);
  try {
    const world = getWorld(WORLD_ID);
    console.log(`  season ${world.seasonNumber}, tick ${world.base.tick}, hash ${world.loadedHash ?? hashState(world.base)}`);
  } catch (err) {
    console.error(`the world cannot be opened: ${err.message}`);
    process.exit(1);
  }
});
