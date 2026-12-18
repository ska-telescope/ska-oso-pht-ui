import React from 'react';
import { useMsal } from '@azure/msal-react';
import { Box, Grid, Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { BorderedSection } from '@ska-telescope/ska-gui-components';
import { ButtonLogin } from '@ska-telescope/ska-login-page';
import { useFormContext, useWatch } from 'react-hook-form';
import { storageObject } from '@/utils/storage/store';
import { clearProposalDraft, loadProposalDraft } from '@/utils/storage/storage';
import { useProposalOda } from './useProposalOda';
import { getProposalFormDefaults } from './useProposalForm';
import { fitsProposalForm, ProposalType } from './proposal';
import { PROPOSAL_TYPE } from '@/utils/constants';
import { isNewProposal } from './newProposalRegistry';
import { getProposal } from '@/services/api/proposalPreparation/proposals';
import { useOSDAccessors } from '@/utils/osd/useOSDAccessors/useOSDAccessors';
import { useValidateProposal } from '@/utils/validation/validation';
import { useOSDAPI } from '@/utils/osd/useOSDAPI/useOSDAPI';
import { useScopedTranslation } from '@/services/i18n/useScopedTranslation';
import { buildLoginRequest } from '@/utils/authConfig';
import { useNotify } from '@/utils/notify/useNotify';

type MessageBoxProps = React.PropsWithChildren<{
  title: string;
  role: 'status' | 'alert';
  borderColor: string;
  action?: React.ReactNode;
}>;

function MessageBox({ title, role, borderColor, action, children }: MessageBoxProps) {
  return (
    <Grid container sx={{ justifyContent: 'center', pt: 5 }}>
      <Grid size={{ xs: 12, md: 6 }}>
        <BorderedSection title={title} borderColor={borderColor}>
          <Stack spacing={5} sx={{ alignItems: 'center', justifyContent: 'center', p: 4 }}>
            <Typography role={role} align="center" variant="h6" sx={{ whiteSpace: 'pre-line' }}>
              {children}
            </Typography>
            {action && <Box sx={{ minWidth: 300, '& button': { width: '100%' } }}>{action}</Box>}
          </Stack>
        </BorderedSection>
      </Grid>
    </Grid>
  );
}

type ProposalUrlLoaderProps = React.PropsWithChildren<{ proposalId: string }>;

type LoadState = {
  proposalId: string;
  accountId: string;
  status: 'loading' | 'ready' | 'error';
  message?: string;
};

export default function ProposalUrlLoader({ proposalId, children }: ProposalUrlLoaderProps) {
  const { t } = useScopedTranslation();
  const theme = useTheme();
  const { accounts } = useMsal();
  const accountId = accounts[0]?.localAccountId ?? '';
  const { updateAppContent1 } = storageObject.useStore();
  const validateProposal = useValidateProposal();
  const { notifyWarning } = useNotify();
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
    notifyWarning,
    t,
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
      notifyWarning,
      t,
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
          const result = await getProposal(proposalId);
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
      //  draft's savedAt with the proposal's last-modified time before restoring.
      const draft = loadProposalDraft(proposalId);
      const draftValues = draft && { ...loadedValues, ...draft.values };
      // A draft kept by an older version of the tool may no longer fit the form, so the edits in it
      // are dropped and the server copy is used
      const draftFits = !!draftValues && fitsProposalForm(draftValues);
      if (draft && !draftFits) {
        clearProposalDraft(proposalId);
        latestRef.current.notifyWarning(latestRef.current.t('proposalUrl.draftIncompatible'));
      }
      const values = draftFits ? draftValues : loadedValues;
      if (draftFits) latestRef.current.form.reset(values, { keepDefaultValues: true });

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

  // SV users can't change the elevation, and the OSD's limits can change without a release, so set
  // SV proposal's elevation to OSD's minimum elevation value to guarantee it is always valid.
  const editorReady = osdReady && hasCyclePolicy && !needsCycle;
  React.useEffect(() => {
    if (!editorReady) return;
    const { form } = latestRef.current;
    const { proposalType, cycle, observations } = form.getValues();
    if (proposalType.type !== PROPOSAL_TYPE.SCIENCE_VERIFICATION || !observations[0]) return;
    const minElevation = osdPolicies.find((p) => p.cycleInformation?.cycleId === cycle)
      ?.capabilities?.low?.basicCapabilities?.minElevationDeg;
    if (minElevation != null) form.setValue('observations.0.minElevation', minElevation);
  }, [editorReady, osdPolicies]);

  const translate = (message?: string) => (message?.startsWith('error.') ? t(message) : message);
  const errorBox = (message?: string) => (
    <MessageBox
      title={t('proposalUrl.errorTitle')}
      role="alert"
      borderColor={theme.palette.error.main}
    >
      {translate(message)}
    </MessageBox>
  );

  if (
    loadState.proposalId !== proposalId ||
    loadState.accountId !== accountId ||
    loadState.status === 'loading' ||
    (loadState.status === 'ready' && osdLoading) ||
    needsCycle
  ) {
    return (
      <MessageBox
        title={t('proposalUrl.loadingTitle')}
        role="status"
        borderColor={theme.palette.info.main}
      >
        Loading proposal...
      </MessageBox>
    );
  }
  if (!accountId) {
    // Signing in from here returns to this proposal URL
    return (
      <MessageBox
        title={t('proposalUrl.signInTitle')}
        role="alert"
        borderColor={theme.palette.info.main}
        action={
          <ButtonLogin
            label={t('landingWelcome.button')}
            toolTip={t('landingWelcome.tooltip')}
            colorBG={theme.palette.secondary.main}
            colorFG={theme.palette.secondary.contrastText}
            loginRequest={buildLoginRequest()}
            testId="proposalUrlLoginButton"
          />
        }
      >
        {translate(loadState.message)}
      </MessageBox>
    );
  }
  if (missingCyclePolicy) {
    return errorBox(`No observatory policy was found for cycle ${cycle}.`);
  }
  if (loadState.status === 'ready' && osdError) {
    return errorBox(osdError);
  }
  if (loadState.status === 'error') {
    return errorBox(loadState.message);
  }
  return children;
}
