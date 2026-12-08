import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { StoreProvider } from '@utils/storage/store';
import TableReviewDecision from './TableReviewDecision';
import { mockRankedProposalDecision } from './mockRankedProposalDecision';
import { RECOMMENDATION, RECOMMENDATION_STATUS_IN_PROGRESS } from '@/utils/constants';
import { PanelDecision } from '@/utils/types/panelDecision';

vi.mock('./tableReviewDecisionHeader/TableReviewDecisionHeader', () => ({
  default: () => (
    <thead>
      <tr>
        <th>Header</th>
      </tr>
    </thead>
  )
}));

const mockExclude = vi.fn();
const mockUpdate = vi.fn();

// A proposal's row, found by its title
const rowOf = (title: string) => screen.getByText(title).closest('tr')!;

// The rank is the 8th cell of the proposal's row
const rankOf = (title: string) => within(rowOf(title)).getAllByRole('gridcell')[7].textContent;

const wrapper = (component: React.ReactElement) => {
  return render(<StoreProvider>{component}</StoreProvider>);
};

const rankedProposal = (id: string, title: string, displayRank: number) =>
  mockRankedProposalDecision({ id, key: id, title, displayRank, decisionRank: displayRank });

describe('TableReviewDecision', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows a row for each proposal, in the order given, with its rank', () => {
    wrapper(
      <TableReviewDecision
        data={[
          rankedProposal('prsl-1', 'Galaxy Formation', 2),
          rankedProposal('prsl-2', 'Black Hole Thermodynamics', 1)
        ]}
        excludeFunction={mockExclude}
        updateFunction={mockUpdate}
      />
    );

    expect(screen.getByText('Galaxy Formation')).toBeInTheDocument();
    expect(screen.getByText('Black Hole Thermodynamics')).toBeInTheDocument();
    expect(rankOf('Galaxy Formation')).toBe('2');
    expect(rankOf('Black Hole Thermodynamics')).toBe('1');
  });

  it('does not save anything just by showing the proposals', () => {
    wrapper(
      <TableReviewDecision
        data={[rankedProposal('prsl-1', 'Galaxy Formation', 1)]}
        excludeFunction={mockExclude}
        updateFunction={mockUpdate}
      />
    );

    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("keeps each proposal's decision being saved to its own row", () => {
    const withRecommendation = (id: string, title: string) => ({
      ...rankedProposal(id, title, 1),
      decisions: {
        id: `decision-${id}`,
        proposalId: id,
        recommendation: RECOMMENDATION[0],
        status: RECOMMENDATION_STATUS_IN_PROGRESS
      } as PanelDecision
    });
    wrapper(
      <TableReviewDecision
        data={[withRecommendation('prsl-1', 'First'), withRecommendation('prsl-2', 'Second')]}
        excludeFunction={mockExclude}
        updateFunction={() => new Promise<void>(() => {})}
      />
    );
    const row = (title: string) => within(rowOf(title));
    const submit = (title: string) =>
      row(title).getByRole('button', { name: 'decisionSubmit.help' });

    fireEvent.mouseDown(row('First').getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: RECOMMENDATION[1] }));

    expect(submit('First')).toBeDisabled();
    expect(row('Second').getByRole('combobox')).toHaveTextContent(RECOMMENDATION[0]);
    expect(submit('Second')).toBeEnabled();
  });
});
