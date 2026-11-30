import { useFormContext, UseFormReturn } from 'react-hook-form';
import { storageObject } from '@utils/storage/store';
import { Proposal } from '@utils/types/proposal.tsx';
import { PROPOSAL_STATUS } from '@utils/constants.ts';
import { useProposalOda } from '@/models/proposals/useProposalOda';
import { ProposalType } from '@/models/proposals/proposal';
import { isDraftSaveable } from '@/models/proposals/save';
import { useNotify } from '@/utils/notify/useNotify';
import { useProposalWriter } from './ProposalWriterContext';

/** Saves the proposal being edited as a draft. A failed save shows its error; a successful one
 * records when it was saved. */
export function useSaveDraft() {
  const { application } = storageObject.useStore();
  const { saveToOda } = useProposalOda();
  const form = useFormContext<ProposalType>() as UseFormReturn<ProposalType> | null;
  const { notifyError } = useNotify();
  // Every caller (Save button, timer, navigation) shares the provider's queue
  const { queue, submitted, recordSave } = useProposalWriter();

  // TODO: Get the proposal from the new form context
  const proposal = application.content2 as Proposal;

  const canSaveDraft = isDraftSaveable(proposal);

  // Resolves to whether the proposal was saved, once the save ahead of it has finished
  const saveDraft = (): Promise<boolean> => {
    if (!canSaveDraft || submitted.has(proposal.id)) {
      return Promise.resolve(false);
    }
    // Read the form now: by the time this save runs, the form may have moved on (e.g. leaving the
    // editor resets it)
    const values = form?.getValues();
    return queue.enqueue(proposal.id, async () => {
      const response = await saveToOda(proposal, PROPOSAL_STATUS.DRAFT, values);
      if (!response || 'error' in response) {
        notifyError(response?.error ?? 'An unknown error occurred');
        return false;
      }
      // The backend's time for the save, or now if the response does not say
      recordSave(proposal.id, response.metadata?.last_modified_on ?? new Date().toISOString());
      return true;
    });
  };

  return { saveDraft, canSaveDraft };
}
