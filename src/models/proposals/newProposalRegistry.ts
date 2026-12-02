// The proposals the user created in this session that may not be saved yet, so have no access
// record. Memory only, so a reload forgets them and the proposal's access is checked in full.
const newProposalIds = new Set<string>();

export const markNewProposal = (id: string) => newProposalIds.add(id);
export const isNewProposal = (id: string) => newProposalIds.has(id);
export const unmarkNewProposal = (id: string) => newProposalIds.delete(id);
