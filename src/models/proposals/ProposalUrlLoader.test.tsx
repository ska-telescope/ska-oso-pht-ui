import { markNewProposal, unmarkNewProposal } from './newProposalRegistry';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useFormContext } from 'react-hook-form';
import ProposalUrlLoader from './ProposalUrlLoader';
import TestProposalFormProvider from './testing/TestProposalFormProvider';
import { getProposalFormDefaults } from './useProposalForm';
import { ProposalType } from './proposal';
import { newTarget, REFERENCE_COORDINATE_KIND } from './targets';
import { newSvObservation, OBSERVING_MODE, TELESCOPE } from './observations';
import { PROPOSAL_TYPE } from '@/utils/constants';
import { saveProposalDraft, STORAGE_KEYS } from '@/utils/storage/storage';

const mocks = vi.hoisted(() => ({
  getProposal: vi.fn(),
  loadFromOda: vi.fn(),
  updateAppContent1: vi.fn(),
  validate: vi.fn(() => [1, 2]),
  accounts: [{ localAccountId: 'user-1' }],
  osd: {
    policies: [] as {
      cycleInformation: { cycleId: string };
      capabilities?: { low: { basicCapabilities: { minElevationDeg: number } } };
    }[],
    selected: 'cycle-1'
  },
  osdLoading: false,
  osdError: '',
  setCycle: vi.fn(),
  notifyWarning: vi.fn()
}));

vi.mock('@/utils/osd/useOSDAPI/useOSDAPI', () => ({
  useOSDAPI: (setError: (error: string) => void) => {
    if (mocks.osdError) setTimeout(() => setError(mocks.osdError));
    return { osdData: null, loading: mocks.osdLoading };
  }
}));

vi.mock('@/utils/validation/validation', () => ({
  useValidateProposal: () => mocks.validate
}));

vi.mock('@/utils/osd/useOSDAccessors/useOSDAccessors', () => ({
  useOSDAccessors: () => ({
    osdPolicies: mocks.osd.policies,
    selectedCycleId: mocks.osd.selected,
    setSelectedPolicyByCycleId: mocks.setCycle
  })
}));

vi.mock('@/services/i18n/useScopedTranslation', () => ({
  useScopedTranslation: () => ({
    t: (key: string, options?: Record<string, string>) =>
      key === 'error.API_UNKNOWN_ERROR'
        ? 'Translated unknown error'
        : `${key}${options ? ` ${JSON.stringify(options)}` : ''}`
  })
}));

vi.mock('@ska-telescope/ska-login-page', () => ({
  ButtonLogin: () => <button data-testid="proposalUrlLoginButton">Sign in</button>
}));

vi.mock('@azure/msal-react', () => ({
  useMsal: () => ({ accounts: mocks.accounts })
}));

vi.mock('@/utils/notify/useNotify', () => ({
  useNotify: () => ({ notifyWarning: mocks.notifyWarning })
}));

vi.mock('@/utils/storage/store', () => ({
  storageObject: {
    useStore: () => ({
      updateAppContent1: mocks.updateAppContent1
    })
  }
}));

vi.mock('@/services/api/proposalPreparation/proposals', () => ({
  getProposal: mocks.getProposal
}));

vi.mock('./useProposalOda', () => ({
  useProposalOda: () => ({ loadFromOda: mocks.loadFromOda })
}));

