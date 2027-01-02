// engine/ai_firms.js — AI rival Firms (S07, D13, D34).
//
// In V1 these ARE the world: they drop in, run real contracts, raise heat,
// raid, and evac. They are also the measurement instrument, so their doctrine
// is developed with the same rigor as rules.
//
// TWO HARD CONSTRAINTS:
//  1. **Lawful knowledge only.** An AI Firm may read what its own agent could
//     plausibly know — its board, its HQ, its own agent, and world geometry.
//     It must never consult a rival's cache, a rival's contracts, or an
//     agent it cannot see. `aiLawfulView` is the only accessor it uses.
//  2. **Same commands as a player.** No AI-only mechanics. If the AI can do
//     it, a player can, and vice versa.

import {
  AGENT_ACTIVE, AGENT_DOWNED, AGENT_INSIDE,
  FIRM_UNDEPLOYED, FIRM_DEPLOYED, FIRM_EVACUATING,
  STANCE_SNEAK, STANCE_MOVE, STANCE_HURRY, DET_BURNED, DET_UNSEEN,
} from "./state.js";
import { agentCell, districtAt, heatBandFor, perceivedBy } from "./detection.js";
import { nearestStandableCell } from "./agents.js";
import { hqOf, leadAgent, dropIn, activateEvac, extract } from "./hq.js";
import { acceptContract, KIND_NAMES, requiresCredential, objectiveCellOf, goalCellOf,
  hasWaitedTooLong, windowOpen, KIND_DEFEND, KIND_SABOTAGE, KIND_SURVEILLANCE, STAGE_WORK, STAGE_RETURN, STAGE_DONE, STAGE_FAILED } from "./contracts.js";
import { asSeenBy, isOn, keepsAwayFrom } from "./jobs.js";
import { loadedFirst } from "./goods.js";
import { hasCredential, isDisrupted } from "./access.js";
import {
  aimedAt, bailQuote, disruptorCharge, drawRefusal, handsRefusal, itemRefusal, reachRefusal, ITEM_DISRUPTOR, ITEM_SIDEARM,
} from "./combat.js";
import { raidBy, RAID_INBOUND } from "./raids.js";
import { abandonedAgents } from "./hq.js";
import { findDropZones, autoSelectDropZone, BUILDING_MARKET } from "./citygen.js";
import { findPath } from "./pathfind.js";
import { inStandoff, pactBetween, aiStandoffChoice, CHOICE_NONE } from "./standoff.js";
import { cellToWorld, worldToCellFloor } from "../shared/fixedmath.js";
import { isOffTheStreet } from "./street.js";
import { protectionTicksLeft } from "./protection.js";
import { mix32, sfc32Next, stirred } from "../shared/prng.js";
import { ticksSinceNightfall, ticksUntilNight } from "./season.js";
import { areaGridFor, areaMapOf, areaEntryDoors, AT_WALL, AT_COVER } from "./areas.js";
import { isAmongGuests } from "./guests.js";
import { carriesFor } from "./goods.js";

export const P_CAUTIOUS = 0;
export const P_GREEDY = 1;
export const P_AGGRESSIVE = 2;

// Standoff policies (S08) — consulted by the standoff system.
export const POLICY_WITHDRAW = 0;
export const POLICY_ENGAGE = 1;
export const POLICY_NEGOTIATE = 2;

function roll(state, lo, hi) {
  const { value, nextState } = sfc32Next(state.rng);
  state.rng = nextState;
  if (hi <= lo) return lo;
  return (lo + (value % ((hi - lo + 1) >>> 0))) | 0;
}

// THE LAWFUL VIEW. Everything the AI is allowed to know, and nothing else.
// Written as one function so a violation is a visible import, not a habit.
export function aiLawfulView(state, firmId) {
  const firm = state.firms[firmId];
  const hq = hqOf(state, firmId);
  // Never a prisoner: he is addressed by id, through bail or the recovery contract (D51).
  const agent = leadAgent(state, firmId);
  const board = state.offers.find((o) => o.firmId === firmId);
  const myContracts = agent
    ? loadedFirst(state, agent, state.contractPool.filter((c) => agent.contractIds.includes(c.id))).map((c) => asSeenBy(c, firmId)) : [];
  // A Firm's OWN accepted contracts, independent of whether it currently has
  // anyone to work them. `myContracts` hangs off the agent, so a Firm whose
  // operative is in custody could not see its own job list at all — and Q48's
  // redrop decision is exactly "is there unfinished work worth staying for".
  // Reading the pool directly from the decision function would have been
  // unlawful knowledge; this is the lawful accessor saying the same thing.
  const myAccepted = state.contractPool.filter((c) => isOn(c, firmId)).map((c) => asSeenBy(c, firmId));
  const offered = board
    ? board.contractIds.map((id) => state.contractPool.find((c) => c.id === id)).filter(Boolean)
    : [];
  // Rival HQs are visible only when this Firm's agent could see them; V1 uses
  // a simple proximity rule standing in for the fog projection.
  const visibleRivalHqs = [];
  if (agent && agent.state === AGENT_ACTIVE && !isOffTheStreet(agent)) {
    const cell = agentCell(agent);
    for (const other of state.hqs) {
      if (other.firmId === firmId) continue;
      if (Math.abs(other.cellX - cell.x) + Math.abs(other.cellY - cell.y) <= 14) {
        visibleRivalHqs.push(other);
      }
    }
  }
  // WH-1: rivals on the street with a weapon out, close enough to be made out.
  // A drawn weapon is public by rule; nothing else about them is read.
  const armedRivals = [];
  if (agent && agent.state === AGENT_ACTIVE && !isOffTheStreet(agent)) {
    const cell = agentCell(agent);
    for (const other of state.agents) {
      if (other.firmId < 0 || other.firmId === firmId || other.drawn === 0) continue;
      if (other.state !== AGENT_ACTIVE || isOffTheStreet(other)) continue;
      if (pactBetween(state, firmId, other.firmId)) continue;
      const at = agentCell(other);
      if (Math.abs(at.x - cell.x) + Math.abs(at.y - cell.y) <= 10) armedRivals.push(other);
    }
  }
  // S08: the one who held out his hand to this one's weapon.
  const caught = agent && agent.caughtId >= 0 ? state.agents[agent.caughtId] : null;
  // Who lies in the street: his own man wherever he is, a rival where he can make him out.
  const fallen = !agent || agent.state !== AGENT_ACTIVE ? [] : state.agents.filter((a) => a.state === AGENT_DOWNED
    && a.insideAreaId === agent.insideAreaId && a.firmId >= 0
    && (a.firmId === firmId || (cellsApart(agent, a) <= 10 && !pactBetween(state, firmId, a.firmId))));
  return { firm, hq, agent, offered, myContracts, myAccepted, visibleRivalHqs, armedRivals, caught, fallen };
}

function cellsApart(a, b) {
  const from = agentCell(a), to = agentCell(b);
  return Math.abs(from.x - to.x) + Math.abs(from.y - to.y);
}

// Is there a reason to want a badge at all (S16 8k)? One definition: the errand
// runs on it, and so does the rule for putting the disruptor away.
function wantsPassFor(state, view, rules) {
  return (rules?.security?.access?.aiSeeksCredentials | 0) === 1
    && !hasCredential(state, view.agent.id, 1)
    && (view.offered ?? []).some((c) => {
      if (!requiresCredential(c.kind)) return false;
      const site = state.sites.find((x) => x.id === c.siteId);
      return (site?.securityTier | 0) > 0;
    });
}

// Draw if the hand is wrong, use if it is right, wait if it is busy: the three
// steps a player goes through, one per decision.
function useFromHand(state, agent, slot, target, rules) {
  if (agent.drawn !== slot + 1) {
    return drawRefusal(state, agent, slot, rules.combat) === null
      ? { type: 38, agentId: agent.id, slot } : null;                       // DRAW
  }
  const byName = slot === ITEM_SIDEARM;
  const at = byName ? aimedAt(target) : { x: target.x, y: target.y, victim: null };
  return itemRefusal(state, agent, slot, at, rules.combat) === null
    ? { type: 30, agentId: agent.id, slot, ...(byName ? { targetAgentId: target.id } : { patrolId: target.id }) } : null;   // USE_ITEM
}

// S16 8f follow-up (2026-08-27, owner-ruled): the cheapest PURCHASABLE
// credential source that covers the needed tier, DERIVED from the payload
// content — restating costs or tiers here is how an instrument measures the
// wrong game. kind: which building sells it (0 safehouse dialogue, 1 market
// shop); cmd/idx: the exact command a player would issue.
export function credentialSourceFor(payloads, need) {
  const out = [];
  const d = payloads?.dialogues?.find((x) => x.id === "informant");
  (d?.options ?? []).forEach((o, idx) => {
    if (o.effect?.type === "credential" && (o.effect.tier | 0) >= need) {
      out.push({ buildingKind: 0, cmd: 36, idx, cost: o.cost ?? 0,
        quietAtHeat: d.quietAtHeat ?? 99 });
    }
  });
  const v = payloads?.shops?.find((x) => x.id === "vendor");
  (v?.catalog ?? []).forEach((o, idx) => {
    if (o.effect?.type === "credential" && (o.effect.tier | 0) >= need) {
      out.push({ buildingKind: 1, cmd: 37, idx, cost: o.cost ?? 0, quietAtHeat: 99 });
    }
  });
  return out.sort((a, b) => a.cost - b.cost)[0] ?? null;
}

