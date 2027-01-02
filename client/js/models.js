// client/js/models.js — pure view-model helpers (S12).
//
// Kept free of the DOM so they can be unit-tested without a browser. The thin
// DOM layer in main.js reads these; nothing here touches an element.

export const STANCES = [
  { id: 0, key: "hud.stance.sneak" },
  { id: 1, key: "hud.stance.move" },
  { id: 2, key: "hud.stance.hurry" },
];

export const DETECTION_KEYS = ["hud.detection.unseen", "hud.detection.noticed", "hud.detection.burned"];
const DETECTION_CLASS = ["unseen", "noticed", "burned"];
// What the pill says of him: on his feet it is who has seen him, else that he is not.
export function statePill(agent) {
  if (agent.state === 2) return { key: "hud.detection.down", cls: "burned" };
  if (agent.state === 3) return { key: "hud.detection.held", cls: "burned" };
  const d = agent.detection ?? 0;
  return { key: DETECTION_KEYS[d], cls: DETECTION_CLASS[d] };
}
export const HEAT_KEYS = ["hud.heat.calm", "hud.heat.tense", "hud.heat.lockdown"];
export const HEAT_CLASS = ["calm", "tense", "lockdown"];
export const CONTRACT_KEYS = [
  "contract.courier", "contract.surveillance", "contract.extraction",
  "contract.sabotage", "contract.acquisition", "contract.defend",
];

export function ownAgent(view) {
  if (!view?.agents) return null;
  // Whom he plays is said by the engine (S05): with two in the field it is the one at work.
  return view.agents.find((a) => a.id === view.leadId) ?? view.agents.find((a) => a.state === 1) ?? view.agents[0] ?? null;
}

// D20: the band is what a player normally sees; the exact number appears only
// when they have bought intel, and then it is worth showing prominently.
export function heatDisplay(view, districtId) {
  const d = view?.districts?.find((x) => x.id === districtId);
  if (!d) return { band: 0, exact: null };
  return { band: d.heatBand, exact: d.heat >= 0 ? d.heat : null };
}

// Which district a cell is of. The page is told with the welcome, and has it on every view
// (session.js). Without that map it is the nearest core, which beside a border is now and then
// the neighbour's: 108 of the 4096 cells of city 4711.
export function districtUnder(view, cellX, cellY) {
  if (!view?.districts?.length) return null;
  const mine = view.districtOwner?.[cellY * view.size + cellX];
  if (mine !== undefined) return view.districts.find((d) => d.id === mine) ?? null;
  let best = null, bestD = Infinity;
  for (const d of view.districts) {
    const dist = Math.abs(d.coreX - cellX) + Math.abs(d.coreY - cellY);
    if (dist < bestD) { bestD = dist; best = d; }
  }
  return best;
}

// A man in custody is fetched, not extracted: the same machine, another word.
const kindKeyOf = (c) => (c.recovery ? "contract.recovery" : CONTRACT_KEYS[c.kind] ?? "contract.courier");

// The board as rows the UI can render directly, teaser included and marked.
export function boardRows(view) {
  if (!view?.board) return [];
  const rows = view.board.contracts.map((c) => ({
    id: c.id, kindKey: kindKeyOf(c), owed: !!c.recovery,
    tier: c.tier, reward: c.reward, accepted: !!c.acceptedByMe, locked: false,
    contested: !!c.contested, rivals: c.rivals | 0,
  }));
  if (view.board.teaser) {
    rows.push({
      id: view.board.teaser.id, kindKey: CONTRACT_KEYS[view.board.teaser.kind],
      tier: view.board.teaser.tier, reward: view.board.teaser.reward,
      accepted: false, locked: true,
    });
  }
  return rows;
}

const STAGE_KEYS = [
  "stage.offered", "stage.travel", "stage.work", "stage.return", "stage.done", "stage.failed",
];

// What the player is currently carrying, and where it wants them to go.
export function activeRows(view) {
  return (view?.active ?? []).map((c) => ({
    id: c.id,
    kindKey: kindKeyOf(c),
    tier: c.tier, reward: c.reward,
    contested: !!c.contested, rivals: c.rivals | 0,
    stageKey: c.handsFull ? "stage.handsFull" : STAGE_KEYS[c.stage] ?? "stage.travel",
    atRisk: (c.graceTicks ?? 0) > 0,
    // Work-stage progress, 0..1. Every contract type now has time-on-site, so
    // without this the player stands still for up to 90 seconds with nothing
    // moving on screen — indistinguishable from a hung game.
    working: (c.stageTarget ?? 0) > 0,
    progress: (c.stageTarget ?? 0) > 0
      ? Math.max(0, Math.min(1, (c.stageTicks ?? 0) / c.stageTarget))
      : 0,
    legsDone: c.legsDone ?? 0,
  }));
}

// Which sites matter to this player right now, and why. The diorama and the
// minimap both read this so they can never disagree about what is highlighted.
export function siteRoles(view) {
  const roles = new Map();
  for (const c of view?.board?.contracts ?? []) {
    if (c.siteId >= 0) roles.set(c.siteId, "offered");
    if (c.siteIdB >= 0 && !roles.has(c.siteIdB)) roles.set(c.siteIdB, "offered");
  }
  // Active beats offered: the job you took outranks the ones you were shown.
  for (const c of view?.active ?? []) {
    if (c.siteId >= 0) roles.set(c.siteId, "active");
    if (c.siteIdB >= 0) roles.set(c.siteIdB, "active");
  }
  return roles;
}

// The job at hand: the first he can go on with. With his hands full it is the one whose
// goods he has (Q133). Banner, beacon and arrow all speak of this one.
// In a compound it is the one that is done there.
export function jobAtHand(view) {
  const jobs = view?.active ?? [];
  return jobInside(view) ?? jobs.find((c) => !c.handsFull) ?? jobs[0] ?? null;
}

// ── In a compound: where he is wanted ──────────────────────────────────────
// The line at the top, the ring and the arrow all ask `goalInside`, so none of them can send him elsewhere than the others.
const WATCH = 1, FETCH = 2, STAGE_RETURN = 3, GOODS_FROM_HERE = 7;
const isInside = (view) => ownAgent(view)?.insideAreaId >= 0;
// In a house or a compound nothing of the street is in his reach (S17, engine/street.js).
const isIndoors = (agent) => agent.state === 4 || agent.insideBuildingId >= 0 || agent.insideAreaId >= 0;
// The job of his that is done in the compound he is in and is not done yet. To watch the place comes first: it is done with whatever he has in his hands.
function jobInside(view) {
  if (!isInside(view)) return null;
  const site = areaView(view)?.area.siteId;
  const here = (view.active ?? []).filter((c) => (c.kind === WATCH || c.kind === FETCH) && c.stage < STAGE_RETURN && !c.recovery && !c.handsFull && (site === undefined || c.siteId === site));
  return here.find((c) => c.kind === WATCH) ?? here[0] ?? null;
}
export const isWatching = (view) => jobInside(view)?.kind === WATCH;
const wantsRing = (view, job) => !!job && (job.kind === WATCH || ownAgent(view).carryKind !== GOODS_FROM_HERE);
// { at: "ring" or "door", x, y, there: he is at the ring }, in cells of the compound; null outside.
export function goalInside(view) {
  const inside = areaView(view);
  if (!inside) return null;
  const { area, self } = inside, far = ({ x, y }) => Math.abs(x - self.areaCol) + Math.abs(y - self.areaRow);
  if (wantsRing(view, jobInside(view))) {
    const { x, y } = area.objective;
    return { at: "ring", x, y, there: Math.max(Math.abs(x - self.areaCol), Math.abs(y - self.areaRow)) <= 1 };
  }
  const [door] = [...(area.doors ?? [])].sort((a, b) => far(a) - far(b) || a.x - b.x);
  return door ? { at: "door", x: door.x, y: door.y, there: false } : null;
}
function hintInside(view) {
  const job = jobInside(view);
  if (!wantsRing(view, job)) return "banner.getOut";
  return job.kind === WATCH && (goalInside(view)?.there ?? true) ? "banner.hold" : "banner.fetch";
}

// By which key one of his is drawn: in a compound everybody has one of his own (scene.js). Whoever asks where he is in the picture asks here.
export function figureKey(view, agentId) {
  const inside = areaView(view);
  return inside?.self.id === agentId ? `aself:${inside.area.id}` : `agent:${agentId}`;
}

// The single cell the player should be heading for, if any.
export function objectiveCell(view) {
  return objectiveFor(view, jobAtHand(view));
}

// Direction and distance to an off-screen objective, so the player is never
// left hunting for it. Angle is screen-space radians, 0 = right.
export function objectiveBearing(view, fromCellX, fromCellY) {
  const target = objectiveCell(view);
  if (!target) return null;
  const dx = target.cellX - fromCellX;
  const dy = target.cellY - fromCellY;
  const distance = Math.abs(dx) + Math.abs(dy);
  return { dx, dy, distance, angle: Math.atan2(dy, dx), cellX: target.cellX, cellY: target.cellY };
}

