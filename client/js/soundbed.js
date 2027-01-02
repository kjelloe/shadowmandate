// client/js/soundbed.js — what sounds all the time and how loud (CF-5, specs/10 3.9 and
// 3.11; S15). Pure: the place, the hour, the weather and the scenery in, a list of loops out.
//
// The bed is made of SCENERY, which everybody has, and of people and alarms the view
// holds. It is never told who is not in the view, so it cannot be louder where somebody
// hides. The city's own small noises come from the world tick, not from a die.
//
// In a compound it is made of the HOUSE alone: which place it is, whether it is open, and
// what stands where. Guards and guests are in the view there, and are not asked about.

import { hash2, TRAIT_STYLES } from "./terrain3d.js";
import { trainAt } from "./traffic.js";
import { hear } from "./soundspace.js";
import { interiorPlan, kitsOf, KITS } from "./interior.js";
import { areaView } from "./models.js";

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// The style of the district at a place, or null.
export function districtAt(districts, size, x, z) {
  const cx = Math.max(0, Math.min(size - 1, Math.floor(x))), cz = Math.max(0, Math.min(size - 1, Math.floor(z)));
  return TRAIT_STYLES[districts?.traits?.[districts.owner?.[cz * size + cx]]] ?? null;
}

// What he walks on. Tiles are the engine's (terrain.js); a road cell has a pavement
// along every side where the road ends.
const ROADS = [1, 6], SOFT = [0, 8, 9], KERB = 0.3;
export function surfaceUnder(tiles, size, x, z) {
  const cx = Math.floor(x), cz = Math.floor(z), at = (a, b) => (a < 0 || b < 0 || a >= size || b >= size ? 0 : tiles[b * size + a]);
  const tile = at(cx, cz), u = x - cx - 0.5, v = z - cz - 0.5;
  if (SOFT.includes(tile)) return "soft";
  if (!ROADS.includes(tile)) return "stone";
  const side = (d, dx, dz) => Math.abs(d) >= KERB && !ROADS.includes(at(cx + dx, cz + dz));
  return side(u, Math.sign(u), 0) || side(v, 0, Math.sign(v)) ? "stone" : "road";
}

// A vent breathes as atmosphere.js draws it: out for three seconds in eight.
export function steamBreath(seconds, phase) {
  const breath = (seconds + phase * 60) % 8;
  return smooth(-0.4, 0.2, breath) * smooth(3.6, 2.6, breath);
}

const nearest = (list, ear, reach, most) => (list ?? [])
  .map((p) => ({ p, ...hear(ear, p.x, p.z, reach) })).filter((h) => h.gain > 0)
  .sort((a, b) => b.gain - a.gain).slice(0, most);

// Cars keep their voice while they can be heard; a voice that jumped from car to car
// would jump in pitch and side as well. `held`: Map of voice number -> car id, kept by the caller.
function carLoops(cars, ear, cfg, held) {
  const heard = nearest((cars ?? []).filter((c) => c.now?.x !== undefined).map((c) => ({ ...c.now, id: c.id, sway: c.sway })), ear, cfg.reach.car, cfg.cars);
  const byId = new Map(heard.map((h) => [h.p.id, h]));
  for (const [n, id] of held) if (!byId.has(id)) held.delete(n);
  for (const h of heard) {
    if ([...held.values()].includes(h.p.id)) continue;
    for (let n = 0; n < cfg.cars; n++) if (!held.has(n)) { held.set(n, h.p.id); break; }
  }
  return [...held].map(([n, id]) => {
    const { p, gain, pan } = byId.get(id), dx = p.x - ear.x, dz = p.z - ear.z, far = Math.hypot(dx, dz) || 1;
    const coming = -(dx * Math.sin(p.heading) + dz * Math.cos(p.heading)) / far * p.speed;
    return { slot: `car:${n}`, sound: "car", pan, gain: gain * mix(cfg.carIdle, 1, Math.min(1, p.speed)),
      rate: (0.92 + 0.16 * (p.sway ?? 0.5)) * mix(0.75, 1, Math.min(1, p.speed)) * (1 + cfg.doppler * coming) };
  });
}

// The next car of any train. It rolls in from far, so it is heard before it is seen.
function trainLoop(lanes, tick, ear, cfg) {
  const [best] = nearest((lanes ?? []).flatMap((lane, i) => trainAt(tick, lane, i)), ear, cfg.reach.train, 1);
  return best ? [{ slot: "train", sound: "train", gain: best.gain, pan: best.pan, rate: mix(0.9, 1, best.gain) }] : [];
}

