import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StoreProvider } from '@utils/storage/store';
import { mockRankedProposalDecision, mockScienceReview } from '../mockRankedProposalDecision';
import TableReviewDecisionRow from './TableReviewDecisionRow';
import {
  RECOMMENDATION,
  RECOMMENDATION_STATUS_DECIDED,
  RECOMMENDATION_STATUS_IN_PROGRESS
} from '@/utils/constants';
import { PanelDecision } from '@/utils/types/panelDecision';
import { UNRANKED } from '@/utils/rankProposals/rankProposals';

const wrapper = (component: React.ReactElement) => {
  return render(<StoreProvider>{component}</StoreProvider>);
};

describe('TableReviewDecisionRow', () => {
  const mockItem = mockRankedProposalDecision({
    reviews: [mockScienceReview(3), mockScienceReview(4)],
    score: 3.5,
    displayRank: 2,
    decisionRank: 2
  });

  const decisionInProgress: PanelDecision = {
    id: 'decision-1',
    cycle: 'CYCLE-1',
    panelId: 'panel-1',
    proposalId: mockItem.id,
    rank: 0,
    recommendation: RECOMMENDATION[0],
    decidedBy: '',
    decidedOn: '',
    status: RECOMMENDATION_STATUS_IN_PROGRESS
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

  const submitDecision = (item: typeof mockItem) => {
    const updateDecisionItem = vi.fn();
    wrapper(
      <TableReviewDecisionRow
        {...defaultProps}
        item={item}
        updateDecisionItem={updateDecisionItem}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'decisionSubmit.help' }));
    return updateDecisionItem;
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

    fireEvent.click(screen.getByTestId(`expand-button-${mockItem.id}`));
    expect(defaultProps.toggleRow).toHaveBeenCalledWith(mockItem.id);
  });

  it('shows the score and rank it is given', () => {
    wrapper(<TableReviewDecisionRow {...defaultProps} />);

    expect(screen.getByText('3.5')).toBeInTheDocument();
    expect(screen.getByTestId(`rank-${mockItem.id}`).textContent).toBe('2');
  });

  it('saves the rank with the decision when it is submitted', () => {
    const updateDecisionItem = submitDecision({ ...mockItem, decisions: decisionInProgress });

    expect(updateDecisionItem).toHaveBeenCalledWith(
      expect.objectContaining({
        decisions: { ...decisionInProgress, status: RECOMMENDATION_STATUS_DECIDED, rank: 2 }
      })
    );
  });

  it('saves an unscored proposal as unranked, not at the position it is shown', () => {
    const updateDecisionItem = submitDecision({
      ...mockItem,
      score: 0,
      displayRank: 4,
      decisionRank: UNRANKED,
      decisions: decisionInProgress
    });

    expect(updateDecisionItem).toHaveBeenCalledWith(
      expect.objectContaining({
        decisions: expect.objectContaining({ rank: UNRANKED })
      })
    );
  });

  describe('while a chosen recommendation is being saved', () => {
    const renderRow = (decisions: PanelDecision) => {
      const updateDecisionItem = vi.fn();
      const row = (item: typeof mockItem) => (
        <StoreProvider>
          <TableReviewDecisionRow
            {...defaultProps}
            item={item}
            updateDecisionItem={updateDecisionItem}
          />
        </StoreProvider>
      );
      const { rerender } = render(row({ ...mockItem, decisions }));
      const refresh = (refreshed: PanelDecision) =>
        rerender(row({ ...mockItem, decisions: refreshed }));
      return { updateDecisionItem, refresh };
    };
    const chooseRecommendation = (recommendation: string) => {
      fireEvent.mouseDown(screen.getByRole('combobox'));
      fireEvent.click(screen.getByRole('option', { name: recommendation }));
    };
    const submit = () =>
      fireEvent.click(screen.getByRole('button', { name: 'decisionSubmit.help' }));

    it('submits the recommendation just chosen, not the one it replaced', () => {
      const { updateDecisionItem } = renderRow(decisionInProgress);

      chooseRecommendation(RECOMMENDATION[1]);
      submit();

      expect(updateDecisionItem).toHaveBeenLastCalledWith(
        expect.objectContaining({
          decisions: expect.objectContaining({
            recommendation: RECOMMENDATION[1],
            status: RECOMMENDATION_STATUS_DECIDED
          })
        })
      );
    });

    it('uses the refreshed decisions once they arrive', () => {
      const { updateDecisionItem, refresh } = renderRow(decisionInProgress);

      chooseRecommendation(RECOMMENDATION[1]);
      refresh({ ...decisionInProgress, recommendation: RECOMMENDATION[2] });
      submit();

      expect(updateDecisionItem).toHaveBeenLastCalledWith(
        expect.objectContaining({
          decisions: expect.objectContaining({ recommendation: RECOMMENDATION[2] })
        })
      );
    });
  });

  it('does not save anything until the decision is submitted', () => {
    const updateDecisionItem = vi.fn();
    wrapper(<TableReviewDecisionRow {...defaultProps} updateDecisionItem={updateDecisionItem} />);

    expect(updateDecisionItem).not.toHaveBeenCalled();
  });
});
