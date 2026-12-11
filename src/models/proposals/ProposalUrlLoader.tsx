import React from 'react';
import { useMsal } from '@azure/msal-react';
import { useFormContext, useWatch } from 'react-hook-form';
import { storageObject } from '@/utils/storage/store';
import { loadProposalDraft } from '@/utils/storage/storage';
import { useProposalOda } from './useProposalOda';
import { getProposalFormDefaults } from './useProposalForm';
import { ProposalType } from './proposal';
import { isNewProposal } from './newProposalRegistry';
import { GetProposal } from '@/services/axios/get/getProposal/getProposal';
import { useOSDAccessors } from '@/utils/osd/useOSDAccessors/useOSDAccessors';
import { useValidateProposal } from '@/utils/validation/validation';
import { useOSDAPI } from '@/services/axios/use/useOSDAPI/useOSDAPI';
import { useScopedTranslation } from '@/services/i18n/useScopedTranslation';

type ProposalUrlLoaderProps = React.PropsWithChildren<{ proposalId: string }>;

type LoadState = {
  proposalId: string;
  accountId: string;
  status: 'loading' | 'ready' | 'error';
  message?: string;
};

export default function ProposalUrlLoader({ proposalId, children }: ProposalUrlLoaderProps) {
  const { t } = useScopedTranslation();
  const { accounts } = useMsal();
  const accountId = accounts[0]?.localAccountId ?? '';
  const { updateAppContent1 } = storageObject.useStore();
  const validateProposal = useValidateProposal();
  const form = useFormContext<ProposalType>();
  const currentProposalId = useWatch({ control: form.control, name: 'prslId' });
  const { loadFromOda } = useProposalOda();
  const [osdError, setOsdError] = React.useState('');
  const { loading: osdLoading } = useOSDAPI(setOsdError, Boolean(accountId));
  const { osdPolicies, selectedCycleId, setSelectedPolicyByCycleId } = useOSDAccessors();
  const cycle = useWatch({ control: form.control, name: 'cycle' });
  const latestRef = React.useRef({
    currentProposalId,
    form,
    loadFromOda,
    updateAppContent1,
    validateProposal
  });
  const [loadState, setLoadState] = React.useState<LoadState>({
    proposalId,
    accountId,
    status: 'loading'
  });

  React.useEffect(() => {
    latestRef.current = {
      currentProposalId,
      form,
      loadFromOda,
      updateAppContent1,
      validateProposal
    };
  });

  React.useEffect(() => {
    let active = true;

    const clearCurrentProposal = () => {
      latestRef.current.form.reset(getProposalFormDefaults());
    };

    const load = async () => {
      if (!accountId) {
        clearCurrentProposal();
        setLoadState({
          proposalId,
          accountId,
          status: 'error',
          message: 'Sign in with an account that has edit access to this proposal.'
        });
        return;
      }

      const alreadyLoaded = latestRef.current.currentProposalId === proposalId;
      if (alreadyLoaded) {
        if (!isNewProposal(proposalId)) {
          const result = await GetProposal(proposalId);
          if (!active) return;
          if (!result.data || result.data.prsl_id !== proposalId) {
            clearCurrentProposal();
            setLoadState({
              proposalId,
              accountId,
              status: 'error',
              message: result.error ?? 'The proposal could not be loaded.'
            });
            return;
          }
        }
        setLoadState({ proposalId, accountId, status: 'ready' });
        return;
      }

      clearCurrentProposal();
      const loadedProposal = await latestRef.current.loadFromOda(proposalId, () => active);
      if (!active) return;
      const loadedValues = loadedProposal?.data;
      if (!loadedValues || loadedValues.prslId !== proposalId) {
        clearCurrentProposal();
        setLoadState({
          proposalId,
          accountId,
          status: 'error',
          message: loadedProposal?.error ?? 'The proposal could not be loaded.'
        });
        return;
      }

      // Apply any edits stored locally that were not saved (e.g. lost to a refresh) over the
      // server copy, keeping the server copy as the form's defaults so the edits count as dirty.
      // TODO: with concurrent editors a stale draft overwrites newer server changes; compare the
      // draft's savedAt with the proposal's last-modified time before restoring.
      const draft = loadProposalDraft(proposalId);
      const values = draft ? { ...loadedValues, ...draft.values } : loadedValues;
      if (draft) latestRef.current.form.reset(values, { keepDefaultValues: true });

      // The statuses of the proposal's pages, which the page indicators show
      latestRef.current.updateAppContent1(latestRef.current.validateProposal(values));
      setLoadState({ proposalId, accountId, status: 'ready' });
    };

    void load().catch((error: unknown) => {
      if (!active) return;
      clearCurrentProposal();
      setLoadState({
        proposalId,
        accountId,
        status: 'error',
        message: error instanceof Error ? error.message : 'The proposal could not be loaded.'
      });
    });

    return () => {
      active = false;
    };
  }, [accountId, proposalId]);

  const osdReady =
    loadState.accountId === accountId &&
    loadState.proposalId === proposalId &&
    loadState.status === 'ready' &&
    !osdLoading &&
    !osdError;
  const hasCyclePolicy = osdPolicies.some((p) => p.cycleInformation?.cycleId === cycle);
  const missingCyclePolicy = osdReady && !!cycle && !hasCyclePolicy;
  const needsCycle = osdReady && !!cycle && hasCyclePolicy && selectedCycleId !== cycle;

  React.useEffect(() => {
    if (needsCycle) setSelectedPolicyByCycleId(cycle);
  }, [needsCycle, cycle]);

  if (
    loadState.proposalId !== proposalId ||
    loadState.accountId !== accountId ||
    loadState.status === 'loading' ||
    (loadState.status === 'ready' && osdLoading) ||
    needsCycle
  ) {
    return <div role="status">Loading proposal...</div>;
  }
  if (missingCyclePolicy) {
    return <div role="alert">{`No observatory policy was found for cycle ${cycle}.`}</div>;
  }
  if (loadState.status === 'ready' && osdError) {
    return <div role="alert">{osdError.startsWith('error.') ? t(osdError) : osdError}</div>;
  }
  if (loadState.status === 'error') {
    const { message } = loadState;
    return <div role="alert">{message?.startsWith('error.') ? t(message) : message}</div>;
  }
  return children;
}
