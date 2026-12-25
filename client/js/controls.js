// client/js/controls.js — which control is there, and what its press sends (PL-0b,
// S12). Pure: views in, decisions out.
//
// THE VIEW DECIDES. A control is offered from what the engine sent; where the engine
// refuses all the same, the refusal is shown as a sentence (hand.js, rejectionKey).

import { TRAIT_KEYS, HEAT_KEYS } from "./models.js";
import { armedAgent, hostilePress } from "./hand.js";

const CMD_CANCEL_EVAC = 12, CMD_RESCUE = 31, CMD_CAPTURE = 32, CMD_ABANDON = 41;
const STATE_DOWNED = 2, BEACON_UP = 1, STAGE_RETURN = 3;
const TICKS_PER_SECOND = 10;

const cell = (v) => Math.floor(v / 256);
const beside = (a, b) => Math.abs(cell(a.x) - cell(b.x)) + Math.abs(cell(a.y) - cell(b.y)) <= 1;
const downedBeside = (view, people) => {
  const actor = armedAgent(view);
  const target = actor && (people ?? []).find((p) => p.state === STATE_DOWNED && beside(actor, p));
  return target ? { agentId: actor.id, targetAgentId: target.id } : null;
};

// ── Somebody lying in the street ───────────────────────────────────────────
export function rescueCommand(view) {
  const pair = downedBeside(view, view?.agents);
  return pair && { type: CMD_RESCUE, ...pair };
}
export function captureCommand(view) {
  const pair = downedBeside(view, view?.rivals);
  return pair && { type: CMD_CAPTURE, ...pair };
}
export function capturePress(view, armed, now) {
  return hostilePress(view, "capture", "hand.warnFire", captureCommand(view), armed, now);
}

// ── The beacon ─────────────────────────────────────────────────────────────
// Not in an emergency: there the clock is the way out, and nothing is left to hold.
export function cancelEvacCommand(view, firmId) {
  return view?.hq?.evacActive === BEACON_UP ? { type: CMD_CANCEL_EVAC, firmId } : null;
}

// ── Giving a job up ────────────────────────────────────────────────────────
// Not for three jobs the engine takes back badly (Q115): one a rival is racing for
// stops for him too, a recovery may go to another Firm, and goods in hand stay there.
export function abandonCommand(view, contractId) {
  const job = (view?.active ?? []).find((c) => c.id === contractId);
  const holder = (view?.agents ?? []).find((a) => a.contractIds?.includes(contractId));
  if (!job || !holder || job.contested || job.recovery) return null;
  if (holder.carryKind && job.stage === STAGE_RETURN) return null;
  return { type: CMD_ABANDON, agentId: holder.id, contractId };
}

// ── What the engine says and nobody was told ───────────────────────────────
const clock = (ticks) => {
  const s = Math.ceil(Math.max(0, ticks) / TICKS_PER_SECOND);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function raidLine(view) {
  const raid = view?.raid;
  if (!raid) return null;
  return raid.state === 0
    ? { key: "raid.warning", args: [clock(raid.ticksToDispatch)] }
    : { key: "raid.inbound", args: [clock(raid.ticksLeft)] };
}

// Newest first: the one that lasts longest.
export function pactRows(view) {
  return (view?.pacts ?? []).map((p) => ({ firmId: p.withFirmId, left: clock(p.expiresTick - view.tick), ticks: p.expiresTick }))
    .sort((a, b) => b.ticks - a.ticks || a.firmId - b.firmId);
}

// The compound he is in; else the site he works; else the worst he can see.
export function alarmLine(view) {
  const lead = (view?.agents ?? []).find((a) => a.state === 1);
  const inside = lead?.insideAreaId >= 0 && (view.areas ?? []).find((a) => a.id === lead.insideAreaId);
  if (inside) return inside.alarmStage > 0 ? { key: `alarm.compound${inside.alarmStage}` } : null;
  const ringing = (view?.sites ?? []).filter((s) => s.alarmStage > 0);
  const mine = new Set((view?.active ?? []).flatMap((c) => [c.siteId, c.siteIdB]));
  const [site] = ringing.sort((a, b) => mine.has(b.id) - mine.has(a.id) || b.alarmStage - a.alarmStage || a.id - b.id);
  return site ? { key: `alarm.site${site.alarmStage}` } : null;
}

const ANSWERS = ["standoff.engage", "standoff.withdraw", "standoff.negotiate"];
// `byHand`: the standoff in which drawing, not a button, gave the answer (Q72).
export function standoffAnswer(view, byHand) {
  const { id, myChoice } = view?.standoff ?? {};
  if (!(myChoice >= 0)) return null;
  return byHand === id && myChoice === 0
    ? { choice: myChoice, key: "standoff.byHand", args: [] }
    : { choice: myChoice, key: "standoff.answered", args: [ANSWERS[myChoice]] };
}

// The districts that are hot, for the splash. From the view and not from
// `briefing.news`: that is written once, at the welcome, and is old after a sortie.
// Its two counts are on the splash already.
export function hotDistricts(view, most = 5) {
  return (view?.districts ?? []).filter((d) => d.heatBand > 0)
    .sort((a, b) => b.heatBand - a.heatBand || a.id - b.id).slice(0, most)
    .map((d) => [TRAIT_KEYS[d.trait], HEAT_KEYS[d.heatBand]]);
}

export function contestedLine({ contested, rivals }) {
  if (!contested) return null;
  return rivals > 0 ? { key: "board.contestedBy", args: [rivals] } : { key: "board.contested", args: [] };
}

// A curated name, or his number in the player's language (which name a Firm should
// have is Q106).
export function firmLabel(content, view, firmId, t) {
  const nameId = [view?.firm, ...(view?.firms ?? [])].find((f) => f?.id === firmId)?.nameId;
  return content?.firms?.firms?.find((f) => f.id === nameId)?.name ?? t("firm.numbered", firmId);
}

// ── What happened to his city while he looked away ─────────────────────────
// Above everything else on the splash, until he lands again.
export function sortieLostLines(briefing, t) {
  return briefing?.sortieLost ? [t("splash.sortieLost"), ""] : [];
}

// The season's own message comes before the welcome that says which Firm he has now, so
// the name is there a moment later than the rest.
export function newSeasonLines(rotated, content, view, firmId, t) {
  return [
    t("season.rotated", rotated.closed.season), "",
    t("season.carried"),
    ...(view ? [t("season.newFirm", firmLabel(content, view, firmId, t))] : []), "",
  ];
}
