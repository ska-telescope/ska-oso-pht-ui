import { PROPOSAL_STATUS } from '@utils/constants.ts';
import { getUserId } from '@utils/aaa/aaaUtils.tsx';
import { type ApiResult, handleApiError, UNKNOWN_API_ERROR } from '../../apiResult/apiResult.ts';
import { osoApiConfiguration } from '../../generatedClient/osoApiConfig.ts';
import type { Proposal as ProposalPDM } from '@/generated/models/proposal';
import { PPTAPIProposalPreparationApiFactory } from '@/generated';
import { clearProposalFormBackup } from '@/models/proposals/proposalFormBackupStorage';

async function PutProposal(
  pdm: ProposalPDM,
  status: string = PROPOSAL_STATUS.DRAFT
): Promise<ApiResult<ProposalPDM>> {
  try {
    // TODO: revisit submission requirements (submitted_on / submitted_by) once the proposal
    //  statuses have been refactored. For now the ODA needs them set on submission.
    const submitted = status === PROPOSAL_STATUS.SUBMITTED;
    const payload: ProposalPDM = {
      ...pdm,
      status: status as ProposalPDM['status'],
      ...(submitted && { submitted_on: new Date().toISOString(), submitted_by: getUserId() })
    };

    const result = await PPTAPIProposalPreparationApiFactory(
      osoApiConfiguration
    ).updateProposalOsoApiV17PhtPrslsPrslIdPut(payload.prsl_id as string, payload);
    if (!result?.data) {
      return { error: UNKNOWN_API_ERROR };
    }
    if (payload.prsl_id) {
      clearProposalFormBackup(payload.prsl_id);
    }
    return { data: result.data };
  } catch (err) {
    return handleApiError(err);
  }
}

export default PutProposal;
