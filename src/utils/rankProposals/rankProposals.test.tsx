import { describe, it, expect } from 'vitest';
import { rankProposals, UNRANKED } from './rankProposals';
import { PANEL_DECISION_STATUS, REVIEW_TYPE } from '@/utils/constants';

const scienceReview = (
  rank: number,
  status = PANEL_DECISION_STATUS.REVIEWED,
  excludedFromDecision = false
) => ({
  reviewType: { kind: REVIEW_TYPE.SCIENCE, rank, excludedFromDecision },
  status
});

const proposal = (id: number, reviews: any[]) => ({ id, reviews });

describe('rankProposals', () => {
  it('scores a proposal by the average of its science reviews, to one decimal place', () => {
    const [ranked] = rankProposals([
      proposal(1, [scienceReview(3), scienceReview(4), scienceReview(4)])
    ]);

    expect(ranked.score).toBe(3.7);
  });

  it('leaves out science reviews that are still to do or excluded from the decision', () => {
    const [ranked] = rankProposals([
      proposal(1, [
        scienceReview(5),
        scienceReview(1, PANEL_DECISION_STATUS.TO_DO),
        scienceReview(1, PANEL_DECISION_STATUS.REVIEWED, true)
      ])
    ]);

    expect(ranked.score).toBe(5);
  });

  it('leaves out technical reviews', () => {
    const technicalReview = {
      reviewType: { kind: REVIEW_TYPE.TECHNICAL, rank: 1 },
      status: PANEL_DECISION_STATUS.REVIEWED
    };
    const [ranked] = rankProposals([proposal(1, [scienceReview(4), technicalReview])]);

    expect(ranked.score).toBe(4);
  });

  it('ranks proposals by score, highest first, giving tied proposals the same rank', () => {
    const ranked = rankProposals([
      proposal(1, [scienceReview(3)]),
      proposal(2, [scienceReview(5)]),
      proposal(3, [scienceReview(5)]),
      proposal(4, [scienceReview(4)])
    ]);

    expect(ranked.map((p) => [p.id, p.displayRank, p.decisionRank])).toEqual([
      [1, 4, 4],
      [2, 1, 1],
      [3, 1, 1],
      [4, 3, 3]
    ]);
  });

  it('ranks by the rounded score, so different averages that round the same are tied', () => {
    const ranked = rankProposals([
      proposal(1, [scienceReview(3), scienceReview(4), scienceReview(4)]), // 3.67
      proposal(
        2,
        [3, 3, 4, 4, 4, 4, 4].map((rank) => scienceReview(rank))
      ), // 3.71
      proposal(3, [scienceReview(3)])
    ]);

    expect(ranked.map((p) => [p.id, p.score, p.displayRank, p.decisionRank])).toEqual([
      [1, 3.7, 1, 1],
      [2, 3.7, 1, 1],
      [3, 3, 3, 3]
    ]);
  });

  it('gives the lowest scored proposal its rank even when it is last', () => {
    const ranked = rankProposals([
      proposal(1, [scienceReview(5)]),
      proposal(2, [scienceReview(3)])
    ]);

    expect(ranked[1].decisionRank).toBe(2);
  });

  it('shows proposals with no completed science reviews last and leaves them unranked', () => {
    const ranked = rankProposals([
      proposal(1, [scienceReview(5)]),
      proposal(2, [scienceReview(4, PANEL_DECISION_STATUS.TO_DO)]),
      proposal(3, []),
      proposal(4, [scienceReview(3)])
    ]);

    expect(ranked.map((p) => [p.id, p.displayRank, p.decisionRank])).toEqual([
      [1, 1, 1],
      [2, 4, UNRANKED],
      [3, 4, UNRANKED],
      [4, 2, 2]
    ]);
  });

  it('keeps the rest of each proposal', () => {
    const [ranked] = rankProposals([{ id: 1, title: 'A proposal', reviews: [] }]);

    expect(ranked.title).toBe('A proposal');
  });
});
