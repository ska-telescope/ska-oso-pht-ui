import { describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { StoreProvider } from '@utils/storage/store';
import ReviewDecisionListPage from './PanelReviewDecisionList';
import { mockScienceReview } from '@/components/table/tableReviewDecision/mockRankedProposalDecision';
import getPanelDecisionList from '@services/axios/get/getPanelDecisionList/getPanelDecisionList';
import {
  RECOMMENDATION,
  RECOMMENDATION_STATUS_DECIDED,
  RECOMMENDATION_STATUS_IN_PROGRESS
} from '@/utils/constants';
import { PanelDecision } from '@/utils/types/panelDecision';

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

const wrapper = (component: React.ReactElement) => {
  return render(<StoreProvider>{component}</StoreProvider>);
};

describe('<ReviewDecisionListPage />', () => {
  test('renders correctly', () => {
    wrapper(<ReviewDecisionListPage />);
  });

  test('lists the proposals by score, highest first, with unscored ones last', async () => {
    wrapper(<ReviewDecisionListPage />);

    await waitFor(() => expect(screen.getAllByTestId(/^row-/)).toHaveLength(3));
    expect(screen.getAllByTestId(/^row-/).map((row) => row.dataset.testid)).toEqual([
      'row-prsl-high',
      'row-prsl-low',
      'row-prsl-none'
    ]);
  });

  test('keeps the latest decisions when an earlier refresh finishes after a later one', async () => {
    wrapper(<ReviewDecisionListPage />);
    await waitFor(() => expect(screen.getAllByTestId(/^row-/)).toHaveLength(3));
    const row = () => within(screen.getByTestId('row-prsl-high'));
    type DecisionListType = Awaited<ReturnType<typeof getPanelDecisionList>>;
    const refreshes: ((decisions: DecisionListType) => void)[] = [];
    const pendingRefresh = () =>
      new Promise<DecisionListType>((resolve) => refreshes.push(resolve));
    vi.mocked(getPanelDecisionList)
      .mockImplementationOnce(pendingRefresh)
      .mockImplementationOnce(pendingRefresh);
    const highDecision = (status: string) =>
      [
        {
          ...decisionFor('prsl-high'),
          recommendation: RECOMMENDATION[0],
          status
        }
      ] as PanelDecision[];

    // Choosing a recommendation and then submitting it each saves and refreshes
    fireEvent.mouseDown(row().getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: RECOMMENDATION[0] }));
    await waitFor(() => expect(refreshes).toHaveLength(1));
    fireEvent.click(row().getByRole('button', { name: 'decisionSubmit.help' }));
    await waitFor(() => expect(refreshes).toHaveLength(2));

    await act(async () => refreshes[1](highDecision(RECOMMENDATION_STATUS_DECIDED)));
    await act(async () => refreshes[0](highDecision(RECOMMENDATION_STATUS_IN_PROGRESS)));

    expect(row().getByText(RECOMMENDATION_STATUS_DECIDED)).toBeInTheDocument();
  });
});
