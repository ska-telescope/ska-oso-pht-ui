import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { FormProvider, useForm, UseFormReturn } from 'react-hook-form';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { storageObject } from '@utils/storage/store';
import completeMockStore from '@utils/MockStore';
import { ProposalType } from '@/models/proposals/proposal';
import { useProposalSnapshot } from './useProposalSnapshot';

const proposal = completeMockStore.application.content2;
const originalUseStore = storageObject.useStore;

const renderSnapshot = (form?: UseFormReturn<ProposalType>) => {
  const wrapper = form
    ? ({ children }: { children: React.ReactNode }) => (
        <FormProvider {...form}>{children}</FormProvider>
      )
    : undefined;
  return renderHook(() => useProposalSnapshot(), { wrapper }).result.current;
};

describe('useProposalSnapshot', () => {
  beforeEach(() => {
    storageObject.useStore = () =>
      completeMockStore as unknown as ReturnType<typeof originalUseStore>;
  });

  afterEach(() => {
    storageObject.useStore = originalUseStore;
  });

  test('gives the proposal being edited', () => {
    expect(renderSnapshot().proposal).toBe(proposal);
  });

  test('keeps the top-level form values as they were when it was taken', () => {
    const { result: form } = renderHook(() =>
      useForm<ProposalType>({ defaultValues: { title: 'Typed title' } })
    );
    const { takeSnapshot } = renderSnapshot(form.current);

    act(() => form.current.setValue('title', 'Newer title'));
    const snapshot = takeSnapshot();
    act(() => form.current.reset({ title: '' }));

    expect(snapshot.proposal).toBe(proposal);
    expect(snapshot.values).toEqual(expect.objectContaining({ title: 'Newer title' }));
  });

  test('takes no form values outside a form', () => {
    expect(renderSnapshot().takeSnapshot()).toEqual({ proposal, values: undefined });
  });
});