// Where a running job wants the operative. The engine says it (contracts.js, goalCellOf): the
// page once worked it out for itself, and sent him home with what belonged somewhere else.
export function objectiveFor(view, contract) {
  if (!view || !contract || !(contract.goalX >= 0)) return null;
  return { cellX: contract.goalX, cellY: contract.goalY };
}

const EVAC_NOTES = { away: "evac.paused", indoors: "evac.pausedIndoors" };
export function evacDisplay(view) {
  const hq = view?.hq;
  if (!hq || !hq.evacActive) return null;
  const emergency = hq.evacActive === 2;
  return {
    seconds: Math.max(0, Math.ceil(hq.evacTicks / 10)),
    paused: !!hq.evacPaused,
    emergency,
    noteKey: emergency ? "evac.emergency" : EVAC_NOTES[hq.evacPausedWhy] ?? "evac.hold",
  };
}

// Minutes and seconds of a clock that runs down.
export const clock = (ticks) => {
  const s = Math.ceil(Math.max(0, ticks) / 10);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// PLAYTEST 3 (finding 4): a burned operative must be TOLD where the re-spray
// is, not left to remember which building was the cover shop. Pure decision:
// burned -> the nearest cover shop by walking distance; any other state ->
// null. The minimap and the diorama both draw exactly what this returns, so
// the ping and the in-world target can never point at different shops.
export function burnedGuidance(view) {
  const agent = ownAgent(view);
  if (!agent || agent.detection !== 2) return null;
  const hx = Math.floor(agent.x / 256), hy = Math.floor(agent.y / 256);
  let best = null, bestD = Infinity;
  for (const b of view?.buildings ?? []) {
    if (buildingRole(b.kind) !== "coverShop") continue;
    const d = Math.abs(b.cellX - hx) + Math.abs(b.cellY - hy);
    if (d < bestD) { bestD = d; best = b; }
  }
  if (!best) return null;
  return { buildingId: best.id, cellX: best.cellX, cellY: best.cellY, distance: bestD };
}

// PLAYTEST 13 (finding 2): "Agent captured. When what?" — the honest answer was
// nothing. The operative vanished into a Holding Site, the HUD kept rendering a
// world with no one in it, and every option the game actually offers lived
// somewhere the player had no reason to look. Not one line of this is a new
// mechanic: bail (CMD_PAY_BAIL) and the D51 fold-with-nobody-left have both
// existed for months and neither was ever mentioned on screen.
//
// `heldOwn` on each holding site is likewise not new — the view has carried
// "your people are in THAT building" since M4 and no surface read it.
export function captureSituation(view) {
  if (!view) return null;
  const held = (view.agents ?? []).filter((a) => a.state === 3);
  if (!held.length) return null;
  // Still have someone on their feet? Then this is a setback, not a crisis —
  // the overlay is for the moment the sortie has stopped, and stealing the
  // screen from a player who is still playing would be its own defect.
  const active = (view.agents ?? []).some((a) => a.state === 1);
  if (active) return null;
  const site = (view.holdingSites ?? []).find((h) => (h.heldOwn ?? []).length > 0) ?? null;
  const cost = view.bailCost | 0;
  return {
    heldCount: held.length,
    cellX: site?.cellX ?? -1,
    cellY: site?.cellY ?? -1,
    bailCost: cost,
    // The engine's own affordability rule (combat.js bailQuote): a zero cost is
    // refused, which is what a broke Firm gets.
    canBail: cost > 0 && cost <= (view.bank ?? 0),
    // Q48: BRING IN ANOTHER AGENT, without leaving the field. Costs standing
    // and keeps the cache at risk; folding banks the cache and ends the sortie.
    // That is the whole choice, and it is why both are offered side by side.
    canRedrop: !!view.hq && !view.hq.evacActive && (view.redropCost | 0) > 0,
    redropCost: view.redropCost | 0,
    // D51: folding up with everyone in custody is explicitly allowed, and the
    // prisoner becomes a recovery job waiting on the next drop-in — the same
    // job a redrop puts on the board immediately.
    canPullOut: !!view.hq && !view.hq.evacActive,
    evacRunning: !!view.hq?.evacActive,
    patrolAtDoor: patrolAtDoor(view),
    hotAtDoor: hotAtDoor(view),
  };
}

// Q176: whoever is bought out steps out at his HQ, and a patrol there takes him again. As far off
// as an AI Firm wants it before it pays (`dropZoneMinClearRadius` in data/hq.json, a test holds
// them together); the HQ sees further than that, so this tells nothing that is not in the view.
export const DOOR_CLEAR = 8;
const patrolAtDoor = ({ hq, patrols }) => !!hq && (patrols ?? []).some((p) => !p.disabled
  && Math.abs(p.x - hq.cellX) + Math.abs(p.y - hq.cellY) < DOOR_CLEAR);

// The other reason for which an AI Firm waits: a district where patrols take whoever is burned
// (`arrest.burnedAtHeat` in data/detection.json). The view says a lockdown to everybody; that a
// tense district has come this far it says only to a Firm that has paid for the number (D20).
export const TOO_HOT = 3;
const LOCKDOWN = 2;
function hotAtDoor(view) {
  const district = view.hq && districtUnder(view, view.hq.cellX, view.hq.cellY);
  return !!district && (district.heatBand === LOCKDOWN || district.heat >= TOO_HOT);
}

// PLAYTEST 13 (finding 1): "shouldn't re-spray shops be visible on the map as a
// place of interest all the time?" They should. Until now a cover shop appeared
// on the radar ONLY while you were burned — which is the one moment you have no
// time to plan a route to one. A shop is civic infrastructure: everybody knows
// where it is, the whole building list already crosses the wire unfiltered, and
// hiding it taught the player nothing except that the radar is unreliable.
//
// `burnedGuidance` above stays exactly as it was and keeps its pulse: the
// standing marks say "these exist", the pulse says "go to THAT one, now".
export function coverShops(view) {
  return (view?.buildings ?? [])
    .filter((b) => buildingRole(b.kind) === "coverShop")
    .map((b) => ({ id: b.id, cellX: b.cellX, cellY: b.cellY }));
}

// PLAYTEST 3 (finding 2): pin up to three ACCEPTED contracts so their targets
// carry an extra ring on the radar and in the world. Resolution goes through
// objectiveFor, so a pinned ring follows the contract to its return leg
// rather than pointing at a site the player is already done with. Stale ids
// (completed, expired, abandoned) simply stop resolving — no cleanup pass.
export const MAX_PINS = 3;
export function pinnedCells(view, pinnedIds) {
  if (!view || !pinnedIds) return [];
  const out = [];
  for (const c of view.active ?? []) {
    if (!pinnedIds.has(c.id)) continue;
    const cell = objectiveFor(view, c);
    if (cell) out.push({ id: c.id, cellX: cell.cellX, cellY: cell.cellY });
    if (out.length >= MAX_PINS) break;
  }
  return out;
}

// The debrief, as label/value rows the screen can print directly. Kept here so
// the payoff screen is testable without a browser.
export function debriefRows(debrief, ledger) {
  if (!debrief) return [];
  const rows = [
    ["debrief.resources", String(debrief.banked ?? 0)],
    ["debrief.contracts", String(debrief.contractsCompleted ?? 0)],
    ["debrief.recognition", String(debrief.recognition ?? 0)],
    ["debrief.hqIntact", debrief.emergency ? "common.no" : "common.yes"],
  ];
  if (ledger) {
    rows.push(["debrief.bank", String(ledger.bank ?? 0)]);
    rows.push(["board.tier", String(ledger.tierUnlocked ?? 1)]);
  }
  return rows;
}

// A reputation bar that reads at a glance: ten cells, filled proportionally.
export function reputationBar(value, max = 40) {
  const filled = Math.max(0, Math.min(10, Math.round((value / max) * 10)));
  return "█".repeat(filled) + "░".repeat(10 - filled);
}

export const TRAIT_KEYS = [
  "trait.industrial", "trait.residential", "trait.commercial",
  "trait.government", "trait.research", "trait.port",
];

// Districts ranked the way a player would choose: most work first, then
// coolest. The same ordering D37 uses for the auto-pick, so the highlighted
// zone and the top of the list agree.
export function districtChoices(districts) {
  return [...(districts ?? [])]
    .map((d) => ({
      ...d,
      traitKey: TRAIT_KEYS[d.trait] ?? "trait.industrial",
      heatKey: HEAT_KEYS[d.heatBand ?? 0],
    }))
    .sort((a, b) => (b.contracts - a.contracts) || (a.heatBand - b.heatBand) || (a.id - b.id));
}

export const BUILDING_KIND = { SAFEHOUSE: 0, MARKET: 1, COVERSHOP: 2, CUBBY: 3 };

// What conversation or catalogue this building is offering right now. Mirrors
// engine/buildings.js payloadFor — an informant goes quiet in a locked-down
// district, and the client must show that rather than a dead menu.
export function payloadForBuilding(content, building, heatBand) {
  if (!content?.payloads || !building) return null;
  const { payloads } = content;
  if (building.kind === BUILDING_KIND.COVERSHOP) {
    return payloads.shops.find((s) => s.id === "covershop") ?? null;
  }
  // S09/Q45: the cubby — no person, no heat gate (a lockdown is exactly when
  // you want a hole to hide in). Mirrors engine payloadFor.
  if (building.kind === BUILDING_KIND.CUBBY) {
    return payloads.dialogues.find((d) => d.id === "cubby") ?? null;
  }
  if (building.kind === BUILDING_KIND.MARKET) {
    return payloads.shops.find((s) => s.id === "vendor") ?? null;
  }
  const dialogue = payloads.dialogues.find((d) => d.id === "informant") ?? null;
  if (!dialogue) return null;
  // heatBand 2 is lockdown (D20 fuzz bands); the informant stops talking —
  // but the safehouse keeps sheltering: the wait-for-dark option survives
  // the quiet (WD-2), matching engine payloadFor.
  if (heatBand >= 2) {
    return { ...dialogue, quiet: true,
      options: dialogue.options.filter((o) => o.effect?.type === "waitForDark") };
  }
  return dialogue;
}

// The rows an overlay renders, whether it is a conversation or a shop.
// No "leave" rows: leaving is the overlay's own Leave button (playtest 5 —
// two Leave controls that did different things, and the dialogue one won).
// `owned`: the upgrades his Firm has. They are bought once, so there is nothing to press.
// `short`: how much his bank lacks for it, 0 when he can pay.
export function overlayRows(payload, night = false, owned = [], bank = Infinity) {
  if (!payload) return [];
  const short = (cost) => Math.max(0, (cost ?? 0) - bank);
  if (payload.kind === "shop") {
    return payload.catalog.map((item, idx) => ({
      idx, key: item.key, cost: item.cost, kind: "buy", short: short(item.cost),
      noteKey: item.effect.type === "upgrade" ? `${item.key}.what` : null,
      owned: item.effect.type === "upgrade" && owned.includes(item.effect.slot),
    }));
  }
  // dayOnly options (S09 wait-for-dark) vanish after nightfall — cosmetic
  // here; the ENGINE gate in applyEffect is the rule's single home, and a
  // client that shows the row anyway just earns the rejection toast.
  return payload.options
    .map((o, idx) => ({ idx, key: o.key, cost: o.cost ?? 0, kind: "talk", short: short(o.cost), dayOnly: !!o.dayOnly }))
    .filter((r) => !(night && r.dayOnly));
}

export function disguiseFor(content, disguiseId) {
  return content?.disguises?.disguises?.find((d) => d.id === (disguiseId | 0)) ?? null;
}

// What sent a guest running (D104).
const GUEST_SAW = { weapon: "toast.guest.weapon", down: "toast.guest.down", work: "toast.guest.work" };

// Events worth interrupting the player for. Everything else is noise.
const TOASTS = {
  perimeterAlarm: { key: "alarm.perimeter", alarm: true },
  agentBurned: { key: "alarm.burned", alarm: true },
  contractCompleted: { key: "toast.jobDone", args: (e) => [e.reward ?? 0] },
  tierUnlocked: { key: "toast.tierUnlocked", args: (e) => [e.tier] },
  cacheLooted: { key: "toast.cacheLooted", alarm: true, args: (e) => [e.amount ?? 0] },
  carryDropped: { key: "toast.carryDropped", alarm: true },
  goodsLost: { key: "toast.goodsLost", alarm: true },
  recoveryOver: { key: "toast.recoveryOver" },
  operativeLetGo: { key: "toast.letGo", alarm: true },
  surveillancePass: { key: "toast.surveillancePass", args: (e) => [e.pass ?? 1, e.of ?? 1] },
  coverBought: { key: "shop.newFace" },
  // S16 (M8). Every security event a player can be affected by must SAY so:
  // a facility that quietly decides to escalate while you work is the
  // invisible difficulty D45 forbids.
  beamTripped: { key: "toast.beamTripped", alarm: true },
  // An alarm at a site is told from the view: createAlarmWatch in controls.js.
  junctionCut: { key: "toast.junctionCut" },
  // S16 8i. A raid you are not told about is exactly the unfairness the
  // warning window exists to prevent.
  raidIncoming: { key: "toast.raidIncoming", alarm: true },
  raidDispatched: { key: "toast.raidDispatched", alarm: true },
  contractContested: { key: "toast.contractContested", alarm: true },
  contractLost: { key: "toast.contractLost", alarm: true },
  accessDenied: { key: "toast.accessDenied" },
  defenceBreached: { key: "toast.defenceBreached", alarm: true },
  credentialGained: { key: "toast.credentialGained" },
  // S17 mission areas: the indoor events a player must be TOLD about.
  areaAlarm: { key: "toast.areaAlarm", alarm: true },
  guestStunned: { key: "toast.guestStunned" },
  areaSuppressed: { key: "toast.areaSuppressed" },
  guardDowned: { key: "toast.guardDowned" },
  agentDumped: { key: "toast.agentDumped", alarm: true },
  areaAssetTaken: { key: "toast.areaAssetTaken" },
  // S09/Q45 wait-for-dark.
  waitingForDark: { key: "toast.waitingForDark" },
  waitedForDark: { key: "toast.waitedForDark" },
  // Q63: it ends with your own first hostile act, and only then is it sent.
  protectionEnded: { key: "toast.protectionEnded", alarm: true },
  // S08: a standoff that simply vanishes from the screen explains nothing.
  standoffCombat: { key: "toast.standoffCombat", alarm: true },
  pactAgreed: { key: "toast.pactAgreed" },
  agentRescued: { key: "toast.agentRescued" },
  evacCancelled: { key: "toast.evacCancelled" },
  contractAbandoned: { key: "toast.contractAbandoned" },
  defenceNoticed: { key: "toast.defenceNoticed", alarm: true },
  postContested: { key: "toast.postContested", args: (e) => [clock(e.ticks)] },
  postDeadlocked: { key: "toast.postDeadlocked" },
  raidSucceeded: { key: "raid.succeeded", alarm: true },
};
// How he came to be in custody (Q163).
const inCustody = (e) => ({ key: `captured.why.${e.why}` });
const raidOver = (e) => ({ key: e.targetKind === RAID_ON_POST ? "raid.overPost" : "raid.over" });
// Why he let go (Q77), and only to whoever had his hands on somebody, or whose man was taken.
const LET_GO = ["hit", "step", "gone", "protected"];
function handsToast(e, own) {
  const mine = own?.has(e.agentId), his = own?.has(e.targetAgentId);
  if (e.type === "handsStarted") return !mine && his ? { key: "toast.beingTaken", alarm: true, event: e } : null;
  if (mine) return LET_GO.includes(e.reason) ? { key: `toast.letGo.${e.reason}`, alarm: true, event: e } : null;
  return his && e.act === "capture" && e.reason !== "gone" ? { key: "toast.letGoOfYours", event: e } : null;
}

const RAID_ON_POST = 1;              // engine/raids.js TARGET_SITE; 0 is the HQ
const STANDOFF_ENDS = ["withdrawn", "left", "shot"];

// The same event reaches the Firm that lost the man and the one that has him.
const tookPrisoner = (e, firmId) => e.type === "agentCaptured" && firmId !== undefined
  && e.byFirmId === firmId && e.firmId !== firmId;

// As long as his job is to watch this place, goods that come into his hands there are no news: "now get to a door" would cost him the pass.
export const newsFor = (view, events) => (isWatching(view) ? events.filter((e) => e.type !== "areaAssetTaken" || e.agentId !== ownAgent(view).id) : events);

// `own`: the numbers of his operatives.
export function toastsFor(events, firmId, own = null) {
  return events.map((e) => {
    if (e.type === "handsStarted" || e.type === "handsStopped") return handsToast(e, own);
    if (e.type === "standoffBetrayed") {
      return e.byFirmId === firmId ? { key: "toast.standoffCaught", event: e } : { key: "toast.standoffBetrayed", alarm: true, event: e };
    }
    if (e.type === "guestAlarmed") return { key: GUEST_SAW[e.reason], alarm: true, event: e };
    if (e.type === "areaAlarm" && e.by === "guest") return { key: "toast.guestGotOut", alarm: true, event: e };
    if (e.type === "pactBroken") {
      return e.byFirmId === firmId ? { key: "toast.pactBrokenByYou", args: [e.reputationCost], alarm: true, event: e }
        : { key: "toast.pactBroken", alarm: true, event: e };
    }
    if (e.type === "agentCaptured" && !tookPrisoner(e, firmId)) return { ...inCustody(e), alarm: true, event: e };
    if (e.type === "cacheLooted" && e.byFirmId === firmId) return { key: "toast.youLooted", args: [e.amount ?? 0], event: e };
    if (e.type === "raidEnded") return { ...raidOver(e), event: e };
    if (e.type === "contractFailed") return e.reason === "deadlock" ? { key: "toast.deadlock", alarm: true, event: e } : null;
    if (e.type === "raidIncoming" && e.targetKind === RAID_ON_POST) return { key: "toast.raidOnPost", alarm: true, event: e };
    if (tookPrisoner(e, firmId)) return { key: "toast.tookPrisoner", event: e };
    // Q72: his weapon answered for him. A button he pressed himself needs no telling.
    if (e.type === "standoffChoice" && e.byHand) return { key: "toast.choseByHand", alarm: true, event: e };
    if (e.type === "standoffEnded" && STANDOFF_ENDS.includes(e.reason)) {
      return { key: `toast.standoffEnded.${e.reason}`, event: e };
    }
    const told = TOASTS[e.type];
    return told && { ...told, args: told.args?.(e) ?? [], event: e };
  }).filter(Boolean);
}

export function buildingRole(kind) {
  return kind === 0 ? "informant" : kind === 1 ? "market"
    : kind === BUILDING_KIND.CUBBY ? "cubby" : "coverShop";
}

export function siteRole(role) {
  return role === "active" ? "siteActive" : role === "offered" ? "siteOffered" : "siteScenery";
}

// The engine's SITE_* order (citygen.js), as a DELIBERATE mirror — the client
// cannot import the engine, so a guard test keeps the two lists in step (the
// same pattern as terrain3d's TRAIT_STYLES).
export const SITE_TYPE_ROLES = ["siteCache", "siteVault", "siteLab", "siteRelay", "siteTransit", "siteWarehouse"];

// What the diorama draws for a site (playtest 5): the TYPE picks the model —
// a vault reads as a vault before you read any label — and the contract state
// picks the mark the tint slot takes. The radar keeps the state-role language
// (siteRole above); this is the 3D half of the same decision.
export function siteVisual(state, type) {
  return {
    role: SITE_TYPE_ROLES[type] ?? SITE_TYPE_ROLES[0],
    mark: state === "active" ? "siteActive" : state === "offered" ? "siteOffered" : "site",
  };
}

// D50's disclosure, as a view-model decision so it is testable without a DOM.
// A newcomer meeting Firms four tiers above them is only unfair if it was
// unforeseeable, so "DAY 24 OF 28" and "RIVAL TIERS 1–4" belong on the screen
// that has the drop-in button on it — not in a server list nobody visits.
//
// Returns [labelKey, value, ...args] rows. The caller renders each as
// `t(labelKey)` and `t(value, ...args)` — and because `t` returns its key
// unchanged when the catalog has no such entry, a plain value like "0 / 28"
// passes straight through while "splash.dayEndless" gets translated. That is
// what keeps every visible word in the catalog (S13) without forcing a second
// row shape for the one row that needs interpolation.
//
// Learned the hard way: the first version used the interpolated key
// "DAY {0} OF {1}" as the LABEL, so the splash rendered "DAY  OF ..... 0/28"
// with both slots empty. It was correct data and unreadable text, and no unit
// test would ever have noticed — only looking at the live screen did.
// The season day as a PLAYER reads it. `seasonDay` is 0-based because that is
// what the rotation maths wants, and every surface printing it raw said "Day 0"
// on the first day — while `gameClock` right beside it said "D1". One helper, so
// the two clocks in this game cannot disagree about what day it is.
export function displayDay(day) {
  return (day | 0) + 1;
}

export function standingRows(standing) {
  if (!standing) return [];
  const rows = [["splash.season", `${standing.season | 0}`]];
  rows.push(standing.endless
    ? ["splash.day", "splash.dayEndless", displayDay(standing.day)]
    : ["splash.day", `${displayDay(standing.day)} / ${standing.days | 0}`]);
  if (standing.population) rows.push(["splash.population", `population.${standing.population}`]);
  // A world with no Firms in it yet has no tier range, and printing "0–0"
  // would read as a claim about the opposition rather than as its absence.
  if (standing.streetAttacks !== undefined) {
    rows.push(["splash.street", standing.streetAttacks ? "street.on" : "street.off"]);
  }
  if ((standing.tierHigh | 0) > 0) {
    rows.push(["splash.rivalTiers",
      standing.tierLow === standing.tierHigh
        ? `${standing.tierLow}`
        : `${standing.tierLow}–${standing.tierHigh}`]);
  }
  return rows;
}

// S16 8k: the disabled guard whose badge the operative could take, or null.
// Same shape and the same reasoning as `cuttableJunction` — the engine refuses
// beyond Manhattan 1, and a button that offers what the server will refuse is
// worse than no button.
export function liftableGuard(view) {
  const agent = ownAgent(view);
  if (!agent || isIndoors(agent)) return null;
  const cx = Math.floor(agent.x / 256), cy = Math.floor(agent.y / 256);
  for (const p of view.patrols ?? []) {
    if (!p.disabled) continue;
    if (Math.abs(p.x - cx) + Math.abs(p.y - cy) <= 1) return p;
  }
  return null;
}

// S16 8d: the junction the operative could cut right now, or null.
//
// A view-model decision so the RULE is unit-tested even though the button is
// not, and so the client and the engine cannot disagree about what "at the box"
// means — the engine refuses a cut beyond Manhattan distance 1, and a button
// that offers what the server will refuse is worse than no button.
export function cuttableJunction(view) {
  const agent = ownAgent(view);
  if (!agent || isIndoors(agent)) return null;
  const cx = Math.floor(agent.x / 256), cy = Math.floor(agent.y / 256);
  for (const j of view.junctions ?? []) {
    if (j.cut) continue;
    if (Math.abs(j.cellX - cx) + Math.abs(j.cellY - cy) <= 1) return j;
  }
  return null;
}

// Playtest 4: the Field HQ establishes INSIDE a building — the engine snaps
// the drop to a safehouse door. When an HQ cell is a building entrance, the
// building itself is the structure, so the client keeps the tent packed and
// marks home with the emblem ring alone. A view-model decision (pure, unit-
// tested) because a tent drawn through a safehouse reads as a glitch, and the
// client must agree with the engine about what "in a building" means.
export function hqInBuilding(view, hq) {
  return !!hq
    && (view.buildings ?? []).some((b) => b.cellX === hq.cellX && b.cellY === hq.cellY);
}

// The mission banner (playtest 7): what am I doing RIGHT NOW, top-centre.
// The first active contract carries it — the one the objective pill, beacon
// and edge arrow already point at, so every "current mission" surface agrees.
// Null when nothing is active (the completion flash is the caller's, because
// "finished" is an EVENT and this function only sees state).
export function missionBanner(view) {
  const rows = activeRows(view);
  // His work there is done and he is still inside: nobody else says what now.
  if (!rows.length) return isInside(view) && ownAgent(view).state === 1 ? { kindKey: "banner.noJob", stageKey: "stage.done", hintKey: "banner.getOut", hintArgs: [], progress: null, atRisk: false, others: 0 } : null;
  const c = jobAtHand(view), r = rows.find((row) => row.id === c.id);
  // OB-1: the indoor game must be DISCOVERABLE. For an area contract at its
  // work stage, the banner says the next verb outright — "get to the site
  // and BEGIN" while outside, and once BEGIN is available it says press it.
  // Without this a new player stands on the site waiting for a timer that
  // no longer exists.
  let hintKey = null, hintArgs = [], stageKey = r.stageKey;
  if (c.deadlock) { hintKey = "stage.deadlock"; hintArgs = [clock(c.deadlock.left)]; }      // Q164
  const { state } = ownAgent(view) ?? {};
  if (state === 2 || state === 3) stageKey = state === 2 ? "stage.down" : "stage.held";
  // The message that he has it is gone in four seconds, and he may stand there for minutes.
  else if (isInside(view) && !c.deadlock) hintKey = hintInside(view);
  else if ((c.kind === 1 || c.kind === 2) && c.stage === 2 && !c.recovery && view.agents?.length) hintKey = beginMission(view) ? "banner.pressBegin" : "banner.goBegin";
  return {
    kindKey: r.kindKey,
    stageKey,
    hintKey, hintArgs,
    progress: r.working && stageKey === r.stageKey && hintKey !== "banner.fetch" && hintKey !== "banner.getOut" ? r.progress : null,
    atRisk: r.atRisk || !!c.deadlock,
    others: rows.length - 1,
  };
}

// Hands on a man who lies there (Q77): his own man's danger first, then what he does himself.
export function handsLine(view) {
  for (const a of view?.agents ?? []) {
    const taken = (a.inHands ?? []).find((h) => h.act === "capture");
    if (taken) return { key: "hands.taken", progress: taken.ticks / taken.of, bad: true };
  }
  const own = ownAgent(view)?.hands;
  return own ? { key: `hands.${own.act}`, progress: own.ticks / own.of, bad: false } : null;
}

// Where the operative is HEADING, as a cell — or null when they are already
// there (playtest 6). Pure, so "the pin means a live move order" is a tested
// promise rather than renderer behaviour: a pin that lingers after arrival
// reads as an order the game is ignoring.
export function moveTarget(view) {
  const a = ownAgent(view);
  if (!a || a.targetX === undefined) return null;
  const cellX = Math.floor(a.targetX / 256), cellY = Math.floor(a.targetY / 256);
  if (cellX === Math.floor(a.x / 256) && cellY === Math.floor(a.y / 256)) return null;
  return { cellX, cellY };
}

// ── The four walking positions (playtest 8, D61) ───────────────────────────
// On a road, the agent renders at one of four lateral positions — left
// sidewalk, left lane, right lane, right sidewalk — whichever lies NEAREST
// the straight line toward the destination (the owner's rule). Pure decision;
// the scene slews the drawn offset toward it, so stepping off a kerb and
// crossing to the far sidewalk is something you literally watch happen.
//
// HONESTY: this is a render offset, always inside the agent's own simulated
// cell (max 0.4 of a half-cell). Gameplay is cell-granular — detection,
// beams and arrests read cells — so the figure never leaves the cell the
// engine says it is in.
export const WALK_POSITIONS = [-0.4, -0.15, 0.15, 0.4];

// `hint` is where IN the cell the player's tap landed ({dx, dz} from the
// cell centre, playtest 9): tapping beside a kerb walks that sidewalk, the
// whole way. Without a hint (or an old client) the line-to-destination rule
// decides. Either way the offset snaps to one of the four positions.
// How far off the cell centre the drawn figure may stand (playtest 11): far
// enough to reach the spot the player tapped, never outside the cell.
export const ARRIVE_CLAMP = 0.42;

// Which way a door cell opens: toward its street, else its alley or square.
// The front of the premises stands back against the building behind it, and
// anyone on the cell is drawn at the street side, not inside (specs/10, 3.1).
const T_DOOR = 5;
export function doorFront(tiles, size, cellX, cellY) {
  if (tiles?.[cellY * size + cellX] !== T_DOOR) return null;
  const sides = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  for (const front of [[1, 6], [2], [3]]) {
    for (const [dx, dy] of sides) {
      const x = cellX + dx, y = cellY + dy;
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      if (front.includes(tiles[y * size + x])) return { dx, dz: dy };
    }
  }
  return null;
}

// Everybody else on a road walks its pavement, not its centre line. One side
// per person: a side that followed the heading would send a wandering passer-by
// across the street at every turn. A junction keeps the same corner, so nobody
// swerves into its middle. Inside the cell, like every other drawing offset.
export function pavementOffset(tiles, size, cellX, cellY, side) {
  const road = (x, y) => x >= 0 && y >= 0 && x < size && y < size
    && [1, 6].includes(tiles?.[y * size + x]);
  if (!road(cellX, cellY)) return { dx: 0, dz: 0 };
  const ew = road(cellX - 1, cellY) || road(cellX + 1, cellY);
  const ns = road(cellX, cellY - 1) || road(cellX, cellY + 1);
  const kerb = (side % 2 ? 1 : -1) * WALK_POSITIONS[3];
  return { dx: ns ? kerb : 0, dz: ew ? kerb : 0 };
}
const inCell = (v) => Math.max(-ARRIVE_CLAMP, Math.min(ARRIVE_CLAMP, v));

export function walkOffset(view, tiles, size, hint = null) {
  const a = ownAgent(view);
  if (!a || !tiles) return { dx: 0, dz: 0 };
  const cellX = Math.floor(a.x / 256), cellY = Math.floor(a.y / 256);
  const dest = moveTarget(view);
  const door = doorFront(tiles, size, cellX, cellY);
  // On the FINAL stretch the tap is the truth (playtest 11): the operative
  // walks to the EXACT spot the player pointed at — both axes, any tile —
  // clamped inside the destination cell so the engine's cell-granular story
  // still holds.
  // Once he is there it still is: the walk to the spot outlasts the engine's, which
  // ends at the cell. `hint.cellX/cellY` is where the order he got with it led.
  const goal = dest ?? (hint?.cellX === cellX && hint?.cellY === cellY ? hint : null);
  if (goal && hint
    && Math.abs(goal.cellX - cellX) + Math.abs(goal.cellY - cellY) <= 2) {
    const spot = { dx: inCell(hint.dx), dz: inCell(hint.dz) };
    if (!door || spot.dx * door.dx + spot.dz * door.dz > 0.1) return spot;
  }
  if (door) return { dx: door.dx * ARRIVE_CLAMP, dz: door.dz * ARRIVE_CLAMP };
  if (!dest) return null;                         // standing: hold position
  const t = tiles[cellY * size + cellX];
  if (t !== 1 && t !== 6) return { dx: 0, dz: 0 };
  const road = (x, y) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return false;
    const n = tiles[y * size + x];
    return n === 1 || n === 6;
  };
  const ew = road(cellX - 1, cellY) || road(cellX + 1, cellY);
  const ns = road(cellX, cellY - 1) || road(cellX, cellY + 1);
  if (ew === ns) return { dx: 0, dz: 0 };        // intersection or orphan cell
  // The SENSIBLE side (playtest 10 ruling): en route, walk the right-hand
  // sidewalk of the travel direction like a pedestrian — through turns, the
  // side swaps with the heading.
  const nearDest = Math.abs(dest.cellX - cellX) + Math.abs(dest.cellY - cellY) <= 2;
  let perp;
  if (nearDest) {
    perp = ew ? (dest.cellY + 0.5) - (a.y / 256)
              : (dest.cellX + 0.5) - (a.x / 256);
  } else {
    const along = ew ? Math.sign(dest.cellX + 0.5 - a.x / 256)
                     : Math.sign(dest.cellY + 0.5 - a.y / 256);
    // Right hand of travel: east -> south kerb, west -> north; south -> west
    // kerb, north -> east.
    perp = ew ? along * 0.4 : -along * 0.4;
  }
  const clamped = Math.max(-0.4, Math.min(0.4, perp));
  const snapped = WALK_POSITIONS.reduce((best, p) =>
    Math.abs(p - clamped) < Math.abs(best - clamped) ? p : best);
  return ew ? { dx: 0, dz: snapped } : { dx: snapped, dz: 0 };
}

