// engine/jobs.js — how far each Firm is with a contract (S06, D81/Q118).
//
// An ordinary contract is one Firm's, and its progress is on the contract itself. A
// contested one has a record per Firm racing for it, in the order they took it, with
// the same fields. Whoever reads or changes progress asks here; on a contested contract
// `contract.stage` only says whether anybody has taken it. A leaf, so everybody can.

const TRAVEL = 1;       // STAGE_TRAVEL

export function newRun(contract, firmId) {
  return {
    firmId, stage: TRAVEL, stageTicks: 0, graceTicks: 0, burnsTaken: 0, legsDone: 0,
    breachTicks: 0, timesTaken: 0,
    // Sabotage goes on to its second site, each Firm when it is there.
    siteId: contract.siteId, siteIdB: contract.siteIdB,
  };
}

export function isOn(contract, firmId) {
  return contract.contested ? contract.runs.some((r) => r.firmId === firmId) : contract.acceptedBy === firmId;
}

// The record that is his, to be changed in place, or null.
export function jobOf(contract, firmId) {
  if (contract.contested) return contract.runs.find((r) => r.firmId === firmId) ?? null;
  return contract.acceptedBy === firmId ? contract : null;
}

// What an AI Firm stays away from for a while (S07): a site where its post ended in deadlock, a
// job it was taken on again and again. Without it the board gives it back at once.
export function stayAway(state, firmId, { siteId = -1, contractId = -1 }) {
  const firm = state.firms[firmId];
  if (!firm.isAi) return;
  const { jobTicks, siteTicks } = state.rules.ai_firms.patience;
  firm.staysAway = firm.staysAway.filter((w) => w.untilTick > state.tick);
  firm.staysAway.push({ siteId, contractId, untilTick: (state.tick + (contractId >= 0 ? jobTicks : siteTicks)) | 0 });
}
export const keepsAwayFrom = (state, firm, contract) => firm.staysAway.some((w) => w.untilTick > state.tick
  && (w.contractId === contract.id || (w.siteId >= 0 && (w.siteId === contract.siteId || w.siteId === contract.siteIdB))));

// The contract as he sees it: its terms with his own progress. To read, not to change.
export function asSeenBy(contract, firmId) {
  return contract.contested ? { ...contract, ...jobOf(contract, firmId) } : contract;
}
