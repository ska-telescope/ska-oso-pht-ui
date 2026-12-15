import { PanelDecision } from '@utils/types/panelDecision.tsx';
import {
  panelDecisionFromPdm,
  panelDecisionsFromPdm,
  panelDecisionToPdm
} from '@/models/panels/panelDecisions';
import type { PanelDecision as PanelDecisionPDM } from '@/generated/models';
import { type ApiResult, callApi, UNKNOWN_API_ERROR } from '../apiResult';
import { api } from '../client';

export const listPanelDecisions = (cycleId: string): Promise<ApiResult<PanelDecision[]>> =>
  callApi(
    () => api.panelDecisions.getPanelDecisionsForUserOsoApiV17PhtPanelDecisionGet(),
    (data: PanelDecisionPDM[]) => {
      if (!Array.isArray(data)) {
        throw new Error(UNKNOWN_API_ERROR);
      }
      return panelDecisionsFromPdm(data, cycleId);
    }
  );

export const updatePanelDecision = (decision: PanelDecision): Promise<ApiResult<PanelDecision>> =>
  callApi(
    () =>
      api.panelDecisions.updatePanelDecisionOsoApiV17PhtPanelDecisionDecisionIdPut(
        decision.id,
        panelDecisionToPdm(decision, decision.cycle)
      ),
    (data) => panelDecisionFromPdm(data, decision.cycle)
  );
