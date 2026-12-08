import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { StoreProvider } from '@utils/storage/store';
import ReviewDecisionListPage from './PanelReviewDecisionList';
import { mockScienceReview } from '@/components/table/tableReviewDecision/mockRankedProposalDecision';
import getPanelDecisionList from '@services/axios/get/getPanelDecisionList/getPanelDecisionList';
import { RECOMMENDATION, RECOMMENDATION_STATUS_IN_PROGRESS } from '@/utils/constants';
import { PanelDecision } from '@/utils/types/panelDecision';
import PutPanelDecision from '@/services/axios/put/putPanelDecision/putPanelDecision';

const proposal = (id: string, title: string) => ({ id, title, status: 'under review' });
const reviewOf = (prslId: string, rank: number) => ({ ...mockScienceReview(rank), prslId });
const decisionFor = (proposalId: string) => ({ id: `decision-${proposalId}`, proposalId });

vi.mock('@/services/axios/get/getProposalsReviewable/getProposalsReviewable', () => ({
  default: vi.fn(async () => [
    proposal('prsl-low', 'Low score'),
    proposal('prsl-none', 'Not reviewed'),
    proposal('prsl-high', 'High score')
  ])
}));
vi.mock('@services/axios/get/getProposalReviewList/getProposalReviewList', () => ({
  default: vi.fn(async () => [reviewOf('prsl-low', 2), reviewOf('prsl-high', 5)])
}));
vi.mock('@services/axios/get/getPanelDecisionList/getPanelDecisionList', () => ({
  default: vi.fn(async () => [
    decisionFor('prsl-low'),
    decisionFor('prsl-none'),
    decisionFor('prsl-high')
  ])
}));

vi.mock('@/services/axios/put/putPanelDecision/putPanelDecision', () => ({
  default: vi.fn(async () => ({}))
}));

const TITLES: Record<string, string> = {
  'prsl-high': 'High score',
  'prsl-low': 'Low score',
  'prsl-none': 'Not reviewed'
};

// The proposals' titles, in the order their rows are shown
const titlesShown = () =>
  screen.queryAllByText(/^(High score|Low score|Not reviewed)$/).map((title) => title.textContent);

// A proposal's row, found by its title
const rowOf = (id: string) => screen.getByText(TITLES[id]).closest('tr')!;

const wrapper = (component: React.ReactElement) => {
  return render(<StoreProvider>{component}</StoreProvider>);
};

