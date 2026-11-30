import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { storageObject } from '@utils/storage/store';
import completeMockStore from '@utils/MockStore';
import { useSaveDraft } from './useSaveDraft';
import { createWriteQueue, WriteQueue } from './writeQueue';
import { ProposalType } from '@/models/proposals/proposal';
import { PROPOSAL_STATUS } from '@/utils/constants';

const mockSaveToOda = vi.hoisted(() => vi.fn());
// Prepares a save and gives its send, which calls mockSaveToOda with what was prepared
const mockPrepareSaveToOda = vi.hoisted(() =>
  vi.fn(
    (...args: unknown[]) =>
      () =>
        mockSaveToOda(...args)
  )
);
// The provider's queue, submissions and save recording; each test gets fresh ones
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

const SAVED = { status: 'saved' };
const SKIPPED = { status: 'skipped' };

const proposal = completeMockStore.application.content2;
const originalUseStore = storageObject.useStore;

const renderWith = (changes: object = {}, form?: UseFormReturn<ProposalType>) => {
  storageObject.useStore = () =>
    ({
      ...completeMockStore,
      application: { ...completeMockStore.application, content2: { ...proposal, ...changes } }
    }) as unknown as ReturnType<typeof originalUseStore>;
  const wrapper = form
    ? ({ children }: { children: React.ReactNode }) => (
        <FormProvider {...form}>{children}</FormProvider>
      )
    : undefined;
  return renderHook(() => useSaveDraft(), { wrapper }).result.current;
};

