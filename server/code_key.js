// server/code_key.js — the secret that goes into the hash of every recovery code and of
// every token a browser plays with (S10).
//
// There are few enough codes to try them all, so a plain hash of one in a stolen ledger
// is the code. Keyed with a secret that is not in the ledger it says nothing. A fast hash
// on purpose: a claim is answered between two ticks of a world everybody else is in, and
// a slow one would let whoever sends codes stop it. Because the key goes over the OLD
// hash, records from before are changed when the ledger is opened, codes unseen.

import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { writeWhole } from "./files.js";

const keyed = (key, text) => createHmac("sha256", key).update(text).digest("hex");

export class CodeKey {
  constructor(path) {
    this.isNew = !existsSync(path);
    if (this.isNew) writeWhole(path, `${randomBytes(32).toString("hex")}\n`, { mode: 0o600 });
    this.key = readFileSync(path, "utf8").trim();
    if (!/^[0-9a-f]{64}$/.test(this.key)) throw new Error(`${path} is not a key for recovery codes`);
    // To tell whether a ledger was written with this one. Says nothing about it.
    this.name = keyed(this.key, "which key").slice(0, 16);
  }

  personOf(codeHash) { return keyed(this.key, codeHash); }

  // How the token a browser plays with is written down (Q121). Never like a code's hash.
  tokenOf(token) { return keyed(this.key, `token ${token}`); }
}
