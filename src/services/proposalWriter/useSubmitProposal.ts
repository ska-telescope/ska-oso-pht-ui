import { ProposalBackend } from '@utils/types/proposal.tsx';
import { PROPOSAL_STATUS } from '@utils/constants.ts';
import { useProposalOda } from '@/models/proposals/useProposalOda';
import { useProposalWriter } from './ProposalWriterContext';
import { useProposalSnapshot } from './useProposalSnapshot';

type SubmitResponse = ProposalBackend | { error: string };

/** Submits the proposal being edited. */
export function useSubmitProposal() {
  const { prepareSaveToOda } = useProposalOda();
  const { takeSnapshot } = useProposalSnapshot();
  const { queue, submitted } = useProposalWriter();

  // Submits once any save running ahead of it has finished. From now on no draft of the proposal is
  // saved, including one waiting, unless the submission fails
  const submitProposal = async (): Promise<SubmitResponse> => {
    const { proposal, values } = takeSnapshot();
    const proposalId = proposal.id;
    const send = prepareSaveToOda(proposal, PROPOSAL_STATUS.SUBMITTED, values);
    submitted.add(proposalId);
    queue.cancelWaiting(proposalId, { status: 'skipped' });

    let response: SubmitResponse = { error: 'An unknown error occurred' };
    try {
      await queue.enqueue(proposalId, async () => {
        response = await send();
        return !response || 'error' in response
          ? { status: 'error', error: response?.error ?? 'An unknown error occurred' }
          : { status: 'saved' };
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
