import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StoreProvider } from '@utils/storage/store';
import TableReviewDecision, { ScoredReviewDecisionType } from './TableReviewDecision';
import { REVIEW_TYPE } from '@/utils/constants';
import { ProposalReview } from '@/utils/types/proposalReview';

vi.mock('./tableReviewDecisionHeader/TableReviewDecisionHeader', () => ({
  default: () => (
    <thead>
      <tr>
        <th>Header</th>
      </tr>
    </thead>
  )
}));

vi.mock('./tableReviewDecisionRow/TableReviewDecisionRow', () => ({
  default: (props: { item: ScoredReviewDecisionType; toggleRow: (id: string) => void }) => (
    <tr data-testid={`row-${props.item.id}`}>
      <td>{props.item.title}</td>
      <td data-testid={`rank-${props.item.id}`}>{props.item.displayRank}</td>
      <td>
        <button
          onClick={() => props.toggleRow(props.item.id)}
          data-testid={`toggle-${props.item.id}`}
        >
          Toggle
        </button>
      </td>
    </tr>
  )
}));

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

const proposal = (id: string, title: string, reviews: ProposalReview[] = []) => ({
  id,
  title,
  scienceCategory: null,
  lastUpdated: '2025-09-17T10:00:00Z',
  reviews
});

const mockExclude = vi.fn();
const mockUpdate = vi.fn();

const wrapper = (component: React.ReactElement) => {
  return render(<StoreProvider>{component}</StoreProvider>);
};

describe('TableReviewDecision', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders titles and passes props correctly', () => {
    const mockData = [
      proposal('1', 'Galaxy Formation'),
      proposal('2', 'Black Hole Thermodynamics')
    ];

    wrapper(
      <TableReviewDecision
        data={mockData}
        excludeFunction={mockExclude}
        updateFunction={mockUpdate}
      />
    );

    expect(screen.getByText('Galaxy Formation')).toBeInTheDocument();
    expect(screen.getByText('Black Hole Thermodynamics')).toBeInTheDocument();
  });

  it('calculates correct ranks including ties and zero scores', () => {
    const mockData = [
      proposal('1', 'High Score', [scienceReview(5)]),
      proposal('2', 'Medium Score', [scienceReview(3)]),
      proposal('3', 'Zero Score', [scienceReview(0, 'To Do')]), // excluded from scoring
      proposal('4', 'Tied Score', [scienceReview(5)])
    ];

    wrapper(
      <TableReviewDecision
        data={mockData}
        excludeFunction={mockExclude}
        updateFunction={mockUpdate}
      />
    );

    // High Score and Tied Score should both be rank 1
    expect(screen.getByTestId('rank-1').textContent).toBe('1');
    expect(screen.getByTestId('rank-4').textContent).toBe('1');

    // Medium Score should be rank 3
    expect(screen.getByTestId('rank-2').textContent).toBe('3');

    // Zero Score should be rank 4 (lowest)
    expect(screen.getByTestId('rank-3').textContent).toBe('4');
  });
});
