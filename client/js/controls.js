// client/js/controls.js — which control is there, and what its press sends (PL-0b,
// S12). Pure: views in, decisions out.
//
// THE VIEW DECIDES. A control is offered from what the engine sent; where the engine
// refuses all the same, the refusal is shown as a sentence (hand.js, rejectionKey).

import { TRAIT_KEYS, HEAT_KEYS, areaView, clock, ownAgent } from "./models.js";
import { armedAgent, hostilePress, hostileStep } from "./hand.js";

const CMD_CANCEL_EVAC = 12, CMD_RESCUE = 31, CMD_CAPTURE = 32, CMD_ABANDON = 41, CMD_SURRENDER = 49;
const STATE_DOWNED = 2, BEACON_UP = 1;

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

// ── He lies there himself (Q163) ───────────────────────────────────────────
// Instead of his gait and his weapons, which do nothing then.
export function downPanel(view, short = false) {
  const lying = ownAgent(view)?.lying;
  return lying ? { key: `${lying.held ? "down.held" : "down.left"}${short ? "Short" : ""}`, args: [clock(lying.left)], canSurrender: !!lying.canSurrender } : null;
}
// Another of his men, while he plays this one.
export function downLine(view, short = false) {
  const man = (view?.agents ?? []).find((a) => a.lying && a !== ownAgent(view));
  return man ? { key: short ? "down.manShort" : "down.man", args: [clock(man.lying.left)] } : null;
}
// Custody cannot be taken back, so it takes two presses.
export function surrenderPress(view, armed, now) {
  const him = ownAgent(view);
  if (!him?.lying?.canSurrender) return { command: null, armed: null };
  const step = hostileStep(armed, "surrender", 1, now);
  return { command: step.go ? { type: CMD_SURRENDER, agentId: him.id } : null, armed: step.armed };
}

// ── The beacon ─────────────────────────────────────────────────────────────
// Not in an emergency: there the clock is the way out, and nothing is left to hold.
export function cancelEvacCommand(view, firmId) {
  return view?.hq?.evacActive === BEACON_UP ? { type: CMD_CANCEL_EVAC, firmId } : null;
}

// ── Giving a job up ────────────────────────────────────────────────────────
// Any running job (Q115). A rival racing for it goes on, a recovery is on the board
// again, and goods in hand fall.
export function abandonCommand(view, contractId) {
  const job = (view?.active ?? []).find((c) => c.id === contractId);
  const holder = (view?.agents ?? []).find((a) => a.contractIds?.includes(contractId));
  return job && holder ? { type: CMD_ABANDON, agentId: holder.id, contractId } : null;
}

// ── What the engine says and nobody was told ───────────────────────────────

// `short`: where the stack over the radar is narrow and low, so that all of them have room.
export function raidLine(view, short = false) {
  const raid = view?.raid;
  if (!raid) return null;
  return raid.state === 0
    ? { key: short ? "raid.warningShort" : "raid.warning", args: [clock(raid.ticksToDispatch)] }
    : { key: short ? "raid.inboundShort" : "raid.inbound", args: [clock(raid.ticksLeft)] };
}
// What goes on at the door while he is in a house and sees a room instead of the street (IN-5, S15). Out of the view
// alone, and so no more than the radar has; the worst comes first. A shot is over in a tick and is told for a while.
export const AT_DOOR = 5;
const SHOT_TICKS = 40;
export function createDoorWatch() {
  let shotAt = -Infinity;
  return (view, events = []) => {
    const him = view?.inside && (view.agents ?? []).find((a) => a.id === view.inside.agentId);
    if (!him) { shotAt = -Infinity; return null; }
    const x = him.x >> 8, y = him.y >> 8, near = (cx, cy) => Math.abs(cx - x) + Math.abs(cy - y) <= AT_DOOR;
    if (events.some((e) => e.type === "shotFired" && (near(e.cellX, e.cellY) || near(e.fromX >> 8, e.fromY >> 8)))) shotAt = view.tick;
    if (view.tick - shotAt < SHOT_TICKS) return { key: "outside.shots" };
    const patrols = (view.patrols ?? []).filter((p) => !p.disabled && near(p.x, p.y));
    if (patrols.some((p) => p.alerted)) return { key: "outside.alert" };
    if ((view.rivals ?? []).some((r) => r.state === 1 && near(r.x >> 8, r.y >> 8))) return { key: "outside.rival" };
    return patrols.length ? { key: "outside.patrol" } : null;
  };
}