// The pixel look is off until somebody asks for it (Q56, D75). `stored`: what this
// browser remembers, or null.
export const pixelLookOn = (stored) => stored === "1";

// EVAC is offered only where the server would accept it (playtest 12): a
// button that offers what the reducer refuses is worse than no button. The
// D51 exception stands — with no operative in the field, folding is allowed
// from anywhere.
export function evacAvailable(view) {
  const hq = view?.hq;
  if (!hq) return false;
  if (hq.evacActive) return false;                // the beacon's own panel calls it off
  const a = ownAgent(view);
  if (!a) return true;                            // D51: fold with nobody left
  if (a.state === 2 || isIndoors(a)) return false;
  const r = hq.perimeterRadius ?? 4;
  return Math.abs(Math.floor(a.x / 256) - hq.cellX)
    + Math.abs(Math.floor(a.y / 256) - hq.cellY) <= r;
}

// ── The journal (playtest 12) ──────────────────────────────────────────────
// "What was said, at what day/time; when missions were undertaken and
// completed or failed." Pure event->line mapping so the journal's CONTENT is
// unit-tested; main.js only accumulates and renders.

// Mirrors engine/season.js TICKS_PER_DAY (the client cannot import the
// engine; a guard test keeps the two in step).
export const TICKS_PER_DAY = 864000;
export function gameClock(tick) {
  const t = Math.max(0, tick | 0);
  const day = Math.trunc(t / TICKS_PER_DAY) + 1;
  const frac = (t % TICKS_PER_DAY) / TICKS_PER_DAY;
  const mins = Math.trunc(frac * 24 * 60);
  const hh = String(Math.trunc(mins / 60)).padStart(2, "0");
  const mm = String(mins % 60).padStart(2, "0");
  return { day, hh, mm, label: `D${day} ${hh}:${mm}` };
}

