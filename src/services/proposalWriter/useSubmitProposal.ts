import { useFormContext, UseFormReturn } from 'react-hook-form';
import { storageObject } from '@utils/storage/store';
import { Proposal, ProposalBackend } from '@utils/types/proposal.tsx';
import { PROPOSAL_STATUS } from '@utils/constants.ts';
import { useProposalOda } from '@/models/proposals/useProposalOda';
import { ProposalType } from '@/models/proposals/proposal';
import { useProposalWriter } from './ProposalWriterContext';

type SubmitResponse = ProposalBackend | { error: string };

/** Submits the proposal being edited. */
export function useSubmitProposal() {
  const { application } = storageObject.useStore();
  const { saveToOda } = useProposalOda();
  const form = useFormContext<ProposalType>() as UseFormReturn<ProposalType> | null;
  const { queue, submitted } = useProposalWriter();

  // TODO: Get the proposal from the new form context
  const proposal = application.content2 as Proposal;

  // Submits once any save running ahead of it has finished. From now on no draft of the proposal is
  // saved, including one waiting, unless the submission fails
  const submitProposal = async (): Promise<SubmitResponse> => {
    const proposalId = proposal.id;
    const values = form?.getValues();
    submitted.add(proposalId);
    queue.cancelWaiting(proposalId, false);

    let response: SubmitResponse = { error: 'An unknown error occurred' };
    try {
      await queue.enqueue(proposalId, async () => {
        response = await saveToOda(proposal, PROPOSAL_STATUS.SUBMITTED, values);
        return !!response && !('error' in response);
      });
    } finally {
      if (!response || 'error' in response) {
        submitted.delete(proposalId);
      }
    }
    return response;
  };

  return { submitProposal };
}
