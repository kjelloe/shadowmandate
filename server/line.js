// server/line.js — one connection's way out (S11). What a client does not read stays in the
// server's memory, and a line that has died says nothing. So both have a bound.

import { steady } from "./clock.js";

const EVENTS_KEPT = 200;

// All the lines, by address.
export class Lines {
  constructor(limits) {
    this.limits = limits;
    this.byAddress = new Map();
  }

  add(address, line) {
    if (!this.byAddress.has(address)) this.byAddress.set(address, new Set());
    this.byAddress.get(address).add(line);
  }

  remove(address, line) {
    const lines = this.byAddress.get(address);
    lines?.delete(line);
    if (!lines?.size) this.byAddress.delete(address);
  }

  // The one that is furthest behind goes first.
  weigh(address) {
    const lines = [...this.byAddress.get(address) ?? []];
    const total = lines.reduce((sum, l) => sum + l.waiting, 0);
    if (total > this.limits.sendBufferPerAddress) lines.reduce((a, b) => (b.waiting > a.waiting ? b : a)).cut();
  }

  round() {
    for (const lines of [...this.byAddress.values()]) for (const line of [...lines]) line.round();
  }
}

export class Line {
  constructor(socket, address, lines, now = steady) {
    Object.assign(this, { socket, address, lines, now, limits: lines.limits });
    this.behindSince = null;
    this.missed = [];                     // events of the pictures he was not sent
    this.pings = this.unanswered = 0;
    this.unheard = null;                  // a debrief nothing says he has got
    this.owed = new Map();                // what he asked for while it was behind: kind -> how to answer now
    lines.add(address, this);
  }

  get waiting() { return this.isCut ? 0 : this.socket.bufferedAmount; }
  get isBehind() { return this.waiting > this.limits.behindBytes; }

  send(msg) {
    if (this.socket.readyState !== this.socket.OPEN) return false;
    if (msg.type !== "view") this.put(msg);
    // Only the newest picture is worth anything, so one he has no room for is not kept.
    else if (this.isBehind) this.missed = [...this.missed, ...msg.events].slice(-EVENTS_KEPT);
    else {
      this.put(this.missed.length ? { ...msg, events: [...this.missed, ...msg.events] } : msg);
      this.missed = [];
    }
    if (msg.type === "debrief") this.unheard = { debrief: msg.debrief, after: this.pings };
    this.look();
    return !this.isCut;
  }

  // The answer to something he has asked for, which may be a large one. A line that is behind has no room
  // for it; it is not forgotten but worked out when there is. Only what he asked last of each kind.
  later(kind, answer) {
    this.owed.delete(kind);
    this.owed.set(kind, answer);
    this.pay();
  }

  pay() {
    while (this.owed.size && !this.isBehind && this.socket.readyState === this.socket.OPEN) {
      const [[kind, answer]] = this.owed;
      this.owed.delete(kind);
      answer();
    }
  }

  put(msg) { this.socket.send(JSON.stringify(msg), () => this.pay()); }

  look() {
    if (!this.isBehind) this.behindSince = null;
    else this.behindSince ??= this.now();
    const tooLong = this.behindSince !== null && this.now() - this.behindSince >= this.limits.behindSeconds * 1000;
    if (tooLong || this.waiting > this.limits.sendBufferBytes) this.cut();
    else if (this.waiting > 0) this.lines.weigh(this.address);
  }

  // Without a good-bye: somebody who does not read would not hear it.
  cut() {
    this.isCut = true;
    this.socket.terminate();
  }

  // Anything he sends is a sign of life. `ping`: the number of the one he answers.
  heard(ping = null) {
    this.unanswered = 0;
    if (ping !== null && this.unheard && Number(ping) > this.unheard.after) this.unheard = null;
  }

  // Every `pingSeconds`. Counted and not timed, so that a server that was held up itself
  // does not take everybody for dead.
  round() {
    if (this.unanswered >= this.limits.pingsMissed) return this.cut();
    this.unanswered += 1;
    this.pings += 1;
    if (this.socket.readyState === this.socket.OPEN) this.socket.ping(String(this.pings));
    this.look();
    this.pay();
  }
}
