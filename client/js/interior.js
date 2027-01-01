// client/js/interior.js — a compound as a place (specs/13, S15): which place it is, and WHAT stands WHERE in it. Pure.
// furniture.js draws the things, area3d.js pours them, the colours are in tokens.areaPalette.interiors.<kit>.
//
// THE ENGINE KNOWS WALL, DOOR, FLOOR AND COVER, and the page may not say more:
//  - on COVER stands furniture, in the corners of the cell: the cross through its middle, where people walk, is free by OFF to each side;
//  - on FLOOR lies paint; what is under the knee lies where four cells meet; and in the strip beside a wall, where nobody goes, stands what belongs to the wall;
//  - a WALL is a cell thick, ten metres. A NICHE is cut out of it, a back left standing: there is the room for whatever is large.

import { hash2 } from "./terrain3d.js";

export const WALL = 4, DOOR = 5, COVER = 8;
export const OFF = 0.2, HIGHEST = 0.3, STRIP = 0.28, NICHE = 0.74, KNEE = 0.055;

// ── Which place it is ──────────────────────────────────────────────────────
// The engine says it, because the floor plan follows from it (IN-6): one file for both, which the server hands to the page.
import { PLACES, NEAR, placesOf } from "../../engine/places.js";
export { PLACES, NEAR, placesOf as kitsOf };