// What the informant/vendor SAID for a given purchase — the same lines the
// dialogue shows, so the journal is a transcript, not a paraphrase.
export const SPOKEN_LINES = {
  "dialog.informant.askRival": "dialog.respond.rival",
  "dialog.informant.askHeat": "dialog.respond.heat",
  "dialog.informant.askCredential": "dialog.respond.credential",
  // S09 wait-for-dark. Without these the fallback spoke the REFUSE line the
  // moment you chose to wait — a yes that sounded like a no.
  "dialog.safehouse.waitDark": "dialog.respond.waitDark",
  "dialog.cubby.hide": "dialog.respond.cubbyHide",
};

export function journalLine(e, firmId) {
  if (tookPrisoner(e, firmId)) return { key: "journal.tookPrisoner", args: [] };
  const kind = (k) => CONTRACT_KEYS[k] ?? "contract.courier";
  switch (e.type) {
    case "firmDeployed": return { key: "journal.deployed", args: [] };
    case "contractAccepted": return { key: "journal.accepted", args: [kind(e.kind)] };
    case "contractCompleted": return { key: "journal.completed", args: [kind(e.kind), e.reward ?? 0] };
    case "contractFailed": return { key: "journal.failed", args: [`failed.${e.reason ?? "other"}`] };
    case "contractExpired": return { key: "journal.expired", args: [] };
    case "agentBurned": return { key: "journal.burned", args: [] };
    case "agentCaptured": return { ...inCustody(e), args: [] };
    case "agentDowned": return { key: "journal.downed", args: [] };
    case "evacStarted": return { key: "journal.evacStarted", args: [] };
    case "evacReady": return { key: "journal.evacReady", args: [] };
    case "evacCancelled": return { key: "journal.evacCancelled", args: [] };
    case "firmExtracted": return { key: "journal.extracted", args: [e.banked ?? 0] };
    case "perimeterAlarm": return { key: "journal.perimeterAlarm", args: [] };
    case "raidIncoming": return { key: e.targetKind === RAID_ON_POST ? "toast.raidOnPost" : "toast.raidIncoming", args: [] };
    case "defenceNoticed": return { key: "toast.defenceNoticed", args: [] };
    case "raidEnded": return { ...raidOver(e), args: [] };
    case "raidSucceeded": return { key: "raid.succeeded", args: [] };
    case "cacheLooted": return e.byFirmId === firmId ? { key: "journal.youLooted", args: [e.amount ?? 0] } : { key: "journal.cacheLooted", args: [e.amount ?? 0] };
    case "rivalHqRevealed": return { key: "journal.rivalRevealed", args: [] };
    case "bailPaid": return { key: "journal.bailPaid", args: [e.cost ?? 0] };
    // Q48: a redrop is one of the largest decisions in a sortie — it costs
    // standing and keeps the cache at risk. A player asking "when did I bring
    // the second one in, and what did it cost" must find it here.
    case "agentRedropped": return { key: "journal.redropped", args: [e.reputationCost ?? 0] };
    // CI-3: the KIT tab shows the credential you hold; the journal should say
    // when you got it. It has always been a toast, which is gone in four
    // seconds — the one thing a log is for.
    case "credentialGained": return { key: "journal.credential", args: [e.tier ?? 0] };
    case "protectionEnded": return { key: "journal.protectionEnded", args: [] };
    case "pactBroken": return e.byFirmId === firmId ? { key: "journal.pactBrokenByYou", args: [e.reputationCost] } : { key: "journal.pactBroken", args: [] };
    case "agentRescued": return { key: "journal.agentRescued", args: [] };
    case "contractAbandoned": return { key: "journal.contractAbandoned", args: [] };
    case "goodsLost": return { key: "journal.goodsLost", args: [] };
    case "recoveryOver": return { key: "journal.recoveryOver", args: [] };
    case "agentReleased": return { key: "journal.released", args: [] };
    case "operativeLetGo": return { key: "journal.letGo", args: [] };
    case "coverBought": return { key: "journal.coverBought", args: [e.cost ?? 0] };
    case "itemBought": return { key: "journal.itemBought", args: [e.itemKey ?? "", e.cost ?? 0] };
    // The transcript half: record the RESPONSE line the NPC spoke.
    case "dialogueChosen":
      return { key: SPOKEN_LINES[e.optionKey] ?? "dialog.respond.refuse", args: [], spoken: true };
    // S17 mission areas — the indoor story belongs in the log too.
    case "areaEntered": return { key: "journal.areaEntered", args: [] };
    case "areaExited": return { key: "journal.areaExited", args: [] };
    case "areaAssetTaken": return { key: "journal.areaAssetTaken", args: [] };
    case "assetExtracted": return { key: "journal.assetExtracted", args: [] };
    case "surveillancePass":
      return { key: "journal.surveillancePass", args: [e.pass ?? 1, e.of ?? 1] };
    case "areaAlarm": return { key: e.by === "guest" ? "journal.guestGotOut" : "journal.areaAlarm", args: [e.stage ?? 1] };
    case "guestAlarmed": return { key: GUEST_SAW[e.reason], args: [] };
    case "guestStunned": return { key: "toast.guestStunned", args: [] };
    case "areaSuppressed": return { key: "journal.areaSuppressed", args: [] };
    case "guardDowned": return { key: "journal.guardDowned", args: [] };
    case "agentDumped": return { key: "journal.agentDumped", args: [] };
    // S09 waiting for dark.
    case "waitingForDark": return { key: "journal.waitingForDark", args: [] };
    case "waitedForDark": return { key: "journal.waitedForDark", args: [] };
    // S16 contested work (a pre-existing gap found in the same sweep).
    case "contractContested": return { key: "journal.contested", args: [] };
    case "contractLost": return { key: "journal.contractLost", args: [] };
    default: return null;
  }
}

