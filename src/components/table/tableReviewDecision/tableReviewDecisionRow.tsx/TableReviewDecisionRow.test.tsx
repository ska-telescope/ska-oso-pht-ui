import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StoreProvider } from '@utils/storage/store';
import TableReviewDecisionRow from './TableReviewDecisionRow';
import {
  RECOMMENDATION,
  RECOMMENDATION_STATUS_DECIDED,
  RECOMMENDATION_STATUS_IN_PROGRESS,
  REVIEW_TYPE
} from '@/utils/constants';

const wrapper = (component: React.ReactElement) => {
  return render(<StoreProvider>{component}</StoreProvider>);
};

describe('TableReviewDecisionRow', () => {
  const mockItem = {
    id: 1,
    title: 'Sample Review Title',
    scienceCategory: 'biology',
    decisions: [],
    lastUpdated: '2025-09-17T10:00:00Z',
    score: 3.5,
    displayRank: 2,
    decisionRank: 2,
    reviews: [
      {
        reviewType: {
          kind: REVIEW_TYPE.SCIENCE,
          rank: 3,
          isFeasible: 'Yes',
          excludedFromDecision: false
        },
        status: 'Reviewed'
      },
      {
        reviewType: {
          kind: REVIEW_TYPE.SCIENCE,
          rank: 4,
          isFeasible: 'Yes',
          excludedFromDecision: false
        },
        status: 'Reviewed'
      }
    ]
  };

  const defaultProps = {
    item: mockItem,
    index: 0,
    expanded: false,
    toggleRow: vi.fn(),
    expandButtonRef: () => null,
    excludeFunction: vi.fn(),
    updateDecisionItem: vi.fn(),
    getReviews: (reviews: any[], type: string) => reviews.filter((r) => r.reviewType.kind === type),
    getReviewsReviewed: (reviews: any[]) => reviews.filter((r) => r.status === 'Reviewed'),
    trimText: (text: string, maxLength: number) => text.slice(0, maxLength),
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
    expect(defaultProps.toggleRow).toHaveBeenCalledWith(1);
  });

  it('shows the score and rank it is given', () => {
    wrapper(<TableReviewDecisionRow {...defaultProps} />);

    expect(screen.getByText('3.5')).toBeInTheDocument();
    expect(screen.getByTestId('rank-1').textContent).toBe('2');
  });

  it('saves the rank with the decision when it is submitted', () => {
    const updateDecisionItem = vi.fn();
    const item = {
      ...mockItem,
      decisions: { recommendation: RECOMMENDATION[0], status: RECOMMENDATION_STATUS_IN_PROGRESS }
    };
    wrapper(
      <TableReviewDecisionRow
        {...defaultProps}
        item={item}
        updateDecisionItem={updateDecisionItem}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'decisionSubmit.help' }));

    expect(updateDecisionItem).toHaveBeenCalledWith(
      expect.objectContaining({
        decisions: {
          recommendation: RECOMMENDATION[0],
          status: RECOMMENDATION_STATUS_DECIDED,
          rank: 2
        }
      })
    );
  });

  it('does not save anything until the decision is submitted', () => {
    const updateDecisionItem = vi.fn();
    wrapper(<TableReviewDecisionRow {...defaultProps} updateDecisionItem={updateDecisionItem} />);

    expect(updateDecisionItem).not.toHaveBeenCalled();
  });
});
