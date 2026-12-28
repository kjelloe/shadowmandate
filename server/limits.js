// server/limits.js — what one connection and one address may ask of the server
// (S11, D79/Q105). Numbers in data/server.json. Kept in memory only: an address
// says where somebody lives, and it is not written down.

import { isIP } from "node:net";
import { steady } from "./clock.js";
import { wholeNumber } from "./settings.js";

const FROM_ENV = {
  identitiesPerAddress: "IDENTITIES_PER_ADDRESS", connectionsPerAddress: "CONNECTIONS_PER_ADDRESS",
  framesPerSecond: "FRAMES_PER_SECOND", frameBytes: "FRAME_BYTES", saveSeconds: "SAVE_SECONDS",
  behindSeconds: "BEHIND_SECONDS", pingSeconds: "PING_SECONDS", firmKeptDays: "FIRM_KEPT_DAYS", clockConfirmSeconds: "CLOCK_CONFIRM_SECONDS",
  requestsPerSecond: "REQUESTS_PER_SECOND", requestBurst: "REQUEST_BURST", headerSeconds: "HEADER_SECONDS", requestSeconds: "REQUEST_SECONDS",
  idleSeconds: "IDLE_SECONDS", copiesKept: "COPIES_KEPT", copyLookSeconds: "COPY_LOOK_SECONDS",
};
// Here 0 would not mean "no limit".
const NOT_ZERO = ["saveSeconds", "behindSeconds", "requestBurst", "headerSeconds", "requestSeconds", "idleSeconds", "copyLookSeconds"];

// A misspelt override stops the server instead of picking a limit.
export function serverLimits(rules, env) {
  const limits = { ...rules.server, addressHeader: env.ADDRESS_HEADER?.toLowerCase() || null };
  for (const [key, name] of Object.entries(FROM_ENV)) {
    limits[key] = wholeNumber(env, name, limits[key], { least: NOT_ZERO.includes(key) ? 1 : 0, most: 1_000_000 });
  }
  return limits;
}

// Whom a connection is counted with. A header is believed only when this server is
// told which one its proxy writes; then its LAST entry, the one the proxy added.
export function addressOf(req, header = null) {
  const said = header && String(req.headers[header] ?? "").split(",").at(-1).trim();
  const address = (said && isIP(said) ? said : req.socket.remoteAddress ?? "unknown").replace(/^::ffff:(?=\d+\.)/i, "");
  return isIP(address) === 6 ? networkOf(address) : address;
}

// The first 56 bits: what a provider gives one household, which can pick any
// address inside it.
function networkOf(address) {
  const [head, tail] = address.split("%")[0].split("::").map((s) => (s ? s.split(":") : []));
  const groups = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill("0"), ...tail] : head;
  const [a, b, c, d] = groups.map((g) => parseInt(g, 16));
  return [a, b, c, d >> 8].map((n) => n.toString(16)).join(":") + "::/56";
}

export class NewIdentities {
  constructor({ identitiesPerAddress, identityHours }, now = steady) {
    this.most = identitiesPerAddress;
    this.keepMs = identityHours * 3_600_000;
    this.now = now;
    this.given = new Map();               // address -> times
  }

  recent(address) {
    return (this.given.get(address) ?? []).filter((at) => this.now() - at < this.keepMs);
  }

  room(address) {
    return this.most === 0 || this.recent(address).length < this.most;
  }

  count(address) {
    this.given.set(address, [...this.recent(address), this.now()]);
    for (const other of this.given.keys()) if (!this.recent(other).length) this.given.delete(other);
  }
}

// Recovery codes tried. A right one counts like a wrong one, or whoever has one code
// could search for others without waiting.
export class ClaimWait {
  constructor({ claimsPerConnection, claimWaitSeconds, claimWaitMaxSeconds, claimMemoryHours }, now = steady) {
    this.perConnection = claimsPerConnection;
    this.firstMs = claimWaitSeconds * 1000;
    this.mostMs = claimWaitMaxSeconds * 1000;
    this.keepMs = claimMemoryHours * 3_600_000;
    this.now = now;
    this.tried = new Map();               // address -> { times, last }
    this.byConnection = new WeakMap();
  }

  ready(address, connection) {
    if ((this.byConnection.get(connection) ?? 0) >= this.perConnection) return false;
    const t = this.tried.get(address);
    if (!t) return true;
    return this.now() - t.last >= Math.min(this.mostMs, this.firstMs * 2 ** (t.times - 1));
  }

  count(address, connection) {
    const now = this.now();
    for (const [other, t] of this.tried) if (now - t.last >= this.keepMs) this.tried.delete(other);
    this.tried.set(address, { times: (this.tried.get(address)?.times ?? 0) + 1, last: now });
    this.byConnection.set(connection, (this.byConnection.get(connection) ?? 0) + 1);
  }
}

// So many a second, and a burst saved up.
export class Allowance {
  constructor(perSecond, burst, now = steady) {
    this.perSecond = perSecond;
    this.burst = this.left = burst;
    this.now = now;
    this.at = now();
  }

  take() {
    if (this.perSecond === 0) return true;
    const now = this.now();
    this.left = Math.min(this.burst, this.left + ((now - this.at) * this.perSecond) / 1000);
    this.at = now;
    if (this.left < 1) return false;
    this.left -= 1;
    return true;
  }
}
