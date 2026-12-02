import { markNewProposal, unmarkNewProposal } from './newProposalRegistry';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useFormContext } from 'react-hook-form';
import ProposalUrlLoader from './ProposalUrlLoader';
import TestProposalFormProvider from './testing/TestProposalFormProvider';
import { getProposalFormDefaults } from './useProposalForm';
import { ProposalType } from './proposal';

const mocks = vi.hoisted(() => ({
  getAccess: vi.fn(),
  loadFromOda: vi.fn(),
  updateAppContent1: vi.fn(),
  updateAppContent4: vi.fn(),
  validate: vi.fn(() => [1, 2]),
  accounts: [{ localAccountId: 'user-1' }],
  osd: { policies: [] as { cycleInformation: { cycleId: string } }[], selected: 'cycle-1' },
  osdLoading: false,
  osdError: '',
  setCycle: vi.fn()
}));

vi.mock('@/services/axios/use/useOSDAPI/useOSDAPI', () => ({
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
    t: (key: string) => (key === 'error.API_UNKNOWN_ERROR' ? 'Translated unknown error' : key)
  })
}));

vi.mock('@azure/msal-react', () => ({
  useMsal: () => ({ accounts: mocks.accounts })
}));

vi.mock('@/utils/storage/store', () => ({
  storageObject: {
    useStore: () => ({
      updateAppContent1: mocks.updateAppContent1,
      updateAppContent4: mocks.updateAppContent4
    })
  }
}));

vi.mock('@/services/axios/axiosAuthClient/axiosAuthClient', () => ({
  default: () => ({ axiosClient: {} })
}));

vi.mock('@/services/axios/get/getProposalAccess/user/getProposalAccessForUser', () => ({
  default: mocks.getAccess
}));

vi.mock('./useProposalOda', () => ({
  useProposalOda: () => ({ loadFromOda: mocks.loadFromOda })
}));

