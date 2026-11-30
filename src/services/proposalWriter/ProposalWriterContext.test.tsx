import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Proposal } from '@utils/types/proposal.tsx';
import { ProposalWriterProvider, useLastSaved, useProposalWriter } from './ProposalWriterContext';

const proposal = (id: string, lastUpdated = '2026-11-20T09:00:00Z') =>
  ({ id, lastUpdated }) as Proposal;

const provider = ({ children }: { children: React.ReactNode }) => (
  <ProposalWriterProvider>{children}</ProposalWriterProvider>
);

// Both hooks, as a writer and a reader below the same provider see them
const renderWriter = (wrapper?: typeof provider) =>
  renderHook(() => ({ writer: useProposalWriter(), lastSaved: useLastSaved() }), { wrapper })
    .result;

describe('ProposalWriterContext', () => {
  describe('queue', () => {
    test('is the same queue on every render', () => {
      const { result, rerender } = renderHook(() => useProposalWriter(), { wrapper: provider });
      const { queue } = result.current;
      rerender();
      expect(result.current.queue).toBe(queue);
    });

    test('keeps the submissions across renders', () => {
      const { result, rerender } = renderHook(() => useProposalWriter(), { wrapper: provider });
      result.current.submissions.set('prsl-1', Promise.resolve({ error: 'unused' }));
      rerender();
      expect(result.current.submissions.has('prsl-1')).toBe(true);
    });

    test('is a separate queue for each provider', () => {
      expect(renderWriter(provider).current.writer.queue).not.toBe(
        renderWriter(provider).current.writer.queue
      );
    });
  });

  describe('last saved', () => {
    test('falls back to when the proposal was loaded before any save', () => {
      const result = renderWriter(provider);
      expect(result.current.lastSaved.lastSavedOn(proposal('prsl-1'))).toBe('2026-11-20T09:00:00Z');
    });

    test('gives the latest save of the proposal', () => {
      const result = renderWriter(provider);
      act(() => result.current.writer.recordSave('prsl-1', '2026-11-25T14:32:00Z'));
      act(() => result.current.writer.recordSave('prsl-1', '2026-11-25T14:33:00Z'));
      expect(result.current.lastSaved.lastSavedOn(proposal('prsl-1'))).toBe('2026-11-25T14:33:00Z');
      expect(result.current.lastSaved.lastSave).toEqual({
        proposalId: 'prsl-1',
        savedOn: '2026-11-25T14:33:00Z'
      });
    });

    test('gives the loaded time when someone has saved the proposal since this session did', () => {
      const result = renderWriter(provider);
      act(() => result.current.writer.recordSave('prsl-1', '2026-11-25T10:00:00Z'));
      expect(
        result.current.lastSaved.lastSavedOn(proposal('prsl-1', '2026-11-25T10:30:00.123456Z'))
      ).toBe('2026-11-25T10:30:00.123456Z');
    });

    test('ignores a save of another proposal', () => {
      const result = renderWriter(provider);
      act(() => result.current.writer.recordSave('prsl-1', '2026-11-25T14:32:00Z'));
      expect(result.current.lastSaved.lastSavedOn(proposal('prsl-2'))).toBe('2026-11-20T09:00:00Z');
    });

    test('remembers no saves without the provider', () => {
      const result = renderWriter();
      act(() => result.current.writer.recordSave('prsl-1', '2026-11-25T14:32:00Z'));
      expect(result.current.lastSaved.lastSavedOn(proposal('prsl-1'))).toBe('2026-11-20T09:00:00Z');
    });
  });
});