describe('<ReviewDecisionListPage />', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test('renders correctly', () => {
    wrapper(<ReviewDecisionListPage />);
  });

  test('lists the proposals by score, highest first, with unscored ones last', async () => {
    wrapper(<ReviewDecisionListPage />);

    await waitFor(() => expect(titlesShown()).toHaveLength(3));
    expect(titlesShown()).toEqual(['High score', 'Low score', 'Not reviewed']);
  });

  test('keeps the latest decisions when an earlier refresh finishes after a later one', async () => {
    wrapper(<ReviewDecisionListPage />);
    await waitFor(() => expect(titlesShown()).toHaveLength(3));
    const row = (id: string) => within(rowOf(id));
    type DecisionListType = Awaited<ReturnType<typeof getPanelDecisionList>>;
    const refreshes: ((decisions: DecisionListType) => void)[] = [];
    const pendingRefresh = () =>
      new Promise<DecisionListType>((resolve) => refreshes.push(resolve));
    vi.mocked(getPanelDecisionList)
      .mockImplementationOnce(pendingRefresh)
      .mockImplementationOnce(pendingRefresh);
    const choose = (id: string, recommendation: string) => {
      fireEvent.mouseDown(row(id).getByRole('combobox'));
      fireEvent.click(screen.getByRole('option', { name: recommendation }));
    };
    const decision = (proposalId: string, recommendation?: string) =>
      ({
        ...decisionFor(proposalId),
        recommendation,
        status: RECOMMENDATION_STATUS_IN_PROGRESS
      }) as PanelDecision;

    // Each choice saves and refreshes; the second refresh starts before the first finishes
    choose('prsl-high', RECOMMENDATION[0]);
    await waitFor(() => expect(refreshes).toHaveLength(1));
    choose('prsl-low', RECOMMENDATION[1]);
    await waitFor(() => expect(refreshes).toHaveLength(2));

    await act(async () =>
      refreshes[1]([
        decision('prsl-high', RECOMMENDATION[0]),
        decision('prsl-low', RECOMMENDATION[1])
      ])
    );
    // The earlier refresh started before the low proposal's choice was saved
    await act(async () =>
      refreshes[0]([decision('prsl-high', RECOMMENDATION[0]), decision('prsl-low')])
    );

    expect(row('prsl-low').getByRole('combobox')).toHaveTextContent(RECOMMENDATION[1]);
    expect(row('prsl-low').getByRole('button', { name: 'decisionSubmit.help' })).toBeEnabled();
    expect(row('prsl-high').getByRole('button', { name: 'decisionSubmit.help' })).toBeEnabled();
  });

  test('waits for a newer refresh when the refresh for a save is overtaken by it', async () => {
    wrapper(<ReviewDecisionListPage />);
    await waitFor(() => expect(titlesShown()).toHaveLength(3));
    const row = (id: string) => within(rowOf(id));
    type DecisionListType = Awaited<ReturnType<typeof getPanelDecisionList>>;
    const refreshes: ((decisions: DecisionListType) => void)[] = [];
    const pendingRefresh = () =>
      new Promise<DecisionListType>((resolve) => refreshes.push(resolve));
    vi.mocked(getPanelDecisionList)
      .mockImplementationOnce(pendingRefresh)
      .mockImplementationOnce(pendingRefresh);
    const choose = (id: string, recommendation: string) => {
      fireEvent.mouseDown(row(id).getByRole('combobox'));
      fireEvent.click(screen.getByRole('option', { name: recommendation }));
    };
    const highSubmit = () => row('prsl-high').getByRole('button', { name: 'decisionSubmit.help' });
    const highDecision = {
      ...decisionFor('prsl-high'),
      recommendation: RECOMMENDATION[0],
      status: RECOMMENDATION_STATUS_IN_PROGRESS
    } as PanelDecision;

    choose('prsl-high', RECOMMENDATION[0]);
    await waitFor(() => expect(refreshes).toHaveLength(1));
    choose('prsl-low', RECOMMENDATION[1]);
    await waitFor(() => expect(refreshes).toHaveLength(2));

    // The high proposal's own refresh finishes first, but a newer one has started since
    await act(async () => refreshes[0]([highDecision]));
    expect(highSubmit()).toBeDisabled();
    await act(async () => refreshes[1]([highDecision]));
    expect(highSubmit()).toBeEnabled();
  });

  test('allows submitting a chosen recommendation only once the decisions are refreshed with it', async () => {
    wrapper(<ReviewDecisionListPage />);
    await waitFor(() => expect(titlesShown()).toHaveLength(3));
    const row = within(rowOf('prsl-high'));
    type DecisionListType = Awaited<ReturnType<typeof getPanelDecisionList>>;
    let finishRefresh: (decisions: DecisionListType) => void = () => {};
    vi.mocked(getPanelDecisionList).mockImplementationOnce(
      () => new Promise((resolve) => (finishRefresh = resolve))
    );
    const submit = () => row.getByRole('button', { name: 'decisionSubmit.help' });

    fireEvent.mouseDown(row.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: RECOMMENDATION[0] }));
    await waitFor(() => expect(PutPanelDecision).toHaveBeenCalled());

    expect(submit()).toBeDisabled();
    await act(async () =>
      finishRefresh([
        {
          ...decisionFor('prsl-high'),
          recommendation: RECOMMENDATION[0],
          status: RECOMMENDATION_STATUS_IN_PROGRESS
        } as PanelDecision
      ])
    );
    expect(submit()).toBeEnabled();
  });

  test('keeps a saved recommendation, blocking submitting it, until a failed refresh after it is retried', async () => {
    wrapper(<ReviewDecisionListPage />);
    await waitFor(() => expect(titlesShown()).toHaveLength(3));
    const row = (id: string) => within(rowOf(id));
    type DecisionListType = Awaited<ReturnType<typeof getPanelDecisionList>>;
    let finishOtherRefresh: (decisions: DecisionListType) => void = () => {};
    vi.mocked(getPanelDecisionList)
      .mockImplementationOnce(() => new Promise((resolve) => (finishOtherRefresh = resolve)))
      .mockImplementationOnce(async () => 'refresh failed');
    const choose = (id: string, recommendation: string) => {
      fireEvent.mouseDown(row(id).getByRole('combobox'));
      fireEvent.click(screen.getByRole('option', { name: recommendation }));
    };
    const decision = (proposalId: string, recommendation: string) =>
      ({
        ...decisionFor(proposalId),
        recommendation,
        status: RECOMMENDATION_STATUS_IN_PROGRESS
      }) as PanelDecision;
    const highSubmit = () => row('prsl-high').getByRole('button', { name: 'decisionSubmit.help' });
    const refreshesBefore = vi.mocked(getPanelDecisionList).mock.calls.length;
    const refreshesStarted = (count: number) =>
      waitFor(() => expect(getPanelDecisionList).toHaveBeenCalledTimes(refreshesBefore + count));

    // The low proposal's choice is saved, and its refresh starts
    choose('prsl-low', RECOMMENDATION[1]);
    await refreshesStarted(1);
    // The high proposal's choice is being saved while that refresh brings an older recommendation
    type SaveResponseType = Awaited<ReturnType<typeof PutPanelDecision>>;
    let finishSave: (response: SaveResponseType) => void = () => {};
    vi.mocked(PutPanelDecision).mockImplementationOnce(
      () => new Promise((resolve) => (finishSave = resolve))
    );
    choose('prsl-high', RECOMMENDATION[0]);
    await act(async () =>
      finishOtherRefresh([
        decision('prsl-high', RECOMMENDATION[2]),
        decision('prsl-low', RECOMMENDATION[1])
      ])
    );
    // Then the save finishes, but the refresh after it fails
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await act(async () => finishSave({} as SaveResponseType));
    await refreshesStarted(2);

    expect(row('prsl-high').getByRole('combobox')).toHaveTextContent(RECOMMENDATION[0]);
    expect(highSubmit()).toBeDisabled();

    // The refresh is retried, and the retry establishes the saved recommendation
    vi.mocked(getPanelDecisionList).mockImplementationOnce(async () => [
      decision('prsl-high', RECOMMENDATION[0]),
      decision('prsl-low', RECOMMENDATION[1])
    ]);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(getPanelDecisionList).toHaveBeenCalledTimes(refreshesBefore + 3);
    expect(highSubmit()).toBeEnabled();
    expect(row('prsl-high').getByRole('combobox')).toHaveTextContent(RECOMMENDATION[0]);
  });

  test('retries a failed refresh only a few times, blocking submitting until one succeeds', async () => {
    wrapper(<ReviewDecisionListPage />);
    await waitFor(() => expect(titlesShown()).toHaveLength(3));
    const row = within(rowOf('prsl-high'));
    const submit = () => row.getByRole('button', { name: 'decisionSubmit.help' });
    const refreshesBefore = vi.mocked(getPanelDecisionList).mock.calls.length;
    const failedRefresh = async () => 'refresh failed';
    vi.mocked(getPanelDecisionList)
      .mockImplementationOnce(failedRefresh)
      .mockImplementationOnce(failedRefresh)
      .mockImplementationOnce(failedRefresh)
      .mockImplementationOnce(failedRefresh);
    vi.useFakeTimers({ shouldAdvanceTime: true });

    fireEvent.mouseDown(row.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: RECOMMENDATION[0] }));
    await waitFor(() => expect(PutPanelDecision).toHaveBeenCalled());
    await act(() => vi.advanceTimersByTimeAsync(60000));

    // The refresh and its three retries
    expect(getPanelDecisionList).toHaveBeenCalledTimes(refreshesBefore + 4);
    expect(row.getByRole('combobox')).toHaveTextContent(RECOMMENDATION[0]);
    expect(submit()).toBeDisabled();
  });

  test('keeps a chosen recommendation, blocking submitting it, through its row being hidden by a search', async () => {
    const decision = (proposalId: string, recommendation: string) =>
      ({
        ...decisionFor(proposalId),
        recommendation,
        status: RECOMMENDATION_STATUS_IN_PROGRESS
      }) as PanelDecision;
    vi.mocked(getPanelDecisionList).mockImplementationOnce(
      async () =>
        [
          decision('prsl-high', RECOMMENDATION[2]),
          decisionFor('prsl-low'),
          decisionFor('prsl-none')
        ] as PanelDecision[]
    );
    wrapper(<ReviewDecisionListPage />);
    await waitFor(() => expect(titlesShown()).toHaveLength(3));
    const row = () => within(rowOf('prsl-high'));
    const submit = () => row().getByRole('button', { name: 'decisionSubmit.help' });
    const search = (term: string) =>
      fireEvent.change(screen.getByRole('textbox'), { target: { value: term } });
    type DecisionListType = Awaited<ReturnType<typeof getPanelDecisionList>>;
    let finishRefresh: (decisions: DecisionListType) => void = () => {};
    vi.mocked(getPanelDecisionList).mockImplementationOnce(
      () => new Promise((resolve) => (finishRefresh = resolve))
    );

    fireEvent.mouseDown(row().getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: RECOMMENDATION[0] }));
    await waitFor(() => expect(PutPanelDecision).toHaveBeenCalled());
    // The row is removed by a search, and shown again, before the refresh after the save
    search('Low');
    expect(screen.queryByText(TITLES['prsl-high'])).not.toBeInTheDocument();
    search('');

    expect(row().getByRole('combobox')).toHaveTextContent(RECOMMENDATION[0]);
    expect(submit()).toBeDisabled();
    await act(async () =>
      finishRefresh([
        decision('prsl-high', RECOMMENDATION[0]),
        decisionFor('prsl-low'),
        decisionFor('prsl-none')
      ] as PanelDecision[])
    );
    expect(submit()).toBeEnabled();
  });
});