// ── The kits ───────────────────────────────────────────────────────────────
// `large`: what tells the place, in walls, the longest that fits, on sides that look different ways. `islands`: what stands on cover, one set to an island
// (in a row, in a corner, once to an island). `walls`: what else is cut into them, by kind of room. `low`: under the knee, on open floor.
// `lies`: paint on the largest pieces of open floor, one after the other. `goal`: why the objective is where it is.
// For the places with a plan of their own (IN-6): `back`, the largest room that is neither hall nor goal; `islandsIn`, `kindsIn`: islands and low things by kind of
// room; `row`: what a straight island of five cells and more is, and `before`: what the wall opposite it has; `through`: the room behind the wall that the first large
// thing opens. (IN-6b) `few`: what a hall's island of two cells is; `standing`: a large thing on walls two cells thick with the hall on both sides only.
export const KITS = {
  club: {
    wall: "panels", floor: { hall: "wide", goal: "carpet", room: "carpet" }, wet: 0.5, lines: "trim", inlay: { hall: "chequer", border: true },
    large: { kind: "stage", long: [5, 4, 3], n: 2 }, before: { kind: "bar", long: 5 }, row: ["counter", "counter"], islandsIn: { room: [["cases", "cases"], ["cases", "poles"]] },
    islands: [["round", "poles"], ["counter", "round"], ["round", "round"], ["cases", "poles"]],
    walls: { hall: [{ kind: "bar", long: 4, most: 3 }, { kind: "lounge", long: 3 }, { kind: "cloak", long: 2, most: 2 }, { kind: "speakers", long: 2 }], room: [{ kind: "cloak", long: 3 }, { kind: "shelves", long: 2, deep: 0.4, load: ["glassA", "carton", "glassC", "steel"] }, { kind: "speakers", long: 1 }], goal: [{ kind: "shelves", long: 2, deep: 0.4, load: ["cloth", "carton", "glassC", "steel"] }, { kind: "cloak", long: 2 }] },
    low: { share: 0.3, kinds: ["cubes", "cubes", "cables", "confetti"], kindsIn: { room: ["cables", "cables", "confetti"] } },
    goal: { kind: "till", long: 3 }, goalRug: "carpet", lies: [{ kind: "dance", most: [8, 6] }, { kind: "carpet", most: [8, 2] }, { kind: "carpet", most: [7, 2] }],
    door: "padded", plain: { band: "band", strip: "accentB", every: 2, sign: "accentA", stands: "cases" }, ceiling: { tone: "accentB", every: 5, reach: 1.0, strength: 0.7 },
  },
  restaurant: {
    wall: "brick", floor: { hall: "boards", goal: "carpet", room: "concrete", back: "grid" }, wet: 0.3, lines: "trim", inlay: { hall: "parquet", back: "chequer", border: true },
    large: { kind: "pass", long: [5, 4, 3], n: 2 }, through: "back", islandsIn: { back: [["range", "prep"], ["prep", "prep"]], room: [["provisions", "provisions"]] },
    islands: [["tables"], ["booths", "station"], ["tables"], ["booths", "tables"]],
    walls: { hall: [{ kind: "bar", long: 4, most: 2 }, { kind: "boothwall", long: 3 }, { kind: "shutters", long: 2, deep: 0.3, outer: true }, { kind: "winewall", long: 2 }], back: [{ kind: "ovens", long: 3, deep: 0.5 }, { kind: "sinks", long: 2, deep: 0.4 }, { kind: "ovens", long: 1, deep: 0.5 }], room: [{ kind: "coldroom", long: 3, most: 1 }, { kind: "shelves", long: 2, deep: 0.4, load: ["carton", "drum", "glassA", "crate"] }, { kind: "shelves", long: 1, deep: 0.4, load: ["carton", "glassB", "crate"] }], goal: [{ kind: "shelves", long: 2, deep: 0.4, load: ["glassA", "glassB", "glassA", "carton"] }, { kind: "winewall", long: 1 }] },
    low: { share: 0.3, kinds: ["rug", "chairsdown", "bucket", "rug"], kindsIn: { back: ["duckmat", "duckmat", "bucket"], room: ["duckmat", "bucket"] } },
    goal: { kind: "till", long: 3 }, goalRug: "carpet", lies: [{ kind: "carpet", most: [9, 2] }, { kind: "carpet", most: [7, 2] }],
    door: "swing", plain: { band: "wood", sconce: "warm", every: 2, picture: true, stands: "station" }, ceiling: { tone: "warm", every: 4, reach: 1.3, strength: 0.6 }, over: { tone: "warm", reach: 0.75, strength: 1.15 },
  },
  office: {
    wall: "panels", floor: { hall: "carpet", goal: "boards", room: "carpet" }, wet: 0, lines: "trim", inlay: { border: true },
    large: { kind: "glassroom", long: [4, 3], n: 3 },
    islands: [["desks", "desks"], ["desks", "boxes"], ["sofas", "sofas"], ["desks", "boxes"]],
    walls: { hall: [{ kind: "windows", long: 4, deep: 0.3, outer: true }, { kind: "deskwall", long: 3, deep: 0.1 }, { kind: "copier", long: 2, deep: 0.4 }, { kind: "pantry", long: 2 }], room: [{ kind: "deskwall", long: 3, deep: 0.1 }, { kind: "copier", long: 2, deep: 0.4 }, { kind: "deskwall", long: 2, deep: 0.1 }, { kind: "deskwall", long: 1, deep: 0.1 }], goal: [{ kind: "windows", long: 2, deep: 0.3, outer: true }, { kind: "shelves", long: 2, deep: 0.3, load: ["cloth", "paper", "leather", "steel"] }, { kind: "shelves", long: 1, deep: 0.3, load: ["cloth", "paper", "leather"] }] },
    low: { share: 0.7, kinds: ["poufs", "herbs", "moving", "poufs", "herbs", "floorbox"] },
    goal: { kind: "safe", long: 2 }, goalRug: "carpet", lies: [{ kind: "zone", most: [8, 4] }, { kind: "zone", most: [7, 4] }, { kind: "zone", most: [6, 4] }, { kind: "zone", most: [5, 3] }],
    door: "glass", plain: { band: "band", strip: "cool", every: 3, picture: true, stands: "boxes" }, ceiling: { tone: "work", every: 3, panel: [0.8, 0.14], reach: 0.4, strength: 0.35 }, over: { tone: "warm", reach: 0.65, strength: 1.1 },
  },
  warehouse: {
    wall: "ribs", floor: { hall: "concrete", goal: "grid", room: "concrete" }, wet: 0.4, lines: "beam", inlay: { hall: "slabs", room: "slabs", border: true }, paint: true,
    large: { kind: "highrack", long: [6, 5, 4, 3], n: 7 },
    islands: [["rack", "stack"], ["stack", "stack", "forklift"], ["rack", "stack"], ["stack", "drums", "forklift"]],
    walls: { hall: [{ kind: "dock", long: 4, outer: true, most: 3 }, { kind: "highrack", long: 3 }, { kind: "bench", long: 2, deep: 0.4 }], room: [{ kind: "highrack", long: 2, deep: 0.5 }, { kind: "bench", long: 1, deep: 0.4 }], goal: [{ kind: "bench", long: 2, deep: 0.4 }, { kind: "shelves", long: 2, deep: 0.4, load: ["carton", "drum", "steel", "beam"] }] },
    low: { share: 0.4, kinds: ["empties", "bay", "jack", "empties", "bay"] },
    goal: { kind: "foreman", long: 3 }, goalRug: "bays", lies: [{ kind: "bays", most: [8, 3] }, { kind: "bays", most: [6, 3] }],
    door: "strips", plain: { band: "band", strip: "cool", every: 3, sign: "pale", stands: "stack" }, ceiling: { tone: "work", every: 4, reach: 1.9, strength: 0.9 }, over: { tone: "work", reach: 0.6, strength: 0.9 },
  },
  shop: {
    wall: "panels", floor: { hall: "grid", goal: "concrete", room: "concrete" }, wet: 0.25, lines: "lineA", inlay: { hall: "chequer", border: true },
    large: { kind: "fridges", long: [5, 4, 3], n: 2 },
    islands: [["gondola", "baskets"], ["chest", "gondola"], ["gondola", "produce"], ["chest", "produce"]], few: ["tills", "baskets"], islandsIn: { room: [["chest", "baskets"], ["baskets", "baskets"]] },
    walls: { hall: [{ kind: "goodswall", long: 3 }, { kind: "shutters", long: 3, deep: 0.3, outer: true, most: 3 }, { kind: "checkout", long: 3, most: 2 }, { kind: "greens", long: 2 }], room: [{ kind: "goodswall", long: 2 }, { kind: "goodswall", long: 1 }], goal: [{ kind: "shelves", long: 2, deep: 0.4, load: ["carton", "carton", "crate", "goodsB"] }, { kind: "shelves", long: 1, deep: 0.4, load: ["carton", "crate"] }] },
    low: { share: 0.32, kinds: ["mat", "basketlow", "bucket", "flatboxes"] },
    goal: { kind: "stockroom", long: 3 }, goalRug: "bays", lies: [{ kind: "aisle", most: [9, 2] }, { kind: "aisle", most: [7, 2] }, { kind: "aisle", most: [6, 2] }],
    door: "glass", plain: { band: "band", strip: "strip", every: 2, offer: true, stands: "produce" }, ceiling: { tone: "white", every: 3, panel: [0.9, 0.05], reach: 0.45, strength: 0.5 },
  },
  laboratory: {
    wall: "panels", floor: { hall: "wide", goal: "wide", room: "wide" }, wet: 0.2, lines: "lineA", inlay: { hall: "slabs", room: "slabs", goal: "slabs", border: true },
    large: { kind: "cleanroom", long: [5, 4, 3], n: 2 },
    islands: [["benches", "vessel"], ["hoods", "benches"], ["benches", "benches", "scope"], ["vessels", "benches"]],
    walls: { hall: [{ kind: "tanks", long: 3 }, { kind: "hoodwall", long: 3 }, { kind: "coldwall", long: 2 }], room: [{ kind: "hoodwall", long: 3 }, { kind: "coldwall", long: 2 }, { kind: "hoodwall", long: 1 }], goal: [{ kind: "coldwall", long: 2 }, { kind: "coldwall", long: 1 }] },
    low: { share: 0.3, kinds: ["drain", "racklow", "bottlecrate", "drain"] },
    goal: { kind: "samples", long: 3 }, goalRug: "sterile", lies: [{ kind: "sterile", most: [6, 3] }, { kind: "sterile", most: [5, 3] }, { kind: "sterile", most: [4, 3] }],
    door: "glass", plain: { band: "band", strip: "cool", every: 2, sign: "lineA", pipes: true, stands: "vessel" }, ceiling: { tone: "cool", every: 3, panel: [0.6, 0.2], reach: 0.4, strength: 0.4 },
  },
  metro: {
    wall: "brick", floor: { hall: "slabs", goal: "boards", room: "slabs" }, wet: 0.45, lines: "edge", inlay: { hall: "slabs", border: true },
    large: { kind: "train", long: [9], n: 4, standing: true },
    islands: [["benchrow", "column"], ["kiosk", "column"], ["benchrow", "tickets"], ["tickets", "column", "kiosk"]],
    walls: { hall: [{ kind: "gates", long: 3, most: 2 }, { kind: "steps", long: 3, most: 2 }, { kind: "posters", long: 2, deep: 0.16 }, { kind: "linemap", long: 2, deep: 0.16 }], room: [{ kind: "posters", long: 2, deep: 0.16 }, { kind: "posters", long: 1, deep: 0.16 }], goal: [{ kind: "linemap", long: 2, deep: 0.16 }, { kind: "shelves", long: 1, deep: 0.4, load: ["paper", "steel", "cloth"] }] },
    low: { share: 0.3, kinds: ["blindway", "luggage", "papers", "blindway"] },
    goal: { kind: "master", long: 3 }, goalRug: "carpet", lies: [{ kind: "platform", most: [10, 2] }, { kind: "platform", most: [8, 2] }, { kind: "platform", most: [6, 2] }],
    door: "gate", plain: { band: "band", strip: "cool", every: 3, roundel: true, stands: "benchrow" }, ceiling: { tone: "cool", every: 3, panel: [1.3, 0.05], reach: 0.5, strength: 0.6 },
  },
  power: {
    wall: "ribs", floor: { hall: "plates", goal: "grid", room: "plates" }, wet: 0.45, lines: "hazard", inlay: { hall: "slabs", border: true },
    large: { kind: "turbine", long: [6, 5, 4, 3], n: 2 },
    islands: [["pumps", "valve"], ["cabinets", "valve"], ["pumps", "cabinets"], ["transformer", "valve"]],
    walls: { hall: [{ kind: "pipewall", long: 3 }, { kind: "switchwall", long: 3, deep: 0.4 }, { kind: "boilers", long: 3 }], room: [{ kind: "switchwall", long: 2, deep: 0.4 }, { kind: "pipewall", long: 1 }], goal: [{ kind: "switchwall", long: 2, deep: 0.4 }, { kind: "switchwall", long: 1, deep: 0.4 }] },
    low: { share: 0.5, kinds: ["trench", "drip", "drumlow", "trench"] },
    goal: { kind: "mimic", long: 3 }, goalRug: "duckboard", lies: [{ kind: "duckboard", most: [8, 2] }, { kind: "duckboard", most: [6, 2] }, { kind: "duckboard", most: [5, 2] }],
    door: "strips", plain: { band: "band", lampHigh: "warm", every: 2, pipes: true, stands: "cabinets" }, ceiling: { tone: "warm", every: 4, reach: 1.5, strength: 0.7 }, over: { tone: "warm", reach: 0.6, strength: 0.9 },
  },
  bank: {
    wall: "panels", floor: { hall: "slabs", goal: "slabs", room: "carpet" }, wet: 0.45, lines: "trim", inlay: { hall: "chequer", goal: "slabs", border: true },
    large: { kind: "grille", long: [5, 4, 3], n: 2 },
    row: ["teller", "teller"], islands: [["writing", "urn"], ["posts", "posts"], ["marblebench", "posts"]], islandsIn: { room: [["marblebench", "urn"], ["writing", "urn"]] },
    walls: { hall: [{ kind: "deposit", long: 3 }, { kind: "pillars", long: 3 }, { kind: "deposit", long: 2 }], room: [{ kind: "deposit", long: 2 }, { kind: "pillars", long: 1 }, { kind: "deposit", long: 1 }], goal: [{ kind: "deposit", long: 2 }, { kind: "deposit", long: 1 }] },
    low: { share: 0.3, kinds: ["brassrose", "runner", "sacks", "brassrose"] },
    goal: { kind: "vault", long: 3 }, goalRug: "rosette", lies: [{ kind: "rosette", most: [7, 4] }, { kind: "rosette", most: [5, 3] }, { kind: "rosette", most: [4, 3] }],
    door: "bronze", plain: { band: "band", sconce: "warm", every: 2, picture: true, stands: "marblebench" }, ceiling: { tone: "warm", every: 4, reach: 1.7, strength: 0.75 }, over: { tone: "warm", reach: 0.65, strength: 0.9 },
  },
  archive: {
    wall: "panels", floor: { hall: "wide", goal: "wide", room: "wide" }, wet: 0, lines: "trim", inlay: { hall: "slabs", room: "slabs", border: true },
    large: { kind: "drawers", long: [6, 5, 4, 3], n: 2 },
    islands: [["compact", "compact"], ["reading", "bookcart"], ["compact", "bookcart"], ["cards", "globe", "globe"]],
    walls: { hall: [{ kind: "filewall", long: 3 }, { kind: "rolls", long: 2 }, { kind: "filewall", long: 2 }], room: [{ kind: "filewall", long: 2 }, { kind: "rolls", long: 1 }], goal: [{ kind: "filewall", long: 2 }, { kind: "filewall", long: 1 }] },
    low: { share: 0.32, kinds: ["bookpiles", "openbox", "raillow", "bookpiles"] },
    goal: { kind: "cage", long: 3 }, goalRug: "railfield", lies: [{ kind: "railfield", most: [8, 3] }, { kind: "railfield", most: [6, 3] }, { kind: "railfield", most: [5, 2] }],
    door: "swing", plain: { band: "wood", lampHigh: "warm", every: 4, sign: "paper", stands: "cards" }, ceiling: { tone: "warm", every: 5, reach: 1.1, strength: 0.45 },
  },
  store: {
    wall: "panels", floor: { hall: "slabs", goal: "concrete", room: "carpet" }, wet: 0.3, lines: "brass", inlay: { hall: "slabs", border: true },
    large: { kind: "escalator", long: [5, 4, 3], n: 2 },
    islands: [["clothes", "clothes"], ["folded", "folded"], ["dummies", "vitrine"], ["vitrine", "clothes", "dummies"]],
    walls: { hall: [{ kind: "screens", long: 3, most: 2 }, { kind: "shoewall", long: 2 }, { kind: "fitting", long: 2 }], room: [{ kind: "shoewall", long: 2 }, { kind: "fitting", long: 1 }], goal: [{ kind: "fitting", long: 1 }, { kind: "shoewall", long: 1 }] },
    low: { share: 0.32, kinds: ["giftboxes", "hassock", "shoes", "giftboxes"] },
    goal: { kind: "goodslift", long: 3 }, goalRug: "catwalk", lies: [{ kind: "catwalk", most: [9, 2] }, { kind: "catwalk", most: [7, 2] }, { kind: "catwalk", most: [6, 2] }],
    door: "portal", plain: { band: "band", strip: "white", every: 3, picture: true, stands: "folded" }, ceiling: { tone: "white", every: 3, reach: 1.3, strength: 0.7 }, over: { tone: "white", reach: 0.6, strength: 0.9 },
  },
  clinic: {
    wall: "panels", floor: { hall: "wide", goal: "wide", room: "wide" }, wet: 0.35, lines: "lineSand", inlay: { hall: "chequer", border: true },
    large: { kind: "beds", long: [5, 4, 3], n: 2 },
    islands: [["waiting", "medcart"], ["gurney", "medcart"], ["waiting", "wheelchair", "reception"], ["wheelchair", "gurney"]],
    walls: { hall: [{ kind: "scanner", long: 2, most: 2 }, { kind: "xray", long: 2 }, { kind: "beds", long: 2, most: 3 }], room: [{ kind: "xray", long: 2 }, { kind: "beds", long: 1 }], goal: [{ kind: "xray", long: 2 }, { kind: "xray", long: 1 }] },
    low: { share: 0.28, kinds: ["linen", "crutches", "scales", "linen"] },
    goal: { kind: "records", long: 3 }, goalRug: "guideline", lies: [{ kind: "guideline", most: [9, 3] }, { kind: "guideline", most: [7, 3] }, { kind: "guideline", most: [5, 3] }],
    door: "porthole", plain: { band: "band", strip: "soft", every: 2, sign: "seatB", stands: "waiting" }, ceiling: { tone: "soft", every: 3, panel: [0.45, 0.45], reach: 0.5, strength: 0.42 },
  },
  studio: {
    wall: "ribs", floor: { hall: "boards", goal: "carpet", room: "boards" }, wet: 0.1, lines: "tape", inlay: { border: true },
    large: { kind: "filmset", long: [6, 5, 4, 3], n: 2 },
    islands: [["camera", "floods"], ["mixing", "director"], ["props", "floods"], ["director", "camera", "mixing"]],
    walls: { hall: [{ kind: "sweep", long: 3, most: 2 }, { kind: "flats", long: 2 }, { kind: "mixwall", long: 2 }], room: [{ kind: "mixwall", long: 2 }, { kind: "flats", long: 1 }], goal: [{ kind: "flats", long: 2 }, { kind: "mixwall", long: 1 }] },
    low: { share: 0.4, kinds: ["tapemarks", "cablereel", "clapper", "tapemarks"] },
    goal: { kind: "taperoom", long: 3 }, goalRug: "tapegrid", lies: [{ kind: "tapegrid", most: [7, 4] }, { kind: "tapegrid", most: [6, 3] }, { kind: "tapegrid", most: [4, 3] }],
    door: "soundlock", plain: { band: "wedge", strip: "cool", every: 4, sign: "sheetWhite", stands: "props" }, ceiling: { tone: "spot", every: 5, reach: 1.2, strength: 0.5 }, over: { tone: "spot", reach: 0.55, strength: 0.7 },
  },
  serverhall: {
    wall: "panels", floor: { hall: "grid", goal: "grid", room: "grid" }, wet: 0.2, lines: "edgeLight", inlay: { hall: "slabs", room: "slabs", goal: "slabs" },
    large: { kind: "racks", long: [6, 5, 4, 3], n: 7 }, row: ["serverrow", "serverrow"],
    islands: [["serverrow", "serverrow"], ["serverrow", "battery", "crashcart"], ["coolers", "coolers"], ["serverrow", "cabledrum", "cabledrum"]],
    walls: { hall: [{ kind: "fanwall", long: 2 }, { kind: "racks", long: 3 }, { kind: "patchwall", long: 2 }], room: [{ kind: "racks", long: 2 }, { kind: "patchwall", long: 1 }], goal: [{ kind: "patchwall", long: 2 }, { kind: "fanwall", long: 1 }] },
    low: { share: 0.32, kinds: ["opentile", "venttile", "patchcords", "venttile"] },
    goal: { kind: "corecage", long: 3 }, goalRug: "coldaisle", lies: [{ kind: "coldaisle", most: [9, 2] }, { kind: "coldaisle", most: [7, 2] }, { kind: "coldaisle", most: [6, 2] }],
    door: "airlock", plain: { band: "band", strip: "rack", every: 3, sign: "ledB", stands: "battery" }, ceiling: { tone: "rack", every: 4, reach: 1.4, strength: 0.6 },
  },
  control: {
    wall: "panels", floor: { hall: "carpet", goal: "carpet", room: "wide" }, wet: 0, lines: "rugEdge", inlay: { border: true },
    large: { kind: "bigscreen", long: [6, 5, 4, 3], n: 2 },
    islands: [["consoles", "consoles"], ["switchboard", "highchairs"], ["consoles", "highchairs", "plottable"], ["consoles", "switchboard"]],
    walls: { hall: [{ kind: "clocks", long: 3 }, { kind: "radiowall", long: 3 }, { kind: "clocks", long: 2 }], room: [{ kind: "radiowall", long: 2 }, { kind: "clocks", long: 1 }], goal: [{ kind: "radiowall", long: 2 }, { kind: "clocks", long: 1 }] },
    low: { share: 0.45, kinds: ["cablelid", "binders", "chartlow", "binders"] },
    goal: { kind: "glassbox", long: 3 }, goalRug: "sector", lies: [{ kind: "sector", most: [8, 4] }, { kind: "sector", most: [6, 4] }, { kind: "sector", most: [5, 3] }],
    door: "airlock", plain: { band: "band", strip: "panelGlow", every: 3, sign: "panelA", stands: "highchairs" }, ceiling: { tone: "panelBlue", every: 4, reach: 1.5, strength: 0.65 },
  },
  depot: {
    wall: "brick", floor: { hall: "concrete", goal: "boards", room: "concrete" }, wet: 0.5, lines: "stripe", inlay: { hall: "slabs", room: "slabs", border: true }, paint: true,
    large: { kind: "tram", long: [5, 4, 3], n: 2 },
    islands: [["van", "tyres"], ["bogie", "tyres"], ["van", "toolcart"], ["engine", "toolcart", "van"]],
    walls: { hall: [{ kind: "toolwall", long: 3 }, { kind: "tyrewall", long: 2 }, { kind: "brushes", long: 2, most: 2 }], room: [{ kind: "tyrewall", long: 2 }, { kind: "toolwall", long: 1 }], goal: [{ kind: "tyrewall", long: 2 }, { kind: "toolwall", long: 1 }] },
    low: { share: 0.4, kinds: ["oilpatch", "creeper", "chocks", "oilpatch"] },
    goal: { kind: "dispatch", long: 3 }, goalRug: "tramrails", lies: [{ kind: "tramrails", most: [10, 2] }, { kind: "tramrails", most: [8, 2] }, { kind: "tramrails", most: [6, 2] }],
    door: "roller", plain: { band: "band", lampHigh: "warm", every: 3, sign: "stripe", stands: "tyres" }, ceiling: { tone: "warm", every: 4, reach: 1.7, strength: 0.75 }, over: { tone: "warm", reach: 0.6, strength: 0.9 },
  },
  coldstore: {
    wall: "panels", floor: { hall: "concrete", goal: "concrete", room: "concrete" }, wet: 0.6, lines: "tub", inlay: { hall: "slabs", room: "slabs", goal: "slabs", border: true }, mist: true,
    large: { kind: "hanging", long: [6, 5, 4, 3], n: 2 },
    islands: [["fishboxes", "fishboxes"], ["wrapped", "tubs"], ["tubs", "fishboxes", "scaletable"], ["iceblocks", "wrapped"]],
    walls: { hall: [{ kind: "icedoors", long: 3 }, { kind: "evaporator", long: 2 }, { kind: "icewall", long: 2 }], room: [{ kind: "icedoors", long: 2 }, { kind: "icewall", long: 1 }], goal: [{ kind: "icewall", long: 2 }, { kind: "icedoors", long: 1 }] },
    low: { share: 0.36, kinds: ["icepatch", "crushed", "hose", "icepatch"] },
    goal: { kind: "icecell", long: 3 }, goalRug: "drainline", lies: [{ kind: "drainline", most: [9, 3] }, { kind: "drainline", most: [7, 3] }, { kind: "drainline", most: [6, 2] }],
    door: "icedoor", plain: { band: "band", strip: "moon", every: 3, pipes: true, sign: "tub", stands: "fishboxes" }, ceiling: { tone: "moon", every: 3, reach: 1.4, strength: 0.75 },
  },
};

