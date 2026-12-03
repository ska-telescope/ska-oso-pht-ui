import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StoreProvider } from '@utils/storage/store';
import TableReviewDecisionRow from './TableReviewDecisionRow';
import { REVIEW_TYPE } from '@/utils/constants';
import { ProposalReview } from '@/utils/types/proposalReview';
import { ScoredReviewDecisionType } from '../TableReviewDecision';

const wrapper = (component: React.ReactElement) => {
  return render(<StoreProvider>{component}</StoreProvider>);
};

const scienceReview = (rank: number, status = 'Reviewed'): ProposalReview => ({
  id: `review-${rank}`,
  panelId: 'panel-1',
  cycle: 'cycle-1',
  reviewerId: 'reviewer-1',
  prslId: 'prsl-1',
  reviewType: {
    kind: REVIEW_TYPE.SCIENCE,
    rank,
    conflict: { hasConflict: false, reason: '' },
    excludedFromDecision: false
  },
  comments: '',
  srcNet: '',
  submittedOn: null,
  submittedBy: null,
  status
});

describe('TableReviewDecisionRow', () => {
  const mockItem: ScoredReviewDecisionType = {
    id: '1',
    title: 'Sample Review Title',
    scienceCategory: 'biology',
    lastUpdated: '2025-09-17T10:00:00Z',
    reviews: [scienceReview(3), scienceReview(4)],
    score: '3.5',
    displayRank: 1
  };

  const defaultProps = {
    item: mockItem,
    index: 0,
    expanded: false,
    toggleRow: vi.fn(),
    expandButtonRef: () => null,
    excludeFunction: vi.fn(),
    updateDecisionItem: vi.fn(),
    getReviews: (reviews: ProposalReview[], type: string) =>
      reviews.filter((r) => r.reviewType.kind === type),
    getReviewsReviewed: (reviews: ProposalReview[]) =>
      reviews.filter((r) => r.status === 'Reviewed'),
    calculateScore: () => '3.5',
    trimText: (text: string, maxLength: number) => text.slice(0, maxLength),
    tableLength: 1,
    t: (key: string) => key // simple mock translation
  };

  it('renders review title and category', () => {
    wrapper(<TableReviewDecisionRow {...defaultProps} />);

    expect(screen.getByText(/Sample Review Title/i)).toBeInTheDocument();
    expect(screen.getByText(/scienceCategory.biology/i)).toBeInTheDocument();
  });

  it('renders review count correctly', () => {
    wrapper(<TableReviewDecisionRow {...defaultProps} />);

    expect(screen.getByText('2 / 2')).toBeInTheDocument();
  });

  it('calls toggleRow when expand button is clicked', () => {
    wrapper(<TableReviewDecisionRow {...defaultProps} />);

    const button = screen.getByTestId('expand-button-1');
    fireEvent.click(button);
    expect(defaultProps.toggleRow).toHaveBeenCalledWith('1');
  });
});
