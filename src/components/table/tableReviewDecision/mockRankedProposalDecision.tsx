import { FileUploadStatus } from '@ska-telescope/ska-gui-components';
import { PANEL_DECISION_STATUS, REVIEW_TYPE } from '@/utils/constants';
import { ProposalReview } from '@/utils/types/proposalReview';
import { RankedProposalDecisionType } from '@/utils/types/proposalDecision';

export const mockScienceReview = (rank: number, status = PANEL_DECISION_STATUS.REVIEWED) =>
  ({
    panelId: 'panel-1',
    id: `review-${rank}`,
    cycle: 'CYCLE-1',
    reviewerId: 'reviewer-1',
    prslId: 'prsl-1',
    reviewType: {
      kind: REVIEW_TYPE.SCIENCE,
      rank,
      conflict: { hasConflict: false, reason: '' },
      excludedFromDecision: false
    },
    comments: '',
    srcNet: '',
    submittedOn: null,
    submittedBy: null,
    status
  }) satisfies ProposalReview;

export const mockRankedProposalDecision = (
  overrides: Partial<RankedProposalDecisionType> = {}
): RankedProposalDecisionType => ({
  id: 'prsl-1',
  key: 'prsl-1',
  title: 'Sample Review Title',
  status: '',
  lastUpdated: '2025-09-17T10:00:00Z',
  lastUpdatedBy: '',
  createdOn: '',
  createdBy: '',
  version: 1,
  cycle: 'CYCLE-1',
  scienceCategory: 'biology',
  sciencePDF: null,
  scienceLoadStatus: FileUploadStatus.INITIAL,
  technicalPDF: null,
  calibrationStrategy: [],
  reviews: [],
  score: 0,
  displayRank: 1,
  decisionRank: 1,
  ...overrides
});
