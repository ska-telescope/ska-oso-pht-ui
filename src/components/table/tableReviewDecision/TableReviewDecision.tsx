import React from 'react';
import { Table, TableBody } from '@mui/material';
import TableContainer from '../tableContainer/TableContainer';
import TableReviewDecisionHeader from './tableReviewDecisionHeader/TableReviewDecisionHeader';
import TableReviewDecisionRow, {
  PendingDecisionType
} from './tableReviewDecisionRow.tsx/TableReviewDecisionRow';
import { useScopedTranslation } from '@/services/i18n/useScopedTranslation';
import { PANEL_DECISION_STATUS, REVIEW_TYPE } from '@/utils/constants';
import { trimText } from '@/utils/present/present';
import {
  ProposalDecisionUpdateType,
  RankedProposalDecisionType
} from '@/utils/types/proposalDecision';
import { ProposalReview } from '@/utils/types/proposalReview';

interface TableReviewDecisionProps {
  data: RankedProposalDecisionType[];
  excludeFunction: (review: ProposalReview) => void;
  updateFunction: (item: ProposalDecisionUpdateType) => Promise<number | void> | void;
  refreshShown?: number;
}

export default function TableReviewDecision({
  data,
  excludeFunction,
  updateFunction,
  refreshShown = 0
}: TableReviewDecisionProps) {
  const { t } = useScopedTranslation();

  const expandButtonsRef = React.useRef<{ [key: string]: HTMLButtonElement | null }>({});
  const [expandedRows, setExpandedRows] = React.useState(() => new Set<string>());
  // Each proposal's decision saved, is stored here rather than in its row, because a search might cause the row to be
  // removed and reshown while the save is in progress, and thus lose the state of the save.
  const [pendingById, setPendingById] = React.useState<
    Record<string, PendingDecisionType | undefined>
  >({});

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

  return (
    <TableContainer>
      <Table aria-label="Review Decision Table">
        <TableReviewDecisionHeader />
        <TableBody>
          {(data ?? []).map((item, index) => (
            <TableReviewDecisionRow
              key={item.id}
              item={item}
              index={index}
              expanded={expandedRows.has(item.id)}
              toggleRow={toggleRow}
              expandButtonRef={(el) => (expandButtonsRef.current[item.id] = el)}
              excludeFunction={excludeFunction}
              updateDecisionItem={updateFunction}
              refreshShown={refreshShown}
              pending={pendingById[item.id]}
              setPending={(update) =>
                setPendingById((all) => ({ ...all, [item.id]: update(all[item.id]) }))
              }
              getReviews={getReviews}
              getReviewsReviewed={getReviewsReviewed}
              trimText={trimText}
              t={t}
            />
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