// ── Dropship choreography (S05) ────────────────────────────────────────────
//
// Presentation only: the dropship never exists in engine state, and the server
// has already placed the HQ by the time this plays. It is pure theatre — but it
// is the first thing a player sees every session, and the design doc pins it at
// ~5 seconds with a scripted path, a door, and the HQ crate deploying.
//
// The MATHS lives here rather than in the renderer for the usual reason: the
// decision (where is it, what phase, has the HQ appeared yet) is testable
// without a WebGL context, and the renderer is not.
export const DROPSHIP_MS = 5000;

// Where the ship is, and what the scene should show, `elapsed` ms into the
// sequence. Returns null when there is nothing to draw, so the caller has one
// thing to check rather than a phase enum plus a validity flag.
//
// `dir` is +1 inbound (arrive, drop, leave) and -1 outbound (arrive, collect,
// leave) — the same path, with the HQ appearing at the midpoint on the way in
// and disappearing on the way out.
export function dropshipFlight(elapsed, dir = 1, cfg = {}) {
  const total = cfg.durationMs ?? DROPSHIP_MS;
  if (!(elapsed >= 0) || elapsed >= total) return null;
  const t = elapsed / total;                      // 0..1
  // Retuned for the street-level camera (playtest 8): at 26 cells out and 14
  // high the whole flight happened OFF SCREEN and the drop read as the agent
  // popping into existence. Now the ship crosses the visible frame.
  const approach = cfg.approachCells ?? 8;        // how far out it starts
  const cruise = cfg.cruiseHeight ?? 3.5;         // and how high

  // Three beats: run in (0-0.4), hold and drop (0.4-0.6), climb out (0.6-1).
  // Held at the HQ for a fifth of the sequence so the crate has a moment that
  // reads as an event rather than a frame.
  const phase = t < 0.4 ? "inbound" : t < 0.6 ? "hover" : "outbound";
  let along;                                      // -1 = far out, 0 = overhead
  let height;
  if (phase === "inbound") {
    const k = t / 0.4;
    // It comes in fast and settles; leaving, it gathers speed.
    along = -((1 - k) ** 2);
    height = cruise * (1 - 0.75 * (1 - (1 - k) ** 2));
  } else if (phase === "hover") {
    along = 0;
    height = cruise * 0.25;
  } else {
    const k = (t - 0.6) / 0.4;
    along = k * k;
    height = cruise * (0.25 + 0.75 * k * k);
  }

  return {
    phase,
    // Offset from the HQ, in cells, along the approach axis.
    offsetCells: along * approach * (dir >= 0 ? 1 : -1),
    height,
    // The HQ is revealed at the hover on the way in, and hidden at it on the
    // way out. This is the one thing the choreography actually gates.
    hqVisible: dir >= 0 ? t >= 0.5 : t < 0.5,
  };
}

