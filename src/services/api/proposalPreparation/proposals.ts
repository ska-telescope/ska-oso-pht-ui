import { PROPOSAL_STATUS } from '@utils/constants.ts';
import { getUserId } from '@utils/aaa/aaaUtils.tsx';
import type { Proposal as ProposalPDM } from '@/generated/models/proposal';
import { type ProposalSummary, proposalSummariesFromPdm } from '@/models/proposals/proposalSummary';
import { type ApiResult, callApi, UNKNOWN_API_ERROR } from '../apiResult';
import { api } from '../client';

/*
 * The proposal lists.
 */

// A list response that isn't a list is malformed, so it is an error rather than an empty list
const summariesFromList = (data: ProposalPDM[]): ProposalSummary[] => {
  if (!Array.isArray(data)) {
    throw new Error(UNKNOWN_API_ERROR);
  }
  return proposalSummariesFromPdm(data);
};

/** The proposals the user is a member of, most recently updated first. */
export const listMyProposals = (): Promise<ApiResult<ProposalSummary[]>> =>
  callApi(() => api.proposals.getProposalsForUserOsoApiV17PhtPrslsMineGet(), summariesFromList);

/** The proposals the user can review (submitted or under review), most recently updated first. */
export const listReviewableProposals = (): Promise<ApiResult<ProposalSummary[]>> =>
  callApi(
    () => api.proposals.getProposalsByStatusOsoApiV17PhtPrslsReviewableGet(),
    summariesFromList
  );

/*
 * The proposal being edited. These calls take and give the PDM; the form's values are mapped to
 * and from it by useProposalOda (see models/proposals/pdmMapper).
 */

/**
 * The PDM with the given status. Submission also records when and by whom.
 * TODO: revisit submission requirements (submitted_on / submitted_by) once the proposal statuses
 *  have been refactored. For now the ODA needs them set on submission.
 */
const withStatus = (pdm: ProposalPDM, status: string): ProposalPDM => ({
  ...pdm,
  status: status as ProposalPDM['status'],
  ...(status === PROPOSAL_STATUS.SUBMITTED && {
    submitted_on: new Date().toISOString(),
    submitted_by: getUserId()
  })
});

/** Fetches the proposal from the ODA in its PDM shape. */
export const getProposal = (id: string): Promise<ApiResult<ProposalPDM>> =>
  callApi(() => api.proposals.getProposalOsoApiV17PhtPrslsPrslIdGet(id));

/** Saves the proposal to the ODA, with the given status. */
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

/**
 * Creates a proposal in the ODA, as a draft. The PDM holds the new proposal's own ID, minted with
 * SKUID when it was started or cloned.
 *
 * The backend adds the caller as an accepted PI and returns the proposal as stored.
 */
export const createProposal = (pdm: ProposalPDM): Promise<ApiResult<ProposalPDM>> =>
  callApi(() =>
    api.proposals.createProposalOsoApiV17PhtPrslsCreatePost(withStatus(pdm, PROPOSAL_STATUS.DRAFT))
  );

/** Whether the ODA finds the proposal valid, and if not, why. */
export interface ProposalValidation {
  valid: boolean;
  errors: string[];
}

// The generated client types the validate response as any object, so its shape is given here
interface ValidateResponseData {
  result: boolean;
  validation_errors?: string[];
}

/** Asks the ODA whether the proposal is valid, as it would be saved as a draft. */
export const validateProposal = (pdm: ProposalPDM): Promise<ApiResult<ProposalValidation>> =>
  callApi(
    () =>
      // Validated as a draft. submitted_on is null, as the ODA does not accept ''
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
