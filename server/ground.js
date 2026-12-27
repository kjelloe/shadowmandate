// server/ground.js — where somebody may land, and what he is told of it before (S11; D37,
// D56, D68).
//
// Told: the ground, one place in each district and the door it leads to. All of that is the
// city's plan, which every client has. It leaves nothing out near an HQ, an operative or a
// patrol, because what is left out shows where they are. Whether somebody is in the way is
// looked at when he lands, and he is not told then either: he lands elsewhere in the
// district he chose.

import { findDropZones } from "../engine/citygen.js";
import { hqLandingFor } from "../engine/hq.js";
import { tileAt } from "../engine/state.js";
import { isPassable } from "../engine/terrain.js";

const MOST_OFFERED = 400;
const NOWHERE = { cellX: -1, cellY: -1 };       // which the engine refuses as any other bad ground
const apart = (a, b) => Math.abs(a.cellX - b.cellX) + Math.abs(a.cellY - b.cellY);
const emptied = (state) => ({ ...state, hqs: [], patrols: [] });

export class Ground {
  constructor(state, rules) {
    this.rules = rules;
    this.zones = findDropZones(emptied(state), rules.citygen);
    // A 64-city has hundreds and a client needs enough to choose from, everywhere.
    const every = Math.ceil(this.zones.length / MOST_OFFERED);
    this.offered = this.zones.filter((_, i) => i % every === 0);
    this.picks = state.districts.map((d) => this.pickFor(state, d)).filter(Boolean);
  }

  // The one place offered in a district: the nearest to its middle that is not at the edge
  // of the map (D37).
  pickFor(state, district) {
    const margin = this.rules.hq.dropZoneEdgeMargin, middle = { cellX: district.coreX, cellY: district.coreY };
    const inner = (z) => Math.min(z.cellX, z.cellY, state.size - 1 - z.cellX, state.size - 1 - z.cellY) >= margin;
    const here = this.zones.filter((z) => z.districtId === district.id);
    const from = here.some(inner) ? here.filter(inner) : here;
    if (!from.length) return null;
    const { cellX, cellY } = from.reduce((a, b) => (apart(b, middle) < apart(a, middle) ? b : a));
    const door = hqLandingFor(emptied(state), cellX, cellY, this.rules.hq);
    return { districtId: district.id, cellX, cellY, landingX: door.cellX, landingY: door.cellY };
  }

  // D37: where the most work is.
  auto(districts) {
    const work = (p) => districts.find((d) => d.id === p.districtId).contracts;
    if (!this.picks.length) return null;
    const { cellX, cellY, districtId } = this.picks.reduce((a, b) => (work(b) > work(a) ? b : a));
    return { cellX, cellY, districtId };
  }

  // The cell he asked for, if he can land from there: at a door the engine finds clear, or in
  // a tent on ground that is. Else any clear ground in that district, else in the city. Which
  // one is drawn: the nearest would say how far off whoever is in the way stands.
  landable(state, { cellX, cellY }, pick) {
    const tile = tileAt(state.map, cellX, cellY), asked = { cellX, cellY };
    if (tile < 0 || !isPassable(tile) || hqLandingFor(state, cellX, cellY, this.rules.hq).buildingId >= 0) return asked;
    const clear = findDropZones(state, this.rules.citygen);
    if (clear.some((z) => apart(z, asked) === 0)) return asked;
    const district = state.districtOwner?.[cellY * state.size + cellX], near = clear.filter((z) => z.districtId === district);
    const from = near.length ? near : clear;
    return from.length ? from[pick(from.length)] : NOWHERE;
  }
}
