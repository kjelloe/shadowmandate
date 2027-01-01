// tools/page_load.mjs — everything a browser asks the server for before anybody has touched the page: test/requests.test.js
// holds the limit of one address against it, and the smoke gate holds it against what a browser really asked for.
import { readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const CLIENT = new URL("../client", import.meta.url).pathname;
// The server hands out one file of the engine (server/index.js); a path from js/ climbs no higher than the root, as in a browser.
const fileOf = (path) => join(path.startsWith("/engine/") ? join(CLIENT, "..") : CLIENT, path);

// What RUNNING.md tells the operator it is.
export const saidLoad = () => Number(readFileSync(new URL("../RUNNING.md", import.meta.url), "utf8").match(/One page load is (\d+)/)?.[1]);

export function pageLoad() {
  const page = readFileSync(join(CLIENT, "index.html"), "utf8");
  const asked = new Set(["/", ...[...page.matchAll(/<(?:script|link)[^>]*?(?:src|href)="(?!data:|http)([^"]+)"/g)].map((m) => normalize(`/${m[1]}`))]);
  for (const path of Object.values(JSON.parse(page.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports)) asked.add(path);
  const texts = new Set();
  for (const path of asked) {
    if (!path.endsWith(".js") || path.startsWith("/vendor/")) continue;
    const code = readFileSync(fileOf(path), "utf8");
    for (const [, to] of code.matchAll(/(?:from|import)\s*\(?\s*"(\.[^"]+)"/g)) asked.add(join(dirname(path), to));
    // A name in a comment, or `res.json()`, is asked for by nobody.
    for (const [, text] of code.matchAll(/\bfetch\("([^"]+)"\)/g)) texts.add(normalize(`/${text}`));
  }
  return [...asked, ...texts, "/i18n/en.json", "/ws"].sort();
}