// The upgrade a Firm would buy now, or null: the next one its temperament wants, between two
// jobs, when what it keeps back is left over (Q161). Asked on the way and again at the counter.
function upgradeWanted({ firm, hq, myContracts }, { wants, keepsBack }, payloads) {
  if (myContracts.length) return null;
  const slot = wants.find((want) => !firm.upgrades.includes(want));
  const { catalog } = payloads.shops.find((s) => s.id === "vendor");
  const itemIdx = catalog.findIndex((i) => i.effect.type === "upgrade" && i.effect.slot === slot);
  return itemIdx >= 0 && hq && hq.cacheResources - catalog[itemIdx].cost >= keepsBack ? { slot, itemIdx } : null;
}

// The nearest market he can walk to without going far out of his way, none where the district is
// locked down. A player sees as much: the band, never the number (D20).
function marketFor(state, here, rules) {
  // The whole way: `findPath` gives part of one to a place it cannot get to, and he would stand at its end.
  const leadsTo = (x, y) => {
    const end = here.x === x && here.y === y ? here : findPath(state.map, here.x, here.y, x, y).at(-1);
    return end?.x === x && end?.y === y;
  };
  const distance = (b) => Math.abs(b.entranceX - here.x) + Math.abs(b.entranceY - here.y);
  return state.buildings.filter((b) => b.kind === BUILDING_MARKET && distance(b) <= rules.ai_firms.market.detourCells
    && heatBandFor(state.districts[b.districtId].heat, rules.detection) < 2)
    .sort((a, b) => distance(a) - distance(b) || a.id - b.id)
    .find((b) => leadsTo(b.entranceX, b.entranceY)) ?? null;
}

// How long he looks round before he buys. Nobody is out of a shop again after the same two
// seconds every time, and whoever watches the door would know him by it (D68).
const hasMadeUpHisMind = (state, agent, { counterDecisions }) => throws(state, FOR_THE_SHOP + agent.id, counterDecisions);

// One throw in `sides`, another for every tick and every purpose. From the city's stream, without
// moving it: seed and tick are sent to everybody, the stream has the server's own dice in it (S11).
const FOR_AN_ORDER = 0, FOR_THE_SHOP = 100, FOR_GIVING_UP = 200, FOR_A_PATROL = 300, FOR_GOING_HOME = 400,
  FOR_A_LOOK = 500, FOR_THE_DARK = 600, FOR_THE_RING = 700, FOR_THE_GAP = 800;
function throws(state, purpose, sides) {
  const { a, b, c, d } = state.rng;
  return [a, b, c, d, purpose].reduce((h, word) => mix32((h ^ word) >>> 0), mix32(state.tick)) % sides === 0;
}

// The patrol he puts out with the disruptor, or null (Q182): one within reach that has a part in it
// when he is seen, or that keeps him from planting his charge (windowOpen, S06). He goes after none, and
// waits for no refill. Now and then he lets it be, as people do.
function patrolInTheWay(state, agent, job, rules) {
  if (disruptorCharge(state, agent, rules.combat).charges === 0) return null;
  const { patrolWindow } = rules.contracts;
  const site = job?.kind === KIND_SABOTAGE && job.stage === STAGE_WORK ? state.sites.find((s) => s.id === job.siteId) : null;
  const plants = !!site && patrolWindow.enabled && arrivedAt(agentCell(agent), { x: site.cellX, y: site.cellY });
  if (agent.detection === DET_UNSEEN && !plants) return null;
  const patrol = state.patrols.find((p) => !isDisrupted(p, state.tick)
    && (agent.detection !== DET_UNSEEN || Math.abs(p.x - site.cellX) + Math.abs(p.y - site.cellY) <= patrolWindow.radius)
    && reachRefusal(state, agent, ITEM_DISRUPTOR, { x: p.x, y: p.y, victim: null }, rules.combat) === null);
  if (!patrol || (agent.drawn !== ITEM_DISRUPTOR + 1 && !throws(state, FOR_A_PATROL + agent.id, rules.ai_firms.disruptor.oneIn))) return null;
  return { patrol, plants };
}

export function personalityOf(rules, idx) {
  return rules.ai_firms.personalities[idx % rules.ai_firms.personalities.length];
}

// D80/Q106: every Firm gets a name and some become an AI's, all of it handed in by the
// server. Once, while nobody plays: whoever is an AI's never changes under way. No
// player sees a refusal. The tick may be past 0: a city begun again keeps its season's
// day (S10).
export function seatFirms(state, { names, ai, dice }) {
  if (state.firms.some((f) => f.isAi || f.nameId >= 0 || f.state !== FIRM_UNDEPLOYED)) {
    return "seated";
  }
  if (names.length !== state.firms.length) return "misfit";
  if (ai.some((a) => !state.firms[a.firmId])) return "misfit";
  for (const firm of state.firms) firm.nameId = names[firm.id];
  state.rng = stirred(state.rng, dice);
  for (const seat of ai) {
    const firm = state.firms[seat.firmId];
    firm.isAi = 1;
    firm.aiPersonality = seat.personality;
    firm.aiNextDeployTick = seat.deployTick;
  }
  return null;
}

// Q192: now and then the first way after a landing is into a market, to look round. An AI Firm has
// nothing to spend then, and if none ever went, whoever did would be a person (D68).
export function looksRoundFirst(state, firm, hq, { looksOneIn }) {
  hq.looks = firm.isAi && throws(state, FOR_A_LOOK + firm.id, looksOneIn) ? 1 : 0;
}

// Q114: how long it stays away before the next sortie. Rolled when it leaves, so nobody
// can time it by the last one.
export function restBetweenSorties(state, firm, { pauseMinTicks, pauseMaxTicks }) {
  if (!firm.isAi) return;
  firm.aiNextDeployTick = (state.tick + roll(state, pauseMinTicks, pauseMaxTicks)) | 0;
}

// S10: the city goes on from a save, maybe one that is a minute old. With the server's new dice,
// and new pauses for the AI Firms at home.
export function goesOnAnew(state, dice, { pauseMinTicks, pauseMaxTicks }) {
  state.rng = stirred(state.rng, dice);
  for (const firm of state.firms) {
    if (firm.state === FIRM_UNDEPLOYED) restBetweenSorties(state, firm, { pauseMinTicks, pauseMaxTicks });
  }
}

// Seat AI Firms into a fresh world for a battery or a test: on the lowest numbers, from
// the seed alone. The server uses seatFirms. They start UNDEPLOYED; the scheduler drops
// them in on its own rhythm, so a world fills up the way it would with people.
export function spawnAiFirms(state, rules, count, { swap = false } = {}) {
  const personalities = rules.ai_firms.personalities;
  const seated = [];
  for (let i = 0; i < count && i < state.firms.length; i++) {
    const firm = state.firms[i];
    firm.isAi = 1;
    // FIRMSWAP: personalities trade seats, so a battery can separate
    // "this personality is strong" from "this seat is lucky" (S14).
    const pidx = swap ? (personalities.length - 1 - (i % personalities.length))
      : (i % personalities.length);
    firm.aiPersonality = pidx;
    firm.nameId = i;
    firm.aiNextDeployTick = roll(state, 0, rules.ai_firms.deployment.minGapTicks);
    seated.push(firm.id);
  }
  return seated;
}

// The work a contract demands beyond walking: holds, plants, cracks and the
// fuse you must outrun. Measured in ticks so it can be priced against distance.
export function workTicksFor(spec) {
  if (!spec) return 0;
  const legs = spec.legs ?? 1;
  // Defend's whole cost is its hold, and it is a LONG one — the scorer must see
  // that or it prices 1800 stationary ticks as free, which is exactly the
  // blindness that made surveillance look cheap before the effort pass.
  return ((spec.holdTicks ?? 0) * (spec.passes ?? 1))
    + ((spec.plantTicks ?? 0) * legs)
    + (spec.crackTicks ?? 0)
    + (spec.secureTicks ?? 0)
    + (spec.fuseTicks ?? 0);
}

