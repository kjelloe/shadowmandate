// client/js/places.js — where something is, in words (CF-9, S12). Pure. Cell numbers mean
// nothing to anybody, and neither does a number of cells: a place has a district and the time
// it takes him to walk there as he walks now (CF-10). The rules give a cell no size in metres.

import { areaView, ownAgent, districtUnder, TRAIT_KEYS } from "./models.js";
import { kitsOf } from "./interior.js";

const WINDS = ["east", "southeast", "south", "southwest", "west", "northwest", "north", "northeast"];
const cellOf = (v) => Math.floor(v / 256);

// The district a cell belongs to; its nearest core, for a page that has no map yet.
function traitAt(view, map, x, y) {
  const trait = map?.owner ? map.traits[map.owner[y * view.size + x]] : districtUnder(view, x, y)?.trait;
  return TRAIT_KEYS[trait] ?? null;
}

// Which place each site is, by its number: what stands inside it, and no list beside that one (interior.js). Nothing
// before the page has its map, because the district decides.
export const siteKinds = (view, map) => (map?.traits ? kitsOf(view.sites ?? [], map.traits) : new Map());
const named = (kind, traitKey, t) => `${t(`site.${kind}`)} ${t(`in.${traitKey}`)}`;
// "nightclub in Commercial", for the middle of a sentence.
export function siteName(view, map, site, t) {
  const kind = siteKinds(view, map).get(site.id), traitKey = traitAt(view, map, site.cellX, site.cellY);
  return kind && traitKey ? named(kind, traitKey, t) : t(traitKey ?? "place.city");
}
const atStart = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const MOVE = 1;
const afoot = (him) => him && (him.state === 1 || him.state === 4);
// `walk`: tokens.walk. Along the streets, so the time is what an open way takes; ground that is
// slower than a street, or a way round, takes longer.
export function secondsFor(view, cells, walk) {
  const him = ownAgent(view), [speed] = walk.steps[afoot(him) ? him.stance : MOVE] ?? walk.steps[MOVE];
  const slowed = afoot(him) && him.carryKind > 0 && !view.firm?.upgrades?.includes("carry");   // Q109: the harness
  return cells / (speed * (slowed ? walk.laden : 1));
}
// In a compound he walks at other speeds, and as fast with his hands full.
export const secondsInside = (view, cells, walk) => cells / (walk.inside[ownAgent(view).stance] ?? walk.inside[MOVE]);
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
  const site = (view.sites ?? []).find((s) => s.cellX === cellX && s.cellY === cellY);
  return {
    traitKey: traitAt(view, map, cellX, cellY),
    kind: (site && siteKinds(view, map).get(site.id)) ?? null,
    seconds: from ? secondsFor(view, cells, walk) : null,
    // As on the radar, where north is up.
    windKey: `wind.${WINDS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]}`,
  };
}

// Whether the place is open (D104): of a job that is done inside it, and of a place that has hours.
const WATCH = 1, FETCH = 2;
function hoursOf(view, c) {
  const site = (view.sites ?? []).find((s) => s.id === c.siteId);
  return site && !c.recovery && (c.kind === WATCH || c.kind === FETCH) && site.cellX === c.goalX && site.cellY === c.goalY ? site.open ?? -1 : -1;
}
const withHours = (text, open, t) => (open < 0 ? text : t(open ? "board.isOpen" : "board.isShut", text));

// Where every offer on the board is, by its number: district, walk and direction from him, where
// it leads on to, and which of two it is when nothing else tells them apart. The engine says
// where (`goalX`, `goalY`).
export function offerPlaces(view, offers, map, walk, t) {
  const rows = offers.filter((c) => c.goalX >= 0).map((c) => {
    const text = atStart(placeText(whereIs(view, map, c.goalX, c.goalY, walk), t, true)), next = (view.sites ?? []).find((s) => s.id === c.siteIdB);
    return { id: c.id, kind: c.kind, open: hoursOf(view, c), text: next ? t("board.then", text, siteName(view, map, next, t)) : text };
  });
  return new Map(rows.map((r) => {
    const alike = rows.filter((x) => x.kind === r.kind && x.text === r.text);
    return [r.id, withHours(alike.length > 1 ? t("board.twin", r.text, alike.indexOf(r) + 1, alike.length) : r.text, r.open, t)];
  }));
}

// Which way and how long, and no more: for the line at the top when the arrow has no place, which
// in a low window has no room for the district as well (CF-12).
export const wayText = ({ seconds, windKey }, t) => t("place.way", timeText(seconds, t), t(windKey));

// `toward`: with the direction, for a place that nothing else on the screen points at.
export function placeText(where, t, toward = false) {
  const { traitKey, kind, seconds, windKey } = where, name = kind && traitKey ? named(kind, traitKey, t) : t(traitKey ?? "place.city");
  if (seconds === null) return name;
  if (seconds === 0) return t("place.here", name);
  return toward ? t("place.toward", name, timeText(seconds, t), t(windKey)) : t("place.at", name, timeText(seconds, t));
}

// Where the job at hand wants him, for the line at the top: the place and the walk to it, which a small window (`brief`) leaves to the arrow.
// Inside a compound it is the place he is in, whichever job that is, whether it is open (D104), and the company he has; in brief, whichever of them counts most.
export function jobPlace(view, map, job, walk, t, brief = false) {
  if (ownAgent(view)?.insideAreaId >= 0) {
    const area = areaView(view)?.area, site = (view.sites ?? []).find((s) => s.id === (area?.siteId ?? job.siteId)), open = area ? site?.open ?? -1 : -1;
    const name = site ? siteName(view, map, site, t) : "", kind = brief && open >= 0 && siteKinds(view, map).get(site.id);
    if (area?.amongGuests && (brief || !name)) return t("place.amongGuestsShort");
    const text = name && withHours(kind ? t(`site.${kind}`) : name, open, t);
    return area?.amongGuests ? t("place.amongGuests", text) : text;
  }
  const where = whereIs(view, map, job.goalX, job.goalY, walk);
  return placeText(brief && where.kind ? { ...where, seconds: null } : where, t);
}