describe('ProposalUrlLoader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    unmarkNewProposal('proposal-1');
    mocks.accounts = [{ localAccountId: 'user-1' }];
    mocks.osd.policies = [];
    mocks.osd.selected = 'cycle-1';
    mocks.osdLoading = false;
    mocks.osdError = '';
    mocks.getProposal.mockReset().mockResolvedValue({ data: { prsl_id: 'proposal-1' } });
    mocks.loadFromOda.mockReset();
  });

  const renderLoader = (
    proposalId: string,
    values: Partial<ProposalType> = {},
    children = <div data-testid="editor">Editor</div>
  ) =>
    render(
      <TestProposalFormProvider values={values}>
        <ProposalUrlLoader proposalId={proposalId}>{children}</ProposalUrlLoader>
        <CurrentProposalId />
      </TestProposalFormProvider>
    );

  test('loads and renders a proposal returned by the backend', async () => {
    mocks.loadFromOda.mockResolvedValue({
      data: { ...getProposalFormDefaults(), prslId: 'proposal-1' }
    });

    renderLoader('proposal-1');

    expect(await screen.findByTestId('editor')).toBeInTheDocument();
    expect(mocks.loadFromOda).toHaveBeenCalledWith('proposal-1', expect.any(Function));
    expect(mocks.updateAppContent1).toHaveBeenCalledWith([1, 2]);
  });

  test('applies a stored draft over the loaded proposal', async () => {
    const loaded = { ...getProposalFormDefaults(), prslId: 'proposal-1', title: 'Saved title' };
    mocks.loadFromOda.mockResolvedValue({ data: loaded });
    saveProposalDraft('proposal-1', { ...loaded, title: 'Unsaved title' });

    renderLoader('proposal-1');

    expect(await screen.findByTestId('editor')).toBeInTheDocument();
    expect(screen.getByTestId('current-title')).toHaveTextContent('Unsaved title');
    expect(mocks.validate).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Unsaved title' })
    );
    expect(mocks.notifyWarning).not.toHaveBeenCalled();
  });

  test('ignores a stored draft whose targets are in an older format', async () => {
    const loaded = {
      ...getProposalFormDefaults(),
      prslId: 'proposal-1',
      targets: [{ ...newTarget('target-1', REFERENCE_COORDINATE_KIND.ICRS), name: 'HL Tau' }]
    };
    mocks.loadFromOda.mockResolvedValue({ data: loaded });
    window.localStorage.setItem(
      STORAGE_KEYS.proposalDraft('proposal-1'),
      JSON.stringify({
        savedAt: '2026-11-20T08:31:40.643Z',
        values: {
          ...loaded,
          targets: [
            {
              id: 'target-1',
              name: 'HL Tau',
              kind: 0,
              raStr: '04:31:38.4',
              decStr: '+18:13:57.0',
              velocityDefinition: 'RADIO',
              referenceFrame: 'LSRK',
              velType: 0,
              vel: '0',
              velUnit: 0
            }
          ]
        }
      })
    );
    renderLoader('proposal-1');
    await waitFor(() =>
      expect(mocks.validate).toHaveBeenCalledWith(
        expect.objectContaining({ targets: loaded.targets })
      )
    );
    expect(mocks.notifyWarning).toHaveBeenCalledWith('proposalUrl.draftIncompatible');
    expect(window.localStorage.getItem(STORAGE_KEYS.proposalDraft('proposal-1'))).toBeNull();
  });

  test('does not render a proposal rejected by the backend', async () => {
    mocks.loadFromOda.mockResolvedValue({ error: 'Forbidden' });

    renderLoader('proposal-1', { prslId: 'previous-proposal' });

    expect(await screen.findByRole('alert')).toHaveTextContent('Forbidden');
    expect(screen.queryByText('Editor')).not.toBeInTheDocument();
    expect(mocks.loadFromOda).toHaveBeenCalledWith('proposal-1', expect.any(Function));
    expect(screen.queryByText('previous-proposal')).not.toBeInTheDocument();
    expect(screen.queryByText('proposal-1')).not.toBeInTheDocument();
  });

  test('does not load or render a proposal without a signed-in account', async () => {
    mocks.accounts = [];

    renderLoader('proposal-1', { prslId: 'previous-proposal' });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sign in with an account that has edit access to this proposal.'
    );
    expect(screen.getByTestId('proposalUrlLoginButton')).toBeInTheDocument();
    expect(mocks.getProposal).not.toHaveBeenCalled();
    expect(mocks.loadFromOda).not.toHaveBeenCalled();
    expect(screen.getByTestId('current-proposal-id')).toBeEmptyDOMElement();
  });

  test('shows a load error instead of rendering the editor', async () => {
    mocks.loadFromOda.mockResolvedValue({ error: 'Could not load proposal.' });

    renderLoader('proposal-1');

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load proposal.');
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
  });

  test('selects the proposal cycle before showing the editor', async () => {
    mocks.osd.policies = [
      { cycleInformation: { cycleId: 'cycle-1' } },
      { cycleInformation: { cycleId: 'cycle-2' } }
    ];
    renderLoader('proposal-1', { prslId: 'proposal-1', cycle: 'cycle-2' });

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
    await waitFor(() => expect(mocks.setCycle).toHaveBeenCalledWith('cycle-2'));
  });

  test('waits for the OSD policies before showing the editor, then selects the cycle', async () => {
    mocks.osdLoading = true;
    mocks.osd.policies = [{ cycleInformation: { cycleId: 'cycle-2' } }];
    const view = renderLoader('proposal-1', { prslId: 'proposal-1', cycle: 'cycle-2' });

    await waitFor(() => expect(mocks.getProposal).toHaveBeenCalled());
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(mocks.setCycle).not.toHaveBeenCalled();

    mocks.osdLoading = false;
    view.rerender(
      <TestProposalFormProvider values={{ prslId: 'proposal-1', cycle: 'cycle-2' }}>
        <ProposalUrlLoader proposalId="proposal-1">
          <div data-testid="editor">Editor</div>
        </ProposalUrlLoader>
      </TestProposalFormProvider>
    );

    await waitFor(() => expect(mocks.setCycle).toHaveBeenCalledWith('cycle-2'));
  });

  describe('elevation', () => {
    const policyWithMinElevation = (minElevationDeg: number) => ({
      cycleInformation: { cycleId: 'cycle-1' },
      capabilities: { low: { basicCapabilities: { minElevationDeg } } }
    });
    const proposal = (type: (typeof PROPOSAL_TYPE)[keyof typeof PROPOSAL_TYPE]) => ({
      prslId: 'proposal-1',
      cycle: 'cycle-1',
      proposalType: { type, subTypes: [] },
      // Saved when the OSD's minimum elevation was lower
      observations: [newSvObservation(OBSERVING_MODE.CONTINUUM, 15)]
    });
    // The editor, showing the observation's minimum elevation
    const MinElevation = () => {
      const { watch } = useFormContext<ProposalType>();
      const [observation] = watch('observations');
      return (
        <p>
          Minimum elevation {observation?.telescope === TELESCOPE.LOW && observation.minElevation}
        </p>
      );
    };

    test('sets an SV observation to the OSD minimum elevation', async () => {
      mocks.osd.policies = [policyWithMinElevation(45)];
      renderLoader('proposal-1', proposal(PROPOSAL_TYPE.SCIENCE_VERIFICATION), <MinElevation />);

      expect(await screen.findByText('Minimum elevation 45')).toBeInTheDocument();
    });

    test("keeps a standard proposal's elevation", async () => {
      mocks.osd.policies = [policyWithMinElevation(45)];
      renderLoader('proposal-1', proposal(PROPOSAL_TYPE.STANDARD), <MinElevation />);

      expect(await screen.findByText('Minimum elevation 15')).toBeInTheDocument();
    });
  });

  test('shows an error when no OSD policy matches the proposal cycle', async () => {
    mocks.osd.policies = [{ cycleInformation: { cycleId: 'cycle-1' } }];
    renderLoader('proposal-1', { prslId: 'proposal-1', cycle: 'cycle-2' });

    expect(await screen.findByRole('alert')).toHaveTextContent('cycle-2');
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
    expect(mocks.setCycle).not.toHaveBeenCalled();
  });

  test('shows an error when the OSD policies cannot be loaded', async () => {
    mocks.osdError = 'OSD failed';
    renderLoader('proposal-1', { prslId: 'proposal-1' });

    expect(await screen.findByRole('alert')).toHaveTextContent('OSD failed');
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
  });

  test('translates an error key returned by the proposal lookup', async () => {
    mocks.loadFromOda.mockResolvedValue({ error: 'error.API_UNKNOWN_ERROR' });

    renderLoader('proposal-1');

    expect(await screen.findByRole('alert')).toHaveTextContent('Translated unknown error');
  });

  test('checks an already loaded proposal without overwriting unsaved edits', async () => {
    renderLoader('proposal-1', { prslId: 'proposal-1', title: 'Unsaved edit' });

    expect(await screen.findByTestId('editor')).toBeInTheDocument();
    expect(mocks.getProposal).toHaveBeenCalledWith('proposal-1');
    expect(mocks.loadFromOda).not.toHaveBeenCalled();
    expect(screen.getByTestId('current-title')).toHaveTextContent('Unsaved edit');
  });

  test('denies an already loaded proposal when the backend returns forbidden', async () => {
    mocks.getProposal.mockResolvedValue({ error: 'Forbidden' });
    renderLoader('proposal-1', { prslId: 'proposal-1' });

    expect(await screen.findByRole('alert')).toHaveTextContent('Forbidden');
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
    expect(screen.getByTestId('current-proposal-id')).toBeEmptyDOMElement();
  });

  test("hides the editor while another account's proposal request is pending", async () => {
    const view = renderLoader('proposal-1', { prslId: 'proposal-1' });
    expect(await screen.findByTestId('editor')).toBeInTheDocument();

    let rejectAccess!: (value: { error: string }) => void;
    mocks.getProposal.mockReturnValue(
      new Promise((resolve) => {
        rejectAccess = resolve;
      })
    );
    mocks.accounts = [{ localAccountId: 'user-2' }];
    view.rerender(
      <TestProposalFormProvider values={{ prslId: 'proposal-1' }}>
        <ProposalUrlLoader proposalId="proposal-1">
          <div data-testid="editor">Editor</div>
        </ProposalUrlLoader>
      </TestProposalFormProvider>
    );

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
    await act(async () => rejectAccess({ error: 'Forbidden' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Forbidden');
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
  });

  test('opens an unsaved proposal created in this session without fetching it', async () => {
    markNewProposal('proposal-1');
    renderLoader('proposal-1', { prslId: 'proposal-1' });

    expect(await screen.findByTestId('editor')).toBeInTheDocument();
    expect(mocks.getProposal).not.toHaveBeenCalled();
    expect(mocks.loadFromOda).not.toHaveBeenCalled();
  });

  test('clears the form when the loaded proposal has a different ID', async () => {
    mocks.loadFromOda.mockResolvedValue({
      data: { ...getProposalFormDefaults(), prslId: 'proposal-2' }
    });
    renderLoader('proposal-1');

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByTestId('current-proposal-id')).toBeEmptyDOMElement();
  });
});

function CurrentProposalId() {
  const { watch } = useFormContext<ProposalType>();
  return (
    <>
      <span data-testid="current-proposal-id">{watch('prslId')}</span>
      <span data-testid="current-title">{watch('title')}</span>
    </>
  );
}