// Score a contract the way a Firm with this temperament would: payoff against
// distance and danger. riskWeight is the temperament — a cautious Firm prices
// heat heavily, an aggressive one barely notices it.
//
// The score MUST see time-on-objective. The first version priced only distance
// and heat, so surveillance's 3x1200 ticks of standing still in the open cost
// the AI nothing it could perceive, and a second leg was free. That made the
// AI a liar about its own preferences — and since we verdict human pacing (D11)
// from AI runs, a blind scorer produces confident, wrong balance numbers. Work
// ticks are converted to cell-equivalents at the Move rate so the two costs are
// in the same currency.
export function scoreContract(state, view, contract, personality, rules, agent = null) {
  // D51 recovery: the objective is a Holding Site, so there is no contract
  // site to look up and the old lookup returned -1 — the AI was offered 13
  // recoveries across eight world-days and completed none of them, because it
  // scored every one as unscorable. Third time this session that a rule the
  // actor did not know made a feature silently never fire; `objectiveCellOf`
  // is the single definition and everything reads it.
  const objective = objectiveCellOf(state, contract);
  if (!objective || !view.hq) return -1;
  const site = { cellX: objective.x, cellY: objective.y, districtId: contract.districtId };
  // S16 8f — A RULE THE ACTOR MUST KNOW. Secured facilities need a credential,
  // and an AI that cannot get one must not take the job: it would walk there,
  // stand at a door that never opens, and the contract would sit at 0% forever.
  // That is precisely the acquisition-0% defect of M6, and it reappeared the
  // moment 8f landed — the M5 gate went red with "the world is not alive".
  //
  // The AI has no way to BUY a pass yet (it never enters buildings) and no
  // doctrine for disabling a guard to lift one, so for now it simply declines
  // secured work. Tracked as an 8f follow-up in S16: until then, secured
  // contracts are player-only, and the honest consequence is that the AI's
  // supply of easy extraction and acquisition work is reduced rather than made
  // dangerous — which is a real D42 effect, just a smaller one than intended.
  // 2026-08-27 (owner-ruled 4A): the AI can BUY a pass now — the payBail
  // cache route reached dialogue/shop purchases, which was the whole reason
  // the vendor path was rejected in 8k. A secured contract is no longer
  // declined outright: if the cheapest purchasable source covering the tier
  // is affordable from the HQ cache, its price simply comes off the reward,
  // and the errand happens on the way (aiDecide). Unaffordable or
  // unpurchasable still declines — a job you cannot open the door on is the
  // acquisition-0% defect waiting to happen again.
  // THE TIER COMES FROM THE REAL SITE. `site` above is a synthetic
  // {cellX, cellY, districtId} built from objectiveCellOf (D51), and reading
  // securityTier off it always gave 0 — the 8f decline had been DEAD since
  // that refactor, silently accepting secured work the AI could not finish.
  // Found by the 4A test the moment it asserted the broke case.
  const realSite = state.sites.find((x) => x.id === contract.siteId);
  const needTier = realSite ? (realSite.securityTier | 0) : 0;
  let credentialCost = 0;
  if (requiresCredential(contract.kind) && needTier > 0
    && !(agent && hasCredential(state, agent.id, needTier))) {
    const source = credentialSourceFor(rules?.payloads, needTier);
    const cache = view.hq?.cacheResources | 0;
    if (!source || (source.cost | 0) > cache) return -1;
    credentialCost = source.cost | 0;
  }
  let distance = Math.abs(view.hq.cellX - site.cellX) + Math.abs(view.hq.cellY - site.cellY);
  // A second site is a second journey, not a free stop on the way.
  const siteB = state.sites.find((s) => s.id === contract.siteIdB);
  if (siteB) distance += Math.abs(siteB.cellX - site.cellX) + Math.abs(siteB.cellY - site.cellY);
  const spec = rules?.contracts?.types?.[KIND_NAMES[contract.kind]] ?? null;
  // Derived, not guessed: 256 world units make a cell and Move stance walks
  // baseSpeed units per tick.
  const ticksPerCell = Math.max(1, Math.trunc(256 / Math.max(1, rules?.agents?.baseSpeed ?? 9)));
  const workCells = Math.trunc(workTicksFor(spec) / ticksPerCell);
  // By the band, as a person is shown it (D20): the heat at which it begins.
  const { fuzzBands } = rules.detection.heat;
  const heat = [0, ...fuzzBands][heatBandFor(state.districts[contract.districtId]?.heat ?? 0, rules.detection)];
  const risk = 1 + distance + workCells + (heat * personality.riskWeight) / 32;
  // The badge's price comes straight off the payout: a 120 pass on a 150
  // contract makes it nearly worthless, which is the truth.
  const netReward = Math.max(0, contract.reward - credentialCost);
  const score = Math.trunc((netReward * 256) / Math.max(1, risk));
  // D51 let going back for your own operative outrank ordinary work, by a number of its own
  // so that the pay stays honest. It is 1 since era 13: every rescue that failed made one more
  // (Q132, S14).
  if ((contract.recoverAgentId ?? -1) >= 0) return score * rules.ai_firms.recoveryPriority;
  return score;
}

