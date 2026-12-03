import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StoreProvider } from '@utils/storage/store';
import TableReviewDecision from './TableReviewDecision';
import { mockRankedProposalDecision } from './mockRankedProposalDecision';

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
    expect(screen.getByTestId('rank-prsl-1').textContent).toBe('2');
    expect(screen.getByTestId('rank-prsl-2').textContent).toBe('1');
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
});
