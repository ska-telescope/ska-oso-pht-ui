import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { storageObject } from '@utils/storage/store';
import completeMockStore from '@utils/MockStore';
import { PROPOSAL_STATUS } from '@/utils/constants';
import { useSubmitProposal } from './useSubmitProposal';
import { useSaveDraft } from './useSaveDraft';
import { createWriteQueue, WriteQueue } from './writeQueue';

const mockSaveToOda = vi.hoisted(() => vi.fn());
// Prepares a save and gives its send, which calls mockSaveToOda with what was prepared
const mockPrepareSaveToOda = vi.hoisted(() =>
  vi.fn(
    (...args: unknown[]) =>
      () =>
        mockSaveToOda(...args)
  )
);
// The provider's queue and submissions, shared by both hooks; each test gets fresh ones
const mockWriter = vi.hoisted(() => ({
  queue: undefined as unknown as WriteQueue<boolean>,
  submissions: new Map<string, Promise<unknown>>(),
  recordSave: vi.fn()
}));

vi.mock('@/models/proposals/useProposalOda', () => ({
  useProposalOda: () => ({ prepareSaveToOda: mockPrepareSaveToOda })
}));

vi.mock('./ProposalWriterContext', () => ({
  useProposalWriter: () => mockWriter
}));

const proposal = completeMockStore.application.content2;
const originalUseStore = storageObject.useStore;

// Both hooks, as the banner and the auto-save see them
const render = () => {
  storageObject.useStore = () =>
    completeMockStore as unknown as ReturnType<typeof originalUseStore>;
  return renderHook(() => ({ ...useSaveDraft(), ...useSubmitProposal() })).result.current;
};

describe('useSubmitProposal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWriter.queue = createWriteQueue<boolean>();
    mockWriter.submissions = new Map<string, Promise<unknown>>();
  });

  afterEach(() => {
    storageObject.useStore = originalUseStore;
  });

  test('submits the proposal and gives the response', async () => {
    const response = { prsl_id: proposal.id };
    mockSaveToOda.mockResolvedValue(response);
    await expect(render().submitProposal()).resolves.toBe(response);
    expect(mockSaveToOda).toHaveBeenCalledWith(proposal, PROPOSAL_STATUS.SUBMITTED, undefined);
  });

  test('waits for a running save, and drops the waiting draft and any later ones', async () => {
    let finishFirst: (value: object) => void = () => {};
    mockSaveToOda
      .mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
      .mockResolvedValue({ prsl_id: proposal.id });
    const { saveDraft, submitProposal } = render();
    const running = saveDraft();
    const waitingDraft = saveDraft();
    const submit = submitProposal();

    await Promise.resolve();
    expect(mockSaveToOda).toHaveBeenCalledOnce();
    // The submission is prepared straight away, while it waits to be sent
    expect(mockPrepareSaveToOda).toHaveBeenLastCalledWith(
      proposal,
      PROPOSAL_STATUS.SUBMITTED,
      undefined
    );
    // e.g. leaving the page after submitting
    await expect(saveDraft()).resolves.toEqual({ status: 'skipped' });

    finishFirst({ prsl_id: proposal.id });
    await expect(running).resolves.toEqual({ status: 'saved' });
    await expect(waitingDraft).resolves.toEqual({ status: 'skipped' });
    await submit;
    expect(mockSaveToOda.mock.calls.map(([, status]) => status)).toEqual([
      PROPOSAL_STATUS.DRAFT,
      PROPOSAL_STATUS.SUBMITTED
    ]);
  });

  test('gives a second request the first submission, sending it once', async () => {
    let finishFirst: (value: object) => void = () => {};
    const response = { prsl_id: proposal.id };
    mockSaveToOda
      .mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
      .mockResolvedValue(response);
    const { saveDraft, submitProposal } = render();
    const running = saveDraft();
    // e.g. clicking Confirm twice while a slow save runs, then the timer saving
    const first = submitProposal();
    const second = submitProposal();
    const autoSave = saveDraft();

    expect(second).toBe(first);
    finishFirst({ prsl_id: proposal.id });
    await running;
    await expect(first).resolves.toBe(response);
    await expect(autoSave).resolves.toEqual({ status: 'skipped' });
    expect(mockSaveToOda.mock.calls.map(([, status]) => status)).toEqual([
      PROPOSAL_STATUS.DRAFT,
      PROPOSAL_STATUS.SUBMITTED
    ]);
  });

  test('submits again after a failed submission', async () => {
    const response = { prsl_id: proposal.id };
    mockSaveToOda.mockResolvedValueOnce({ error: 'Submit failed' }).mockResolvedValueOnce(response);
    const { submitProposal } = render();
    await expect(submitProposal()).resolves.toEqual({ error: 'Submit failed' });
    await expect(submitProposal()).resolves.toBe(response);
  });

  test('saves no drafts once submitted', async () => {
    mockSaveToOda.mockResolvedValue({ prsl_id: proposal.id });
    const { saveDraft, submitProposal } = render();
    await submitProposal();
    await expect(saveDraft()).resolves.toEqual({ status: 'skipped' });
    expect(mockSaveToOda).toHaveBeenCalledOnce();
  });

  test('saves drafts again after a failed submission', async () => {
    mockSaveToOda
      .mockResolvedValueOnce({ error: 'Submit failed' })
      .mockResolvedValueOnce({ prsl_id: proposal.id });
    const { saveDraft, submitProposal } = render();
    await expect(submitProposal()).resolves.toEqual({ error: 'Submit failed' });
    await expect(saveDraft()).resolves.toEqual({ status: 'saved' });
  });

  test('saves drafts again after a submission that throws', async () => {
    mockSaveToOda
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce({ prsl_id: proposal.id });
    const { saveDraft, submitProposal } = render();
    await expect(submitProposal()).rejects.toThrow('Network Error');
    await expect(saveDraft()).resolves.toEqual({ status: 'saved' });
  });
});