describe('useSaveDraft', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWriter.queue = createWriteQueue<boolean>();
    mockWriter.submissions = new Map<string, Promise<unknown>>();
  });

  afterEach(() => {
    storageObject.useStore = originalUseStore;
  });

  describe('saveDraft', () => {
    test('saves a draft', async () => {
      mockSaveToOda.mockResolvedValue({ prsl_id: 'prsl-1' });
      await expect(renderWith().saveDraft()).resolves.toEqual(SAVED);
      expect(mockSaveToOda).toHaveBeenCalledWith(proposal, PROPOSAL_STATUS.DRAFT, undefined);
    });

    test('gives the error of a failed save', async () => {
      mockSaveToOda.mockResolvedValue({ error: 'Save failed' });
      await expect(renderWith().saveDraft()).resolves.toEqual({
        status: 'error',
        error: 'Save failed'
      });
      expect(mockWriter.recordSave).not.toHaveBeenCalled();
    });

    test('does not save a proposal that has been submitted', async () => {
      mockWriter.submissions.set(proposal.id, new Promise(() => {}));
      await expect(renderWith().saveDraft()).resolves.toEqual(SKIPPED);
      expect(mockSaveToOda).not.toHaveBeenCalled();
    });

    test('does not save when blocked', async () => {
      await expect(renderWith({ title: '   ' }).saveDraft()).resolves.toEqual(SKIPPED);
      expect(mockSaveToOda).not.toHaveBeenCalled();
      expect(mockWriter.recordSave).not.toHaveBeenCalled();
    });

    test("records the backend's time for a successful save", async () => {
      mockSaveToOda.mockResolvedValue({
        prsl_id: 'prsl-1',
        metadata: { last_modified_on: '2026-11-25T14:32:00Z' }
      });
      await renderWith().saveDraft();
      expect(mockWriter.recordSave).toHaveBeenCalledExactlyOnceWith(
        proposal.id,
        '2026-11-25T14:32:00Z'
      );
    });

    test('records the current time when the response does not give one', async () => {
      vi.useFakeTimers({ now: new Date('2026-11-25T14:33:00Z'), toFake: ['Date'] });
      try {
        mockSaveToOda.mockResolvedValue({ prsl_id: 'prsl-1' });
        await renderWith().saveDraft();
        expect(mockWriter.recordSave).toHaveBeenCalledExactlyOnceWith(
          proposal.id,
          '2026-11-25T14:33:00.000Z'
        );
      } finally {
        vi.useRealTimers();
      }
    });

    test('waits for an earlier save, from any caller, to finish before starting', async () => {
      let finishFirst: (value: object) => void = () => {};
      mockSaveToOda
        .mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
        .mockResolvedValueOnce({ prsl_id: 'prsl-1' });
      const first = renderWith().saveDraft();
      const second = renderWith({ title: 'Newer title' }).saveDraft();

      await Promise.resolve();
      expect(mockSaveToOda).toHaveBeenCalledOnce();

      finishFirst({ prsl_id: 'prsl-1' });
      await expect(first).resolves.toEqual(SAVED);
      await expect(second).resolves.toEqual(SAVED);
      expect(mockSaveToOda).toHaveBeenCalledTimes(2);
      expect(mockSaveToOda).toHaveBeenLastCalledWith(
        expect.objectContaining({ title: 'Newer title' }),
        PROPOSAL_STATUS.DRAFT,
        undefined
      );
    });

    test('prepares a save when it is asked for, and sends it when its turn comes', async () => {
      let finishFirst: (value: object) => void = () => {};
      mockSaveToOda
        .mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
        .mockResolvedValueOnce({ prsl_id: 'prsl-1' });
      const first = renderWith().saveDraft();
      const second = renderWith({ title: 'Newer title' }).saveDraft();

      expect(mockPrepareSaveToOda).toHaveBeenCalledTimes(2);
      expect(mockPrepareSaveToOda).toHaveBeenLastCalledWith(
        expect.objectContaining({ title: 'Newer title' }),
        PROPOSAL_STATUS.DRAFT,
        undefined
      );
      expect(mockSaveToOda).toHaveBeenCalledOnce();

      finishFirst({ prsl_id: 'prsl-1' });
      await first;
      await second;
      expect(mockSaveToOda).toHaveBeenCalledTimes(2);
    });

    test('saves the form as it was when the save was asked for, not when it runs', async () => {
      let finishFirst: (value: object) => void = () => {};
      mockSaveToOda
        .mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
        .mockResolvedValueOnce({ prsl_id: 'prsl-1' });
      const { result: form } = renderHook(() =>
        useForm<ProposalType>({ defaultValues: { title: 'Typed title' } })
      );
      const { saveDraft } = renderWith({}, form.current);

      const first = saveDraft();
      const second = saveDraft();
      // e.g. leaving the editor resets the form while the second save is still queued
      act(() => form.current.reset({ title: '' }));
      finishFirst({ prsl_id: 'prsl-1' });
      await first;
      await second;

      expect(mockSaveToOda).toHaveBeenLastCalledWith(
        proposal,
        PROPOSAL_STATUS.DRAFT,
        expect.objectContaining({ title: 'Typed title' })
      );
    });

    test('replaces a waiting save with a newer one, whose result both callers get', async () => {
      let finishFirst: (value: object) => void = () => {};
      mockSaveToOda
        .mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
        .mockResolvedValueOnce({ error: 'Save failed' });
      const first = renderWith().saveDraft();
      const replaced = renderWith({ title: 'Older title' }).saveDraft();
      const newest = renderWith({ title: 'Newest title' }).saveDraft();

      finishFirst({ prsl_id: 'prsl-1' });
      await expect(first).resolves.toEqual(SAVED);
      // The newest save ran in place of the replaced one, so both get its result
      const failed = { status: 'error', error: 'Save failed' };
      await expect(newest).resolves.toEqual(failed);
      await expect(replaced).resolves.toEqual(failed);
      expect(mockSaveToOda).toHaveBeenCalledTimes(2);
      expect(mockSaveToOda).toHaveBeenLastCalledWith(
        expect.objectContaining({ title: 'Newest title' }),
        PROPOSAL_STATUS.DRAFT,
        undefined
      );
    });
  });

  describe('canSaveDraft', () => {
    test('is true for a proposal that can be saved', () => {
      expect(renderWith().canSaveDraft).toBe(true);
    });

    test('is false for one that cannot', () => {
      expect(renderWith({ title: '' }).canSaveDraft).toBe(false);
    });

    test('is false, and saves nothing, when there is no proposal', async () => {
      storageObject.useStore = () =>
        ({
          ...completeMockStore,
          application: { ...completeMockStore.application, content2: null }
        }) as unknown as ReturnType<typeof originalUseStore>;
      const { canSaveDraft, saveDraft } = renderHook(() => useSaveDraft()).result.current;
      expect(canSaveDraft).toBe(false);
      await expect(saveDraft()).resolves.toEqual(SKIPPED);
      expect(mockSaveToOda).not.toHaveBeenCalled();
    });
  });
});