// The pact that lasts longest, and how many more. In short without the name: FIRMS has it.
export function pactLine(view, nameOf, short = false) {
  const [pact, ...more] = pactRows(view);
  if (!pact) return null;
  const [one, several] = short ? ["hud.pactShort", "hud.pactShortMore"] : ["hud.pact", "hud.pactMore"];
  return { key: more.length ? several : one, args: [nameOf(pact.firmId), pact.left, more.length] };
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

// An alarm is told when it goes up. The engine's events for it name no Firm, so they reach
// nobody; this goes by the view, which has the stage of every site he can see. It cannot
// say whether an alarm is new or only new to him, and so the words do not either.
const FORGET_TICKS = 600;                // a site at the edge of his sight comes and goes
export function createAlarmWatch() {
  const told = new Map();                // site -> { stage, tick }
  let city = null;
  return (view) => {
    if (view.worldSeed !== city) { told.clear(); city = view.worldSeed; }
    const mine = new Set((view.active ?? []).flatMap((c) => [c.siteId, c.siteIdB])), out = [];
    for (const site of view.sites ?? []) {
      const { id, alarmStage: stage } = site;
      const was = told.get(id);
      if (!stage) { if (was && view.tick - was.tick > FORGET_TICKS) told.delete(id); continue; }
      if (!was) out.push({ key: mine.has(id) ? "toast.alarmOnJob" : "toast.alarmRaised", site, alarm: true });
      else if (stage > was.stage) out.push({ key: "toast.alarmEscalated", site, alarm: true });
      told.set(id, { stage, tick: view.tick });
    }
    return out;
  };
}

// The place he is in opens or shuts (D104), by the hours that are on everybody's wall. What he found when he came in is no news.
export function createHoursWatch() {
  let was = null;
  return (view) => {
    const site = areaView(view)?.area.siteId, open = (view.sites ?? []).find((s) => s.id === site)?.open ?? -1, before = was;
    was = open < 0 ? null : { city: view.worldSeed, site, open };
    return was && before?.city === was.city && before.site === site && before.open !== open ? { key: open ? "toast.opensHere" : "toast.shutsHere" } : null;
  };
}

const ANSWERS = ["standoff.engage", "standoff.withdraw", "standoff.negotiate"];
// `byHand`: the standoff in which drawing, not a button, gave the answer (Q72).
export function standoffAnswer(view, byHand) {
  const { id, myChoice } = view?.standoff ?? {};
  if (!(myChoice >= 0)) return null;
  if (byHand !== id && myChoice === 0) return { choice: myChoice, key: "standoff.engaged", args: [] };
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
// That a new era comes (Q185). `until` counts on the page's own steady clock, as `now` does (session.js). A day is the
// operator's day wherever it is read, an hour is the reader's.
export function newEraLine(era, now, t, language, timeZone = undefined) {
  if (!era || now >= era.until) return "";
  const tongue = language === "en" ? "en-GB" : language, zone = era.isDay ? "UTC" : timeZone;
  const parts = (what) => new Intl.DateTimeFormat(tongue, { ...what, timeZone: zone }).format(new Date(era.at));
  const day = parts({ weekday: "long", day: "numeric", month: "long" });
  return era.isDay ? t("splash.newEraDay", day) : t("splash.newEraHour", day, parts({ hour: "2-digit", minute: "2-digit", timeZoneName: "short" }));
}

// Above everything else on the splash, until he lands again.
export function sortieLostLines(briefing, t) {
  return briefing?.sortieLost ? [t("splash.sortieLost"), ""] : [];
}

// His Firm is another than when he was last here (session.js).
export function firmNewsLines(news, name, t) {
  return news ? [t(news === "season" ? "season.newFirm" : "firm.released", name), ""] : [];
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
