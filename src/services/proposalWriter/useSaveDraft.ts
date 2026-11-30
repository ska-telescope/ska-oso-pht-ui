import { PROPOSAL_STATUS } from '@utils/constants.ts';
import { useProposalOda } from '@/models/proposals/useProposalOda';
import { isDraftSaveable } from '@/models/proposals/save';
import { useNotify } from '@/utils/notify/useNotify';
import { useProposalWriter } from './ProposalWriterContext';
import { useProposalSnapshot } from './useProposalSnapshot';

/** Saves the proposal being edited as a draft. A failed save shows its error; a successful one
 * records when it was saved. */
export function useSaveDraft() {
  const { prepareSaveToOda } = useProposalOda();
  const { proposal, takeSnapshot } = useProposalSnapshot();
  const { notifyError } = useNotify();
  // Every caller (Save button, timer, navigation) shares the provider's queue
  const { queue, submitted, recordSave } = useProposalWriter();

  const canSaveDraft = isDraftSaveable(proposal);

  // Resolves to whether the proposal was saved, once the save ahead of it has finished
  const saveDraft = (): Promise<boolean> => {
    if (!canSaveDraft || submitted.has(proposal.id)) {
      return Promise.resolve(false);
    }
    const { proposal: saved, values } = takeSnapshot();
    const send = prepareSaveToOda(saved, PROPOSAL_STATUS.DRAFT, values);
    return queue.enqueue(saved.id, async () => {
      const response = await send();
      if (!response || 'error' in response) {
        notifyError(response?.error ?? 'An unknown error occurred');
        return false;
      }
      // The backend's time for the save, or now if the response does not say
      recordSave(saved.id, response.metadata?.last_modified_on ?? new Date().toISOString());
      return true;
    });
  };

  return { saveDraft, canSaveDraft };
}
