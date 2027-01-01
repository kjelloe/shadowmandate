// engine/places.js — which of the seventeen places a site is (specs/13, D101, D103): a club, an office, a cold store. Pure, and imports nothing,
// because the PAGE LOADS THIS FILE TOO (client/js/interior.js; server/index.js serves it by name): the engine lays the floor plan of a place
// and the page furnishes it, so both must mean the same house. It says nothing a seat does not know: type, district and cell of every site are
// sent to everybody.

// The order of the district traits and of the site types is that of engine/citygen.js.
export const TRAITS = ["industrial", "residential", "commercial", "government", "research", "port"];
export const PLACES = [
  { commercial: ["shop", "restaurant"], residential: ["shop", "restaurant"], industrial: ["depot"], port: ["coldstore"], government: ["archive"], research: ["laboratory"] },            // cache
  { commercial: ["club", "bank"], residential: ["restaurant", "bank"], industrial: ["office"], port: ["office"], government: ["bank", "archive"], research: ["serverhall"] },           // vault
  { commercial: ["clinic"], residential: ["clinic"], industrial: ["laboratory"], port: ["coldstore"], government: ["clinic"], research: ["laboratory"] },                               // lab
  { commercial: ["studio", "club"], residential: ["studio"], industrial: ["power"], port: ["control"], government: ["control"], research: ["serverhall"] },                            // relay
  { commercial: ["metro"], residential: ["metro"], industrial: ["depot"], port: ["depot"], government: ["metro"], research: ["metro"] },                                               // transit
  { commercial: ["store"], residential: ["store"], industrial: ["warehouse"], port: ["warehouse", "coldstore"], government: ["archive"], research: ["warehouse"] },                    // warehouse
];
export const NEAR = 16;                    // cells, along the streets: two sites nearer than that are neighbours
const placesAt = (type, trait) => PLACES[type]?.[TRAITS[trait]] ?? ["warehouse"];

// A site's own number, spread over `n`: 16 bits of the hash, whole numbers all the way.
function pickOf(id, type, n) {
  let h = (0xf0a1 ^ (id * 0x9e3779b1) ^ (type * 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  return (((h ^ (h >>> 16)) >>> 16) * n) >>> 16;
}

// Map of site id -> place, from sites and district traits. The site's own number says which of two places it is;
// then, in the order of the ids, whoever is like a neighbour takes his other one if that is like fewer.
export function placesOf(sites, traits) {
  const list = [...sites].sort((a, b) => a.id - b.id).map((s) => { const kits = placesAt(s.type, traits?.[s.districtId]); return { s, kits, kit: kits[pickOf(s.id, s.type, kits.length)] }; });
  const alike = (me, kit) => list.filter((o) => o !== me && o.kit === kit && Math.abs(o.s.cellX - me.s.cellX) + Math.abs(o.s.cellY - me.s.cellY) < NEAR).length;
  // Each change leaves fewer pairs that are alike, so it ends.
  for (let moved = true; moved;) { moved = false; for (const me of list) for (const kit of me.kits) if (alike(me, kit) < alike(me, me.kit)) { me.kit = kit; moved = true; } }
  return new Map(list.map(({ s, kit }) => [s.id, kit]));
}
