// engine/view.js — fog-filtered per-Firm views (S11).
//
// **VIEWS CROSS THE WIRE, STATE DOES NOT.** This is the inherited invariant
// that makes cheating structural nonsense rather than a validation chore: a
// client cannot reveal what was never sent to it. Every field here is one a
// player is entitled to know.
//
// Three privacy rules this enforces, each of which is a ruling:
//  - D20: exact district heat only with intel; otherwise the 3-step band.
//  - D18: a Firm sees ITS OWN five offers, never the pool or a rival's board.
//  - Fog: rival agents and HQs only within your own sensor reach.

import { AGENT_ACTIVE, AGENT_DOWNED, AGENT_HELD } from "./state.js";
import { heatBandFor, agentCell } from "./detection.js";
import { aimedAt, disruptorCharge, lyingOf, reachRefusal, ticksFor, ITEM_DISRUPTOR, ITEM_SIDEARM } from "./combat.js";
import { actOf, handsOf, handsUpon } from "./hands.js";
import { leadAgent, whyNotHolding } from "./hq.js";
import { cameraReachPct } from "./upgrades.js";
import { landingTicksLeft, protectionTicksLeft } from "./protection.js";
import { hasHeatIntel } from "./buildings.js";
import { goalCellOf, stageTargetTicks, KIND_DEFEND } from "./contracts.js";
import { asSeenBy, isOn } from "./jobs.js";
import { waitsForHands } from "./goods.js";
import { alarmStageOf } from "./security.js";
import { cameraFacingAt, isDisabled } from "./cameras.js";
import { beamLiveAt } from "./sensors.js";
import { worldToCellFloor } from "../shared/fixedmath.js";
import { lightPhase, ticksUntilNight } from "./season.js";
import { isAmongGuests, openSites } from "./guests.js";
import { areaMapOf, guestRefusal, occupantsOf, takedownReach, compoundAt, areaGridFor, areaTemplateFor, areaEntryDoors } from "./areas.js";
import { credentialTier } from "./access.js";
import { isOffTheStreet } from "./street.js";

const SIGHT = 10;          // what your own agent can make out, in cells

function within(ax, ay, bx, by, r) {
  return Math.abs(ax - bx) + Math.abs(ay - by) <= r;
}

// What this Firm can see, as one question. The view asks it, and so does the
// server before it tells a bystander about a shot.
export function sightOf(state, firmId) {
  const eyes = state.agents
    .filter((a) => a.firmId === firmId && a.state === AGENT_ACTIVE && !isOffTheStreet(a))
    .map(agentCell);
  const hq = state.hqs.find((h) => h.firmId === firmId);
  if (hq) eyes.push({ x: hq.cellX, y: hq.cellY });
  return (cx, cy) => eyes.some((e) => within(e.x, e.y, cx, cy, SIGHT));
}

// WH-1: what the item in the hand could be pointed at, and what stops it. Only
// people and patrols the view already shows; the ENGINE answers, so the aim
// line and the shot cannot disagree. Empty while holstered.
function aimOf(state, agent, visible) {
  if (agent.drawn === 0 || agent.state !== AGENT_ACTIVE) return [];
  if (agent.insideAreaId >= 0) return aimAtGuests(state, agent);
  const slot = agent.drawn - 1;
  const at = slot === ITEM_SIDEARM
    ? state.agents.filter((a) => a.firmId >= 0 && a.firmId !== agent.firmId
      && a.state === AGENT_ACTIVE && !isOffTheStreet(a)).map((a) => ({ id: a.id, ...aimedAt(a) }))
    : state.patrols.map((p) => ({ id: p.id, x: p.x, y: p.y, victim: null }));
  return at.filter((t) => visible(t.x, t.y)).map((t) => ({
    kind: slot === ITEM_SIDEARM ? "agent" : "patrol", id: t.id, cellX: t.x, cellY: t.y,
    blocked: unlessHidden(state, t.id, reachRefusal(state, agent, slot, t, state.rules.combat)),
  }));
}