// One decision pass for one AI Firm. Returns a command to enqueue, or null.
// Deliberately at most ONE command per Firm per pass: the AI plays at human
// cadence, not at tick speed.
// Returns { command, telemetry }. The telemetry is RETURNED rather than pushed
// into state.events, because the very next apply() starts a fresh event list
// and would erase it — the telemetry built to record failure recorded nothing
// at all until this was found (census showed zero aiDebug rows in a world-day
// full of decisions). Telemetry that can be silently dropped is worse than no
// telemetry: it reads as "nothing went wrong".
export function aiDecide(state, firmId, rules) {
  const view = aiLawfulView(state, firmId);
  const firm = view.firm;
  const personality = personalityOf(rules, firm.aiPersonality);
  const telemetry = [];
  const debug = (reason, extra = {}) => {
    telemetry.push({ type: "aiDebug", firmId, reason, ...extra });
  };

  // ── Undeployed: is it time to go to work? ──
  if (firm.state === FIRM_UNDEPLOYED) {
    if (state.tick < (firm.aiNextDeployTick | 0)) return { command: null, telemetry };
    const zones = findDropZones(state, rules.citygen);
    if (!zones.length) { debug("no_drop_zone"); return { command: null, telemetry }; }
    const zone = autoSelectDropZone(state, zones, rules.citygen, rules.hq, firm.tierUnlocked);
    return { command: { type: 10, firmId, cellX: zone.cellX, cellY: zone.cellY }, telemetry };  // CMD_DROP_IN
  }

  const agent = view.agent;
  if (!agent) {
    // D51: NO OPERATIVE IN THE FIELD. If the Firm has somebody in custody, that
    // is why — and it must fold rather than sit there. Left alone this was a
    // SILENT dead loop: 977 ticks of `no_agent` on one seed with the Firm still
    // marked deployed, which is worse than the loud version it replaced,
    // because nothing in the telemetry looked wrong.
    //
    // Folding sends the HQ home, the prisoner stays in the Holding Site, and
    // the next drop-in offers the recovery contract that gets them back.
    const held = abandonedAgents(state, firmId);
    if (held.length > 0 && view.hq) {
      if (view.hq.evacActive === 0) {
        // D17: BAIL. An AI has no bank, so it pays from the cache at its HQ (D87); a share of it, as a
        // person pays a share of his bank. First of all, because inside D40's window it saves the job
        // as well. This stood in a branch for an agent in custody, and the view has no such agent
        // since D51: 0 bails in every world ever measured. Not into the arms of the patrol that
        // has just taken him: he comes out at the tent (see `doorIsClear`).
        if (bailQuote(firm, rules.combat, view.hq.cacheResources).affordable && doorIsClear(state, view.hq, rules)) {
          const man = held.find((a) => a.contractIds.length) ?? held[0];
          debug("paying_bail", { agentId: man.id, cache: view.hq.cacheResources });
          return { command: { type: 33, firmId, agentId: man.id }, telemetry };
        }
        // Q48: THE AI GETS THE REDROP TOO. "No AI-only mechanics — if the AI can
        // do it, a player can, and vice versa" cuts both ways, and a player-only
        // option would quietly make every AI Firm fold where a human would
        // fight on. It is also the measurement problem: these runs are how D11
        // and D19 get verdicted, so an AI that cannot take an action the player
        // takes constantly is reporting on a different game.
        //
        // The decision is the same one a player faces, and the incentive runs
        // the opposite way to the obvious guess: folding EXTRACTS, which BANKS
        // the cache — so a fat cache is a reason to go home, not to stay. You
        // redrop to keep EARNING, which means the question is whether there is
        // unfinished work worth finishing.
        //
        // The first version gated on `reputation - cost >= floor` and was
        // completely unreachable: AI Firms start at reputation 0 and only earn
        // it by extracting cleanly, so nothing could ever pay 8 up front. Zero
        // redrops across four seeds and 18 captures — the dead-8f-gate shape
        // exactly, caught by counting the event instead of trusting the branch.
        const cost = rules.combat?.bail?.redropReputationHit ?? 0;
        const unfinished = view.myAccepted.filter(
          (c) => c.stage !== STAGE_DONE && c.stage !== STAGE_FAILED).length;
        // Reputation is SPENT, not required: it already goes negative elsewhere
        // (a lost HQ is -6). A Firm deep in the red stops buying its way back.
        // The floor is a ruleset integer — the first cut divided by riskWeight
        // and tripped the no-floats guard, which is right: this file is engine
        // code and integer maths is the doctrine, not a preference.
        const debtFloor = rules.ai_firms?.redropDebtFloor ?? 0;
        if (cost > 0 && unfinished > 0 && (firm.reputation | 0) - cost >= debtFloor) {
          debug("redrop_agent_lost");
          return { command: { type: 14, firmId }, telemetry };     // CMD_REDROP
        }
        debug("folding_agent_lost");
        return { command: { type: 11, firmId }, telemetry };      // ACTIVATE_EVAC
      }
      if ((view.hq.evacTicks | 0) <= 0) {
        return { command: { type: 13, firmId }, telemetry };      // EXTRACT
      }
      return { command: null, telemetry };                        // beacon running
    }
    debug("no_agent");
    return { command: null, telemetry };
  }

  // ── Out of action ──
  if (agent.state === AGENT_DOWNED) {
    // Nobody else of the Firm is on his feet, or he would be the one who is played.
    // At no fixed moment, and now and then not at all before his two minutes end: if only people did it,
    // everybody who saw it would know one (D68).
    const { minTicks, oneIn } = rules.ai_firms.surrender;
    const givesUp = agent.downTicks >= minTicks && throws(state, FOR_GIVING_UP + agent.id, oneIn);
    debug(givesUp ? "surrenders" : "agent_downed");
    return { command: givesUp ? { type: 49, agentId: agent.id } : null, telemetry };
  }
  if (agent.state === AGENT_INSIDE) {
    // Inside ON PURPOSE? The credential errand buys here — this early rule
    // ("indoors → leave") predates any reason for an AI to be indoors, and
    // it fired before the errand's own buy branch could ever run: 536
    // enter/exit pairs and zero purchases on the first probe. The buy lives
    // AT the rule now, because this is the one place an indoor decide is
    // guaranteed to pass through.
    const contract = view.myContracts[0];
    if (contract) {
      const cSite = state.sites.find((x) => x.id === contract.siteId);
      const need = cSite ? cSite.securityTier | 0 : 0;
      if (requiresCredential(contract.kind) && need > 0
        && !hasCredential(state, agent.id, need)) {
        const source = credentialSourceFor(rules?.payloads, need);
        const b = state.buildings.find((x) => x.id === agent.insideBuildingId);
        // Hot meanwhile, and the seller has fallen silent: he goes, and looks for another (below).
        if (source && b && b.kind === source.buildingKind && (state.districts[b.districtId]?.heat ?? 0) < source.quietAtHeat) {
          // Affordability is re-checked at the COUNTER, not just at accept:
          // the cache resets on extraction and drains on bail, and the first
          // live run had a firm sitting in the safehouse spamming a buy it
          // could no longer pay for, for ten thousand ticks.
          if ((view.hq?.cacheResources | 0) >= (source.cost | 0)) {
            if (!hasMadeUpHisMind(state, agent, rules.ai_firms.market)) return { command: null, telemetry };
            debug("buying_credential", { tier: need, cost: source.cost });
            return { command: source.cmd === 36
              ? { type: 36, agentId: agent.id, optionIdx: source.idx }
              : { type: 37, agentId: agent.id, itemIdx: source.idx }, telemetry };
          }
          debug("credential_unaffordable", { tier: need, cost: source.cost,
            cache: view.hq?.cacheResources | 0 });
          return { command: { type: 41, agentId: agent.id, contractId: contract.id }, telemetry };
        }
      }
    }
    const upgrade = upgradeWanted(view, personality, rules.payloads);
    if (upgrade && state.buildings.find((x) => x.id === agent.insideBuildingId).kind === BUILDING_MARKET) {
      if (!hasMadeUpHisMind(state, agent, rules.ai_firms.market)) return { command: null, telemetry };
      debug("buying_upgrade", { slot: upgrade.slot });
      return { command: { type: 37, agentId: agent.id, itemIdx: upgrade.itemIdx }, telemetry };   // BUY_ITEM
    }
    if (view.hq?.looks && !hasMadeUpHisMind(state, agent, rules.ai_firms.market)) return { command: null, telemetry };
    return { command: { type: 35, agentId: agent.id }, telemetry };  // EXIT_BUILDING
  }

  // ── In a standoff: answer it. Nothing else matters for these ten seconds. ──
  const standoff = inStandoff(state, agent.id);
  if (standoff) {
    const mine = standoff.agentA === agent.id ? standoff.choiceA : standoff.choiceB;
    if (mine === CHOICE_NONE) {
      const choice = aiStandoffChoice(state, standoff, agent.id, personality, rules);
      if (choice === CHOICE_NONE) return { command: null, telemetry };
      debug("standoff_choice", { standoffId: standoff.id, choice });
      return {
        command: { type: 50, agentId: agent.id, standoffId: standoff.id, choice },
        telemetry,
      };
    }
    return { command: null, telemetry };
  }

  // ── The hand (WH-1) ──
  // Outside a standoff the AI never draws first. A temperament that would ENGAGE answers a
  // weapon it could be hit with, unless it is badly hurt (Q83), and has one shot at somebody who
  // held out his hand to its own (S08); whoever withdrew it lets go. Everybody else keeps
  // walking. With no use for it the weapon goes away BEFORE anything else is
  // ordered, because a building does not admit a drawn one.
  if (!isOffTheStreet(agent)) {
    const threat = personality.standoffPolicy === "engage"
      && agent.condition > rules.agents.conditionBands.hurt
      ? [view.caught, ...view.armedRivals].find((r) => r?.state === AGENT_ACTIVE && !isOffTheStreet(r)
        && reachRefusal(state, agent, ITEM_SIDEARM, aimedAt(r), rules.combat) === null) : null;
    if (threat) {
      debug("answering_weapon", { targetAgentId: threat.id });
      return { command: useFromHand(state, agent, ITEM_SIDEARM, threat, rules), telemetry };
    }
    if (agent.handsOn >= 0) return { command: null, telemetry };             // Q77: he stands still for it
    const inTheWay = patrolInTheWay(state, agent, view.myContracts[0], rules);
    if (inTheWay) {
      debug(inTheWay.plants ? "stuns_at_site" : "stuns_on_way", { patrolId: inTheWay.patrol.id });
      return { command: useFromHand(state, agent, ITEM_DISRUPTOR, inTheWay.patrol, rules), telemetry };
    }
    const onErrand = agent.drawn === ITEM_DISRUPTOR + 1
      && firm.state !== FIRM_EVACUATING && (agent.contractIds ?? []).length === 0
      && wantsPassFor(state, view, rules);
    if (agent.drawn !== 0 && !onErrand) {
      return { command: { type: 39, agentId: agent.id }, telemetry };       // HOLSTER
    }
  }

  // ── Somebody lies there (Q77) ──
  // His own man he helps up, if it is not far. A rival is taken prisoner by a temperament that
  // fights, when he lies as good as at its feet; the others walk on.
  const { rescueCells, captureCells } = rules.ai_firms.hands;
  for (const man of isOffTheStreet(agent) ? [] : view.fallen) {
    const own = man.firmId === firmId, act = own ? "rescue" : "capture";
    if (cellsApart(agent, man) > (own ? rescueCells : captureCells) || (!own && personality.standoffPolicy !== "engage")) continue;
    if (!own && protectionTicksLeft(state, man.firmId) > 0) continue;
    const refusal = handsRefusal(state, agent, man, act);
    if (refusal === null) {
      debug(`${act}_begins`, { targetAgentId: man.id });
      return { command: { type: own ? 31 : 32, agentId: agent.id, targetAgentId: man.id }, telemetry };
    }
    const at = agentCell(man);
    if (refusal !== "not_adjacent" || !reachable(state, agentCell(agent), at)) continue;
    if (agent.routeIdx < agent.route.length && agent.route.at(-1).x === at.x && agent.route.at(-1).y === at.y) return { command: null, telemetry };
    debug(`${act}_walks`, { targetAgentId: man.id });
    return { command: { type: 20, agentId: agent.id, cellX: at.x, cellY: at.y }, telemetry };
  }

  // ── Evacuating: hold and get out ──
  if (firm.state === FIRM_EVACUATING && !isOffTheStreet(agent)) {
    const hq = view.hq;
    if (!hq) return { command: null, telemetry };
    const cell = agentCell(agent);
    const atHq = Math.abs(hq.cellX - cell.x) + Math.abs(hq.cellY - cell.y) <= rules.hq.perimeterRadius;
    if (!atHq) {
      if ((agent.route ?? []).length && (agent.routeIdx ?? 0) < agent.route.length) return { command: null, telemetry };
      // Guarded like every other move. An HQ that cannot be pathed to is a
      // situation to report once, not to re-attempt every cadence tick.
      if (!reachable(state, cell, { x: hq.cellX, y: hq.cellY })) {
        debug("hq_unreachable", { stage: "evacuating" });
        return { command: null, telemetry };
      }
      return { command: { type: 20, agentId: agent.id, cellX: hq.cellX, cellY: hq.cellY }, telemetry }; // MOVE
    }
    if (hq.evacTicks <= 0) return { command: { type: 13, firmId }, telemetry };  // EXTRACT
    // AT the HQ but still walking somewhere: STOP. Returning null here let an
    // in-progress route carry the agent straight back out of the perimeter,
    // which pauses the beacon (S05) and strands the evacuation indefinitely.
    // It never mattered before 8k, because evac was only ever raised from the
    // go-home branch and the agent was standing still by then; the moment the
    // AI could be mid-errand when the beacon went up, the hold broke.
    // Guarded exactly like every other move: never re-order a move to the cell
    // you are already standing on. That is the documented source of 1324
    // `move:no_route` rejections, and it reappeared here the moment this branch
    // was added. If the agent IS on the tent, it is inside the perimeter and the
    // beacon is running anyway — the `!atHq` branch above catches it the moment
    // its stale route carries it back out.
    const onTent = cell.x === hq.cellX && cell.y === hq.cellY;
    if (!onTent && (agent.route ?? []).length && (agent.routeIdx ?? 0) < agent.route.length
      && reachable(state, cell, { x: hq.cellX, y: hq.cellY })) {
      debug("holding_for_evac");
      return { command: { type: 20, agentId: agent.id, cellX: hq.cellX, cellY: hq.cellY }, telemetry };
    }
    return { command: null, telemetry };
  }

  // ── S17: inside a mission area, the work IS the area ──
  // A rule the actor does not know is a rule nobody follows: surveillance
  // and extraction complete INSIDE now, so the AI walks the compound with
  // the same commands a player uses. Deliberately naive (straight to the
  // objective, straight out) — the guards are its difficulty, as they are
  // the player's.
  if (agent.insideAreaId >= 0) {
    const contract = view.myContracts[0];
    const areaWork = contract
      && (contract.kind === 1 || contract.kind === 2)
      && (contract.recoverAgentId ?? -1) < 0 && contract.stage === 2;
    const area = state.areas.find((a) => a.id === agent.insideAreaId);
    const cfgA = rules.areas;
    const routeDone = (agent.route ?? []).length === 0
      || (agent.routeIdx ?? 0) >= (agent.route ?? []).length;
    const goTo = (x, y) =>
      ({ command: { type: 20, agentId: agent.id, cellX: x, cellY: y }, telemetry });
    if (!area) return { command: { type: 46, agentId: agent.id }, telemetry };
    const doors = areaEntryDoors(areaGridFor(state, area.siteId, cfgA).tiles,
      cfgA.width | 0, cfgA.height | 0);
    const door = doors[0] ?? { x: 1, y: (cfgA.height | 0) - 1 };
    const atDoor = Math.max(Math.abs(agent.areaCol - door.x),
      Math.abs(agent.areaRow - door.y)) <= 1;
    // His own job's goods. Those of an earlier one go back when he takes these; leaving with them, he came in again for ever.
    const leaving = !areaWork || contract.siteId !== area.siteId || (contract.kind === 2 && carriesFor(state, agent, contract));
    if (leaving) {
      if (atDoor) return { command: { type: 46, agentId: agent.id }, telemetry };  // EXIT
      if (routeDone) return goTo(door.x, door.y);
      return { command: null, telemetry };
    }
    const obj = areaGridFor(state, area.siteId, cfgA).objective;
    // Surveillance holds a cell SHORT of the objective: stepping onto it
    // takes the asset (that is theft, a deliberate act, not a vantage), and
    // the vantage check in contracts.js accepts Chebyshev 1.
    const surv = contract.kind === 1;
    if (surv && agent.detection !== 0) {
      // Seen: the hold cannot tick and a camped guard never loses you if you
      // stand still. Noticed → wait it out at the door; BURNED → leave, cool
      // on the street, come back. Standing still while burned and watched is
      // a deadlock: the watcher never blinks.
      if (atDoor) {
        if (agent.detection === DET_BURNED) return { command: { type: 46, agentId: agent.id }, telemetry };
        return { command: null, telemetry };
      }
      if (routeDone) return goTo(door.x, door.y);
      return { command: null, telemetry };
    }
    // Sneak from the first step inside: the entry strip's gap is sized for a
    // sneaking silhouette (guard sight − 1), and upright is what it punishes.
    if (agent.stance !== STANCE_SNEAK) {
      return { command: { type: 21, agentId: agent.id, stance: STANCE_SNEAK }, telemetry };
    }
    const atObj = Math.max(Math.abs(agent.areaCol - obj.x),
      Math.abs(agent.areaRow - obj.y)) <= (surv ? 1 : 0);
    if (atObj && !surv) {
      // On the spot with empty hands: somebody was here first, or the pass is gone. The
      // job goes back, and he leaves (D82).
      debug("nothing_here", { contractId: contract.id });
      return { command: { type: 41, agentId: agent.id, contractId: contract.id }, telemetry }; // ABANDON
    }
    if (atObj && !(agent.areaCol === obj.x && agent.areaRow === obj.y)) {
      // Hold (surveillance ticks only while unseen).
      return { command: null, telemetry };
    }
    let goal = obj;
    if (surv) {
      const tiles = areaGridFor(state, area.siteId, cfgA).tiles;
      const w = cfgA.width | 0, h = cfgA.height | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = obj.x + dx, y = obj.y + dy;
        if (x >= 0 && y >= 0 && x < w && y < h
          && tiles[y * w + x] !== AT_WALL) { goal = { x, y }; break; }
      }
    }
    // The one stealth instinct the AI gets: STAGE, then cross when the ring
    // is clear. Guard positions are lawful here — an agent inside sees what
    // a player inside sees. Beelining into the patrol at whatever phase it
    // arrived on left three of the five pinned seeds without a single
    // completion; freezing whenever a guard was "near" was worse — near the
    // door a ring guard is always near, and everyone froze forever. So: wait
    // in the south strip (outside sneak sight of the ring), commit when no
    // guard is close to the crossing, and never stop mid-run.
    const w2 = cfgA.width | 0, h2 = cfgA.height | 0;
    const stagingY = h2 - 2;
    // STAGE ONLY IF THE RING IS ACTUALLY IN THE WAY. The guard ring runs rows 8
    // to h-6, and this whole manoeuvre exists to time a crossing of it. The old
    // single floor plan always put the objective north of the ring, so "am I
    // inside" and "must I cross" were the same question and nobody had to ask
    // the second one.
    //
    // Per-type templates (playtest 13, finding 6) broke that: the office plan
    // puts its objective room in the SOUTHERN half, on the same side of the ring
    // as the door. The AI stood in the entry strip waiting for a crossing it did
    // not need to make, on a floor it could have walked straight across — one of
    // the two seeds where the M5 gate went red with "the world is not alive".
    const mustCrossRing = goal.y < h2 - 6;
    if (mustCrossRing && agent.areaRow >= stagingY - 1 && agent.areaRow < h2
      && !(agent.areaCol === goal.x && agent.areaRow === goal.y)) {
      const tiles2 = areaGridFor(state, area.siteId, cfgA).tiles;
      let sx = Math.min(Math.max(goal.x, 1), w2 - 2);
      while (sx < w2 - 1 && tiles2[stagingY * w2 + sx] === AT_WALL) sx++;
      // WHAT COUNTS AS "CLEAR" IS A PERCEPTION QUESTION, and it must be able to
      // become true. This used to add +2 to the guard's sight radius, which was
      // survivable only because the old objective happened to sit away from the
      // ring's legs. Per-type templates (playtest 13, finding 6) moved the
      // objective, the staging column landed under the ring's east leg, and a
      // guard was within the padded radius FOREVER — every AI Firm froze in the
      // south strip and the M5 gate went red with "the world is not alive".
      //
      // This file's own comment already warned that freezing on "near" made
      // everyone freeze forever. The padding is gone: the question is whether a
      // guard can actually SEE the crossing, on the same radius the guard's own
      // perception uses.
      const sight = cfgA.guardSightRadius | 0;
      const watched = area.guards.some((g) => (g.downedUntil | 0) <= state.tick
        && Math.max(Math.abs(g.x - sx), Math.abs(g.y - stagingY)) <= sight);
      // ...and a backstop, because a compound is allowed to be genuinely hard.
      // If a plan never offers a gap at this column the AI must still act rather
      // than stand in the doorway for the rest of the season: he goes at some
      // decision, by the dice and at no beat (D68), and once on his way he runs.
      const end = routeDone ? null : agent.route.at(-1);
      const crosses = end?.x === goal.x && end?.y === goal.y;
      // Among guests a guard is as slow to be sure of him as of anybody (D104). Shut or open he goes in all the same: he waits for no hour.
      const ringClear = !watched || crosses || isAmongGuests(state, area, agent, cfgA, areaMapOf(state, area, cfgA)) || throws(state, FOR_THE_RING + agent.id, rules.ai_firms.ring.oneIn);
      if (!ringClear) {
        const atStaging = agent.areaRow === stagingY
          && Math.abs(agent.areaCol - sx) <= 1;
        if (atStaging) {
          if (!routeDone) return goTo(agent.areaCol, agent.areaRow);   // stop
          return { command: null, telemetry };
        }
        if (routeDone) return goTo(sx, stagingY);
        return { command: null, telemetry };
      }
    }
    if (routeDone) return goTo(goal.x, goal.y);
    return { command: null, telemetry };
  }

  // ── S16 8k: get a pass, so secured work is not permanently off limits ──
  //
  // WHY THIS EXISTS. 8f gated acquisition and extraction behind a credential
  // and the AI had no way to get one, so it declined a third of the contract
  // space. The 8h battery then measured a world where acquisition read 0.08x —
  // which looks like "nobody wants this job" and actually meant "the only actor
  // being measured cannot take it". No balance number could be read.
  //
  // OPPORTUNISTIC, not planned. The AI does not set out to acquire a badge; it
  // takes one when a guard is conveniently placed and it is not already busy.
  // A full "go and get a credential" errand would need goal planning the AI
  // does not have, and would be a much bigger behavioural change than the
  // measurement problem justifies.
  //
  // The guard route rather than the vendor: buying needs the BANK, which lives
  // in the server ledger and never enters the engine (D30), so a vendor purchase
  // would mean plumbing the ledger through the AI seam. Lifting is entirely
  // in-engine, and it is the source S16 calls the interesting one anyway — it
  // turns a patrol from a thing to avoid into a thing worth seeking out.
  //
  // The unseen check guards STARTING the job, not finishing it. It gated the
  // whole block at first — and the disruptor makes noise, so the agent was
  // noticed by its own action and then refused to walk the three cells to the
  // guard it had just put down. 15 disruptions, zero lifts. Breaking stealth is
  // the price of the badge; refusing to collect it afterwards is just waste.
  //
  // PURPOSEFUL, not idle. The first version went guard-hunting whenever it had
  // nothing else on, and the two settings traded directly against each other:
  // a 20-cell seek radius produced credentials but cut completions from 7.5 to
  // 4.0 and clean extractions to zero, while a 10-cell radius kept throughput
  // and produced ONE credential across six world-days. Wandering off to mug
  // somebody on the off-chance is simply not worth an operative's time.
  //
  // So the errand now needs a REASON: a job on this Firm's own board that the
  // credential would actually unlock. That makes it rare and targeted instead
  // of frequent and speculative, which is the same shape as every other piece
  // of AI doctrine here.
  //
  // OFF BY DEFAULT, AND MEASURED OFF (2026-08-07). Over 24 world-days the errand
  // cost burns 13.0 -> 21.5, captures 3 -> 6, failures 2 -> 4 and deployment
  // length 12.5 -> 8.1 min — which was the ENTIRE survivability regression and
  // the reason acceptance criterion 10's deployment number failed. Over 8
  // world-days it returned **zero** credentials and **zero** secured-site
  // contracts. Pure cost.
  //
  // Sneaking the approach was tried and did not help (burns 23.0, no better):
  // walking up to a patrol is dangerous at any stance, and sneaking just makes
  // you slow near them for longer.
  //
  // The mechanism stays — it is fully reachable for a PLAYER, which is where
  // mugging a guard for their badge was always the interesting move — but the
  // AI does not spend its sorties on it. The honest consequence is recorded in
  // S16: an AI Firm declines secured extraction and acquisition, so a battery
  // measures a world where a third of the contract space is player-only.
  if (wantsPassFor(state, view, rules)) {
    const here = agentCell(agent);
    const near = (p, r) => Math.abs(p.x - here.x) + Math.abs(p.y - here.y) <= r;
    const canDisrupt = (p) => !isDisrupted(p, state.tick)
      && reachRefusal(state, agent, ITEM_DISRUPTOR, { x: p.x, y: p.y, victim: null }, rules.combat) === null;

    // Already down and within reach? Take the badge.
    const downed = state.patrols.find((p) => isDisrupted(p, state.tick) && near(p, 1));
    if (downed) {
      debug("lifting_credential", { patrolId: downed.id });
      return {
        command: { type: 44, agentId: agent.id, patrolId: downed.id },
        telemetry,
      };
    }
    // Down but not yet within reach: WALK OVER. Without this step the AI
    // disrupted guards from three cells away and then never closed — 13
    // disruptions, zero lifts, across a world-day. Stunning a guard you never
    // reach is worse than doing nothing: it costs the item and the noise and
    // buys nothing at all.
    const walkTo = state.patrols.find((p) =>
      isDisrupted(p, state.tick) && near(p, (rules.security.access.approachCells | 0) || 8));
    if (walkTo && ((agent.route ?? []).length === 0 || (agent.routeIdx ?? 0) >= agent.route.length)) {
      if (reachable(state, here, { x: walkTo.x, y: walkTo.y })) {
        debug("closing_on_guard", { patrolId: walkTo.id });
        return {
          command: { type: 20, agentId: agent.id, cellX: walkTo.x, cellY: walkTo.y },
          telemetry,
        };
      }
    }
    if (walkTo) return { command: null, telemetry };   // already walking there

    // NOTHING DOWN YET, AND IDLE: go and find a guard.
    //
    // The purely opportunistic version — act only if a patrol happens to be
    // within three cells — produced 15 disruptions and zero credentials across
    // four world-days, because that situation almost never arises while the AI
    // is free to act on it. A badge the AI can only get by coincidence is not a
    // route to secured work; it is a rounding error.
    //
    // Gated on being between jobs, so seeking a guard never competes with a
    // contract in progress. Throughput is checked in the world-day sweep.
    if ((agent.contractIds ?? []).length === 0 && agent.detection === 0
      && ((agent.route ?? []).length === 0 || (agent.routeIdx ?? 0) >= agent.route.length)) {
      let best = null, bestD = (rules.security.access.seekCells | 0) || 20;
      for (const p of state.patrols) {
        const d = Math.abs(p.x - here.x) + Math.abs(p.y - here.y);
        if (d < bestD && reachable(state, here, { x: p.x, y: p.y })) { best = p; bestD = d; }
      }
      // In range with a wall between is not there yet: keep walking.
      if (best && bestD > 0 && !state.patrols.some(canDisrupt)) {
        debug("seeking_guard", { patrolId: best.id, distance: bestD });
        return {
          command: { type: 20, agentId: agent.id, cellX: best.x, cellY: best.y },
          telemetry,
        };
      }
    }
    // Standing next to a guard that is still up? Put them out first.
    // Once in range, TAKE THE SHOT whatever your detection state.
    //
    // Requiring unseen here looked prudent and was the third thing to kill this
    // behaviour outright. A trace of the approach tells the story: the agent
    // closes from 18 cells to 1, and is noticed at 8 and burned at 2 — by the
    // guard it is walking up to. Refusing to act at that point means it walked
    // the whole way, broke its own stealth, and went home empty. Being seen is
    // the PRICE of the badge; the disruptor clears the guard's alert anyway,
    // and the existing abort-when-hot rule pulls the Firm out if the district
    // turns dangerous.
    const target = state.patrols.find(canDisrupt);
    if (target && (agent.contractIds ?? []).length === 0) {
      debug("disrupting_guard", { patrolId: target.id });
      return { command: useFromHand(state, agent, ITEM_DISRUPTOR, target, rules), telemetry };
    }
  }

  // ── S16 8i: an ORDERED raid outranks CONTRACT WORK ──
  //
  // The scheduler (engine/raids.js) picks the target and telegraphs it; this is
  // the half that makes the raider actually turn up. It sits above the contract
  // logic because an ordered raid is a commitment, not a mood — it must not be
  // abandoned because a job looked interesting. It sits BELOW standoff and evac
  // for the same reason: those are commitments too. Placed above evac at first,
  // it produced an AI that never extracted, because a Firm mid-evacuation kept
  // being sent off to raid. Precedence here is: forced choice, then getting
  // out, then orders, then work.
  //
  // It reads the raid straight off state rather than through the lawful view,
  // and that is correct: this is the AI's OWN order, not knowledge about a
  // rival. Its target HQ is knowledge it was given with the order.
  // Own cell, computed here: the shared `cell` binding is declared further
  // down, after the evac and abort branches this block now sits above.
  const raidCell = agentCell(agent);
  const order = raidBy(state, firmId);
  // ONLY BETWEEN JOBS. A Firm does not abandon a paying contract to go and
  // turn over a rival's tent, and letting it made raids cost ~40% of world
  // throughput: completions fell from 4-9 to 1-5 per world-day and clean
  // extractions all but stopped. That is not a difficulty effect, it is the
  // economy being quietly rewritten by a side feature. The raid window is
  // generous enough that a Firm finishing its current job still usually gets
  // there; if it does not, the raid expires, which is a fine outcome.
  const freeToRaid = (agent.contractIds ?? []).length === 0;
  if (order && order.state === RAID_INBOUND && freeToRaid) {
    // An HQ raid loots the tent; a SITE assault just has to stand on the
    // objective, which is what pauses the defender's hold (8j).
    const site = order.targetSiteId >= 0
      ? state.sites.find((x) => x.id === order.targetSiteId) : null;
    const targetHq = site ?? state.hqs.find((h) => h.firmId === order.targetFirmId);
    if (targetHq) {
      const goal = { x: targetHq.cellX, y: targetHq.cellY };
      // EXACT cell, not `arrivedAt`. `arrivedAt` tolerates a cell of slop —
      // rightly, because demanding an exact match everywhere once produced 1324
      // `move:no_route` rejections — but looting in hq.js requires standing ON
      // the tent (`cell.x === hq.cellX && cell.y === hq.cellY`). With the slop
      // the raider parked one cell short, called itself arrived, and waited
      // forever: 6 raids dispatched, 5 perimeter alarms, ZERO loots, across
      // every seed. The two systems have to agree on what "there" means.
      const onTent = raidCell.x === goal.x && raidCell.y === goal.y;
      if (!onTent) {
        if ((agent.route ?? []).length && (agent.routeIdx ?? 0) < agent.route.length) {
          return { command: null, telemetry };
        }
        if (reachable(state, raidCell, goal)) {
          debug("raid_ordered", { targetFirmId: order.targetFirmId });
          return { command: { type: 20, agentId: agent.id, cellX: goal.x, cellY: goal.y }, telemetry };
        }
        debug("raid_unreachable", { targetFirmId: order.targetFirmId });
      } else if (site) {
        // Standing on a contested objective: HOLD. Every tick here is a tick
        // the defender's clock is not running.
        debug("assault_holding", { siteId: site.id });
        return { command: null, telemetry };
      } else if ((targetHq.cacheResources | 0) > 0) {
        // Standing on it with something to take: hold, and hq.js does the
        // looting from here.
        debug("raid_arrived", { targetFirmId: order.targetFirmId });
        return { command: null, telemetry };
      } else {
        // ARRIVED TO AN EMPTY TENT. Holding position here froze the raider for
        // the whole raid window — 70 idle ticks on one seed, and the Firm never
        // got back to work or extracted at all. There is nothing to steal, so
        // the order is spent: fall through and behave normally.
        debug("raid_empty", { targetFirmId: order.targetFirmId });
      }
    }
  }

  // ── Burned: he waits where he can cool down ──
  // Walking about near a site keeps its alarm up, the alarm heats the district, and in a hot
  // district he is arrested (D74, S14). A post is held all the same, and goods are carried on.
  const cell = agentCell(agent);
  const job = view.myContracts[0];
  const holdsPost = job?.kind === KIND_DEFEND && job.stage === STAGE_WORK;
  const heatHere = state.districts[districtAt(state, cell.x, cell.y)]?.heat ?? 0;
  const locked = heatHere >= rules.detection.heat.checkpointsActiveAt;
  const { hides, givesUp } = rules.ai_firms.burned;
  // Burned more often than that on ONE job, something sees him every time he comes: he goes
  // through with it. In a locked-down district he would stay burned, so there he gives it up.
  // Nobody watches a site from its door while he is burned (below): waiting there, in sight of its camera, he never cooled.
  const place = job?.kind === KIND_SURVEILLANCE && job.stage === STAGE_WORK ? goalCellOf(state, job, firmId) : null;
  const pressesOn = job && job.burnsTaken > hides && !locked && !(place && arrivedAt(cell, place));
  const abandons = (reason) => {
    debug(reason, { contractId: job.id });
    return { command: { type: 41, agentId: agent.id, contractId: job.id }, telemetry };
  };
  // Taken on the same job again and again: something on that road takes him every time.
  if (job && job.timesTaken >= rules.ai_firms.patience.timesTaken) return abandons("giving_up_taken");
  if (agent.detection === DET_BURNED && !holdsPost && !pressesOn && job?.burnsTaken > givesUp) return abandons("giving_up_burned");
  // Four patrols on one round leave no gap at some sites (Q174, Q175): he does not wait there for good.
  if (job && hasWaitedTooLong(job.kind, job, rules.ai_firms.patience) && !windowOpen(state, job.siteId, rules.contracts)
    && throws(state, FOR_THE_GAP + firmId, rules.ai_firms.patience.waitOneIn)) return abandons("giving_up_waiting");
  if (agent.detection === DET_BURNED && !holdsPost && job?.stage !== STAGE_RETURN && !pressesOn) {
    const wait = waitingPlace(state, agent, cell, rules);
    if (!wait) { debug("cooling_off"); return { command: null, telemetry }; }
    debug("stepping_away");
    return { command: { type: 20, agentId: agent.id, cellX: wait.x, cellY: wait.y }, telemetry };
  }

  // ── Burned at his post and the district is hot: break off ──
  if (holdsPost && agent.detection === DET_BURNED && heatBandFor(heatHere, rules.detection) >= personality.abortAtBand) {
    if (view.hq) {
      const home = { x: view.hq.cellX, y: view.hq.cellY };
      // Already walking home: let it walk. This path had NO in-progress check,
      // so a burned agent in a hot district re-ordered the same move on every
      // cadence tick. It was invisible until 8b's cameras made burns common —
      // 213 `move:no_route` rejections in one seed, from a bug that predates
      // cameras entirely. The rejection log is what found it, again.
      if ((agent.route ?? []).length && (agent.routeIdx ?? 0) < agent.route.length) {
        return { command: null, telemetry };
      }
      if (!arrivedAt(cell, home) && reachable(state, cell, home)) {
        debug("aborting_hot", { heat: heatHere });
        return { command: { type: 20, agentId: agent.id, cellX: home.x, cellY: home.y }, telemetry };
      }
      debug("aborting_hot_stuck", { heat: heatHere });
    }
  }

  // ── Between two jobs with money to spare: the market, if one is near (Q161) ──
  // Before going home, because what is banked an AI Firm cannot spend any more.
  // Or to look round, once after some landings.
  const market = upgradeWanted(view, personality, rules.payloads) || (view.hq?.looks && !job) ? marketFor(state, cell, rules) : null;
  if (market) {
    if (cell.x === market.entranceX && cell.y === market.entranceY) {
      return { command: { type: 34, agentId: agent.id }, telemetry };   // ENTER_BUILDING
    }
    const gait = agent.detection === DET_UNSEEN ? STANCE_MOVE : STANCE_SNEAK;
    if (agent.stance !== gait) return { command: { type: 21, agentId: agent.id, stance: gait }, telemetry };
    const end = agent.routeIdx < agent.route.length ? agent.route.at(-1) : null;
    if (end?.x === market.entranceX && end?.y === market.entranceY) return { command: null, telemetry };
    debug("to_market", { buildingId: market.id });
    return { command: { type: 20, agentId: agent.id, cellX: market.entranceX, cellY: market.entranceY }, telemetry };
  }

  // ── Enough banked, or nothing left to do: go home and evac ──
  const cacheTarget = rules.ai_firms.cacheEvacTarget ?? 260;
  const cache = view.hq ? view.hq.cacheResources : 0;
  if (cache >= cacheTarget && view.myContracts.length === 0 && view.hq) {
    // Go home FIRST. The beacon can only be raised from the HQ (S05), and
    // calling it from the field just produced `not_at_hq` on repeat.
    const home = { x: view.hq.cellX, y: view.hq.cellY };
    if (!arrivedAt(cell, home)) {
      if ((agent.route ?? []).length === 0 || (agent.routeIdx ?? 0) >= (agent.route ?? []).length) {
        if (!reachable(state, cell, home)) {
          debug("hq_unreachable", { stage: "heading_home" });
          return { command: null, telemetry };
        }
        debug("heading_home_to_evac", { cache });
        return { command: { type: 20, agentId: agent.id, cellX: home.x, cellY: home.y }, telemetry };
      }
      return { command: null, telemetry };
    }
    debug("calling_evac", { cache });
    return { command: { type: 11, firmId }, telemetry };   // ACTIVATE_EVAC
  }

  // ── Working a contract: walk to whatever it wants next ──
  if (view.myContracts.length) {
    const contract = view.myContracts[0];

    // ── The credential errand (owner-ruled 4A, 2026-08-27) ──
    // A secured contract accepted without the badge detours through the
    // cheapest source the CONTENT sells — same buildings, same commands,
    // same prices as a player; the cache route in the reducer is the purse.
    // The scorer already netted the cost, so being here means it was worth it.
    const cSite = state.sites.find((x) => x.id === contract.siteId);
    const need = cSite ? (cSite.securityTier | 0) : 0;
    if (requiresCredential(contract.kind) && need > 0
      && !hasCredential(state, agent.id, need)) {
      const source = credentialSourceFor(rules?.payloads, need);
      if (!source || (view.hq?.cacheResources | 0) < (source.cost | 0)) {
        // Unpurchasable — or no longer affordable (see the counter re-check):
        // hand the job back rather than walking to a counter you cannot pay.
        return { command: { type: 41, agentId: agent.id, contractId: contract.id }, telemetry };
      }
      // (The BUY itself happens at the AGENT_INSIDE early rule above — an
      // indoor decide never reaches this section.)
      // Walk to the nearest source building whose seller is actually open —
      // an informant in a locked-down district offers NOTHING, and standing
      // in front of a quiet one forever is the acquisition-0% shape again.
      const here0 = agentCell(agent);
      const shop = state.buildings
        .filter((b) => b.kind === source.buildingKind
          && (state.districts[b.districtId]?.heat ?? 0) < source.quietAtHeat)
        .sort((a, b) =>
          (Math.abs(a.entranceX - here0.x) + Math.abs(a.entranceY - here0.y))
          - (Math.abs(b.entranceX - here0.x) + Math.abs(b.entranceY - here0.y)))[0];
      if (!shop) {
        return { command: { type: 41, agentId: agent.id, contractId: contract.id }, telemetry };
      }
      if (here0.x === shop.entranceX && here0.y === shop.entranceY) {
        return { command: { type: 34, agentId: agent.id }, telemetry };   // ENTER_BUILDING
      }
      if ((agent.route ?? []).length === 0 || (agent.routeIdx ?? 0) >= (agent.route ?? []).length) {
        return { command: { type: 20, agentId: agent.id,
          cellX: shop.entranceX, cellY: shop.entranceY }, telemetry };
      }
      return { command: null, telemetry };
    }
    const target = goalCellOf(state, contract, firmId);
    if (target) {
      const here = agentCell(agent);
      if (!reachable(state, here, target)) {
        debug("contract_unreachable", { contractId: contract.id });
        return { command: { type: 41, agentId: agent.id, contractId: contract.id }, telemetry }; // ABANDON
      }
      if (arrivedAt(here, target)) {
        // S17: surveillance and extraction work INSIDE — at the site, the
        // next move is through the door. Surveillance waits out a burn on the
        // street first: the hold only ticks while unseen, so walking back in
        // burned re-runs the chase and never the contract.
        if ((contract.kind === 1 || contract.kind === 2)
          && (contract.recoverAgentId ?? -1) < 0 && contract.stage === 2) {
          if (contract.kind === 1 && agent.detection !== DET_UNSEEN) {
            return { command: null, telemetry };
          }
          // ── Wait for dark (owner-ruled 4A) ── Night cuts every watcher's
          // sight to the ruled 70%, indoors included. With night close, a
          // short hold at the door prices cheaper than a lit approach; a
          // LONG wait is never taken — contract clocks keep running.
          const dn = rules.season?.dayNight;
          if (dn) {
            const until = ticksUntilNight(state.tick, dn);
            if (until > 0 && until <= (rules.ai_firms.waitForNightTicks ?? 0)) {
              debug("waiting_for_dark", { until });
              if (agent.stance !== STANCE_SNEAK) {
                return { command: { type: 21, agentId: agent.id, stance: STANCE_SNEAK }, telemetry };
              }
              return { command: null, telemetry };
            }
            // Dark at last. He does not go in on the stroke of it, whoever has waited (D68).
            const { spreadTicks, oneIn } = rules.ai_firms.nightfall, dark = ticksSinceNightfall(state.tick, dn);
            if (dark >= 0 && dark < spreadTicks && !throws(state, FOR_THE_DARK + agent.id, oneIn)) return { command: null, telemetry };
          }
          return { command: { type: 45, agentId: agent.id }, telemetry };   // ENTER_AREA
        }
        // Standing on it — the per-tick machine advances the stage. Sneak
        // while working: being seen is what fails a job.
        if (agent.stance !== STANCE_SNEAK) {
          return { command: { type: 21, agentId: agent.id, stance: STANCE_SNEAK }, telemetry };
        }
        return { command: null, telemetry };
      }
      if ((agent.route ?? []).length === 0 || (agent.routeIdx ?? 0) >= (agent.route ?? []).length) {
        return { command: { type: 20, agentId: agent.id, cellX: target.x, cellY: target.y }, telemetry };
      }
      // In transit: pick a gait. Close to the objective, slow down.
      const distance = Math.abs(here.x - target.x) + Math.abs(here.y - target.y);
      const wanted = distance <= 6 ? STANCE_SNEAK
        : (agent.detection === DET_UNSEEN ? STANCE_MOVE : STANCE_SNEAK);
      if (agent.stance !== wanted) return { command: { type: 21, agentId: agent.id, stance: wanted }, telemetry };
      return { command: null, telemetry };
    }
  }

  // ── Idle: take the best thing on the board ──
  if (view.offered.length && view.myContracts.length < rules.contracts.maxActivePerAgent) {
    let best = null, bestScore = -1;
    const from = agentCell(agent);
    for (const contract of view.offered) {
      // DO NOT TAKE WHAT YOU CANNOT REACH. The working branch abandons a
      // contract whose objective is unreachable — and `rebuildOffers` then put
      // it straight back on the board, where it scored well and was taken
      // again. Two contracts on seed 1411 were accepted 133 times each, with
      // 268 abandons in one world-day: a live-lock that burned the whole
      // sortie and, worse, inflated the ACCEPTED share that D19's preference
      // ratio is computed from. The balance table was reading a loop.
      //
      // Checking reachability here rather than remembering past abandons keeps
      // it stateless and symmetric with the abandon rule: the same question,
      // asked before committing instead of after walking.
      if (keepsAwayFrom(state, firm, contract)) continue;
      const target = goalCellOf(state, contract, firmId);
      if (target && !reachable(state, from, target)) continue;
      const score = scoreContract(state, view, contract, personality, rules, agent);
      if (score > bestScore) { bestScore = score; best = contract; }
    }
    if (best) return { command: { type: 40, agentId: agent.id, contractId: best.id }, telemetry }; // ACCEPT_CONTRACT
    debug("board_unscorable");
  }
  // Nothing on the board, or none of it for him (no pass and no money for one, or set aside for a while):
  // after a while he flies home, as a person does, and tries his luck from another landing.
  if (view.hq && !view.myContracts.length
    && throws(state, FOR_GOING_HOME + firmId, rules.ai_firms.patience.boardOneIn)) {
    const home = { x: view.hq.cellX, y: view.hq.cellY };
    debug("gives_up_board");
    if (arrivedAt(cell, home)) return { command: { type: 11, firmId }, telemetry };   // ACTIVATE_EVAC
    if (reachable(state, cell, home)) return { command: { type: 20, agentId: agent.id, cellX: home.x, cellY: home.y }, telemetry };
  }

  // ── Aggressive temperaments raid a visible rival HQ when work is thin ──
  if (personality.raidThreshold > 0 && view.visibleRivalHqs.length) {
    const target = view.visibleRivalHqs[0];
    const goal = { x: target.cellX, y: target.cellY };
    if (!arrivedAt(cell, goal) && reachable(state, cell, goal)
      && ((agent.route ?? []).length === 0 || (agent.routeIdx ?? 0) >= agent.route.length)) {
      debug("raiding", { targetFirmId: target.firmId });
      return { command: { type: 20, agentId: agent.id, cellX: goal.x, cellY: goal.y }, telemetry };
    }
  }

  debug("idle");
  return { command: null, telemetry };
}

