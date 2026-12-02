import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ProposalType } from './proposal';
import { getProposalFormDefaults, useProposalForm } from './useProposalForm';
import {
  loadProposalFormBackup,
  notifyProposalSaved,
  saveProposalFormBackup
} from './proposalFormBackupStorage';
import { useProposalFormBackup } from './useProposalFormBackup';

const renderProposalForm = (proposalId: string, title: string) =>
  renderHook(() => {
    const form = useProposalForm({}, { ...getProposalFormDefaults(), prslId: proposalId, title });
    useProposalFormBackup(form, proposalId);
    return form;
  });

describe('useProposalFormBackup', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('debounces dirty form values under the proposal-specific key', () => {
    const { result } = renderProposalForm('proposal-1', 'Server title');

    act(() => result.current.setValue('title', 'Local edit'));
    act(() => vi.advanceTimersByTime(350));

    expect(loadProposalFormBackup('proposal-1')?.title).toBe('Local edit');
    expect(loadProposalFormBackup('proposal-2')).toBeNull();
  });

  test('removes the backup when the form returns to the server values', () => {
    const { result } = renderProposalForm('proposal-1', 'Server title');

    act(() => result.current.setValue('title', 'Local edit'));
    act(() => vi.advanceTimersByTime(350));
    expect(loadProposalFormBackup('proposal-1')).not.toBeNull();

    act(() => result.current.setValue('title', 'Server title'));

    expect(loadProposalFormBackup('proposal-1')).toBeNull();
  });

  test('keeps the backup of a revert to the values from before a save', () => {
    const { result } = renderProposalForm('proposal-1', 'A');

    act(() => result.current.setValue('title', 'B'));
    act(() => vi.advanceTimersByTime(350));
    act(() => notifyProposalSaved('proposal-1', result.current.getValues()));
    act(() => result.current.setValue('title', 'A'));
    act(() => vi.advanceTimersByTime(350));

    expect(loadProposalFormBackup('proposal-1')?.title).toBe('A');
  });

  test('backs up edits that revert to the old baseline while a save is in flight', () => {
    const { result } = renderProposalForm('proposal-1', 'A');

    act(() => result.current.setValue('title', 'B'));
    const savedValues = result.current.getValues();
    act(() => result.current.setValue('title', 'A'));
    act(() => notifyProposalSaved('proposal-1', savedValues));
    act(() => vi.advanceTimersByTime(350));

    expect(loadProposalFormBackup('proposal-1')?.title).toBe('A');
  });

  test('removes a stored backup that a save of the current values supersedes', () => {
    const { result } = renderProposalForm('proposal-1', 'A');

    act(() => result.current.setValue('title', 'C'));
    act(() => vi.advanceTimersByTime(350));
    act(() => result.current.setValue('title', 'B'));
    act(() => notifyProposalSaved('proposal-1', result.current.getValues()));
    act(() => vi.advanceTimersByTime(350));

    expect(loadProposalFormBackup('proposal-1')).toBeNull();
  });

  test('removes the backup when edits return to the saved values', () => {
    const { result } = renderProposalForm('proposal-1', 'A');

    act(() => result.current.setValue('title', 'B'));
    act(() => notifyProposalSaved('proposal-1', result.current.getValues()));
    act(() => result.current.setValue('title', 'C'));
    act(() => vi.advanceTimersByTime(350));
    act(() => result.current.setValue('title', 'B'));

    expect(loadProposalFormBackup('proposal-1')).toBeNull();
  });

  test('flushes pending edits on beforeunload', () => {
    const { result } = renderProposalForm('proposal-1', 'Server title');

    act(() => result.current.setValue('title', 'Local edit'));
    expect(loadProposalFormBackup('proposal-1')).toBeNull();
    act(() => {
      window.dispatchEvent(new Event('beforeunload'));
    });

    expect(loadProposalFormBackup('proposal-1')?.title).toBe('Local edit');
  });

  test('flushes pending edits when unmounted', () => {
    const { result, unmount } = renderProposalForm('proposal-1', 'Server title');

    act(() => result.current.setValue('title', 'Local edit'));
    unmount();

    expect(loadProposalFormBackup('proposal-1')?.title).toBe('Local edit');
  });

  test('keeps a restored backup', () => {
    saveProposalFormBackup('proposal-1', { ...getProposalFormDefaults(), title: 'Local edit' });

    renderProposalForm('proposal-1', 'Server title');

    expect(loadProposalFormBackup('proposal-1')?.title).toBe('Local edit');
  });

  test('restores a matching proposal backup over the server values', () => {
    const values: ProposalType = { ...getProposalFormDefaults(), title: 'Local edit' };
    saveProposalFormBackup('proposal-1', values);

    const { result } = renderProposalForm('proposal-1', 'Server title');

    expect(result.current.getValues('title')).toBe('Local edit');
  });

  test('keeps backups for different proposals isolated', () => {
    saveProposalFormBackup('proposal-1', {
      ...getProposalFormDefaults(),
      title: 'First proposal'
    });
    saveProposalFormBackup('proposal-2', {
      ...getProposalFormDefaults(),
      title: 'Second proposal'
    });

    expect(loadProposalFormBackup('proposal-1')?.title).toBe('First proposal');
    expect(loadProposalFormBackup('proposal-2')?.title).toBe('Second proposal');
  });
});
