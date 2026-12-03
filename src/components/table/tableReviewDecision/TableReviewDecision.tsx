import React from 'react';
import { Table, TableBody } from '@mui/material';
import TableContainer from '../tableContainer/TableContainer';
import TableReviewDecisionHeader from './tableReviewDecisionHeader/TableReviewDecisionHeader';
import TableReviewDecisionRow from './tableReviewDecisionRow.tsx/TableReviewDecisionRow';
import { useScopedTranslation } from '@/services/i18n/useScopedTranslation';
import { PANEL_DECISION_STATUS, REVIEW_TYPE } from '@/utils/constants';
import { trimText } from '@/utils/present/present';
import Proposal from '@/utils/types/proposal';
import { PanelDecision } from '@/utils/types/panelDecision';
import { ProposalReview, ScienceReview } from '@/utils/types/proposalReview';

export type ReviewDecisionItemType = Pick<
  Proposal,
  'id' | 'title' | 'scienceCategory' | 'lastUpdated'
> & {
  reviews: ProposalReview[];
  decisions?: PanelDecision;
};

export type ScoredReviewDecisionType = ReviewDecisionItemType & {
  score: string;
  displayRank: number;
};

interface TableReviewDecisionProps {
  data: ReviewDecisionItemType[];
  excludeFunction: (detail: ProposalReview) => void;
  updateFunction: (item: ReviewDecisionItemType) => void;
}

export default function TableReviewDecision({
  data,
  excludeFunction,
  updateFunction
}: TableReviewDecisionProps) {
  const { t } = useScopedTranslation();

  const expandButtonsRef = React.useRef<{ [key: string]: HTMLButtonElement | null }>({});
  const [expandedRows, setExpandedRows] = React.useState(() => new Set<string>());

  const getReviews = (reviews: ProposalReview[], reviewType: string) =>
    reviews?.filter((el) => el?.reviewType?.kind === reviewType) ?? [];

  const getReviewsReviewed = (reviews: ProposalReview[]) =>
    getReviews(reviews, REVIEW_TYPE.SCIENCE)?.filter(
      (el) => el?.status === PANEL_DECISION_STATUS.REVIEWED
    ) ?? [];

  const toggleRow = (id: string) => {
    const newExpandedRows = new Set(expandedRows);
    if (newExpandedRows.has(id)) {
      newExpandedRows.delete(id);
    } else {
      newExpandedRows.add(id);
    }
    setExpandedRows(newExpandedRows);
  };

  const calculateScore = (details: ProposalReview[]) => {
    if (!details || details.length === 0) return parseFloat('0').toFixed(1);
    const filtered = details.filter(
      (el) =>
        el?.reviewType.kind === 'Science Review' &&
        !(el.reviewType as ScienceReview).excludedFromDecision &&
        el?.status !== 'To Do'
    );
    if (filtered.length === 0) return parseFloat('0').toFixed(1);
    const average =
      filtered.reduce((sum, detail) => sum + (detail.reviewType as ScienceReview).rank, 0) /
      filtered.length;
    return (Math.round((average + Number.EPSILON) * 100) / 100).toFixed(1);
  };

  const scoredItems = React.useMemo((): ScoredReviewDecisionType[] => {
    if (!data) return [];

    // Step 1: Calculate scores
    const itemsWithScores = data.map((item) => ({
      ...item,
      score: calculateScore(item.reviews)
    }));

    // Step 2: Sort by score descending
    const sorted = [...itemsWithScores].sort((a, b) => Number(b.score) - Number(a.score));

    // Step 3: Assign ranks with ties
    let rank = 1;
    let lastScore: string | null = null;
    const rankMap = new Map<string, number>();

    sorted.forEach((item, index) => {
      if (item.score !== lastScore) {
        rank = index + 1;
        lastScore = item.score;
      }
      rankMap.set(item.id, rank);
    });

    // Step 4: Apply ranks to all items
    const zeroScoreRank = data.length;

    const results = itemsWithScores.map((item) => ({
      ...item,
      displayRank: rankMap.get(item.id) ?? zeroScoreRank
    }));

    // checkForUpdatesForAPI(results);
    return results;
  }, [data]);

  return (
    <TableContainer>
      <Table aria-label="Review Decision Table">
        <TableReviewDecisionHeader />
        <TableBody>
          {scoredItems.map((item, index) => (
            <TableReviewDecisionRow
              key={item.id}
              item={item}
              index={index}
              expanded={expandedRows.has(item.id)}
              toggleRow={toggleRow}
              expandButtonRef={(el) => (expandButtonsRef.current[item.id] = el)}
              excludeFunction={excludeFunction}
              updateDecisionItem={updateFunction}
              getReviews={getReviews}
              getReviewsReviewed={getReviewsReviewed}
              calculateScore={calculateScore}
              tableLength={data.length}
              trimText={trimText}
              t={t}
            />
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