function sirens(view, ear, cfg) {
  return nearest((view.sites ?? []).filter((s) => s.alarmStage > 0).map((s) => ({ id: s.id, stage: Math.min(3, s.alarmStage), x: s.cellX + 0.5, z: s.cellY + 0.5 })), ear, cfg.reach.siren, cfg.sirens)
    .map(({ p, gain, pan }) => ({ slot: `siren:${p.id}:${p.stage}`, sound: `siren.${p.stage}`, gain, pan }));
}

// A compound as the scene furnishes it: which place, where each kind of thing stands, and what its floor is.
// `origin`: where the scene has put the compound's corner.
export function roomOf(area, view, districts, origin) {
  const place = kitsOf(view.sites ?? [], districts?.traits).get(area.siteId) ?? "warehouse", kit = KITS[place], plan = interiorPlan(area, kit), things = new Map();
  const put = (kind, x, z) => { if (!things.has(kind)) things.set(kind, []); things.get(kind).push({ x: origin.x + x, z: origin.z + z }); };
  for (const o of [...plan.blocks, ...plan.stands, ...plan.low]) put(o.kind, o.x, o.z);
  for (const { kind, side, x, y, long } of plan.niches) if (side % 2) put(kind, x + 0.5, y + long / 2); else put(kind, x + long / 2, y + 0.5);
  const { objective: goal } = area, lying = goal && kit.goalRug ? [...plan.opens, { kind: kit.goalRug, x0: goal.x - 1, x1: goal.x + 2, y0: goal.y - 0.5, y1: goal.y + 1.5 }] : plan.opens;
  const floorAt = (x, z) => {
    const u = x - origin.x, v = z - origin.z, lies = lying.find((o) => u >= o.x0 && u < o.x1 && v >= o.y0 && v < o.y1);
    return { lies: lies?.kind, floor: kit.floor[plan.zones[Math.floor(v) * area.width + Math.floor(u)]] ?? kit.floor.hall };
  };
  return { place, things, floorAt };
}
export const openOf = (area, view) => view.sites?.find((s) => s.id === area.siteId)?.open === 1;

// The small noises of a compound, from the things that make them. Each has a stretch of the world's clock to itself, `every`
// ticks long, and falls somewhere in it: uneven, and never more than one of a kind in a stretch.
export function roomCues({ from, to, seed, room, open, ear }, cfg) {
  const out = [], { uneven, reach, least } = cfg.rooms;
  (cfg.rooms.places[room.place]?.small ?? []).forEach(({ sound, at, every, gain, when }, i) => {
    const stand = at.flatMap((kind) => room.things.get(kind) ?? []);
    if (!stand.length || (when && (when === "open") !== open)) return;
    for (let n = Math.floor(from / every); n * every <= to; n++) {
      const die = (salt) => hash2(seed ^ (0xb0d + i * 977), n, salt), tick = Math.floor((n + uneven * die(1)) * every);
      if (tick <= from || tick > to) continue;
      const spot = stand[Math.floor(die(2) * stand.length)], h = hear(ear, spot.x, spot.z, reach);
      out.push({ sound, gain: gain * mix(least, 1, h.gain), pan: h.pan, rate: 0.9 + 0.2 * die(3) });
      return;
    }
  });
  return out;
}

// In a compound: one long hum of the place, its alarm, and of the city what comes through a wall, heard from the door of the site. Cars, signs,
// steam, wind and people are too small for that. A siren or a beacon he could hear in the street stays what it is, only further away.
function indoors(s, area, cfg) {
  const { view } = s, { place } = s.room, open = openOf(area, view), { walls, rooms } = cfg, stage = Math.min(2, area.alarmStage ?? 0);
  const site = view.sites?.find((x) => x.id === area.siteId), hum = `room.${place}${open && rooms.places[place].hours ? ".open" : ""}`;
  const out = [{ slot: hum, sound: hum, gain: 1 }];
  if (stage) out.push({ slot: `siren:in:${stage}`, sound: `siren.${stage}`, gain: cfg.sirenIndoors });
  if (!site) return out;
  const door = { ...s.ear, x: site.cellX + 0.5, z: site.cellY + 0.5, height: 0 }, others = { ...view, sites: stage ? view.sites.filter((x) => x !== site) : view.sites };
  const warns = [...sirens(others, door, cfg), ...beacon(view, door, cfg)].map((l) => ({ ...l, gain: l.gain * walls.warnings }));
  return [...out, ...warns, ...districtLoop(s, door, cfg), ...(s.rainShown && s.weather.rain > 0 ? [{ slot: "rain", sound: "rain", gain: s.weather.rain }] : []),
    ...trainLoop(s.city?.traffic?.lanes, s.tick, door, cfg)];
}

