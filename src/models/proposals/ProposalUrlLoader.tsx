import React from 'react';
import { useMsal } from '@azure/msal-react';
import { useFormContext, useWatch } from 'react-hook-form';
import { storageObject } from '@/utils/storage/store';
import { useProposalOda } from './useProposalOda';
import { getProposalFormDefaults } from './useProposalForm';
import { ProposalType } from './proposal';
import { isNewProposal, unmarkNewProposal } from './newProposalRegistry';
import useAxiosAuthClient from '@/services/axios/axiosAuthClient/axiosAuthClient';
import GetProposalAccessForUser from '@/services/axios/get/getProposalAccess/user/getProposalAccessForUser';
import { accessUpdate } from '@/utils/aaa/aaaUtils';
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
  const { updateAppContent1, updateAppContent4 } = storageObject.useStore();
  const validateProposal = useValidateProposal();
  const form = useFormContext<ProposalType>();
  const currentProposalId = useWatch({ control: form.control, name: 'prslId' });
  const { axiosClient } = useAxiosAuthClient();
  const { loadFromOda } = useProposalOda();
  const [osdError, setOsdError] = React.useState('');
  const { loading: osdLoading } = useOSDAPI(setOsdError, Boolean(accountId));
  const { osdPolicies, selectedCycleId, setSelectedPolicyByCycleId } = useOSDAccessors();
  const cycle = useWatch({ control: form.control, name: 'cycle' });
  const latestRef = React.useRef({
    currentProposalId,
    form,
    axiosClient,
    loadFromOda,
    updateAppContent1,
    updateAppContent4,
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
      axiosClient,
      loadFromOda,
      updateAppContent1,
      updateAppContent4,
      validateProposal
    };
  });

  React.useEffect(() => {
    let active = true;

    const clearCurrentProposal = () => {
      latestRef.current.form.reset(getProposalFormDefaults());
      latestRef.current.updateAppContent4([]);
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
      if (!alreadyLoaded) clearCurrentProposal();
      const userAccess = await GetProposalAccessForUser(latestRef.current.axiosClient);
      if (!active) return;
      if (typeof userAccess === 'string') {
        if (!alreadyLoaded) clearCurrentProposal();
        setLoadState({ proposalId, accountId, status: 'error', message: userAccess });
        return;
      }

      const hasRecord = userAccess.some((access) => access.prslId === proposalId);
      if (hasRecord) unmarkNewProposal(proposalId);
      let denied = !accessUpdate(userAccess, proposalId);
      if (alreadyLoaded && !hasRecord) denied = !isNewProposal(proposalId);
      if (denied) {
        clearCurrentProposal();
        setLoadState({
          proposalId,
          accountId,
          status: 'error',
          message: 'You do not have edit access to this proposal.'
        });
        return;
      }

      if (alreadyLoaded) {
        if (hasRecord) latestRef.current.updateAppContent4(userAccess);
        setLoadState({ proposalId, accountId, status: 'ready' });
        return;
      }

      latestRef.current.updateAppContent4(userAccess);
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

      // The statuses of the proposal's pages, which the page indicators show
      latestRef.current.updateAppContent1(latestRef.current.validateProposal(loadedValues));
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
