import { Panel } from '@utils/types/panel.tsx';
import { panelFromPdm, panelsFromPdm, panelToPdm } from '@/models/panels/panels';
import type {
  Panel as PanelPDM,
  ResponseAutoAssignToPanelOsoApiV18PhtPanelsAssignmentsPost,
  ResponseAutoCreatePanelOsoApiV18PhtPanelsGeneratePost
} from '@/generated/models';
import { type ApiResult, callApi, UNKNOWN_API_ERROR } from '../apiResult';
import { api } from '../client';

export const listPanels = (): Promise<ApiResult<Panel[]>> =>
  callApi(
    () => api.panels.getPanelsOsoApiV18PhtPanelsGet(),
    (data: PanelPDM[]) => {
      if (!Array.isArray(data)) {
        throw new Error(UNKNOWN_API_ERROR);
      }
      return panelsFromPdm(data);
    }
  );

// The panel's own cycle takes precedence over cycleId
export const updatePanel = (panel: Panel, cycleId: string): Promise<ApiResult<Panel>> =>
  callApi(
    () => api.panels.updatePanelOsoApiV18PhtPanelsPanelIdPut(panel.id, panelToPdm(panel, cycleId)),
    panelFromPdm
  );

// One panel per science category
export const generatePanels = (): Promise<
  ApiResult<ResponseAutoCreatePanelOsoApiV18PhtPanelsGeneratePost>
> => callApi(() => api.panels.autoCreatePanelOsoApiV18PhtPanelsGeneratePost());

export const assignToPanels = (
  cycleDescription: string
): Promise<ApiResult<ResponseAutoAssignToPanelOsoApiV18PhtPanelsAssignmentsPost>> =>
  callApi(() => api.panels.autoAssignToPanelOsoApiV18PhtPanelsAssignmentsPost(cycleDescription));
