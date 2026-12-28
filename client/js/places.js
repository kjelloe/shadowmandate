// client/js/places.js — where something is, in words (CF-9, S12). Pure. Cell numbers mean
// nothing to anybody, and neither does a number of cells: a place has a district and the time
// it takes him to walk there as he walks now (CF-10). The rules give a cell no size in metres.

import { ownAgent, districtUnder, TRAIT_KEYS } from "./models.js";

const WINDS = ["east", "southeast", "south", "southwest", "west", "northwest", "north", "northeast"];
const cellOf = (v) => Math.floor(v / 256);

// The district a cell belongs to; its nearest core, for a page that has no map yet.
function traitAt(view, map, x, y) {
  const trait = map?.owner ? map.traits[map.owner[y * view.size + x]] : districtUnder(view, x, y)?.trait;
  return TRAIT_KEYS[trait] ?? null;
}

const MOVE = 1;
const afoot = (him) => him && (him.state === 1 || him.state === 4);
// `walk`: tokens.walk. Along the streets, so the time is what an open way takes; ground that is
// slower than a street, or a way round, takes longer.
export function secondsFor(view, cells, walk) {
  const him = ownAgent(view), [speed] = walk.steps[afoot(him) ? him.stance : MOVE] ?? walk.steps[MOVE];
  const slowed = afoot(him) && him.carryKind > 0 && !view.firm?.upgrades?.includes("carry");   // Q109: the harness
  return cells / (speed * (slowed ? walk.laden : 1));
}
// In steps of five seconds, and of half a minute from a minute and a half on.
export function timeText(seconds, t) {
  if (seconds < 87.5) return t("time.seconds", Math.max(5, Math.round(seconds / 5) * 5));
  const halves = Math.round(seconds / 30);
  return t("time.minutes", `${Math.floor(halves / 2)}${halves % 2 ? "\u00bd" : ""}`);
}

// Counted from him; from his HQ when nobody is on the street.
export function whereIs(view, map, cellX, cellY, walk) {
  const him = ownAgent(view), walks = afoot(him);
  const from = walks ? { x: cellOf(him.x), y: cellOf(him.y) } : view.hq && { x: view.hq.cellX, y: view.hq.cellY };
  const dx = from ? cellX - from.x : 0, dy = from ? cellY - from.y : 0, cells = Math.abs(dx) + Math.abs(dy);
  return {
    traitKey: traitAt(view, map, cellX, cellY),
    seconds: from ? secondsFor(view, cells, walk) : null,
    // As on the radar, where north is up.
    windKey: `wind.${WINDS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]}`,
  };
}

// `toward`: with the direction, for a place that nothing else on the screen points at.
export function placeText(where, t, toward = false) {
  const { traitKey, seconds, windKey } = where, name = traitKey ? t(traitKey) : t("place.city");
  if (seconds === null) return name;
  if (seconds === 0) return t("place.here", name);
  return toward ? t("place.toward", name, timeText(seconds, t), t(windKey)) : t("place.at", name, timeText(seconds, t));
}
