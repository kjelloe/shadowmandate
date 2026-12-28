// client/js/keyhints.js — on which buttons the page prints their keys (CF-10, S12).
//
// THE RULE. A row or stack of buttons has its keys printed on it when there is a keyboard and
// room: when every word in it stays whole, on no more lines than without them and in the same
// place on its button, and the stack does not grow into the lower third of the window, nor upwards
// over him, as the standoff would.
// Asked of the page itself, with the keys and without; no screen size and no device is named
// here. All keys are in the list of keys, whatever is printed.

// Two readings of one group: { top, bottom, buttons: [{ high, lines, top, cut }] }.
export function roomForKeys(without, printed, height) {
  const grows = printed.bottom - printed.top > without.bottom - without.top + 1;
  if (grows && (printed.top < without.top - 1 || printed.bottom > (height * 2) / 3)) return false;
  return printed.buttons.every((b, i) => {
    const plain = without.buttons[i];
    return !b.cut && b.high <= plain.high + 1 && (b.lines < plain.lines || (b.lines === plain.lines && Math.abs(b.top - plain.top) <= 1));
  });
}

function wordsOn(button) {
  const range = document.createRange(), rects = [], texts = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) { range.selectNodeContents(texts.currentNode); rects.push(...range.getClientRects()); }
  return rects;
}
function readButton(button) {
  const box = button.getBoundingClientRect(), words = wordsOn(button), tops = words.map((r) => Math.round(r.top - box.top));
  return { high: box.height, lines: new Set(tops).size, top: tops.length ? Math.min(...tops) : 0,
    cut: button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1 || words.some((r) => r.left < box.left || r.right > box.right) };
}
function read(group, buttons) {
  const { top, bottom } = group.getBoundingClientRect();
  return { top, bottom, buttons: buttons.map(readButton) };
}

// `selectors`: of the buttons that have a key to print. Returns what to call when buttons may
// have come or gone, or the window has changed; it looks again only then.
export function createKeyHints(selectors) {
  let last = "";
  return () => {
    const there = [...document.querySelectorAll(selectors)].filter((b) => b.dataset.key && b.checkVisibility());
    const now = `${innerWidth}x${innerHeight}:${there.map((b) => b.dataset.item ?? b.textContent)}`;
    if (now === last) return;
    last = now;
    for (const group of document.querySelectorAll(".hinted")) group.classList.remove("hinted");
    for (const group of new Set(there.map((b) => b.parentElement))) {
      const buttons = there.filter((b) => b.parentElement === group), without = read(group, buttons);
      group.classList.add("hinted");
      if (!roomForKeys(without, read(group, buttons), innerHeight)) group.classList.remove("hinted");
    }
  };
}
