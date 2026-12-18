import { describe, it, expect, vi } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { StoreProvider } from '@utils/storage/store';
import { mockRankedProposalDecision, mockScienceReview } from '../mockRankedProposalDecision';
import { ComponentProps, useState } from 'react';
import Row, { PendingDecisionType } from './TableReviewDecisionRow';
import { ProposalReview } from '@/utils/types/proposalReview';
import {
  RECOMMENDATION,
  RECOMMENDATION_STATUS_DECIDED,
  RECOMMENDATION_STATUS_IN_PROGRESS
} from '@/utils/constants';
import { PanelDecision } from '@/utils/types/panelDecision';
import { UNRANKED } from '@/utils/rankProposals/rankProposals';

// A row keeps its pending save in its table so it isn't lost if the row is removed and reshown while the save is in progress.
function TableReviewDecisionRow(props: Omit<ComponentProps<typeof Row>, 'pending' | 'setPending'>) {
  const [pending, setPending] = useState<PendingDecisionType>();
  return <Row {...props} pending={pending} setPending={(update) => setPending(update)} />;
}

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
    getReviews: (reviews: ProposalReview[], type: string) =>
      reviews.filter((r) => r.reviewType.kind === type),
    getReviewsReviewed: (reviews: ProposalReview[]) =>
      reviews.filter((r) => r.status === 'Reviewed'),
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

    fireEvent.click(screen.getByRole('button', { name: /^Expand details for/ }));
    expect(defaultProps.toggleRow).toHaveBeenCalledWith(mockItem.id);
  });

  it('shows the score and rank it is given', () => {
    wrapper(<TableReviewDecisionRow {...defaultProps} />);

    expect(screen.getByText('3.5')).toBeInTheDocument();
    // The rank is the 8th cell of the row
    const [row] = screen.getAllByRole('row');
    expect(within(row).getAllByRole('gridcell')[7].textContent).toBe('2');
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

  describe('when a recommendation is chosen', () => {
    const renderRow = (
      decisions: PanelDecision,
      updateDecisionItem = vi.fn<(item: unknown) => Promise<number | void>>(async () => {})
    ) => {
      const row = (item: typeof mockItem, refreshShown = 1) => (
        <StoreProvider>
          <TableReviewDecisionRow
            {...defaultProps}
            item={item}
            updateDecisionItem={updateDecisionItem}
            refreshShown={refreshShown}
          />
        </StoreProvider>
      );
      const { rerender } = render(row({ ...mockItem, decisions }));
      const refresh = (refreshed: PanelDecision, refreshShown?: number) =>
        rerender(row({ ...mockItem, decisions: refreshed }, refreshShown));
      return { updateDecisionItem, refresh };
    };
    const submitButton = () => screen.getByRole('button', { name: 'decisionSubmit.help' });
    const chooseRecommendation = (recommendation: string) => {
      fireEvent.mouseDown(screen.getByRole('combobox'));
      fireEvent.click(screen.getByRole('option', { name: recommendation }));
    };
    const chooseAndSave = async (recommendation: string) => {
      chooseRecommendation(recommendation);
      await waitFor(() => expect(submitButton()).toBeEnabled());
    };

    it('submits the recommendation just chosen, not the one it replaced', async () => {
      const { updateDecisionItem } = renderRow(decisionInProgress);

      await chooseAndSave(RECOMMENDATION[1]);
      fireEvent.click(submitButton());

      expect(updateDecisionItem).toHaveBeenLastCalledWith(
        expect.objectContaining({
          decisions: expect.objectContaining({
            recommendation: RECOMMENDATION[1],
            status: RECOMMENDATION_STATUS_DECIDED
          })
        })
      );
    });

    it('uses the refreshed decisions once they arrive', async () => {
      const { updateDecisionItem, refresh } = renderRow(decisionInProgress);

      await chooseAndSave(RECOMMENDATION[1]);
      refresh({ ...decisionInProgress, recommendation: RECOMMENDATION[2] });
      fireEvent.click(submitButton());

      expect(updateDecisionItem).toHaveBeenLastCalledWith(
        expect.objectContaining({
          decisions: expect.objectContaining({ recommendation: RECOMMENDATION[2] })
        })
      );
    });

    it('allows neither submitting nor another choice until it is saved', async () => {
      let finishSave: () => void = () => {};
      const save = vi.fn<(item: unknown) => Promise<void>>(
        () => new Promise((resolve) => (finishSave = resolve))
      );
      renderRow({ ...decisionInProgress, recommendation: '' }, save);

      chooseRecommendation(RECOMMENDATION[0]);

      expect(submitButton()).toBeDisabled();
      expect(screen.getByRole('combobox')).toHaveAttribute('aria-disabled', 'true');
      await act(async () => finishSave());
      expect(submitButton()).toBeEnabled();
      expect(save).toHaveBeenCalledTimes(1);
    });

    it('keeps the chosen recommendation through refreshes made before it was saved', async () => {
      let finishSave: () => void = () => {};
      const save = vi.fn<(item: unknown) => Promise<void>>(
        () => new Promise((resolve) => (finishSave = resolve))
      );
      const { refresh } = renderRow(decisionInProgress, save);

      chooseRecommendation(RECOMMENDATION[1]);
      // Another row's refresh, from before this choice was saved
      refresh({ ...decisionInProgress });

      expect(screen.getByRole('combobox')).toHaveTextContent(RECOMMENDATION[1]);
      refresh({ ...decisionInProgress, recommendation: RECOMMENDATION[1] });
      await act(async () => finishSave());
      fireEvent.click(submitButton());
      expect(save).toHaveBeenLastCalledWith(
        expect.objectContaining({
          decisions: expect.objectContaining({
            recommendation: RECOMMENDATION[1],
            status: RECOMMENDATION_STATUS_DECIDED
          })
        })
      );
    });

    it('keeps the saved recommendation, and blocks submitting, until the refresh after it is shown', async () => {
      // The save tells the row that refresh 2 shows it; refresh 1 is shown now
      const save = vi.fn<(item: unknown) => Promise<number>>(async () => 2);
      const { refresh } = renderRow(decisionInProgress, save);

      chooseRecommendation(RECOMMENDATION[1]);
      await waitFor(() => expect(save).toHaveBeenCalled());
      // Decisions refreshed by refresh 1, from before this choice was saved
      refresh({ ...decisionInProgress }, 1);

      expect(screen.getByRole('combobox')).toHaveTextContent(RECOMMENDATION[1]);
      expect(submitButton()).toBeDisabled();
      refresh({ ...decisionInProgress, recommendation: RECOMMENDATION[1] }, 2);
      expect(submitButton()).toBeEnabled();
    });

    it('shows a submitted decision as decided, allowing no other choice, before it is refreshed', async () => {
      let finishSave: () => void = () => {};
      const save = vi.fn<(item: unknown) => Promise<void>>(
        () => new Promise((resolve) => (finishSave = resolve))
      );
      renderRow(decisionInProgress, save);

      fireEvent.click(submitButton());

      expect(screen.getByRole('combobox')).toHaveAttribute('aria-disabled', 'true');
      await act(async () => finishSave());
      expect(screen.getByText(RECOMMENDATION_STATUS_DECIDED)).toBeInTheDocument();
      expect(screen.getByRole('combobox')).toHaveAttribute('aria-disabled', 'true');
      expect(submitButton()).toBeDisabled();
    });
  });

  it('does not save anything until the decision is submitted', () => {
    const updateDecisionItem = vi.fn();
    wrapper(<TableReviewDecisionRow {...defaultProps} updateDecisionItem={updateDecisionItem} />);

    expect(updateDecisionItem).not.toHaveBeenCalled();
  });
});
