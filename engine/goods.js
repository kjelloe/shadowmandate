// engine/goods.js — what an operative has in his hands, and for which job (S06, D83/Q133).
//
// One load does one job. A parcel, a dossier and a man freed belong to the job they were
// got for; what comes out of a compound fits any job there, so it belongs to the one that
// is on its way home with it. Contracts and compounds both ask here.

import { agentCell } from "./detection.js";
import { jobOf } from "./jobs.js";

export const CARRY_AREA_ASSET = 7;
// From contracts.js, which imports this file: courier, extraction, acquisition.
const SURVEILLANCE = 1, EXTRACTION = 2, WITH_GOODS = [0, EXTRACTION, 4], STAGE_RETURN = 3;

const isRecovery = (contract) => (contract.recoverAgentId ?? -1) >= 0;
const jobsOf = (state, agent) => state.contractPool.filter((c) => agent.contractIds.includes(c.id));

export function carriesFor(state, agent, contract) {
  if (agent.carryKind === 0) return false;
  if (agent.carryKind !== CARRY_AREA_ASSET) return agent.carryRef === contract.id;
  const fits = (c) => c.kind === EXTRACTION && !isRecovery(c) && c.siteId === agent.carryRef;
  return fits(contract) && !jobsOf(state, agent).some((c) =>
    c.id !== contract.id && fits(c) && jobOf(c, agent.firmId)?.stage === STAGE_RETURN);
}

export function handsFull(state, agent) {
  return jobsOf(state, agent).some((c) => carriesFor(state, agent, c));
}

// He is here to watch this place and has no job that wants what is in it, so he leaves it where it is: with the goods in
// his hands he was told to go. Whoever has no job here may take them, to spoil somebody else's (S17).
export function onlyWatches(state, agent, siteId) {
  const isFor = (kind) => jobsOf(state, agent).some((c) => c.kind === kind && !isRecovery(c) && jobOf(c, agent.firmId)?.siteId === siteId);
  return isFor(SURVEILLANCE) && !isFor(EXTRACTION);
}

// His next step on this job is to pick something up, and he has something else.
export function waitsForHands(state, agent, contract) {
  return agent.contractIds.includes(contract.id) && WITH_GOODS.includes(contract.kind)
    && contract.stage < STAGE_RETURN && !carriesFor(state, agent, contract) && handsFull(state, agent);
}

// The job at hand, when there are several: the one whose goods he has.
export function loadedFirst(state, agent, contracts) {
  const loaded = contracts.find((c) => carriesFor(state, agent, c));
  return loaded ? [loaded, ...contracts.filter((c) => c !== loaded)] : contracts;
}

// They fall where he stands. A compound's are in their place again (S17).
export function putDown(state, agent) {
  if (agent.carryKind === 0) return;
  const { x, y } = agentCell(agent);
  state.events.push({ type: "carryDropped", agentId: agent.id, kind: agent.carryKind, cellX: x, cellY: y });
  if (agent.carryKind === CARRY_AREA_ASSET) restore(state, agent.carryRef);
  agent.carryKind = 0;
  agent.carryRef = -1;
}

export function restore(state, siteId) {
  const area = state.areas.find((a) => a.siteId === siteId);
  if (area) area.assetTaken = 0;
}