// ── S17 mission areas: the client-side decisions ───────────────────────────
// The same gates the AI uses, phrased for buttons. Kind indices are wire
// vocabulary (like CONTRACT_KEYS above): 1 surveillance, 2 extraction.

const AREA_KINDS = [1, 2];

// The BEGIN button: at the site of an accepted, non-recovery surveillance or
// extraction contract that has reached its work stage, and not already inside.
export function beginMission(view) {
  const a = ownAgent(view);
  if (!a || a.state !== 1 || a.insideAreaId >= 0 || a.insideBuildingId >= 0) return null;
  for (const c of view?.active ?? []) {
    if (!AREA_KINDS.includes(c.kind) || c.stage !== 2 || c.recovery) continue;
    // Which door it is here, the engine says: two sites may lie side by side.
    if (c.siteId >= 0 && view.compoundHere === c.siteId) {
      return {
        contractId: c.id, kind: c.kind,
        labelKey: c.kind === 1 ? "area.beginSurveillance" : "area.beginExtraction",
      };
    }
  }
  return null;
}

// The area your agent is standing in, with the agent — or null on the street.
export function areaView(view) {
  const a = ownAgent(view);
  if (!a || a.insideAreaId < 0) return null;
  const area = (view?.areas ?? []).find((x) => x.id === a.insideAreaId);
  return area ? { area, self: a } : null;
}

// Which of the indoor actions are in reach RIGHT NOW. Adjacency only — the
// flank rule stays the reducer's secret; a refused takedown is a rejection
// toast, which is honest ("you were seen coming").
export function areaActions(view) {
  const av = areaView(view);
  if (!av) return { exit: false, takedown: null, hack: false };
  const { area, self } = av;
  const near = (x, y) =>
    Math.max(Math.abs(x - self.areaCol), Math.abs(y - self.areaRow)) <= 1;
  return {
    exit: (area.doors ?? []).some((d) => near(d.x, d.y)),
    // Whom: the engine lists who is in reach. Whoever has the goods first, then a guard.
    takedown: (area.takedown ?? []).find((x) => area.occupants.find((o) => o.id === x.targetAgentId)?.carrying)
      ?? area.takedown?.[0] ?? null,
    hack: (area.terminals ?? []).some((t) => near(t.x, t.y)),
  };
}

