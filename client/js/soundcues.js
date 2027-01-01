// client/js/soundcues.js — what happened, as the names of sounds (CF-5, S15). Pure: two
// views and the events between them in, a list of cues out.
//
// NOTHING UNSEEN IS HEARD. Every cue belongs to somebody the view holds, or to an event
// that concerns this Firm. A cue of somebody carries his key and the scene says where he
// is drawn; nobody drawn, nothing heard. No cue asks whose Firm a rival is (D68).

const DOWNED = 2;
const LONGEST_GAP = 20;                  // ticks: longer is a pause or another city
const SHOTS = ["suppress", "shot.stun", "shot.sidearm"];     // by item slot

// Everybody on foot in this view, by the keys the scene draws them under.
// `gain`: his share of a full step; a rival's stance is not in the view, so there is one for all.
export function walkersIn(view, steps) {
  const lead = view.agents?.find((a) => a.state === 1);
  if (lead?.insideAreaId >= 0) {
    const area = view.areas?.find((a) => a.id === lead.insideAreaId);
    if (!area) return [];
    return [
      { key: `aself:${area.id}`, own: true, gain: steps.stance[lead.stance] ?? 0 },
      ...area.guards.filter((g) => !g.down).map((g) => ({ key: `aguard:${area.id}:${g.id}`, gain: steps.patrol })),
      ...(area.occupants ?? []).filter((o) => o.state !== DOWNED).map((o) => ({ key: `aocc:${area.id}:${o.id}`, gain: steps.others })),
    ];
  }
  return [
    ...(view.agents ?? []).filter((a) => a.state === 1).map((a) => ({ key: `agent:${a.id}`, own: true, gain: steps.stance[a.stance] ?? 0 })),
    ...(view.rivals ?? []).filter((r) => r.state !== DOWNED).map((r) => ({ key: `rival:${r.id}`, gain: steps.others })),
    ...(view.patrols ?? []).filter((p) => !p.disabled).map((p) => ({ key: `patrol:${p.id}`, gain: steps.patrol })),
    ...(view.civilians ?? []).map((c) => ({ key: `civ:${c.id}`, gain: steps.others })),
  ];
}

// A foot comes down half way between two whole steps: there the legs are furthest apart.
export const footfalls = (phase) => Math.floor(phase + 0.5);

// Events that say one thing to the player who gets them.
const TOLD = {
  enteredBuilding: "door", exitedBuilding: "door", areaEntered: "door", areaExited: "door",
  packagePickedUp: "pickup", areaAssetTaken: "pickup", contactSecured: "pickup", cacheLooted: "alert",
  carryDropped: "drop", chargePlanted: "tool", vaultCracked: "tool", siteWorkStarted: "tool",
  junctionCut: "spark", areaSuppressed: "spark", surveillancePass: "good.small",
  contractAccepted: "job.taken", contractCompleted: "job.done", tierUnlocked: "tier", contractFailed: "job.lost",
  contractExpired: "job.lost", contractLost: "job.lost", contractAbandoned: "job.lost", contractAtRisk: "warn", contractContested: "warn",
  itemBought: "bought", coverBought: "bought", heatIntelBought: "bought", upgradeBought: "bought", credentialGained: "bought",
  agentArrested: "captured", agentRescued: "rescued", agentReleased: "rescued", bailPaid: "rescued", agentRedropped: "rescued",
  subdueFailed: "scuffle", agentHurt: "hurt", agentDumped: "alert", accessDenied: "refused",
  standoffBetrayed: "alert", standoffCombat: "alert", pactAgreed: "good.small", pactBroken: "alert",
  handsStarted: "tool", handsStopped: "scuffle", standoffEnded: "standoff.over",
  perimeterAlarm: "alert", raidIncoming: "raid", raidDispatched: "raid", defenceBreached: "alert",
  beamTripped: "alert", areaAlarm: "alert", guestAlarmed: "warn", guestStunned: "spark", protectionEnded: "warn",
  evacStarted: "evac.called", evacCancelled: "evac.off", evacReady: "good.small", firmExtracted: "ship.away",
  raidEnded: "good.small", raidSucceeded: "alert", defenceNoticed: "warn", postContested: "warn", postDeadlocked: "good.small",
  rejected: "refused", serverError: "refused",
};
export const TOLD_EVENTS = Object.keys(TOLD);