describe('ProposalUrlLoader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    unmarkNewProposal('proposal-1');
    mocks.accounts = [{ localAccountId: 'user-1' }];
    mocks.osd.policies = [];
    mocks.osd.selected = 'cycle-1';
    mocks.osdLoading = false;
    mocks.osdError = '';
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

  test('loads and renders a proposal after confirming update access', async () => {
    const access = [
      {
        prslId: 'proposal-1',
        userId: 'astronomer1',
        permissions: ['update'],
        role: 'Principal Investigator'
      }
    ];
    mocks.getAccess.mockResolvedValue(access);
    mocks.loadFromOda.mockResolvedValue({
      data: { ...getProposalFormDefaults(), prslId: 'proposal-1' }
    });

    renderLoader('proposal-1');

    expect(await screen.findByTestId('editor')).toBeInTheDocument();
    expect(mocks.loadFromOda).toHaveBeenCalledWith('proposal-1', expect.any(Function));
    expect(mocks.updateAppContent4).toHaveBeenCalledWith(access);
    expect(mocks.updateAppContent1).toHaveBeenCalledWith([1, 2]);
  });

  test('does not load or render a proposal without update access', async () => {
    mocks.getAccess.mockResolvedValue([
      { prslId: 'proposal-1', userId: 'user-1', permissions: ['view'], role: 'Co-Investigator' }
    ]);

    renderLoader('proposal-1', { prslId: 'previous-proposal' });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You do not have edit access to this proposal.'
    );
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
    expect(mocks.loadFromOda).not.toHaveBeenCalled();
    expect(screen.getByTestId('current-proposal-id')).toBeEmptyDOMElement();
    expect(mocks.updateAppContent4).toHaveBeenCalledWith([]);
  });

  test('does not load or render a proposal without a signed-in account', async () => {
    mocks.accounts = [];

    renderLoader('proposal-1', { prslId: 'previous-proposal' });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sign in with an account that has edit access to this proposal.'
    );
    expect(mocks.getAccess).not.toHaveBeenCalled();
    expect(mocks.loadFromOda).not.toHaveBeenCalled();
    expect(screen.getByTestId('current-proposal-id')).toBeEmptyDOMElement();
  });

  test('shows a load error instead of rendering the editor', async () => {
    mocks.getAccess.mockResolvedValue([
      { prslId: 'proposal-1', userId: 'user-1', permissions: ['update'], role: 'Co-Investigator' }
    ]);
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
    mocks.getAccess.mockResolvedValue([
      { prslId: 'proposal-1', userId: 'user-1', permissions: ['update'], role: 'Co-Investigator' }
    ]);
    renderLoader('proposal-1', { prslId: 'proposal-1', cycle: 'cycle-2' });

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
    await waitFor(() => expect(mocks.setCycle).toHaveBeenCalledWith('cycle-2'));
  });

  test('waits for the OSD policies before showing the editor, then selects the cycle', async () => {
    mocks.osdLoading = true;
    mocks.osd.policies = [{ cycleInformation: { cycleId: 'cycle-2' } }];
    mocks.getAccess.mockResolvedValue([
      { prslId: 'proposal-1', userId: 'user-1', permissions: ['update'], role: 'Co-Investigator' }
    ]);
    const view = renderLoader('proposal-1', { prslId: 'proposal-1', cycle: 'cycle-2' });

    await waitFor(() => expect(mocks.getAccess).toHaveBeenCalled());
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

  test('shows an error when no OSD policy matches the proposal cycle', async () => {
    mocks.osd.policies = [{ cycleInformation: { cycleId: 'cycle-1' } }];
    mocks.getAccess.mockResolvedValue([
      { prslId: 'proposal-1', userId: 'user-1', permissions: ['update'], role: 'Co-Investigator' }
    ]);
    renderLoader('proposal-1', { prslId: 'proposal-1', cycle: 'cycle-2' });

    expect(await screen.findByRole('alert')).toHaveTextContent('cycle-2');
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
    expect(mocks.setCycle).not.toHaveBeenCalled();
  });

  test('shows an error when the OSD policies cannot be loaded', async () => {
    mocks.osdError = 'OSD failed';
    mocks.getAccess.mockResolvedValue([
      { prslId: 'proposal-1', userId: 'user-1', permissions: ['update'], role: 'Co-Investigator' }
    ]);
    renderLoader('proposal-1', { prslId: 'proposal-1' });

    expect(await screen.findByRole('alert')).toHaveTextContent('OSD failed');
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
  });

  test('translates an error key returned by the access lookup', async () => {
    mocks.getAccess.mockResolvedValue('error.API_UNKNOWN_ERROR');

    renderLoader('proposal-1');

    expect(await screen.findByRole('alert')).toHaveTextContent('Translated unknown error');
  });

  test('keeps an already loaded proposal without reloading it when access allows editing', async () => {
    mocks.getAccess.mockResolvedValue([
      { prslId: 'proposal-1', userId: 'user-1', permissions: ['update'], role: 'Co-Investigator' }
    ]);
    renderLoader('proposal-1', { prslId: 'proposal-1' });

    expect(await screen.findByTestId('editor')).toBeInTheDocument();
    expect(mocks.getAccess).toHaveBeenCalled();
    expect(mocks.loadFromOda).not.toHaveBeenCalled();
  });

  test('denies editing an already loaded proposal the user can only view', async () => {
    mocks.getAccess.mockResolvedValue([
      { prslId: 'proposal-1', userId: 'user-1', permissions: ['view'], role: 'Co-Investigator' }
    ]);
    renderLoader('proposal-1', { prslId: 'proposal-1' });

    expect(await screen.findByRole('alert')).toHaveTextContent('edit access');
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
    expect(screen.getByTestId('current-proposal-id')).toBeEmptyDOMElement();
  });

  test("hides the editor while another account's access is being checked", async () => {
    const update = {
      prslId: 'proposal-1',
      userId: 'user-1',
      permissions: ['update'],
      role: 'Co-Investigator'
    };
    mocks.getAccess.mockResolvedValue([update]);
    const view = renderLoader('proposal-1', { prslId: 'proposal-1' });
    expect(await screen.findByTestId('editor')).toBeInTheDocument();

    mocks.getAccess.mockReturnValue(new Promise(() => {}));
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
  });

  test('denies an already loaded proposal with no access record that was not created here', async () => {
    mocks.getAccess.mockResolvedValue([]);
    renderLoader('proposal-1', { prslId: 'proposal-1' });

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
  });

  test('opens a proposal created in this session that has no access record yet', async () => {
    markNewProposal('proposal-1');
    mocks.getAccess.mockResolvedValue([]);
    renderLoader('proposal-1', { prslId: 'proposal-1' });

    expect(await screen.findByTestId('editor')).toBeInTheDocument();
    expect(mocks.updateAppContent4).not.toHaveBeenCalled();
  });

  test('clears the form when the loaded proposal has a different ID', async () => {
    mocks.getAccess.mockResolvedValue([
      { prslId: 'proposal-1', userId: 'user-1', permissions: ['update'], role: 'Co-Investigator' }
    ]);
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
  return <span data-testid="current-proposal-id">{watch('prslId')}</span>;
}
