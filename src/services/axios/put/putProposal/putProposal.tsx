import {
  OSO_SERVICES_PROPOSAL_PATH,
  PROPOSAL_STATUS,
  SKA_OSO_SERVICES_URL
} from '@utils/constants.ts';
import Proposal, { ProposalBackend } from '@utils/types/proposal.tsx';
import { AxiosAuthClient } from '../../axiosAuthClient/axiosAuthClient.ts';
import MappingPutProposal from './putProposalMapping.tsx';
import { MockProposalFrontend } from './mockProposalFrontend.tsx';
import type { ProposalType } from '@/models/proposals/proposal';
import { mapFormToPdm } from '@/models/proposals/pdmMapper';

export function mockPutProposal() {
  return MappingPutProposal(MockProposalFrontend, PROPOSAL_STATUS.DRAFT);
}

type PutProposalResponse = ProposalBackend | { error: string };

const toError = (e: unknown): { error: string } => ({
  error: e instanceof Error ? e.message : 'error.API_UNKNOWN_ERROR'
});

/**
 * Builds the request from the proposal and form values now, and gives a function that sends it.
 * However long the send waits, it sends the proposal as it was when it was prepared.
 */
export function preparePutProposal(
  authAxiosClient: AxiosAuthClient,
  proposal: Proposal,
  status?: string,
  formValues?: ProposalType
): () => Promise<PutProposalResponse> {
  let payload: ProposalBackend;
  try {
    const convertedProposal = MappingPutProposal(proposal, status as string);
    payload = formValues ? mapFormToPdm(formValues, convertedProposal) : convertedProposal;
  } catch (e) {
    const error = toError(e);
    return () => Promise.resolve(error);
  }

  return async () => {
    try {
      const URL_PATH = `${OSO_SERVICES_PROPOSAL_PATH}/${payload.prsl_id}`;
      const result = await authAxiosClient.put(`${SKA_OSO_SERVICES_URL}${URL_PATH}`, payload);
      return !result || !result?.data ? { error: 'error.API_UNKNOWN_ERROR' } : result.data;
    } catch (e) {
      return toError(e);
    }
  };
}

function PutProposal(
  authAxiosClient: AxiosAuthClient,
  proposal: Proposal,
  status?: string,
  formValues?: ProposalType
): Promise<PutProposalResponse> {
  return preparePutProposal(authAxiosClient, proposal, status, formValues)();
}

export default PutProposal;
