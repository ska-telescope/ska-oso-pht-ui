import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useFormContext } from 'react-hook-form';
import ProposalUrlLoader from './ProposalUrlLoader';
import TestProposalFormProvider from './testing/TestProposalFormProvider';
import { getProposalFormDefaults } from './useProposalForm';
import { ProposalType } from './proposal';

const mocks = vi.hoisted(() => ({
  getAccess: vi.fn(),
  loadFromOda: vi.fn(),
  updateAppContent4: vi.fn(),
  accounts: [{ localAccountId: 'user-1' }]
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
      updateAppContent4: mocks.updateAppContent4
    })
  }
}));

vi.mock('@/services/axios/axiosAuthClient/axiosAuthClient', () => ({
  default: () => ({ axiosClient: {} })
}));

vi.mock('@/services/axios/get/getProposalAccess/proposal/getProposalAccessForProposal', () => ({
  default: mocks.getAccess
}));

vi.mock('./useProposalOda', () => ({
  useProposalOda: () => ({ loadFromOda: mocks.loadFromOda })
}));

describe('ProposalUrlLoader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.accounts = [{ localAccountId: 'user-1' }];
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
      { prslId: 'proposal-1', userId: 'user-1', permissions: ['update'], role: 'Co-Investigator' }
    ];
    const pi = {
      prslId: 'proposal-1',
      userId: 'user-2',
      permissions: ['view', 'update', 'submit'],
      role: 'Principal Investigator'
    };
    mocks.getAccess.mockResolvedValue([pi, ...access]);
    mocks.loadFromOda.mockResolvedValue({
      data: { ...getProposalFormDefaults(), prslId: 'proposal-1' }
    });

    renderLoader('proposal-1');

    expect(await screen.findByTestId('editor')).toBeInTheDocument();
    expect(mocks.loadFromOda).toHaveBeenCalledWith('proposal-1', expect.any(Function));
    expect(mocks.updateAppContent4).toHaveBeenCalledWith(access);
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

  test('translates an error key returned by the access lookup', async () => {
    mocks.getAccess.mockResolvedValue('error.API_UNKNOWN_ERROR');

    renderLoader('proposal-1');

    expect(await screen.findByRole('alert')).toHaveTextContent('Translated unknown error');
  });

  test('keeps an already loaded proposal without an access lookup', async () => {
    renderLoader('proposal-1', { prslId: 'proposal-1' });

    expect(await screen.findByTestId('editor')).toBeInTheDocument();
    expect(mocks.getAccess).not.toHaveBeenCalled();
    expect(mocks.loadFromOda).not.toHaveBeenCalled();
    expect(mocks.updateAppContent4).not.toHaveBeenCalled();
  });
});

function CurrentProposalId() {
  const { watch } = useFormContext<ProposalType>();
  return <span data-testid="current-proposal-id">{watch('prslId')}</span>;
}
