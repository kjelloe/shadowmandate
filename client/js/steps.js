// client/js/steps.js — advice for whoever has never played, each piece when it matters (CF-11,
// S12). Pure: views in, the one to show out; the page finds it a place.
//
// THE RULE. One at a time, each once in a browser. It stays until he closes it, or until he has
// had time to read it and its moment has passed: a patrol comes and goes at the edge of what is
// near, and the words may not flicker with it. What the page had no room for is not used up.

import { areaView, captureSituation, districtUnder, ownAgent } from "./models.js";

const READ_MS = 6000, PAUSE_MS = 1500;
const ACTIVE = 1, DOWNED = 2, BEACON_UP = 1, NOTICED = 1, BURNED = 2, LOCKDOWN = 2;
const NEAR_TENT = 4, NEAR_PATROL = 6;      // when to speak of it, in cells; no rule of the game

const cell = (v) => Math.floor(v / 256);
const outside = (view) => { const a = ownAgent(view); return a?.state === ACTIVE && !(a.insideAreaId >= 0) && !(a.insideBuildingId >= 0) ? a : null; };
const near = (view, x, y, cells) => { const a = outside(view); return !!a && Math.abs(cell(a.x) - x) + Math.abs(cell(a.y) - y) <= cells; };
const working = (view) => (view.active ?? []).length > 0;

// The most urgent first. `urgent`: it does not wait for the one that is up. `pane`: where it
// stands, when what it speaks of is a pane. `brief`: it means nothing once its moment is over. `knows`: he has done it already.
export const STEPS = [
  { id: "down", urgent: true, brief: true, when: (v) => ownAgent(v)?.state === DOWNED },
  { id: "custody", urgent: true, brief: true, pane: "captured", when: (v) => !!captureSituation(v) },
  { id: "standoff", urgent: true, brief: true, when: (v) => !!v.standoff && !(v.standoff.myChoice >= 0) },
  { id: "weapon", urgent: true, brief: true, when: (v) => outside(v)?.drawn > 0 },
  { id: "burned", urgent: true, when: (v) => outside(v)?.detection === BURNED },
  { id: "lockdown", when: (v) => { const a = outside(v); return !!a && districtUnder(v, cell(a.x), cell(a.y))?.heatBand === LOCKDOWN; } },
  { id: "noticed", urgent: true, when: (v) => outside(v)?.detection === NOTICED },
  { id: "compound", when: (v) => ownAgent(v)?.state === ACTIVE && ownAgent(v).insideAreaId >= 0 },
  { id: "guests", when: (v) => ownAgent(v)?.state === ACTIVE && !!areaView(v)?.area.guests?.length },
  { id: "shop", pane: "building", when: (v) => !!v.inside },
  { id: "evac", when: (v) => !!outside(v) && v.hq?.evacActive === BEACON_UP },
  { id: "tent", when: (v) => (v.rivalHqs ?? []).some((h) => near(v, h.cellX, h.cellY, NEAR_TENT)) },
  { id: "walk", when: (v) => !!outside(v) },
  { id: "patrol", when: (v) => (v.patrols ?? []).some((p) => !p.disabled && near(v, p.x, p.y, NEAR_PATROL)) },
  { id: "job", when: (v) => !!outside(v) && working(v) },
  { id: "home", when: (v) => !!outside(v) && v.hq?.cacheResources > 0 && !v.hq.evacActive },
  { id: "board", when: (v) => !!outside(v) && !working(v), knows: working },
];

// In City Info they stand in the order in which he will meet them.
export const STEP_ORDER = ["walk", "board", "job", "patrol", "noticed", "burned", "lockdown", "compound", "guests", "home", "evac", "shop", "standoff", "weapon", "down", "custody", "tent"];

const KEY = "sm_steps", OFF = "off";
export function createSteps(storage) {
  const kept = storage.getItem(KEY), seen = new Set(kept === OFF ? [] : (kept ?? "").split(",").filter(Boolean));
  let off = kept === OFF, up = null, last = null, shownMs = 0, quietUntil = 0;
  const keep = () => storage.setItem(KEY, off ? OFF : [...seen].join());
  function over(now) { seen.add(up.id); keep(); up = null; quietUntil = now + PAUSE_MS; }

  return {
    on: () => !off,
    // Off, or on again from the beginning.
    set(on) { off = !on; up = null; quietUntil = 0; seen.clear(); keep(); },
    close(now) { if (up) over(now); },
    // `room`: whether the page has a place for this one now.
    pick(view, now, room) {
      if (off) return null;
      for (const step of STEPS) if (step.knows?.(view) && !seen.has(step.id)) { seen.add(step.id); keep(); if (up === step) up = null; }
      if (up && last !== null) shownMs += Math.min(1000, now - last);
      last = now;
      const passed = up && !up.when(view);
      if (passed && shownMs >= READ_MS) over(now);
      else if (passed && up.brief) up = null;
      const due = STEPS.filter((s) => !seen.has(s.id) && (s.when(view) || s === up) && room(s));
      const next = due.find((s) => s.urgent) ?? (up && due.includes(up) ? up : now >= quietUntil ? due[0] ?? null : null);
      if (next !== up) { up = next; shownMs = 0; }
      return up;
    },
  };
}
