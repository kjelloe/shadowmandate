// client/js/places.js — where something is, in words (CF-9, S12). Pure. Cell numbers mean
// nothing to anybody: a place has a district and a distance from him.

import { ownAgent, districtUnder, TRAIT_KEYS } from "./models.js";

const WINDS = ["east", "southeast", "south", "southwest", "west", "northwest", "north", "northeast"];
const cellOf = (v) => Math.floor(v / 256);

// The district a cell belongs to; its nearest core, for a page that has no map yet.
function traitAt(view, map, x, y) {
  const trait = map?.owner ? map.traits[map.owner[y * view.size + x]] : districtUnder(view, x, y)?.trait;
  return TRAIT_KEYS[trait] ?? null;
}

// Counted from him; from his HQ when nobody is on the street.
export function whereIs(view, map, cellX, cellY) {
  const him = ownAgent(view), walks = him && (him.state === 1 || him.state === 4);
  const from = walks ? { x: cellOf(him.x), y: cellOf(him.y) } : view.hq && { x: view.hq.cellX, y: view.hq.cellY };
  const dx = from ? cellX - from.x : 0, dy = from ? cellY - from.y : 0;
  return {
    traitKey: traitAt(view, map, cellX, cellY),
    cells: from ? Math.abs(dx) + Math.abs(dy) : null,
    // As on the radar, where north is up.
    windKey: `wind.${WINDS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]}`,
  };
}

// `toward`: with the direction, for a place that nothing else on the screen points at.
export function placeText(where, t, toward = false) {
  const { traitKey, cells, windKey } = where, name = traitKey ? t(traitKey) : t("place.city");
  if (cells === null) return name;
  if (cells === 0) return t("place.here", name);
  return toward ? t("place.toward", name, cells, t(windKey)) : t("place.at", name, cells);
}