// ── S17 ambient life: hover-car theatre (pure, testable) ───────────────────
// Cars are CLIENT-side decoration on the transit lanes — they react to
// nothing, so unlike civilians they earn no engine state. Everything about
// them derives from (tiles, tick), so every reload shows the same traffic.

const T_TRANSIT_TILE = 6;

// Maximal straight runs of transit lane, both axes, long enough to be worth
// driving. Cheap enough to run once per terrain load.
export function transitLanes(tiles, size, minLen = 12) {
  const lanes = [];
  const at = (x, y) => tiles[y * size + x];
  for (let y = 0; y < size; y++) {
    let run = 0;
    for (let x = 0; x <= size; x++) {
      if (x < size && at(x, y) === T_TRANSIT_TILE) { run += 1; continue; }
      if (run >= minLen) lanes.push({ x: x - run, y, dx: 1, dy: 0, len: run });
      run = 0;
    }
  }
  for (let x = 0; x < size; x++) {
    let run = 0;
    for (let y = 0; y <= size; y++) {
      if (y < size && at(x, y) === T_TRANSIT_TILE) { run += 1; continue; }
      if (run >= minLen) lanes.push({ x, y: y - run, dx: 0, dy: 1, len: run });
      run = 0;
    }
  }
  return lanes;
}

// ── City Info (owner-ruled 2026-08-28) ─────────────────────────────────────
// "Should we have a list of other Firms present in the city? Like a 'City info'
// button with tabs and panels for different stats on the current game?"
//
// Four panels, and the split is about WHO OWNS the number:
//   FIRM    — what the ledger remembers about you, across sorties.
//   SORTIE  — what has happened since you dropped in.
//   CITY    — the world everyone shares.
//   FIRMS   — who else is here, and only what you have earned or bought.
//
// SORTIE IS DERIVED FROM THE JOURNAL, deliberately. The client already keeps a
// timestamped record of every event worth a line, so counting it needs no new
// engine counters — and a counter added to hashed state for a stats panel would
// be four-places work and fixture churn for something nobody simulates against.
// The cost is honest and worth stating: these numbers are per SESSION, so a
// reconnect starts them over.

// Ordered by how often a player reaches for them: the board is the mid-mission
// tab and opens by default; the legend is reference and sits last.
export const CITY_TABS = ["board", "log", "kit", "firm", "sortie", "history", "city", "places", "districts", "firms", "legend", "help", "settings"];

// One row is [labelKey, value] or [labelKey, valueKey, ...args] for translated
// values — the same shape `standingRows` uses, so the renderer stays one loop.
// Three honest states, because "0 of 0" and "we do not know yet" are different
// things and both look like zero. `needed` is 0 at the top tier, and absent
// entirely before a view exists (the splash, pre-join).
export function tierProgress(view, ledger) {
  const f = view?.firm ?? null;
  const done = f?.completedThisTier ?? ledger?.completedThisTier ?? 0;
  if (!f) return ["city.firm.tierProgress", "city.firm.rankNone"];
  const needed = f.tierCompletionsNeeded | 0;
  if (needed <= 0) return ["city.firm.tierProgress", "city.firm.tierProgressMax"];
  return ["city.firm.tierProgress", "city.firm.tierProgressValue",
    done, needed, (f.tierUnlocked | 0) + 1];
}

export function firmPanel(view, briefing) {
  const l = briefing?.ledger ?? null;
  return [
    ["city.firm.bank", view?.bank ?? l?.bank ?? 0],
    ["city.firm.reputation", l?.reputation ?? 0],
    ["city.firm.recognition", l?.recognition ?? 0],
    ["city.firm.tier", l?.tierUnlocked ?? 1],
    // D70: progress toward the NEXT tier. It survives extraction now (D69b), so
    // it is a durable thing the player owns — and it was invisible, which makes
    // a kept asset look exactly like a lost one. `needed` comes from the ENGINE
    // (view.firm.tierCompletionsNeeded); reading `unlockCompletions` here would
    // put the contract machine's gating rule in a second place.
    tierProgress(view, l),
    // The cache is the tension arc (D7): earned this deployment, LOST if the HQ
    // falls. Showing it beside the bank is the whole point of the split.
    ["city.firm.cache", view?.hq?.cacheResources ?? 0],
    // YOUR RANK, NOT THEIRS (owner-ruled). The engine sends a position and a
    // count and nothing else — no rival's reputation crosses the wire, so the
    // panel could not leak one if it wanted to.
    view?.rank
      ? ["city.firm.rank", "city.firm.rankValue", view.rank.position, view.rank.of]
      : ["city.firm.rank", "city.firm.rankNone"],
  ];
}

export function sortiePanel(view, journal) {
  const j = journal ?? [];
  const count = (...keys) => j.filter((e) => keys.includes(e.key)).length;
  const deployed = !!view?.hq;
  return [
    ["city.sortie.status", deployed ? "city.sortie.inField" : "city.sortie.undeployed"],
    ["city.sortie.elapsed", deployed ? gameClock(view.tick).label : "—"],
    ["city.sortie.taken", count("journal.accepted")],
    ["city.sortie.completed", count("journal.completed")],
    ["city.sortie.failed", count("journal.failed", "journal.expired")],
    ["city.sortie.burns", count("journal.burned")],
    ["city.sortie.captures", j.filter((e) => e.key.startsWith("captured.why.")).length],
  ];
}

// `name`: citylook.js cityOf, null before a view has said which city it is.
export function cityPanel(view, briefing, name = null) {
  const st = briefing?.standing ?? null;
  const districts = view?.districts ?? [];
  return [
    ["city.city.name", name ?? "—"],
    ["city.city.world", briefing?.worldId ?? "—"],
    ["city.city.season", st ? `${st.season ?? 1}` : "—"],
    // Endless seasons report 0 days; saying "day 4 of 0" is the interpolated
    // -catalog-entry-as-a-label defect the season splash already paid for.
    ["city.city.day", st
      ? (st.endless ? `${displayDay(st.day)}` : `${displayDay(st.day)} / ${st.days}`)
      : "—"],
    ["city.city.phase", view?.night ? "hud.phase.night" : "hud.phase.day"],
    ["city.city.street", st?.streetAttacks === undefined ? "—" : st.streetAttacks ? "street.on" : "street.off"],
    ["city.city.districts", districts.length],
    ["city.city.contracts", briefing?.contracts ?? (view?.board?.contracts ?? []).length],
    // LIVE first, briefing second. The briefing is sent once at welcome and
    // never updated, so `activeFirms` was frozen at whatever it was when the
    // player connected — the CITY tab said "Firms deployed 0" while the FIRMS
    // tab beside it listed The Directorate. Two tabs of the same panel
    // contradicting each other is worse than either number alone, and a `??`
    // does not fall through on 0, which is exactly the value that was wrong.
    ["city.city.firms", view?.firms
      ? view.firms.length + 1                     // + this Firm, which is not in the roster
      : (briefing?.activeFirms ?? 0)],
  ];
}

// EARNED OR BOUGHT ONLY. A Firm operating in the city is not a secret — the
// roster is lawful, and the informant has always sold rival HQ locations, so
// "somebody is here" was never the fogged part. What stays fogged is what D18
// fogs: what they are working on. `hqKnown` comes from the engine, which is the
// only place that can honestly say whether you have seen or bought it.
//
// `met` is SESSION knowledge — a rival you have actually laid eyes on or faced
// in a standoff this deployment. It is NOT persisted, which is a real
// limitation and stated rather than hidden; bought intel persists because the
// engine keeps it in `knownRivalHqs`.
//
// The caller accumulates the set from what the VIEW showed (see `notedFirms` in
// main.js) rather than from journal text. Reading it off journal entries was the
// first cut and it was guesswork about which events happen to carry a rival's
// firmId — deriving "have I seen this Firm" from a formatted log line is the
// wrong direction of dependency.
export function firmsPanel(view, metIds) {
  const met = metIds ?? new Set();
  return (view?.firms ?? []).map((f) => ({
    id: f.id,
    nameId: f.nameId,
    tier: f.tier | 0,
    met: met.has(f.id),
    hqKnown: !!f.hqKnown,
    cellX: f.hqCellX ?? -1,
    cellY: f.hqCellY ?? -1,
  }));
}

// ── The LEGEND tab (owner-ruled 2026-08-28) ────────────────────────────────
// "What does that ring mean" is a question the intro overlay answers ONCE and
// then never again — it is dismissed forever on first deployment. Playtest 13's
// finding 4 was partly a legibility complaint, and a legend is the cheapest
// answer to the whole class.
//
// DERIVED FROM THE MARK TOKENS, never a hand-kept list. A second list of marks
// would fall silently out of step the first time a new one shipped — the exact
// shape of the SPOKEN_LINES defect (a hand-kept key map quietly falling back on
// new content). Grouping and ORDER are editorial, so they live here; COVERAGE
// is asserted against `tokens.marks`, and anything deliberately left out has to
// say why. A test fails on any mark that is in neither list.
export const LEGEND_GROUPS = [
  { key: "legend.group.you", marks: ["agentUnseen", "agentNoticed", "agentBurned", "ownHq", "dropZone", "protected", "aimClear", "aimBlocked", "viewFrame", "keyMark"] },
  { key: "legend.group.threat", marks: ["patrol", "patrolAlert", "patrolDown", "camera", "cameraDisabled",
    "beamLive", "beamDark", "guard", "guardAlert", "guardDown", "guestRuns"] },
  { key: "legend.group.work", marks: ["objective", "siteActive", "siteOffered", "site", "pinned", "terminal"] },
  { key: "legend.group.places", marks: ["informant", "market", "coverShop", "cubby", "holding",
    "junction", "junctionCut"] },
  { key: "legend.group.others", marks: ["rival", "rivalHq", "civilian"] },
];

