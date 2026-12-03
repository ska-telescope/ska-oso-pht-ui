import { describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { StoreProvider } from '@utils/storage/store';
import ReviewDecisionListPage from './PanelReviewDecisionList';
import { mockScienceReview } from '@/components/table/tableReviewDecision/mockRankedProposalDecision';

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
});