// Whether somebody can step out of his own HQ: no patrol by the door, as for a landing (S05), and
// not a district where whoever is seen is taken. Without this a man was bought out and caught
// again on the doorstep, 26 times in a row, until the cache was empty.
function doorIsClear(state, hq, rules) {
  return heatBandFor(state.districts[districtAt(state, hq.cellX, hq.cellY)]?.heat ?? 0, rules.detection) === 0
    && state.patrols.every((p) => Math.abs(p.x - hq.cellX) + Math.abs(p.y - hq.cellY) >= rules.hq.dropZoneMinClearRadius);
}

// Where somebody who is burned goes to cool down, or null when he is there or on his way: no
// facility reacts to him, no guard and no camera is looking, and the district is not locked
// down, for there nobody cools (decayDetection). With the whole city locked down he hides.
function waitingPlace(state, agent, cell, rules) {
  const { radius } = rules.security.alarm;
  const heatAt = (x, y) => state.districts[districtAt(state, x, y)]?.heat ?? 0;
  const quiet = (x, y) => state.sites.every((s) => Math.max(Math.abs(s.cellX - x), Math.abs(s.cellY - y)) > radius);
  const cools = (x, y) => heatAt(x, y) < rules.detection.heat.checkpointsActiveAt && quiet(x, y);
  const unseen = (x, y) => perceivedBy(state, rules.detection, rules.agents,
    { ...agent, x: cellToWorld(x), y: cellToWorld(y), targetX: cellToWorld(x), moveProgress: 0 }, heatAt(x, y)) === null;
  const walking = agent.routeIdx < agent.route.length;
  const end = walking ? agent.route.at(-1) : cell;
  for (const fits of [cools, quiet]) {
    if (fits(end.x, end.y) && (walking || unseen(cell.x, cell.y))) return null;
    const from = fits(cell.x, cell.y) ? end : cell;
    const to = nearestStandableCell(state, from.x, from.y, { from: 1,
      accept: (x, y) => fits(x, y) && unseen(x, y) && reachable(state, cell, { x, y }) });
    if (to) return to;
  }
  return null;
}

