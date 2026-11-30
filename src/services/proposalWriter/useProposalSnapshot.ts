import { useFormContext, UseFormReturn } from 'react-hook-form';
import { storageObject } from '@utils/storage/store';
import { Proposal } from '@utils/types/proposal.tsx';
import { ProposalType } from '@/models/proposals/proposal';

export type ProposalSnapshot = { proposal: Proposal; values: ProposalType | undefined };

/** Gives the proposal being edited, and takes snapshots of it and its form values to write. */
export function useProposalSnapshot() {
  const { application } = storageObject.useStore();
  const form = useFormContext<ProposalType>() as UseFormReturn<ProposalType> | null;

  // TODO: Get the proposal from the new form context
  const proposal = application.content2 as Proposal;

  // A write takes a snapshot of the form state when it is requested, as it may wait in the queue
  // while the form moves on. The snapshot holds the store's proposal and the form values, which the
  // write builds its request from straight away.
  const takeSnapshot = (): ProposalSnapshot => ({ proposal, values: form?.getValues() });

  return { proposal, takeSnapshot };
}
