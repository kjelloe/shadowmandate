// server/requests.js — what one address may ask over HTTP, and how long it may take over
// it (S11). Numbers in data/server.json. What it may ask once it plays is in limits.js.

import { steady } from "./clock.js";
import { Allowance } from "./limits.js";

// Asked by whoever watches the server, who must not be told that it is down.
export const PROBES = new Set(["/health", "/healthz", "/version"]);

const reason = "too_many_requests";
export const TOO_MANY = { code: 429, reason, headers: { "content-type": "application/json", "retry-after": "5" },
  body: JSON.stringify({ type: "error", reason }) };

export class RequestLimit {
  constructor({ requestsPerSecond, requestBurst, requestAddresses }, now = steady) {
    Object.assign(this, { perSecond: requestsPerSecond, burst: requestBurst, most: requestAddresses, now });
    this.known = new Map();               // address -> Allowance, the one that asked last at the end
  }

  take(address) {
    if (this.perSecond === 0) return true;
    const allowance = this.known.get(address) ?? new Allowance(this.perSecond, this.burst, this.now);
    this.known.delete(address);
    this.forget();
    this.known.set(address, allowance);
    return allowance.take();
  }

  // Whoever has been quiet long enough has his whole burst again, like a stranger.
  forget() {
    const wholeAgain = (this.burst / this.perSecond) * 1000;
    for (const [address, { at }] of this.known) {
      if (this.known.size < this.most && this.now() - at <= wholeAgain) return;
      this.known.delete(address);
    }
  }
}

export const hasBody = (req) => req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? 0) !== 0;

export const httpOptions = ({ headerSeconds, requestSeconds, idleSeconds, headerBytes }) => ({
  maxHeaderSize: headerBytes, headersTimeout: headerSeconds * 1000,
  requestTimeout: Math.max(requestSeconds, headerSeconds) * 1000, keepAliveTimeout: idleSeconds * 1000,
  // Node looks for the late ones only this often, and by itself every 30 seconds.
  connectionsCheckingInterval: 1000,
});
