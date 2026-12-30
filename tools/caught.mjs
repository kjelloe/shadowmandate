// tools/caught.mjs — what goes wrong in a page, for every gate (CF-13). The page catches its own
// errors, in the frame loop too, and says them in a red bar (`fatal` in main.js) and on the console.
// Nothing is thrown then, so a gate that only listens for what is thrown said OK over a red bar.
// And three.js says a program that the card refuses on the console and nowhere else: whatever it should
// have drawn is not there, and the gates said OK over that too (the page audit of 2026-12-30).

// What the browser itself says when a gate stops the server or cuts the line under the page.
const ALLOWED = [/^WebSocket connection to '[^']+' failed/];

// Of every page there is or will be in this context. `fail` hears each thing once. Before the first page.
export async function watchErrors(context, fail) {
  const told = new Set(), once = (what) => { if (!told.has(what)) { told.add(what); fail(what); } };
  context.on("page", (page) => page.on("pageerror", (e) => {
    if (page.url() !== "about:blank") once(`pageerror: ${e.message}`);      // before the game there is no storage for a gate's own script
  }));
  context.on("console", (m) => {
    if (m.type() === "error" && !ALLOWED.some((ok) => ok.test(m.text()))) once(`console: ${m.text().replace(/[\s\0]+/g, " ").slice(0, 400)}`);
  });
  await context.exposeBinding("__smCaught", (_, text) => once(`the page caught an error and shows it: ${text}`));
  await context.addInitScript(() => {
    let said = null;
    new MutationObserver(() => {
      const text = document.getElementById("errbar")?.textContent;
      if (text && text !== said) window.__smCaught(said = text);
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
}
