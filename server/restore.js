// server/restore.js — back to a copy of the ledger, by hand, with the server stopped
// (S10, RUNNING.md). Started with the environment the server is started with.
//
//   npm run restore                  which copies there are
//   npm run restore -- 2026-12-28    that one

import { listCopies, restoreCopy } from "./copies.js";
import { serverPaths } from "./paths.js";

const paths = serverPaths(process.env), [name] = process.argv.slice(2);

function list() {
  if (!process.env.LEDGER_PATH) console.log("LEDGER_PATH is not set, so this looks at the ledger of this checkout");
  const copies = listCopies(paths);
  console.log(`${paths.ledger}: ${copies.length} copies in ${paths.copies}`);
  for (const { name, isWhole, wrong, at, era, bytes } of copies) {
    console.log(isWhole ? `  ${name}   ${at}, ${era ?? "no city"}, ${Math.ceil(bytes / 1024)} kB` : `  ${name}   not usable: ${wrong}`);
  }
}

try {
  if (!name) list();
  else {
    const { aside, about } = await restoreCopy(paths, name);
    console.log(`${paths.ledger} and its world are as they were at ${about.at}. What was there is in ${aside}`);
    if (about.era) console.log(`The city goes on if the server you start is of era ${about.era}; of another, it begins again`);
  }
} catch (err) {
  console.error(`nothing was put back: ${err.message}`);
  process.exit(1);
}