// "Arrived" must tolerate a cell of slop. Demanding an exact match made the AI
// re-order a move to the square it was already standing on, every cadence tick
// — 1324 `move:no_route` rejections in a single 12k-tick world-day. The
// rejection log is what found it; the game looked fine from the outside.
function arrivedAt(here, target) {
  return Math.abs(here.x - target.x) + Math.abs(here.y - target.y) <= 1;
}

// Can this agent actually get there? An unreachable objective is a contract
// the AI should give up, not one it should walk at forever.
function reachable(state, here, target) {
  if (arrivedAt(here, target)) return true;
  return findPath(state.map, here.x, here.y, target.x, target.y).length > 0;
}

// The scheduler: each Firm decides once in `decisionCadence` ticks on the whole, at no beat, or
// whoever watched it walk could tell it by the beat (D68).
//
// RETURNS THE EVENTS IT CAUSED. Each apply() starts a fresh event list, so a
// caller that only reads the state afterwards sees the LAST command's events
// and silently loses the rest. The first harness run reported `accepted: 0`
// beside completed contracts and rising tiers for exactly this reason — the
// game was fine, the instrument was under-reporting. Anything driving the AI
// must consume these.
export function stepAiFirms(state, rules, applyFn) {
  let next = state;
  const events = [];
  const cadence = rules.ai_firms.decisionCadence ?? 10;
  for (const firm of state.firms) {
    if (!firm.isAi) continue;
    if (!throws(next, FOR_AN_ORDER + firm.id, cadence)) continue;
    const { command, telemetry } = aiDecide(next, firm.id, rules);
    for (const t of telemetry) events.push(t);
    if (!command) continue;
    next = applyFn(next, command);
    for (const e of next.events) events.push(e);
  }
  return { state: next, events };
}