function districtLoop(s, ear, cfg) {
  const style = districtAt(s.districts, s.size, ear.x, ear.z), d = cfg.districts[style];
  return d ? [{ slot: `bed.${style}`, sound: `bed.${style}`, gain: mix(d.day, d.night, s.dark) }] : [];
}

function beacon(view, ear, cfg) {
  if (!view.hq?.evacActive || view.hq.evacPaused) return [];
  const h = hear(ear, view.hq.cellX + 0.5, view.hq.cellY + 0.5, cfg.reach.evac);
  return h.gain > 0.002 ? [{ slot: "evac.beacon", sound: "evac.beacon", gain: h.gain, pan: h.pan }] : [];
}

// `s`: { view, ear, dark (0..1), weather: { rain, wet }, rainShown, tick, size, districts, city, flight, room: of roomOf() in a compound }
export function bedFor(s, cfg, held = new Map()) {
  const { view, ear, dark } = s, area = areaView(view)?.area;
  if (area) { held.clear(); return indoors(s, area, cfg); }
  const out = districtLoop(s, ear, cfg), far = Math.min(1, ear.height / 6);
  const add = (slot, gain, more) => { if (gain > 0.002) out.push({ slot, sound: slot, gain, ...more }); };
  add("wind", mix(cfg.wind[0], cfg.wind[1], Math.max(dark * 0.5, far)));
  if (s.rainShown) add("rain", s.weather.rain);
  const voices = (view.civilians ?? []).reduce((sum, c) => sum + hear(ear, c.x + 0.5, c.y + 0.5, cfg.reach.murmur).gain, 0);
  add("murmur", Math.min(1, voices / cfg.murmurFull));
  out.push(...carLoops(s.city?.traffic?.cars, ear, cfg, held), ...trainLoop(s.city?.traffic?.lanes, s.tick, ear, cfg));
  const signs = (s.city?.plan?.signs ?? []).filter((p) => p.y < cfg.signsBelow);
  nearest(signs, ear, cfg.reach.sign, 2).forEach((h, i) => add(`sign.${i}`, h.gain * mix(cfg.signDay, 1, dark), { pan: h.pan }));
  for (const h of nearest(s.city?.plan?.vents, ear, cfg.reach.steam, 1)) add("steam", h.gain * steamBreath((s.tick % 36000) / 10, h.p.phase), { pan: h.pan });
  out.push(...sirens(view, ear, cfg), ...beacon(view, ear, cfg));
  if (s.flight) {
    const side = s.flight.offsetCells / (ear.cells / 2), near = 1 - Math.min(1, Math.abs(s.flight.offsetCells) / cfg.reach.ship);
    add("ship", near * near, { pan: Math.max(-1, Math.min(1, side)) * 0.75, rate: 1 + 0.25 * near - 0.05 * s.flight.height });
  }
  return out;
}

// The small far noises of a district and, when asked for, the slow music: cues on the
// world's clock, so that one tick gives the same city to everybody. `from`, `to`: ticks.
export function farCues({ from, to, seed, style, dark, music }, cfg) {
  const out = [], due = (every, salt) => {
    for (let n = Math.floor(from / every) + 1; n * every <= to; n++) return hash2(seed ^ salt, n, 3);
    return null;
  };
  (cfg.districts[style]?.far ?? []).forEach(({ sound, every, day, night }, i) => {
    const h = due(every, 0x50a + i * 977);
    if (h === null || h > cfg.farShare) return;
    out.push({ sound, gain: mix(day, night, dark), pan: (h / cfg.farShare - 0.5) * 1.4, rate: 0.94 + 0.12 * ((h * 97) % 1) });
  });
  const note = music ? due(cfg.music.every, 0x3a5) : null;
  if (note !== null) {
    const { scale } = cfg.music, low = scale[Math.floor(note * scale.length) % scale.length], high = scale[Math.floor(((note * 131) % 1) * scale.length) % scale.length];
    out.push({ sound: "pad", gain: 1, rate: 2 ** (low / 12), pan: -0.3 }, { sound: "pad.high", gain: 1, rate: 2 ** (high / 12 + 1), pan: 0.3 });
  }
  return out;
}
