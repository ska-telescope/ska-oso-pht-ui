import ProposalAccess from '@utils/types/proposalAccess.tsx';
import { proposalAccessFromPdm, proposalAccessToPdm } from '@/models/proposalAccess/proposalAccess';
import { type ApiResult, callApi, UNKNOWN_API_ERROR } from '../apiResult';
import { api } from '../client';

const accessFromList = (data: Parameters<typeof proposalAccessFromPdm>[0][]) => {
  if (!Array.isArray(data)) {
    throw new Error(UNKNOWN_API_ERROR);
  }
  return data.map(proposalAccessFromPdm);
};

export const listAccessForUser = (): Promise<ApiResult<ProposalAccess[]>> =>
  callApi(() => api.access.getAccessForUserOsoApiV18PhtProposalAccessUserGet(), accessFromList);

export const listAccessForProposal = (prslId: string): Promise<ApiResult<ProposalAccess[]>> =>
  callApi(
    () => api.access.getAccessByPrslIdOsoApiV18PhtProposalAccessPrslIdGet(prslId),
    accessFromList
  );

export const createAccess = (access: ProposalAccess): Promise<ApiResult<string>> =>
  callApi(() =>
    api.access.postCreateAccessOsoApiV18PhtProposalAccessCreatePost(proposalAccessToPdm(access))
  );

export const updateAccess = (access: ProposalAccess): Promise<ApiResult<ProposalAccess>> =>
  callApi(
    () =>
      api.access.updateAccessOsoApiV18PhtProposalAccessUserAccessIdPut(
        access.id,
        proposalAccessToPdm(access)
      ),
    proposalAccessFromPdm
  );
