import { PROPOSAL_STATUS } from '@utils/constants.ts';
import { useProposalOda } from '@/models/proposals/useProposalOda';
import { SubmitResponse, useProposalWriter } from './ProposalWriterContext';
import { useProposalSnapshot } from './useProposalSnapshot';

/** Submits the proposal being edited. */
export function useSubmitProposal() {
  const { prepareSaveToOda } = useProposalOda();
  const { takeSnapshot } = useProposalSnapshot();
  const { queue, submissions } = useProposalWriter();

  // Submits once any save running ahead of it has finished. From now on no draft of the proposal is
  // saved, including one waiting, unless the submission fails
  const submitProposal = (): Promise<SubmitResponse> => {
    const { proposal, values } = takeSnapshot();
    const proposalId = proposal.id;

    // Asking again, e.g. clicking Confirm twice, gives the submission already made
    const existing = submissions.get(proposalId);
    if (existing) {
      return existing;
    }

    const send = prepareSaveToOda(proposal, PROPOSAL_STATUS.SUBMITTED, values);
    // Only a draft can be waiting, as no draft is saved once this submission is recorded below
    queue.cancelWaiting(proposalId, { status: 'skipped' });

    const submission = (async () => {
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
          submissions.delete(proposalId);
        }
      }
      return response;
    })();
    submissions.set(proposalId, submission);
    return submission;
  };

  return { submitProposal };
}
