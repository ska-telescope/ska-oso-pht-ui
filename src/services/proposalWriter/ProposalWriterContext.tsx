import React, { createContext, use, useCallback, useMemo, useState } from 'react';
import { Proposal, ProposalBackend } from '@utils/types/proposal.tsx';
import { createWriteQueue, WriteQueue } from './writeQueue';

type LastSave = { proposalId: string; savedOn: string };

export type SubmitResponse = ProposalBackend | { error: string };

/** How a write ended: saved, skipped without being sent (e.g. a draft of a submitted proposal), or
 * failed with an error to show. */
export type WriteResult =
  { status: 'saved' } | { status: 'skipped' } | { status: 'error'; error: string };

// The later of two times; a missing or unreadable one loses to the other
const later = (a?: string, b?: string) => {
  const aTime = a ? Date.parse(a) : NaN;
  const bTime = b ? Date.parse(b) : NaN;
  if (isNaN(aTime)) return b;
  if (isNaN(bTime)) return a;
  return aTime >= bTime ? a : b;
};

type ProposalWriterContextValue = {
  /** Every write of a proposal goes through this one queue, whoever asks for it */
  queue: WriteQueue<WriteResult>;
  /** The submission of each proposal being or already submitted. A draft save would return a
   * proposal to draft, and a submitted proposal cannot be edited again, so no more drafts of these
   * are saved */
  submissions: Map<string, Promise<SubmitResponse>>;
  recordSave: (proposalId: string, savedOn: string) => void;
  /** The latest save this session, of any proposal; a new object for every save */
  lastSave: LastSave | null;
  /** When the proposal was last saved: its save this session or the time it was loaded with,
   * whichever is later (someone else may have saved it since) */
  lastSavedOn: (proposal: Proposal) => string | undefined;
};

// Without a provider writes still go one at a time, but saves are not remembered: the loaded time
// is given
const ProposalWriterContext = createContext<ProposalWriterContextValue>({
  queue: createWriteQueue<WriteResult>(),
  submissions: new Map<string, Promise<SubmitResponse>>(),
  recordSave: () => {},
  lastSave: null,
  lastSavedOn: (proposal) => proposal.lastUpdated
});

/** Writes the proposals edited below it one at a time, knows which have been submitted, and
 * remembers when each was last saved. */
export const ProposalWriterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [queue] = useState(() => createWriteQueue<WriteResult>());
  const [submissions] = useState(() => new Map<string, Promise<SubmitResponse>>());
  const [lastSave, setLastSave] = useState<LastSave | null>(null);

  const recordSave = useCallback(
    (proposalId: string, savedOn: string) => setLastSave({ proposalId, savedOn }),
    []
  );

  // A save of another proposal says nothing about this one
  const lastSavedOn = useCallback(
    (proposal: Proposal) =>
      later(
        lastSave?.proposalId === proposal.id ? lastSave.savedOn : undefined,
        proposal.lastUpdated
      ),
    [lastSave]
  );

  const value = useMemo(
    () => ({ queue, submissions, recordSave, lastSave, lastSavedOn }),
    [queue, submissions, recordSave, lastSave, lastSavedOn]
  );
  return <ProposalWriterContext value={value}>{children}</ProposalWriterContext>;
};

/** For the hooks that write proposals: the shared queue, the submission of each proposal, and
 * where to record a save. */
export const useProposalWriter = () => {
  const { queue, submissions, recordSave } = use(ProposalWriterContext);
  return { queue, submissions, recordSave };
};

/** When proposals were last saved. */
export const useLastSaved = () => {
  const { lastSave, lastSavedOn } = use(ProposalWriterContext);
  return { lastSave, lastSavedOn };
};
