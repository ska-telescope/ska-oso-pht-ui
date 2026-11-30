import React, { createContext, use, useCallback, useMemo, useState } from 'react';
import { Proposal } from '@utils/types/proposal.tsx';
import { createWriteQueue, WriteQueue } from './writeQueue';

type LastSave = { proposalId: string; savedOn: string };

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
  /** Proposals being or already submitted. A draft save would return a proposal to draft, and a
   * submitted proposal cannot be edited again, so no more drafts of these are saved */
  submitted: Set<string>;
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
  submitted: new Set<string>(),
  recordSave: () => {},
  lastSave: null,
  lastSavedOn: (proposal) => proposal.lastUpdated
});

/** Writes the proposals edited below it one at a time, knows which have been submitted, and
 * remembers when each was last saved. */
export const ProposalWriterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [queue] = useState(() => createWriteQueue<WriteResult>());
  const [submitted] = useState(() => new Set<string>());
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
    () => ({ queue, submitted, recordSave, lastSave, lastSavedOn }),
    [queue, submitted, recordSave, lastSave, lastSavedOn]
  );
  return <ProposalWriterContext value={value}>{children}</ProposalWriterContext>;
};

/** For the hooks that write proposals: the shared queue, which proposals have been submitted, and
 * where to record a save. */
export const useProposalWriter = () => {
  const { queue, submitted, recordSave } = use(ProposalWriterContext);
  return { queue, submitted, recordSave };
};

/** When proposals were last saved. */
export const useLastSaved = () => {
  const { lastSave, lastSavedOn } = use(ProposalWriterContext);
  return { lastSave, lastSavedOn };
};