// Marks with no place in a legend, and the reason. Being explicit is the point:
// "not listed" and "forgotten" are indistinguishable without this.
export const LEGEND_EXCLUDED = {
  dropZoneAuto: "a highlight on the drop picker, not a world mark",
  dropship: "the arrival cinematic, never a thing to identify in play",
  hoverCar: "ambient traffic — decoration that reacts to nothing",
};

// What is no mark and has to be told all the same: in a compound the painted edge on the floor says that the furniture inside it is
// cover (interior.js). `colours`: of the common ones of all places, edge, furniture and floor of its picture.
export const LEGEND_COVER = { group: "legend.group.threat", shape: "cover", labelKey: "legend.cover", colours: ["trim", "chairLeg", "floor_room"] };

// A guest has no mark as long as he stands or walks: he is drawn as the street's people are, and a stunned one has the sparks that a stunned patrol has (D104).
export const LEGEND_GUESTS = [
  { group: "legend.group.threat", shape: "dot", labelKey: "legend.guest", colour: (tokens) => tokens.marks.civilian },
  { group: "legend.group.threat", shape: "sparks", labelKey: "legend.guestStunned", colour: (tokens) => tokens.effects.arcs.color },
];

// How a mark is drawn, for its swatch: several share a colour and differ by shape only.
// Anything not named here is a filled dot.
const LEGEND_SHAPES = {
  // As on the radar, where a dot is two pixels and its colour alone tells little.
  triangle: ["patrol"], diamond: ["rival"], hollow: ["cameraDisabled", "rivalHq"], square: ["keyMark"],
  ring: ["ownHq", "objective", "pinned", "coverShop", "protected", "patrolAlert", "guestRuns"],
  line: ["beamLive", "beamDark", "aimClear", "patrolDown"], dashes: ["aimBlocked"], frame: ["viewFrame"],
};
const legendShape = (mark) => Object.keys(LEGEND_SHAPES).find((s) => LEGEND_SHAPES[s].includes(mark)) ?? "dot";

// [{ groupKey, entries: [{ mark, colour, shape, labelKey }] }]
export function legendRows(marks) {
  const table = marks ?? {};
  return LEGEND_GROUPS.map((g) => ({
    groupKey: g.key,
    entries: g.marks
      .filter((m) => table[m])
      .map((m) => ({ mark: m, colour: table[m], shape: legendShape(m), labelKey: `legend.mark.${m}` })),
  })).filter((g) => g.entries.length);
}

// The stances, explained rather than merely named — the one piece of the legend
// that is about a DECISION rather than a colour.
export const LEGEND_STANCES = STANCES.map((s) => ({
  key: s.key, noteKey: `legend.stance.${s.key.split(".").pop()}`,
}));

// ── KIT, PLACES, DISTRICTS (owner-ruled 2026-08-30) ────────────────────────

// WHAT THIS OPERATIVE IS CARRYING. The credential is the reason this tab
// exists: `credentialTier` was not in the view at all, so a badge bought from
// the vendor was invisible — and the 8f rule gates extraction and acquisition
// behind exactly that badge. A player could cross the map to a secured site
// with no way to know whether the job was even possible.
//
// Items are NOT listed, deliberately: the engine has no inventory model (items
// are used by slot, never owned), and a panel inventing one would be describing
// a game that does not exist.
const CARRY_KEYS = {
  0: "kit.carry.nothing",
  [GOODS_FROM_HERE]: "kit.carry.areaAsset",
};

// What lay at the place he watches is not what he came for.
const carryKey = (view, kind) => (kind === GOODS_FROM_HERE && isWatching(view) ? "kit.carry.byTheWay" : CARRY_KEYS[kind] ?? "kit.carry.something");

export function kitPanel(view, content) {
  const agent = ownAgent(view);
  const tier = view?.credentialTier | 0;
  const disguise = disguiseFor(content, agent?.disguiseId ?? 0);
  return [
    ["kit.credential", tier > 0 ? "kit.credentialTier" : "kit.credentialNone", tier],
    ["kit.disguise", disguise ? disguise.key : "kit.disguiseNone"],
    ["kit.carrying", carryKey(view, agent?.carryKind ?? 0)],
    ["kit.stance", STANCES[agent?.stance ?? 1]?.key ?? "hud.stance.move"],
    ["kit.condition", agent?.condition ?? 0],
    ...(content?.payloads?.shops ?? []).flatMap((s) => s.catalog)
      .filter((i) => i.effect.type === "upgrade" && view?.firm?.upgrades?.includes(i.effect.slot)).map((i) => [i.key, `${i.key}.what`]),
  ];
}

// A DIRECTORY OF DOORS, nearest first. Newly worth having: Q50 took safehouses
// from four per city to twenty-four, so "where is the closest one" became a real
// question rather than a rhetorical one.
//
// Distance only, no bearing (owner-ruled): enough to choose between two doors,
// without the panel quietly taking over the radar's job.
export function placesPanel(view) {
  const agent = ownAgent(view);
  const hx = agent ? Math.floor(agent.x / 256) : (view?.hq?.cellX ?? 0);
  const hy = agent ? Math.floor(agent.y / 256) : (view?.hq?.cellY ?? 0);
  return (view?.buildings ?? [])
    .map((b) => ({
      id: b.id,
      role: buildingRole(b.kind),
      labelKey: `places.${buildingRole(b.kind)}`,
      cellX: b.cellX, cellY: b.cellY,
      distance: Math.abs(b.cellX - hx) + Math.abs(b.cellY - hy),
    }))
    .sort((a, b) => a.distance - b.distance || a.id - b.id);
}

// TRAIT_KEYS already exists above (the drop-zone picker uses it). A second
// copy is how the tile palette ended up in three places — one table.

// One row per district: what it is, how hot, and what it holds FOR YOU. Heat
// follows D20 — the band always, the exact number only where intel was bought,
// which `view.districts` has already decided.
export function districtsPanel(view) {
  const held = new Set();
  for (const h of view?.holdingSites ?? []) {
    if ((h.heldOwn ?? []).length) held.add(`${h.cellX},${h.cellY}`);
  }
  const hqAt = view?.hq ? `${view.hq.cellX},${view.hq.cellY}` : null;
  const districtOf = (cx, cy) => districtUnder(view, cx, cy)?.id ?? -1;
  return (view?.districts ?? []).map((d) => {
    const offers = (view?.board?.contracts ?? []).filter((c) => {
      const site = (view.sites ?? []).find((s) => s.id === c.siteId);
      return site && districtOf(site.cellX, site.cellY) === d.id;
    }).length;
    let holds = 0;
    for (const key of held) {
      const [x, y] = key.split(",").map(Number);
      if (districtOf(x, y) === d.id) holds++;
    }
    return {
      id: d.id,
      traitKey: TRAIT_KEYS[d.trait] ?? "trait.industrial",
      heatBand: d.heatBand | 0,
      heatKey: HEAT_KEYS[d.heatBand | 0] ?? HEAT_KEYS[0],
      heatExact: d.heat >= 0 ? d.heat : null,
      offers,
      hasHq: !!hqAt && districtOf(view.hq.cellX, view.hq.cellY) === d.id,
      holdsYours: holds > 0,
    };
  });
}

// CAREER HISTORY (CI-4, owner-ruled). The only panel here that needed new
// PERSISTED state: everything else derives from the view or the session, but
// "what have I done across sorties" is by definition not answerable from one.
//
// `bank` is a BALANCE and says nothing about a career — a Firm that banked 4000
// and spent 3900 reads identically to one that never worked. `bankedTotal` is
// lifetime earned and never spends down.
export function historyPanel(briefing) {
  const l = briefing?.ledger ?? null;
  if (!l) return [];
  const byKind = l.completedByKind ?? [];
  const rows = [
    ["history.sorties", l.sorties | 0],
    ["history.completed", l.contractsCompleted | 0],
    ["history.banked", l.bankedTotal | 0],
    ["history.seasons", l.seasonsPlayed | 0],
    ["history.recognition", l.recognition | 0],
  ];
  // Per type, in the engine's own kind order. Zero rows are KEPT: "surveillance
  // 0" is a fact about how you play, and dropping empty rows would make the
  // panel silently reshape itself as habits change.
  CONTRACT_KEYS.forEach((key, kind) => {
    rows.push([key, byKind[kind] | 0]);
  });
  return rows;
}
