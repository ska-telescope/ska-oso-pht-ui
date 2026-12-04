import { PANEL_DECISION_STATUS, REVIEW_TYPE } from '@/utils/constants';

export const NO_SCORE = 0;
export const UNRANKED = 0;

interface RankableProposal {
  id: number | string;
  reviews?: any[];
}

export type RankedProposal<T extends RankableProposal> = T & {
  score: number;
  displayRank: number;
  decisionRank: number;
};

const countsTowardsScore = (review: any) =>
  review?.reviewType?.kind === REVIEW_TYPE.SCIENCE &&
  !review?.reviewType?.excludedFromDecision &&
  review?.status !== PANEL_DECISION_STATUS.TO_DO;

const calculateScore = (reviews: any[] | undefined): number => {
  const scored = (reviews ?? []).filter(countsTowardsScore);
  if (scored.length === 0) return NO_SCORE;
  const average = scored.reduce((sum, review) => sum + review.reviewType.rank, 0) / scored.length;
  return Math.round((average + Number.EPSILON) * 10) / 10;
};

export function rankProposals<T extends RankableProposal>(proposals: T[]): RankedProposal<T>[] {
  const scored = proposals.map((proposal) => ({
    ...proposal,
    score: calculateScore(proposal.reviews)
  }));

  // TODO: still TBC if infeasible proposals should be ranked last. If they should, add the
  // following (and import FEASIBLE_NO from '@/utils/constants'), so they follow every feasible
  // proposal, keep their own scores and never tie with a feasible one:
  //
  //   const isInfeasible = (proposal: RankableProposal) =>
  //     (proposal.reviews ?? []).some(
  //       (review) =>
  //         review?.reviewType?.kind === REVIEW_TYPE.TECHNICAL &&
  //         review?.reviewType?.isFeasible === FEASIBLE_NO
  //     );
  //   let lastInfeasible = false;
  //
  // and in the chain below sort and start a new rank with:
  //
  //   .sort((a, b) => Number(isInfeasible(a)) - Number(isInfeasible(b)) || b.score - a.score)
  //
  //   if (proposal.score !== lastScore || isInfeasible(proposal) !== lastInfeasible) {
  //     rank = index + 1;
  //     lastScore = proposal.score;
  //     lastInfeasible = isInfeasible(proposal);
  //   }
  const ranks = new Map<T['id'], number>();
  let rank = 0;
  let lastScore: number | null = null;
  [...scored]
    .filter((proposal) => proposal.score !== NO_SCORE)
    .sort((a, b) => b.score - a.score)
    .forEach((proposal, index) => {
      if (proposal.score !== lastScore) {
        rank = index + 1;
        lastScore = proposal.score;
      }
      ranks.set(proposal.id, rank);
    });

  const lastPlace = proposals.length;
  return scored.map((proposal) => ({
    ...proposal,
    displayRank: ranks.get(proposal.id) ?? lastPlace,
    decisionRank: ranks.get(proposal.id) ?? UNRANKED
  }));
}
