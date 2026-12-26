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

// The contract as he sees it: its terms with his own progress. To read, not to change.
export function asSeenBy(contract, firmId) {
  return contract.contested ? { ...contract, ...jobOf(contract, firmId) } : contract;
}