const NAMES_A_FIRM = ["firmId", "byFirmId", "againstFirmId", "firmA", "firmB"], NAMES_AN_AGENT = ["agentId", "byAgentId", "targetAgentId"];
// The server sends an event only to whom it concerns; one that names others alone is not
// for these ears whoever sent it.
function concerns(event, firmId, own) {
  const firms = NAMES_A_FIRM.filter((k) => event[k] !== undefined), agents = NAMES_AN_AGENT.filter((k) => event[k] >= 0);
  if (!firms.length && !agents.length) return true;
  return firms.some((k) => event[k] === firmId) || agents.some((k) => own.has(event[k]));
}

function shotCues(e, view, own) {
  const seen = new Map((view.rivals ?? []).map((r) => [r.id, `rival:${r.id}`]));
  for (const id of own) seen.set(id, `agent:${id}`);
  const by = seen.get(e.agentId), at = seen.get(e.targetAgentId), out = [];
  if (by) out.push({ sound: SHOTS[e.slot] ?? SHOTS[2], who: by, shot: own.has(e.agentId) });
  // Where it lands: on somebody in the view, or on the ground a seen shooter aimed at.
  const place = at ? { who: at } : by && !(e.targetAgentId >= 0) ? { x: e.cellX + 0.5, z: e.cellY + 0.5 } : null;
  if (place && e.slot !== 0) out.push({ sound: e.hit ? (e.slot === 1 ? "hit.stun" : "hit") : "miss", ...place });
  return out;
}

// What can be told from two views: whoever is in both, and changed.
function changes(prev, view) {
  const out = [], was = (list, id) => (list ?? []).find((o) => o.id === id);
  const inside = view.agents?.find((a) => a.state === 1)?.insideAreaId ?? -1;
  for (const [kind, now, before] of [["agent", view.agents, prev.agents], ["rival", view.rivals, prev.rivals]]) {
    for (const a of now ?? []) {
      const b = was(before, a.id), who = kind === "agent" && inside >= 0 ? `aself:${inside}` : `${kind}:${a.id}`;
      if (!b) continue;
      if (a.state === DOWNED && b.state !== DOWNED) out.push({ sound: "fall", who });
      else if (a.state === 1 && b.state === 1 && !!a.drawn !== !!b.drawn) out.push({ sound: a.drawn ? "draw" : "holster", who });
      if (kind === "agent" && a.detection !== b.detection) out.push({ sound: ["unseen", "noticed", "burned"][a.detection] });
    }
  }
  for (const p of view.patrols ?? []) if (p.disabled && was(prev.patrols, p.id)?.disabled === 0) out.push({ sound: "stunned", who: `patrol:${p.id}` });
  for (const area of view.areas ?? []) {
    const before = was(prev.areas, area.id);
    for (const g of area.guards) if (g.down && was(before?.guards, g.id)?.down === 0) out.push({ sound: "fall", who: `aguard:${area.id}:${g.id}` });
  }
  if (view.standoff && prev.standoff?.id !== view.standoff.id) out.push({ sound: "standoff" });
  return out;
}

// → [{ sound, who | x, z | nothing: heard in the middle }]
export function cuesFor(prev, view, events, firmId) {
  const own = new Set((view.agents ?? []).map((a) => a.id)), out = [];
  const same = prev && prev.worldSeed === view.worldSeed && view.tick >= prev.tick && view.tick - prev.tick <= LONGEST_GAP;
  if (same) out.push(...changes(prev, view));
  for (const e of events ?? []) {
    if (e.type === "shotFired") { out.push(...shotCues(e, view, own)); continue; }
    if (!concerns(e, firmId, own)) continue;
    if (e.type === "cacheLooted" && e.byFirmId === firmId) out.push({ sound: "good.small" });
    else if (e.type === "agentCaptured") out.push({ sound: e.firmId === firmId ? "captured" : "good.small" });
    else if (TOLD[e.type]) out.push({ sound: TOLD[e.type] });
  }
  return out;
}
