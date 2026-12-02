import React from 'react';
import { useWatch, UseFormReturn } from 'react-hook-form';
import { ProposalType } from './proposal';
import {
  clearProposalFormBackup,
  loadProposalFormBackup,
  onProposalSaved,
  saveProposalFormBackup
} from './proposalFormBackupStorage';

const BACKUP_DELAY_MS = 350;

export function useProposalFormBackup(
  form: Pick<UseFormReturn<ProposalType>, 'control' | 'getValues' | 'reset'>,
  proposalId?: string
) {
  const { getValues, reset } = form;
  const watchedValues = useWatch({ control: form.control });
  const watchedSnapshot = JSON.stringify(watchedValues);
  const baselineRef = React.useRef<{ proposalId: string; snapshot: string } | null>(null);
  const restoredRef = React.useRef(false);
  const pendingRef = React.useRef<{ proposalId: string; values: ProposalType } | null>(null);

  const flush = React.useCallback(() => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (pending) saveProposalFormBackup(pending.proposalId, pending.values);
  }, []);

  React.useEffect(() => {
    if (!proposalId) {
      baselineRef.current = null;
      return;
    }
    const serverValues = getValues();
    baselineRef.current = { proposalId, snapshot: JSON.stringify(serverValues) };
    const backup = loadProposalFormBackup(proposalId);
    if (backup) {
      restoredRef.current = true;
      reset({ ...serverValues, ...backup }, { keepDefaultValues: true });
    }
  }, [getValues, proposalId, reset]);

  React.useEffect(() => {
    const baseline = baselineRef.current;
    if (!proposalId || !baseline || baseline.proposalId !== proposalId) {
      return;
    }
    if (baseline.snapshot === watchedSnapshot) {
      pendingRef.current = null;
      if (restoredRef.current) {
        restoredRef.current = false;
        return;
      }
      clearProposalFormBackup(proposalId);
      return;
    }
    restoredRef.current = false;
    const values = getValues();
    pendingRef.current = { proposalId, values };
    const timeout = window.setTimeout(flush, BACKUP_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [flush, getValues, proposalId, watchedSnapshot]);

  React.useEffect(() => {
    let timeout: number | undefined;
    const unsubscribe = onProposalSaved((savedId, savedValues) => {
      const baseline = baselineRef.current;
      if (!baseline || baseline.proposalId !== savedId) return;
      const snapshot = JSON.stringify(savedValues);
      baselineRef.current = { proposalId: savedId, snapshot };
      const currentValues = getValues();
      if (JSON.stringify(currentValues) === snapshot) {
        pendingRef.current = null;
        clearProposalFormBackup(savedId);
        return;
      }
      pendingRef.current = { proposalId: savedId, values: currentValues };
      window.clearTimeout(timeout);
      timeout = window.setTimeout(flush, BACKUP_DELAY_MS);
    });
    return () => {
      window.clearTimeout(timeout);
      unsubscribe();
    };
  }, [flush, getValues]);

  React.useEffect(() => {
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush, proposalId]);
}