// ── What stands where ──────────────────────────────────────────────────────
export const SIDES = [[0, 1], [1, 0], [0, -1], [-1, 0]];       // which way a wall looks: south, east, north, west
const QUADS = [[-1, -1], [0, -1], [-1, 0], [0, 0]];

// { zones: [cell -> "hall" | "goal" | "room" | null], blocks: islands' pieces, low, runs, niches: [{ x, y, side, long, zone, deep, kind }], plain: bare wall faces, stands, opens: [{ x0, y0, x1, y1, kind }] }.
const LAMPS = ["strip", "sconce", "lampHigh"], HUNG = ["picture", "sign", "offer", "roundel"];
export function interiorPlan({ tiles, width: w, height: h, siteId, id = 0, objective = null }, kit) {
  const site = siteId ?? id ?? 0, at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? WALL : tiles[y * w + x]), v = (salt, x, y) => hash2(salt + site * 31, x, y);
  // ── Rooms: floor that hangs together without going through a door ──
  const room = new Array(w * h).fill(-1), rooms = [];
  for (let i = 0; i < w * h; i++) {
    if (room[i] >= 0 || tiles[i] === WALL || tiles[i] === DOOR) continue;
    const cells = [i]; room[i] = rooms.length;
    for (const j of cells) for (const [dx, dy] of SIDES) { const x = (j % w) + dx, y = Math.floor(j / w) + dy, k = y * w + x; if (![WALL, DOOR].includes(at(x, y)) && room[k] < 0) { room[k] = rooms.length; cells.push(k); } }
    rooms.push(cells);
  }
  const gate = Array.from({ length: w }, (_, x) => x).find((x) => at(x, h - 1) === DOOR) ?? 1, hall = room[(h - 2) * w + gate], goal = objective ? room[objective.y * w + objective.x] : -1;
  const back = kit.floor.back ? rooms.reduce((best, cells, r) => (r !== hall && r !== goal && cells.length > (rooms[best]?.length ?? 0) ? r : best), -1) : -1;
  const nameOf = (r) => (r < 0 ? null : r === hall ? "hall" : r === goal ? "goal" : r === back ? "back" : "room"), zones = room.map(nameOf);
  // ── Islands ──
  const group = new Array(w * h).fill(-1); let groups = 0;
  for (let i = 0; i < w * h; i++) if (tiles[i] === COVER && group[i] < 0) {
    const cells = [i]; group[i] = groups;
    for (const j of cells) for (const [dx, dy] of SIDES) { const x = (j % w) + dx, y = Math.floor(j / w) + dy, k = y * w + x; if (at(x, y) === COVER && group[k] < 0) { group[k] = groups; cells.push(k); } }
    groups++;
  }
  const blocks = [], q = (0.5 - OFF) / 2;
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) {
    const open = QUADS.map(([dx, dy]) => at(x + dx, y + dy) === COVER), first = QUADS.findIndex((_, i) => open[i]);
    if (first < 0) continue;
    const home = (y + QUADS[first][1]) * w + x + QUADS[first][0], put = (size, dx, dz, turn) => blocks.push({ size, x: x + dx, z: y + dz, turn, group: group[home], zone: zones[home], v: v(0xf101, x * 2 + (dx > 0 ? 1 : 0), y * 2 + (dz > 0 ? 1 : 0)) });
    if (open.every(Boolean)) { put("four", 0, 0, 0); continue; }
    // In their own frame w points at the middle of the cell, where one stands.
    for (const [a, b, dx, dz, turn] of [[0, 1, 0, -q, 2], [2, 3, 0, q, 0], [0, 2, -q, 0, 3], [1, 3, q, 0, 1]]) if (open[a] && open[b]) { put("row", dx, dz, turn); open[a] = open[b] = false; }
    open.forEach((on, i) => { if (on) put("one", QUADS[i][0] ? -q : q, QUADS[i][1] ? -q : q, QUADS[i][1] ? 2 : 0); });
  }
  // One set to each island, so that it is one thing from afar; of some things there is one to an island. An island of one cell has corners only: both kinds by turns.
  const shift = Math.floor(v(0xf501, 0, 0) * kit.islands.length), met = new Set(), cells = new Array(groups).fill(0);
  group.forEach((g) => { if (g >= 0) cells[g]++; });
  // Straight islands of five cells and more: a counter, if the place has one.
  const rowOf = Array.from({ length: kit.row ? groups : 0 }, (_, g) => { const on = [...group.keys()].filter((i) => group[i] === g), xs = on.map((i) => i % w), ys = on.map((i) => Math.floor(i / w)), wide = Math.max(...xs) - Math.min(...xs) + 1, high = Math.max(...ys) - Math.min(...ys) + 1; return on.length >= 5 && Math.min(wide, high) === 1 && { x: Math.min(...xs), y: Math.min(...ys), long: on.length, alongX: high === 1 }; });
  for (const b of blocks) {
    const sets = kit.islandsIn?.[b.zone] ?? kit.islands, set = rowOf[b.group] ? kit.row : kit.few && cells[b.group] === 2 && b.zone === "hall" ? kit.few : sets[(b.group + shift) % sets.length], alone = set[2] && b.size === "row" && !met.has(b.group);
    if (alone) met.add(b.group);
    b.kind = alone ? set[2] : b.size === "one" && !(cells[b.group] === 1 && (b.x % 1 < 0.5) === (b.z % 1 < 0.5)) ? set[1] ?? set[0] : set[0];
  }
  // ── Walls: straight pieces that look into one room, and what each is given ──
  const runs = [], niches = [], taken = new Set();
  SIDES.forEach(([dx, dy], side) => {
    const alongX = dy !== 0;
    for (let b = 0; b < (alongX ? h : w); b++) for (let a = 0, from = -1, zone = -1; a <= (alongX ? w : h); a++) {
      const [x, y] = alongX ? [a, b] : [b, a], here = x < w && y < h && at(x, y) === WALL && ![WALL, DOOR].includes(at(x + dx, y + dy)) ? room[(y + dy) * w + x + dx] : -1;
      if (here === zone) continue;
      if (zone >= 0) runs.push({ side, alongX, b, from, long: a - from, zone: nameOf(zone), room: zone });
      from = a; zone = here;
    }
  });
  // How deep a wall may be cut: a back stays, so that it still hides what is behind it.
  const depth = (x, y, [dx, dy]) => (x - dx < 0 || y - dy < 0 || x - dx >= w || y - dy >= h ? NICHE : at(x - dx, y - dy) === WALL ? NICHE : 0.62);
  const outer = (run) => run.b === 0 || run.b === (run.alongX ? h : w) - 1;
  const give = (run, a, item) => {
    const cells = Array.from({ length: item.long }, (_, i) => (run.alongX ? [a + i, run.b] : [run.b, a + i]));
    // Some look out of the house, and some there are only so many of.
    if (a < run.from || a + item.long > run.from + run.long || cells.some(([x, y]) => taken.has(`${x},${y}`)) || (item.outer && !outer(run)) || (item.standing && (outer(run) || run.room !== hall || cells.some(([x, y]) => zones[(y - 2 * SIDES[run.side][1]) * w + x - 2 * SIDES[run.side][0]] !== "hall"))) || niches.filter((n) => n.kind === item.kind).length >= (item.most ?? 99)) return false;
    cells.forEach(([x, y]) => taken.add(`${x},${y}`));
    niches.push({ ...item, side: run.side, zone: run.zone, x: cells[0][0], y: cells[0][1], deep: Math.min(item.deep ?? NICHE, ...cells.map(([x, y]) => depth(x, y, SIDES[run.side]))), v: v(0xf201 + run.side, a, run.b) });
    return true;
  };
  // The objective's reason: on the wall nearest to it that has room for it, one that the first view shows if there is one.
  if (objective) {
    const far = (r) => Math.abs((r.alongX ? objective.y : objective.x) - r.b), list = runs.filter((r) => r.room === goal && r.long >= kit.goal.long).sort((p, r) => (p.side > 1) - (r.side > 1) || far(p) - far(r));
    list.find((r) => { const mid = r.alongX ? objective.x : objective.y, a = Math.max(r.from, Math.min(r.from + r.long - kit.goal.long, Math.round(mid - (kit.goal.long - 1) / 2))); return give(r, a, kit.goal); });
  }
  // Behind a counter its wall: the nearest one along it.
  if (kit.before) for (const c of rowOf.filter(Boolean)) {
    const across = (r) => Math.abs(r.b - (c.alongX ? c.y : c.x));
    runs.filter((r) => r.alongX === c.alongX && across(r) <= 3).sort((p, r) => across(p) - across(r)).find((r) => give(r, (c.alongX ? c.x : c.y) + Math.floor((c.long - kit.before.long) / 2), kit.before));
  }
  // A large thing that opens on the room behind its wall.
  if (kit.through) kit.large.long.some((long) => runs.filter((r) => r.zone === "hall" && r.side < 2).some((r) => Array.from({ length: Math.max(0, r.long - long + 1) }, (_, i) => r.from + i).some((a) => {
    const [dx, dy] = SIDES[r.side], cells = Array.from({ length: long }, (_, i) => (r.alongX ? [a + i, r.b] : [r.b, a + i]));
    return cells.every(([x, y]) => zones[(y - dy) * w + x - dx] === kit.through) && give(r, a, { ...kit.large, long });
  })));
  // The large thing, before all else: in the middle of the longest wall, the next on a side that has none.
  for (let k = niches.filter((n) => n.kind === kit.large.kind).length; k < kit.large.n; k++) {
    const had = niches.filter((n) => n.kind === kit.large.kind).map((n) => n.side), list = runs.filter((r) => r.zone === "hall").sort((p, r) => had.includes(p.side) - had.includes(r.side) || r.long - p.long || p.side - r.side);
    kit.large.long.some((long) => list.some((r) => [0, 1, -1, 2, -2, 3, -3].some((off) => give(r, r.from + Math.floor((r.long - long) / 2) + off, { ...kit.large, long }))));
  }
  const counts = {};
  for (const run of [...runs].sort((p, r) => r.long - p.long || p.side - r.side)) {
    const list = kit.walls[run.zone] ?? [];
    // Along a long wall one thing after another, a piece of wall between; opposite walls begin with another one.
    const inset = run.zone === "hall" && run.long > 4 ? 1 : 0, end = run.from + run.long - inset;
    let a = run.from + inset, k = counts[run.zone] ?? 0;
    for (let miss = 0; miss < list.length;) {
      const item = list[k % list.length];
      if (a + item.long <= end && give(run, a, item)) { a += item.long + (item.gap ?? 1); miss = 0; } else if (a < end && taken.has(run.alongX ? `${a},${run.b}` : `${run.b},${a}`)) { a++; miss = 0; continue; } else miss++;
      k++;
    }
    counts[run.zone] = k;
  }
  const plain = [], stands = [];
  for (const r of runs) for (let i = 0; i < r.long; i++) {
    const [x, y] = r.alongX ? [r.from + i, r.b] : [r.b, r.from + i], [dx, dy] = SIDES[r.side];
    // The back of a wall that something is cut into is a wall like any other.
    if (niches.some((n) => n.side === r.side && (r.alongX ? y === n.y && x >= n.x && x < n.x + n.long : x === n.x && y >= n.y && y < n.y + n.long))) continue;
    // What hangs on it: lamps at an even step, and of the rest something here and there between them.
    const p = kit.plain, luck = v(0xf301 + r.side, x, y), hangs = (i % p.every === 0 ? LAMPS : i % p.every === 1 || luck < 0.4 ? HUNG : []).filter((k) => p[k]);
    plain.push({ x, y, side: r.side, zone: r.zone, v: luck, i, hangs });
    if (kit.plain.stands && v(0xf311 + r.side, x, y) < 0.55 && at(x + dx, y + dy) !== COVER) stands.push({ size: "row", kind: kit.plain.stands, x: x + 0.5 + dx * (0.5 + STRIP / 2), z: y + 0.5 + dy * (0.5 + STRIP / 2), turn: r.side, v: v(0xf321 + r.side, x, y) });
  }
  // ── The largest pieces of open floor in the hall, one after the other, for what lies on them ──
  const opens = [], used = new Set(), free = (x, y) => zones[y * w + x] === "hall" && at(x, y) !== COVER && !used.has(y * w + x) && SIDES.every(([dx, dy]) => at(x + dx, y + dy) !== DOOR);
  for (const { kind, most } of kit.lies) {
    let best = null;
    for (const [long, wide] of [most, [most[1], most[0]]]) for (let y0 = 1; y0 < h; y0++) for (let x0 = 1; x0 < w; x0++) for (let y1 = y0 + 1, x9 = Math.min(w, x0 + long); y1 <= Math.min(h, y0 + wide); y1++) {
      let x1 = x0; while (x1 < x9 && free(x1, y1 - 1)) x1++;
      x9 = x1;
      if (x1 - x0 < 2 || (x1 - x0) * (y1 - y0) < 6 || y1 - y0 < 2) { if (x1 - x0 < 2) break; continue; }
      // Large, and near the middle of the house.
      const size = (x1 - x0) * (y1 - y0) - 0.35 * Math.hypot((x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - h / 2);
      if (size > (best?.size ?? 0)) best = { x0, y0, x1, y1, size, kind };
    }
    if (!best) continue;
    opens.push(best);
    for (let y = best.y0; y < best.y1; y++) for (let x = best.x0; x < best.x1; x++) used.add(y * w + x);
  }
  // ── Open floor: where four cells of it meet there are 0.6 by 0.6 nobody walks over. What lies there is under the knee (KNEE), so it is no cover ──
  const low = [], meet = [], within = (o, x, y) => x > o.x0 && x < o.x1 && y > o.y0 && y < o.y1;
  for (let y = 2; y < h - 1; y++) for (let x = 2; x < w - 1; x++) if (QUADS.every(([dx, dy]) => zones[(y + dy) * w + x + dx] && at(x + dx, y + dy) !== COVER) && !opens.some((o) => o.kind === "dance" && within(o, x, y)) && !(objective && Math.abs(objective.x + 0.5 - x) < 1 && Math.abs(objective.y + 0.5 - y) < 1)) meet.push({ x, y, v: v(0xf701, x, y) });
  const kindOf = (x, y) => { const kinds = kit.low.kindsIn?.[zones[y * w + x]] ?? kit.low.kinds; return kinds[Math.floor(v(0xf704, x, y) * kinds.length)]; };
  const lay = ({ x, y }) => { if (!low.some((o) => Math.abs(o.x - x) + Math.abs(o.z - y) < 2)) low.push({ x, z: y, turn: Math.floor(v(0xf702, x, y) * 4), v: v(0xf703, x, y), kind: kindOf(x, y) }); };
  meet.filter((o) => o.v < kit.low.share).forEach(lay);
  // Something of the place in every view: where fewer than two things stand near, one lies.
  const near = ({ x, y }) => [...blocks, ...low].filter((o) => Math.hypot(o.x - x, o.z - y) < 2.1).length > 1;
  meet.sort((p, r) => p.v - r.v).filter((o) => !near(o)).forEach((o) => { if (!near(o)) lay(o); });
  return { at, zones, group, blocks, low, runs, niches, taken, plain, stands, opens, w, h, site };
}

