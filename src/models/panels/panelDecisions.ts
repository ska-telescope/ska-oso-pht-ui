import { PanelDecision } from '@utils/types/panelDecision.tsx';
import { Metadata } from '@utils/types/metadata.tsx';
import { getUniqueMostRecentItems } from '@utils/helpers.ts';
import type {
  PanelDecision as PanelDecisionPDM,
  PanelReviewStatus,
  Recommendation
} from '@/generated/models';

// The decision's own cycle takes precedence over cycleId
export const panelDecisionFromPdm = (pdm: PanelDecisionPDM, cycleId: string): PanelDecision => ({
  id: pdm.decision_id as string,
  panelId: pdm.panel_id,
  cycle: pdm.cycle || cycleId,
  proposalId: pdm.prsl_id,
  // The ODA fills in the metadata of all it stores, so the PDM's optional fields are present
  metaData: pdm.metadata as Metadata,
  recommendation: pdm.recommendation as string,
  rank: pdm.rank as number,
  status: pdm.status as string
});

// The ODA can return several versions of each; only the latest is kept
export const panelDecisionsFromPdm = (pdms: PanelDecisionPDM[], cycleId: string): PanelDecision[] =>
  (pdms.length > 1
    ? (getUniqueMostRecentItems(pdms, 'decision_id') as PanelDecisionPDM[])
    : pdms
  ).map((pdm) => panelDecisionFromPdm(pdm, cycleId));

// The decision's own cycle takes precedence over cycleId. Who decided it, and when, aren't in the
// PDM: its metadata records the change.
export const panelDecisionToPdm = (decision: PanelDecision, cycleId: string): PanelDecisionPDM => ({
  decision_id: decision.id,
  panel_id: decision.panelId,
  cycle: decision.cycle || cycleId,
  prsl_id: decision.proposalId,
  recommendation: decision.recommendation as Recommendation,
  rank: decision.rank,
  status: decision.status as PanelReviewStatus
});
