// client/js/toasts.js — which short messages are on the screen (CF-8, S12). Pure: the
// page draws what `at` says and asks again after `next` milliseconds.
//
// THE RULE. Only as many as there is room for between the radar and the buttons, so none
// ever lies over the operative. The rest wait their turn, and while one waits the others
// go sooner. A message that is up already, or waiting, is not said twice.

export const SHOW_MS = 4000, HURRY_MS = 1600;
const MOST_WAITING = 5;

export function createToasts() {
  let up = [], waiting = [], ids = 0;
  const turnOver = (room, now) => {
    const time = () => (waiting.length ? HURRY_MS : SHOW_MS);
    up = up.filter((x) => now - x.at < time());
    while (waiting.length && up.length < room) up.push({ ...waiting.shift(), at: now });
  };
  return {
    add(text, alarm, room, now) {
      const same = up.find((x) => x.text === text);
      if (same) same.at = now;
      else if (!waiting.some((x) => x.text === text)) waiting.push({ id: ++ids, text, alarm: !!alarm });
      // Too many at once: what is no alarm goes first.
      if (waiting.length > MOST_WAITING) waiting.splice(Math.max(0, waiting.findIndex((x) => !x.alarm)), 1);
      turnOver(room, now);
    },
    clear() { up = []; waiting = []; },
    at(room, now) {
      turnOver(room, now);
      const time = waiting.length ? HURRY_MS : SHOW_MS;
      return { shown: up.map(({ id, text, alarm }) => ({ id, text, alarm })), next: up.length ? Math.max(1, Math.min(...up.map((x) => x.at + time - now))) : null };
    },
  };
}

// Where they stand: the first place in which they lie over nobody he is dealing with and
// over no button; if there is none, the one where they are least in the way. `boxes`: what
// they, and whatever they push along, would cover in each place; `keepClear`: whoever and whatever has to be seen.
export const PLACES = ["low", "right", "high"];
// The first of `places` in which nothing lies over anything, or null. `pairs(place)`: what
// stands there with what it may not touch.
const APART = 4;
const meet = (a, b) => a.left < b.right + APART && a.right > b.left - APART && a.top < b.bottom + APART && a.bottom > b.top - APART;
export function freePlace(places, pairs) {
  return places.find((place) => !pairs(place).some(([a, b]) => meet(a, b))) ?? null;
}
export function placeFor(boxes, keepClear) {
  const over = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const costs = boxes.map((place) => [place].flat().reduce((sum, box) => keepClear.reduce((sum, b) => sum + over(box, b), sum), 0));
  return PLACES[costs.indexOf(Math.min(...costs))];
}