// ── The built shape of the house: what lies on its walls, the piers and the ledge on them, frames at its doors, and paint on its floor (BD-3) ──
// Nothing on a wall is higher than its distance from the wall's edge, so it hides no floor that the wall leaves in sight.
// { tops: [{ x, y, open: [4] }], small: [{ kind, x, y, alongX, v }], piers: [{ x, y, dx, dy, end }], ledges, jambs, lines, gratings, lanes }.
const ROUND = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export function houseShape({ tiles, width: w, height: h, siteId, id = 0 }) {
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? WALL : tiles[y * w + x]), v = (salt, x, y) => hash2(salt, x + (siteId ?? id ?? 0) * 31, y);
  const out = { tops: [], small: [], piers: [], ledges: [], jambs: [], lines: [], gratings: [], lanes: [] };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = at(x, y);
    if (t === WALL) {
      const open = ROUND.map(([dx, dy]) => at(x + dx, y + dy) !== WALL), alongX = at(x - 1, y) === WALL && at(x + 1, y) === WALL;
      out.tops.push({ x, y, open });
      // At a corner or an end of a wall only what is small and flat.
      const straight = alongX || (at(x, y - 1) === WALL && at(x, y + 1) === WALL), r = straight ? v(0x9b1, x, y) : 0.75;
      if (r < 0.86) out.small.push({ kind: r < 0.34 ? "tray" : r < 0.56 ? "duct" : r < 0.7 ? "vents" : "hatch", x: x + 0.5, y: y + 0.5, alongX, v: v(0x9b2, x, y) });
      ROUND.forEach(([dx, dy], s) => {
        if (!open[s]) return;
        out.ledges.push({ x, y, dx, dy });
        // One where two cells of a wall meet, and at each end of it.
        const [ax, ay] = [Math.abs(dy), Math.abs(dx)], goesOn = at(x + ax, y + ay) === WALL && at(x + ax + dx, y + ay + dy) !== WALL;
        out.piers.push({ x, y, dx, dy, end: 1, last: !goesOn });
        if (!(at(x - ax, y - ay) === WALL && at(x - ax + dx, y - ay + dy) !== WALL)) out.piers.push({ x, y, dx, dy, end: -1, last: true });
      });
    } else if (t === DOOR) {
      for (const [dx, dy] of ROUND) if (at(x + dx, y + dy) === WALL) out.jambs.push({ x, y, dx, dy });
    } else if (t !== COVER) {
      // Paint round every island, on the floor beside it: the sign of cover, the same in every place.
      for (const [dx, dy] of ROUND) if (at(x + dx, y + dy) === COVER) out.lines.push({ x, y, dx, dy });
      if (v(0x9d1, x, y) < 0.12) out.gratings.push({ x: x + 0.5, y: y + 0.75, alongX: v(0x9d2, x, y) < 0.5 });
    }
    // A lane goes in from the gate as far as nothing stands in it: a broken line on both sides.
    const floorAt = (a, b) => ![WALL, COVER].includes(at(a, b));
    if (t === DOOR && y === h - 1) for (const side of [0, 1]) if (at(x + (side ? 1 : -1), y) === WALL) for (let b = y - 1; b > 0 && floorAt(x, b) && floorAt(x + (side ? 1 : -1), b); b--) out.lanes.push({ x: x + side, y: b });
  }
  return out;
}
