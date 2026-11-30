import { PROPOSAL_STATUS } from '@utils/constants.ts';
import { useProposalOda } from '@/models/proposals/useProposalOda';
import { isDraftSaveable } from '@/models/proposals/save';
import { useProposalWriter, WriteResult } from './ProposalWriterContext';
import { useProposalSnapshot } from './useProposalSnapshot';

/** Saves the proposal being edited as a draft, and records when it was saved. The caller decides
 * what to show the user. */
export function useSaveDraft() {
  const { prepareSaveToOda } = useProposalOda();
  const { proposal, takeSnapshot } = useProposalSnapshot();
  // Every caller (Save button, timer, navigation) shares the provider's queue
  const { queue, submissions, recordSave } = useProposalWriter();

  const canSaveDraft = isDraftSaveable(proposal);

  // Resolves once the save ahead of it has finished and this one has run
  const saveDraft = (): Promise<WriteResult> => {
    if (!canSaveDraft || submissions.has(proposal.id)) {
      return Promise.resolve({ status: 'skipped' });
    }
    const { proposal: saved, values } = takeSnapshot();
    const send = prepareSaveToOda(saved, PROPOSAL_STATUS.DRAFT, values);
    return queue.enqueue(saved.id, async () => {
      const response = await send();
      if (!response || 'error' in response) {
        return { status: 'error', error: response?.error ?? 'An unknown error occurred' };
      }
      // The backend's time for the save, or now if the response does not say
      recordSave(saved.id, response.metadata?.last_modified_on ?? new Date().toISOString());
      return { status: 'saved' };
    });
  };

  return { saveDraft, canSaveDraft };
}
