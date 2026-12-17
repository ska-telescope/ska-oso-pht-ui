import type { ProposalSummary } from '@/models/proposals/proposalSummary';
import { PanelDecision } from './panelDecision';
import { ProposalReview } from './proposalReview';
import { RankedProposal } from '@/utils/rankProposals/rankProposals';

// A proposal brought together with its reviews and panel decision for the decision list
export type ProposalDecisionType = ProposalSummary & {
  decisions?: PanelDecision;
  reviews: ProposalReview[];
  key: string;
};

export type RankedProposalDecisionType = RankedProposal<ProposalDecisionType>;

// A proposal sent to be saved with the decision chosen for it, which may not be complete
export type ProposalDecisionUpdateType = Omit<ProposalDecisionType, 'decisions'> & {
  decisions?: Partial<PanelDecision>;
};
