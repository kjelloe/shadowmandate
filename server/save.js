// server/save.js — one world on the disk (S10, D80/Q108): the newest save, and the one
// before it. What is in it, the World decides.
//
// Two lines: a checksum, and the save it was made of.

import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, renameSync } from "node:fs";
import { dirname } from "node:path";
import { readIfThere, writeWhole } from "./files.js";

const sum = (text) => createHash("sha256").update(text).digest("hex");

// The only kind of list in a world that JSON does not know.
const packed = (key, value) => (value instanceof Uint8Array ? { bytes: Buffer.from(value).toString("base64") } : value);
const unpacked = (key, value) => (typeof value?.bytes === "string" ? new Uint8Array(Buffer.from(value.bytes, "base64")) : value);

function read(text) {
  const end = text.indexOf("\n");
  const body = text.slice(end + 1);
  if (end !== 64 || sum(body) !== text.slice(0, end)) return null;
  return JSON.parse(body, unpacked);
}

export class SaveFile {
  constructor(path, say = (line) => console.error(line)) {
    this.path = path;
    this.previous = `${path}.prev`;
    this.say = say;
    this.failing = false;
  }

  // One that cannot be written must not stop the world. Said once, until it works again.
  write(save) {
    try {
      mkdirSync(dirname(this.path), { recursive: true });
      const body = JSON.stringify(save, packed);
      writeWhole(this.path, `${sum(body)}\n${body}`, { previous: this.previous });
      this.failing = false;
      return true;
    } catch (err) {
      if (!this.failing) this.say(`the world is not saved: ${err.message}`);
      this.failing = true;
      return false;
    }
  }

  // `problem(save)` answers null, or { damaged } or { other } with the reason. A damaged
  // one gives way to the one before it. Behind one that is whole but of another era, city
  // or season there is only an older one of the same, or of something older still.
  // One that is there and cannot be read says nothing about itself: it stops the server, and
  // both stay where they are. `look(save, wrong)` sees each one that could be read, while it
  // still has its name.
  load(problem, look = () => {}) {
    let found = false;
    for (const [path, text] of [this.path, this.previous].map((p) => [p, readIfThere(p)])) {
      if (text === null) continue;
      found = true;
      let save = null, wrong;
      try { save = read(text); wrong = save ? problem(save) : { damaged: "its checksum is another" }; }
      catch (err) { wrong = { damaged: err.message }; }
      if (save) look(save, wrong);
      if (!wrong) {
        if (path === this.previous) this.say(`${path} is loaded, the one before it`);
        return save;
      }
      this.putAside(path);
      this.say(`${path} is ${wrong.damaged ? `damaged: ${wrong.damaged}` : wrong.other}. It is now ${path}.refused`);
      if (wrong.other) { this.putAside(this.previous); break; }
    }
    if (found) this.say("the city begins again; the season goes on from the day in the ledger");
    return null;
  }

  // How a season ended, a line for each, for good: a save is of one season and one era.
  archive(season) {
    try {
      appendFileSync(`${this.path.replace(/\.json$/, "")}.seasons.jsonl`, `${JSON.stringify(season)}\n`);
    } catch (err) { this.say(`the standings of season ${season.season} are not saved: ${err.message}`); }
  }

  putAside(path) {
    if (existsSync(path)) renameSync(path, `${path}.refused`);
  }
}