// In a compound the stunner reaches guests and nobody else (D104). Cells of the compound.
function aimAtGuests(state, agent) {
  const area = state.areas.find((a) => a.id === agent.insideAreaId);
  return agent.drawn - 1 !== ITEM_DISRUPTOR ? [] : area.guests.filter((g) => g.stunnedUntil <= state.tick).map((g) => ({
    kind: "guest", id: g.id, cellX: g.x, cellY: g.y, blocked: guestRefusal(state, area, agent, g, state.rules.areas, state.rules.combat),
  }));
}

// A shield that is not marked is not on the aim line either (Q113): the line is clear,
// and the shot is refused.
function unlessHidden(state, targetAgentId, reason) {
  if (reason !== "target_protected") return reason;
  return landingTicksLeft(state, state.agents[targetAgentId].firmId) > 0 ? reason : null;
}

const raceOf = (contract, firmId) => ({
  contested: contract.contested ? 1 : 0,
  rivals: contract.contested ? contract.runs.filter((r) => r.firmId !== firmId).length : 0,
});

export function buildView(state, firmId, detCfg) {
  const firm = state.firms[firmId];
  if (!firm) return null;
  const own = state.agents.filter((a) => a.firmId === firmId && a.state !== 0);
  const hq = state.hqs.find((h) => h.firmId === firmId) ?? null;
  const visible = sightOf(state, firmId);
  // The operative in the field, hoisted: several blocks below want it, and the
  // credential row needs it before any of them run.
  const lead = leadAgent(state, firmId);
  const need = (a) => ticksFor(state.rules.combat, actOf(a, state.agents[a.handsOn]));

  const phase = lightPhase(state.tick, state.rules?.season?.dayNight);
  const open = openSites(state);

  return {
    tick: state.tick,
    worldSeed: state.worldSeed,
    size: state.size,
    // D63a: the light phase, computed engine-side so the client never
    // duplicates the cycle maths. night flips the client lighting; the mille
    // lets it ease around the boundary.
    night: phase.night,
    phaseMille: phase.phaseMille,
    // WD-2: how long until dark, engine-computed (season.js is the single
    // home of the cycle maths) — the waiting overlay's countdown reads this.
    ticksUntilNight: ticksUntilNight(state.tick, state.rules?.season?.dayNight),
    // CI-3: WHAT THIS OPERATIVE IS CARRYING. The credential tier was not in the
    // view at all — you could buy a tier-2 badge from the vendor and nothing
    // anywhere told you that you held it, while the 8f rule gates extraction
    // and acquisition behind exactly that badge. So a player could walk across
    // the map to a secured site with no way to know whether the job was
    // possible. Paying for something invisible is a defect this project has
    // shipped more than once.
    credentialTier: lead ? credentialTier(state, lead.id) : 0,
    // Whom the page plays: the engine says it, so that the beacon and the page mean the same one.
    leadId: lead?.id ?? -1,

    // CI-3: YOUR RANK, NOT THEIRS (owner-ruled). Position by reputation among
    // the Firms currently deployed, ties broken by id so it is deterministic.
    // The other Firms' numbers do NOT cross the wire — D18 keeps rival progress
    // private, and "3rd of 5" says where you stand without saying whose.
    rank: (() => {
      const live = state.firms.filter((f) => f.state !== 0);
      if (!live.length) return null;
      const sorted = [...live].sort((a, b) =>
        (b.reputation | 0) - (a.reputation | 0) || a.id - b.id);
      const at = sorted.findIndex((f) => f.id === firmId);
      return at < 0 ? null : { position: at + 1, of: sorted.length };
    })(),

    // Q48: what bringing in a replacement costs in standing. From the ruleset,
    // so the capture overlay quotes the price the reducer will actually charge
    // rather than restating it — the bailQuote lesson, applied up front.
    redropCost: state.rules?.combat?.bail?.redropReputationHit ?? 0,

    // ── City Info (owner-ruled 2026-08-28): who else is in this city ────────
    // EARNED OR BOUGHT ONLY. The roster is lawful — a Firm operating in a city
    // is not a secret, and the informant already sells rival HQ locations, so
    // "somebody is here" was never the hidden part. What stays fogged is
    // everything D18 fogs: what they are WORKING on, what they are carrying,
    // and where they are unless you have seen or bought it.
    //
    // Deliberately NOT reported: `isAi`. The owner ruled it never disclosed —
    // in a drop-in/drop-out world the tension is that any rival might be a
    // person, and a tag turns that into a lookup. It is not sent at all rather
    // than sent-and-ignored, because a client cannot leak a field it never got.
    firms: state.firms
      .filter((f) => f.state !== 0 && f.id !== firmId)
      .map((f) => {
        const theirHq = state.hqs.find((h) => h.firmId === f.id) ?? null;
        const hqKnown = !!theirHq
          && (visible(theirHq.cellX, theirHq.cellY) || (firm.knownRivalHqs ?? []).includes(theirHq.id));
        return {
          id: f.id,
          nameId: f.nameId,
          // Tier is public standing — it is what the board gates on and what
          // seasonStanding already reports in aggregate on the splash.
          tier: f.tierUnlocked | 0,
          hqKnown: hqKnown ? 1 : 0,
          hqCellX: hqKnown ? theirHq.cellX : -1,
          hqCellY: hqKnown ? theirHq.cellY : -1,
        };
      }),

    firm: {
      id: firm.id, nameId: firm.nameId, state: firm.state,
      reputation: firm.reputation, recognition: firm.recognition,
      tierUnlocked: firm.tierUnlocked, upgrades: (firm.upgrades ?? []).slice(),
      // D69/D70: progress toward the NEXT tier. It persists across extraction
      // now, so it is a durable thing the player owns — and it was invisible,
      // which makes a kept asset indistinguishable from a lost one.
      //
      // BOTH numbers cross the wire. The client must not compute `needed` from
      // `unlockCompletions` itself: that is the contract machine's rule, and a
      // second reader of a rule is how the 8f credential gate ended up known to
      // the contract machine and not to the AI. `needed` is 0 at the top tier,
      // which is the client's cue that there is nothing left to progress to.
      completedThisTier: firm.completedThisTier | 0,
      tierCompletionsNeeded: firm.tierUnlocked < (state.rules?.contracts?.phases?.length ?? 0)
        ? (state.rules?.contracts?.unlockCompletions?.[firm.tierUnlocked - 1] ?? 0)
        : 0,
    },

    // Your own agents in full — you know your own operatives.
    agents: own.map((a) => ({
      id: a.id, state: a.state, x: a.x, y: a.y, facing: a.facing,
      stance: a.stance, condition: a.condition, detection: a.detection,
      carryKind: a.carryKind, insideBuildingId: a.insideBuildingId,
      disguiseId: a.disguiseId, vehicleId: a.vehicleId,
      // Where this agent is heading (playtest 6): the client's destination
      // pin. OWN agents only — a rival's destination would leak intent.
      targetX: a.targetX, targetY: a.targetY,
      insideAreaId: a.insideAreaId, areaCol: a.areaCol, areaRow: a.areaRow,
      // S09: the client must SHOW that a wait is in progress — a chosen
      // option with no visible state reads as a dead button.
      waitUntilDark: a.waitUntilDark | 0,
      // S04: ticks until this agent may use an item again. OWN agents only: a
      // rival's cooldown would tell you exactly when it is safe to step out.
      itemReadyIn: Math.max(0, (a.itemReadyTick | 0) - state.tick),
      // Q181: charges left, how many it holds, ticks to the next one. OWN agents only, as above.
      disruptor: disruptorCharge(state, a, state.rules.combat),
      // WH-1: 0 holstered, else item slot + 1.
      drawn: a.drawn,
      aim: aimOf(state, a, visible),
      // Q79: walking away from a standoff, and not to be stopped again yet.
      withdrawing: state.tick < a.retreatUntil ? 1 : 0,
      // Q77: the man he has his hands on, and whoever has his hands on him; how long still.
      hands: handsOf(state, a, need),
      inHands: handsUpon(state, a, need),
      // Q163: he lies in the street: how long until the Authority takes him, and what he can do.
      lying: lyingOf(state, a),
      // Q63: ticks until he can be attacked in the street.
      protectedTicks: protectionTicksLeft(state, a.firmId),
      contractIds: a.contractIds.slice(),
    })),

    // Rivals: position only, and only what you can actually see. An agent
    // inside a building is not on the street and is not reported at all.
    rivals: state.agents
      .filter((a) => a.firmId >= 0 && a.firmId !== firmId
        && (a.state === AGENT_ACTIVE || a.state === AGENT_DOWNED)
        && !isOffTheStreet(a)
        && visible(worldToCellFloor(a.x), worldToCellFloor(a.y)))
      .map((a) => ({
        id: a.id, firmId: a.firmId, x: a.x, y: a.y, facing: a.facing,
        state: a.state, detection: a.detection,
        // A weapon in the hand is there for everybody to see. Never his
        // cooldown, his aim or his condition.
        drawn: a.drawn,
        // That he kneels by somebody is there to be seen. How far he is, only those it is about
        // are told (specs/10, 6.8: what he does, never how long it takes him).
        atHands: a.handsOn >= 0 ? 1 : 0,
        // Yes or no, and for a landing only (Q113).
        protected: landingTicksLeft(state, a.firmId) > 0 ? 1 : 0,
      })),

    hq: hq ? {
      cellX: hq.cellX, cellY: hq.cellY, condition: hq.condition,
      // Playtest 12: the client offers EVAC only where the reducer would
      // accept it, so it needs the perimeter the reducer checks.
      perimeterRadius: state.rules?.hq?.perimeterRadius ?? 4,
      cacheResources: hq.cacheResources, evacActive: hq.evacActive,
      evacTicks: hq.evacTicks, evacPaused: hq.evacPaused,
      evacPausedWhy: hq.evacPaused && lead ? whyNotHolding(hq, lead, state.rules.hq) : "",
      alarmTicks: hq.alarmTicks,
    } : null,

    // Rival HQs: seen, or bought from an informant.
    rivalHqs: state.hqs
      .filter((h) => h.firmId !== firmId
        && (visible(h.cellX, h.cellY) || (firm.knownRivalHqs ?? []).includes(h.id)))
      .map((h) => ({ id: h.id, firmId: h.firmId, cellX: h.cellX, cellY: h.cellY })),

    // S17 ambient life: the crowd, where you can see it. A fleeing civilian
    // is information (something is wrong over there), so the flag crosses;
    // nothing else about them is anyone's business.
    civilians: (state.civilians ?? [])
      .filter((c) => visible(c.x, c.y))
      .map((c) => ({
        id: c.id, x: c.x, y: c.y, offX: c.offX, offY: c.offY, facing: c.facing,
        fleeing: c.fleeTicks > 0 ? 1 : 0,
      })),

    patrols: state.patrols
      .filter((p) => visible(p.x, p.y))
      .map((p) => ({
        id: p.id, x: p.x, y: p.y, offX: p.offX, offY: p.offY,
        facing: p.facing,          // Q80: he sees less far behind him, so a player must see his back
        alerted: p.alertTicks > 0 ? 1 : 0,
        // S16 8k. Without this the client cannot tell a guard you put down from
        // one merely standing still, so the badge is unreachable for a player
        // even though the command exists.
        disabled: (p.stunnedUntil | 0) > state.tick ? 1 : 0,
      })),

    // D20: the band always; the exact number only with intel.
    districts: state.districts.map((d) => {
      const exact = hasHeatIntel(state, firm, d.id);
      return {
        id: d.id, trait: d.trait, coreX: d.coreX, coreY: d.coreY,
        heatBand: heatBandFor(d.heat, detCfg),
        heat: exact ? d.heat : -1,
      };
    }),

    // S16: an alarm is only reported for a site the Firm can currently SEE.
    // A siren is a local fact — knowing that a facility three districts away
    // just went into lockdown would hand the player a free map of where every
    // rival is working, and the stealth layer is a fog problem before it is a
    // data problem. Out of sight reports stage 0, which is also what an
    // un-alarmed site reports: the view deliberately cannot distinguish
    // "clear" from "I cannot tell".
    sites: state.sites.map((s) => ({
      id: s.id, type: s.type, districtId: s.districtId,
      cellX: s.cellX, cellY: s.cellY, status: s.status,
      alarmStage: visible(s.cellX, s.cellY) ? alarmStageOf(state, s.id) : 0,
      // D104: 1 open, 0 shut, -1 a place without hours. By the clock on everybody's wall; who is in there, it does not say.
      open: open.get(s.id),
    })),
    // S16 8b. A camera is sent only when the Firm can SEE it, and only ever as
    // where it is and where it is looking RIGHT NOW. The sweep definition —
    // span, dwell, phase — never crosses the wire: with it a client could
    // compute every future safe window and play the stealth layer perfectly
    // without looking. Learning the pattern by watching is the mechanic (D45);
    // being handed it is the mechanic deleted.
    cameras: (state.cameras ?? [])
      .filter((c) => visible(c.cellX, c.cellY))
      .map((c) => ({
        id: c.id, siteId: c.siteId, cellX: c.cellX, cellY: c.cellY,
        facing: cameraFacingAt(c, state.tick),
        arc: c.arc, range: Math.trunc((c.range * cameraReachPct(state, { firmId })) / 100),
        disabled: isDisabled(c, state.tick) ? 1 : 0,
      })),
    // S16 8c. A beam is sent with its endpoints and whether it is LIVE RIGHT
    // NOW — never its cycle. onTicks/offTicks/phase would let a client compute
    // every future gap and cross perfectly without watching, which deletes the
    // one mechanic whose counter-play is pure timing.
    beams: (state.beams ?? [])
      .filter((x) => visible(x.cellX, x.cellY) || visible(x.toX, x.toY))
      .map((x) => ({
        id: x.id, siteId: x.siteId,
        cellX: x.cellX, cellY: x.cellY, toX: x.toX, toY: x.toY,
        live: beamLiveAt(x, state.tick) ? 1 : 0,
      })),
    // S16 8d. A junction is a thing you walk to, so it is shown when visible,
    // with whether it is currently down. No timer: "when does it come back" is
    // tension the player should feel rather than read off a counter.
    junctions: (state.junctions ?? [])
      .filter((j) => visible(j.cellX, j.cellY))
      .map((j) => ({
        id: j.id, siteId: j.siteId, cellX: j.cellX, cellY: j.cellY,
        cut: (j.cutUntil | 0) > state.tick ? 1 : 0,
      })),
    buildings: state.buildings.map((b) => ({
      id: b.id, kind: b.kind, cellX: b.entranceX, cellY: b.entranceY,
      exitX: b.exitX ?? -1, exitY: b.exitY ?? -1,
    })),

    // S17: the inside of a mission area, for areas holding one of YOUR agents
    // — inside the compound you see the compound, exactly like a player would.
    // The GRID is not sent: the client derives it from worldSeed + siteId, the
    // same pure function every replay uses. What crosses the wire is the
    // mutable now — and only the now (D45): a guard is a position, a facing
    // and two booleans, never a waypoint list; down and suppression are
    // yes/no, never a timestamp a client could count down from.
    areas: (state.areas ?? [])
      .filter((ar) => own.some((a) => a.insideAreaId === ar.id))
      .sort((a, b) => a.id - b.id)        // not in the order they were opened in
      .map((ar) => ({
        id: ar.id, siteId: ar.siteId,
        // The grid rides along: static and derivable, but residency is
        // transient and ~400 bytes — cheaper than a second seam for the
        // client to fetch it through.
        width: state.rules.areas.width | 0,
        height: state.rules.areas.height | 0,
        // ONE grid computation feeding all three fields (playtest 13, finding
        // 6). This used to build the compound three separate times and, worse,
        // the objective came from a different function than the tiles — with
        // per-type templates that is precisely how a client ends up drawing one
        // building and pathing through another.
        ...(() => {
          const grid = areaGridFor(state, ar.siteId, state.rules.areas);
          const w = state.rules.areas.width | 0, h = state.rules.areas.height | 0;
          return {
            tiles: Array.from(grid.tiles),
            objective: grid.objective,
            doors: areaEntryDoors(grid.tiles, w, h),
            // Which PLAN this is, so the renderer can dress a warehouse
            // differently from an office without re-deriving the mapping.
            template: areaTemplateFor(state, ar.siteId),
          };
        })(),
        alarmStage: ar.alarmStage,
        suppressed: ar.suppressedUntil > state.tick ? 1 : 0,
        assetTaken: ar.assetTaken,
        guards: ar.guards.map((g) => ({
          id: g.id, x: g.x, y: g.y, facing: g.facing,
          down: (g.downedUntil | 0) > state.tick ? 1 : 0,
          alerted: g.alertTicks > 0 ? 1 : 0,
        })),
        terminals: ar.terminals.map((t) => ({ id: t.id, x: t.x, y: t.y })),
        // What can be seen of them: never where they are going, nor for how long one stands stunned (D45).
        guests: ar.guests.map((g) => ({
          id: g.id, x: g.x, y: g.y, facing: g.facing, runs: g.runs, stunned: g.stunnedUntil > state.tick ? 1 : 0,
        })),
        // The rule the guards go by, for the page to say.
        amongGuests: lead?.insideAreaId === ar.id && lead.state === AGENT_ACTIVE && isAmongGuests(state, ar, lead, state.rules.areas, areaMapOf(state, ar, state.rules.areas)) ? 1 : 0,
        // Whom a takedown would take where he stands, as the order names them (Q134).
        takedown: (() => {
          if (lead?.insideAreaId !== ar.id || lead.state !== AGENT_ACTIVE) return [];
          const { guards, rivals } = takedownReach(state, ar, lead, state.rules.areas);
          return [...guards.map((g) => ({ guardId: g.id })), ...rivals.map((r) => ({ targetAgentId: r.id }))];
        })(),
        // Everyone else in the compound — same room, no fog indoors.
        occupants: occupantsOf(state, ar.id)
          .filter((o) => o.firmId !== firmId)
          .map((o) => ({
            id: o.id, firmId: o.firmId, x: o.areaCol, y: o.areaRow,
            facing: o.facing, state: o.state, carrying: o.carryKind | 0,
            drawn: o.drawn,
          })),
      })),

    // The door the operative is standing on, if any — the client cannot offer
    // "go inside" without knowing there is an inside to go into.
    atDoor: (() => {
      if (lead?.state !== AGENT_ACTIVE || isOffTheStreet(lead)) return null;
      const cell = agentCell(lead);
      const b = state.buildings.find((x) =>
        (x.entranceX === cell.x && x.entranceY === cell.y)
        || (x.exitX === cell.x && x.exitY === cell.y));
      return b ? { id: b.id, kind: b.kind, districtId: b.districtId } : null;
    })(),

    // The site whose compound he would go into from where he stands, or -1: two may lie side by side.
    compoundHere: lead?.state === AGENT_ACTIVE && !isOffTheStreet(lead) ? compoundAt(state, lead)?.id ?? -1 : -1,

    // Which building the operative is INSIDE, so the overlay knows to open.
    inside: (() => {
      if (!lead || lead.insideBuildingId < 0) return null;
      const b = state.buildings.find((x) => x.id === lead.insideBuildingId);
      return b ? { id: b.id, kind: b.kind, districtId: b.districtId, agentId: lead.id } : null;
    })(),
    holdingSites: state.holdingSites.map((h) => ({
      id: h.id, cellX: h.cellX, cellY: h.cellY,
      // You know your OWN people are in there; not who else is.
      heldOwn: h.heldAgentIds.filter((id) => state.agents[id]?.firmId === firmId),
    })),

    // The contracts this Firm is actually RUNNING. The board only ever shows
    // OFFERS — `rebuildOffers` drops a contract the moment it is accepted and
    // replaces it — so without this the player accepts a job, watches it
    // disappear, and has no way to see what they are carrying.
    active: (() => {
      const ids = new Set(own.flatMap((a) => a.contractIds));
      return state.contractPool.filter((c) => ids.has(c.id)).map((c) => asSeenBy(c, firmId)).map((c) => ({
        id: c.id, kind: c.kind, tier: c.tier, districtId: c.districtId,
        siteId: c.siteId, siteIdB: c.siteIdB, reward: c.reward,
        stage: c.stage, stageTicks: c.stageTicks,
        stageTarget: stageTargetTicks(c, state.rules?.contracts ?? null),
        legsDone: c.legsDone ?? 0, graceTicks: c.graceTicks ?? 0,
        // S17: recovery extractions stay a street/persuasion job — the client
        // must not offer BEGIN for them.
        recovery: (c.recoverAgentId ?? -1) >= 0 ? 1 : 0,
        // Where it wants him now; -1 when nowhere (his HQ is gone).
        ...(({ x, y }) => ({ goalX: x, goalY: y }))(goalCellOf(state, c, firmId) ?? { x: -1, y: -1 }),
        // Q164: his post is contested now, and how long until it is over for it.
        deadlock: c.kind === KIND_DEFEND && c.breachTicks > 0
          ? (({ deadlockTicks: of }) => ({ left: of - c.breachTicks, of }))(state.rules.contracts.types.defend) : null,
        // Q133: he has the goods of another job, and cannot take these.
        handsFull: own.some((a) => waitsForHands(state, a, c)) ? 1 : 0,
        // 8g: a job leaves the board when it is taken, and the race starts then.
        ...raceOf(c, firmId),
      }));
    })(),

    // D18: your five offers, and nothing else about the pool.
    board: (() => {
      const offers = state.offers.find((o) => o.firmId === firmId);
      if (!offers) return { contracts: [], teaser: null };
      const pick = (id) => {
        const c = state.contractPool.find((x) => x.id === id);
        if (!c) return null;
        const { x: goalX, y: goalY } = goalCellOf(state, c, firmId) ?? { x: -1, y: -1 };
        return {
          goalX, goalY,             // where it begins; for a man who is owed, where he is held
          id: c.id, kind: c.kind, tier: c.tier, districtId: c.districtId,
          siteId: c.siteId, siteIdB: c.siteIdB, reward: c.reward,
          expiresTick: c.expiresTick, stage: c.stage, legsDone: c.legsDone ?? 0,
          acceptedByMe: isOn(c, firmId) ? 1 : 0,
          recovery: (c.recoverAgentId ?? -1) >= 0 ? 1 : 0,
          // S16 8g. The flag is the informed-choice half of D18: better pay,
          // someone else is coming. WITHOUT it a contested contract is just a
          // job that mysteriously vanishes, which is exactly the experience
          // disjoint boards exist to prevent. `rivals` is a COUNT, never
          // identities — knowing which Firm is racing you would leak the rival
          // board across the fog.
          ...raceOf(c, firmId),
        };
      };
      const teaser = pick(offers.teaserId ?? -1);
      return {
        contracts: offers.contractIds.map(pick).filter(Boolean),
        teaser: teaser ? { ...teaser, locked: 1 } : null,
      };
    })(),

    // S16 8i. The warning window is the whole fairness of the raid, and a
    // warning the client cannot see is not a warning. Sent as "how long until
    // they are dispatched", not a raw tick, because the client should not have
    // to know the world's clock to draw a countdown.
    raid: (() => {
      const r = (state.raids ?? []).find((x) => x.targetFirmId === firmId && x.state !== 2);
      if (!r) return null;
      return {
        id: r.id, state: r.state,
        ticksToDispatch: Math.max(0, r.dispatchTick - state.tick),
        ticksLeft: Math.max(0, r.expiresTick - state.tick),
      };
    })(),

    standoff: (() => {
      const mine = state.standoffs.find((s) =>
        own.some((a) => a.id === s.agentA || a.id === s.agentB));
      if (!mine) return null;
      const meIsA = own.some((a) => a.id === mine.agentA);
      const themId = meIsA ? mine.agentB : mine.agentA;
      const them = state.agents[themId];
      return {
        id: mine.id, ticksLeft: mine.ticksLeft,
        myChoice: meIsA ? mine.choiceA : mine.choiceB,
        rivalFirmId: them?.firmId ?? -1,
        rivalAgentId: themId,
        rivalReputation: state.firms[them?.firmId]?.reputation ?? 0,
      };
    })(),

    pacts: state.pacts
      .filter((p) => p.firmA === firmId || p.firmB === firmId)
      .map((p) => ({ withFirmId: p.firmA === firmId ? p.firmB : p.firmA, expiresTick: p.expiresTick })),
  };
}

// The audit used by the server tests: a view must never carry a field that
// leaks. Listed explicitly so a new field has to be considered, not inherited.
export const FORBIDDEN_IN_VIEW = [
  "contractPool",   // the whole pool would expose rivals' work (D18)
  "rng",            // the PRNG state would make the world predictable
  "rules",          // config, not state
  "districtOwner",
  "reachable",
];
