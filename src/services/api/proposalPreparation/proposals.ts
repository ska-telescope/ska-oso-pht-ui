import { PROPOSAL_STATUS } from '@utils/constants.ts';
import { getUserId } from '@utils/aaa/aaaUtils.tsx';
import type { Proposal as ProposalPDM } from '@/generated/models/proposal';
import { type ProposalSummary, proposalSummariesFromPdm } from '@/models/proposals/proposalSummary';
import { type ApiResult, callApi, UNKNOWN_API_ERROR } from '../apiResult';
import { api } from '../client';

const summariesFromList = (data: ProposalPDM[]): ProposalSummary[] => {
  if (!Array.isArray(data)) {
    throw new Error(UNKNOWN_API_ERROR);
  }
  return proposalSummariesFromPdm(data);
};

export const listMyProposals = (): Promise<ApiResult<ProposalSummary[]>> =>
  callApi(() => api.proposals.getProposalsForUserOsoApiV17PhtPrslsMineGet(), summariesFromList);

// Submitted or under review
export const listReviewableProposals = (): Promise<ApiResult<ProposalSummary[]>> =>
  callApi(
    () => api.proposals.getProposalsByStatusOsoApiV17PhtPrslsReviewableGet(),
    summariesFromList
  );

// The editor's calls exchange the PDM; useProposalOda maps the form to and from it

// TODO: revisit submission requirements (submitted_on / submitted_by) once the proposal statuses
//  have been refactored. For now the ODA needs them set on submission.
const withStatus = (pdm: ProposalPDM, status: string): ProposalPDM => ({
  ...pdm,
  status: status as ProposalPDM['status'],
  ...(status === PROPOSAL_STATUS.SUBMITTED && {
    submitted_on: new Date().toISOString(),
    submitted_by: getUserId()
  })
});

export const getProposal = (id: string): Promise<ApiResult<ProposalPDM>> =>
  callApi(() => api.proposals.getProposalOsoApiV17PhtPrslsPrslIdGet(id));

export const updateProposal = (
  pdm: ProposalPDM,
  status: string = PROPOSAL_STATUS.DRAFT
): Promise<ApiResult<ProposalPDM>> =>
  callApi(() => {
    const payload = withStatus(pdm, status);
    return api.proposals.updateProposalOsoApiV17PhtPrslsPrslIdPut(
      payload.prsl_id as string,
      payload
    );
  });

// The PDM already holds the new proposal's ID, minted with SKUID when it was started or cloned.
// The backend adds the caller as an accepted PI.
export const createProposal = (pdm: ProposalPDM): Promise<ApiResult<ProposalPDM>> =>
  callApi(() =>
    api.proposals.createProposalOsoApiV17PhtPrslsCreatePost(withStatus(pdm, PROPOSAL_STATUS.DRAFT))
  );

export interface ProposalValidation {
  valid: boolean;
  errors: string[];
}

// The generated client types the validate response as any object, so its shape is given here
interface ValidateResponseData {
  result: boolean;
  validation_errors?: string[];
}

export const validateProposal = (pdm: ProposalPDM): Promise<ApiResult<ProposalValidation>> =>
  callApi(
    () =>
      // submitted_on is null, as the ODA does not accept ''
      api.proposals.validateProposalOsoApiV17PhtPrslsValidatePost({
        ...withStatus(pdm, PROPOSAL_STATUS.DRAFT),
        submitted_on: null,
        submitted_by: ''
      }),
    (data) => {
      const response = data as unknown as ValidateResponseData;
      if (typeof response.result !== 'boolean') {
        throw new Error(UNKNOWN_API_ERROR);
      }
      return { valid: response.result, errors: response.validation_errors ?? [] };
    }
  );
