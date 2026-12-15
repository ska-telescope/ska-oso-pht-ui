import React from 'react';
import { Grid } from '@mui/material';
import { AlertColorTypes, SearchEntry } from '@ska-telescope/ska-gui-components';
import { Spacer, SPACER_VERTICAL } from '@ska-telescope/ska-gui-components';
import { listReviewableProposals } from '@/services/api/proposalPreparation/proposals';
import { UNKNOWN_API_ERROR } from '@/services/api/apiResult';
import type { ProposalSummary } from '@/models/proposals/proposalSummary';
import { FOOTER_SPACER, PROPOSAL_STATUS } from '@/utils/constants';
import { BANNER_PMT_SPACER } from '@/utils/constants';
import PageBannerPMT from '@/components/layout/pageBannerPMT/PageBannerPMT';
import TableReviewDecision from '@/components/table/tableReviewDecision/TableReviewDecision';
import { ProposalReview, ScienceReview } from '@/utils/types/proposalReview';
import { PanelDecision } from '@/utils/types/panelDecision';
import { createReview, listMyReviews } from '@/services/api/proposalManagement/reviews';
import { useNotify } from '@/utils/notify/useNotify';
import { useScopedTranslation } from '@/services/i18n/useScopedTranslation';
import {
  listPanelDecisions,
  updatePanelDecision
} from '@/services/api/proposalManagement/panelDecisions';
import { useOSDAccessors } from '@/utils/osd/useOSDAccessors/useOSDAccessors';
import { rankProposals } from '@/utils/rankProposals/rankProposals';
import { ProposalDecisionType, ProposalDecisionUpdateType } from '@/utils/types/proposalDecision';

// How long to wait before each retry of a refresh of the decisions that fails
const REFRESH_RETRY_DELAYS_MS = [1000, 2000, 4000];

export default function ReviewDecisionListPage() {
  const { t } = useScopedTranslation();
  const { notifyError, notifySuccess } = useNotify();

  const [searchTerm, setSearchTerm] = React.useState('');
  const [reset, setReset] = React.useState(false);
  const [proposals, setProposals] = React.useState<ProposalSummary[]>([]);
  const [proposalReviews, setProposalReviews] = React.useState<ProposalReview[]>([]);
  const [reviewDecisions, setReviewDecisions] = React.useState<PanelDecision[]>([]);
  const { osdCycleId } = useOSDAccessors();

  // A proposal with no decision yet sends nulls for the fields PanelDecision types as strings
  const getReviewDecision = (item: ProposalDecisionUpdateType) => {
    return {
      id: item.decisions?.id ?? null,
      panelId: item.decisions?.panelId ?? null,
      cycle: osdCycleId,
      proposalId: item.id,
      recommendation: item.decisions?.recommendation ?? null,
      rank: item.decisions?.rank ?? 0,
      status: item.decisions?.status ?? null
    } as PanelDecision;
  };

  const updateReview = async (review: ProposalReview) => {
    const { error } = await createReview(review, osdCycleId);
    if (error) {
      notifyError(error, AlertColorTypes.Error);
    }
  };

  const updateDecisionAction = async (item: ProposalDecisionUpdateType) => {
    const { error } = await updatePanelDecision(getReviewDecision(item));
    if (error) {
      notifyError(error, AlertColorTypes.Error);
    } else {
      notifySuccess(t('addReview.success'), AlertColorTypes.Success);
    }
    // Refreshed even when the save failed, so the table shows what was actually saved. Until this
    // refresh, or a newer one, is shown the decisions the row has may not include this save, so
    // the row is told which refresh to wait for.
    return fetchReviewDecisionData();
  };

  // Refreshes can finish out of order, and an older one would bring back decisions since replaced,
  // so only the latest is shown. refreshShown is the number of the refresh shown: one that fails
  // shows nothing, so a row waiting for it keeps waiting, with Submit blocked, until one succeeds.
  // A failed refresh is therefore tried again a few times, unless a newer one has started, so
  // the row isn't left waiting for the user to change something.
  const refreshCountRef = React.useRef(0);
  const [refreshShown, setRefreshShown] = React.useState(0);
  const fetchReviewDecisionData = (): number => {
    refreshCountRef.current += 1;
    const refresh = refreshCountRef.current;
    const isLatest = () => refresh === refreshCountRef.current;
    const show = async (retryDelays: number[]): Promise<void> => {
      const { data: decisions, error } = await listPanelDecisions(osdCycleId);
      if (!isLatest()) return;
      if (decisions) {
        setReviewDecisions(decisions);
        setRefreshShown(refresh);
      } else if (retryDelays.length === 0) {
        notifyError(error ?? UNKNOWN_API_ERROR);
      } else {
        const [delay, ...laterDelays] = retryDelays;
        await new Promise((resolve) => setTimeout(resolve, delay));
        if (isLatest()) await show(laterDelays);
      }
    };
    show(REFRESH_RETRY_DELAYS_MS);
    return refresh;
  };

  React.useEffect(() => {
    setReset(!reset);
  }, []);

  React.useEffect(() => {
    const fetchProposalData = async () => {
      const { data: list, error } = await listReviewableProposals();

      if (list) {
        setProposals(list.filter((proposal) => proposal.status !== PROPOSAL_STATUS.SUBMITTED));
      } else {
        notifyError(error ?? UNKNOWN_API_ERROR);
      }
    };
    const fetchProposalReviewData = async () => {
      const { data: reviews, error } = await listMyReviews();
      if (reviews) {
        setProposalReviews(reviews);
      } else {
        notifyError(error ?? UNKNOWN_API_ERROR);
      }
    };
    fetchProposalData();
    fetchProposalReviewData();
    fetchReviewDecisionData();
  }, [reset]);

  const mergedData = React.useMemo((): ProposalDecisionType[] => {
    if (
      !Array.isArray(proposals) ||
      proposals.length === 0 ||
      !Array.isArray(proposalReviews) ||
      proposalReviews.length === 0 ||
      !Array.isArray(reviewDecisions) ||
      reviewDecisions.length === 0
    ) {
      return [];
    }

    return proposals.map((proposal) => {
      const reviews = proposalReviews.filter((r) => r.prslId === proposal.id);
      const decisions = reviewDecisions.find((d) => d.proposalId === proposal.id);
      return {
        ...proposal,
        decisions,
        reviews,
        key: proposal.id
      };
    });
  }, [proposals, proposalReviews, reviewDecisions]);

  const rankedData = React.useMemo(
    () => rankProposals(mergedData).sort((a, b) => b.score - a.score),
    [mergedData]
  );

  const filteredData = React.useMemo(() => {
    return rankedData.filter((item) => {
      const fieldsToSearch = [item.id, item.title];
      return fieldsToSearch.some(
        (field) =>
          typeof field === 'string' && field.toLowerCase().includes(searchTerm.toLowerCase())
      );
    });
  }, [rankedData, searchTerm]);

  const searchEntryField = (testId: string) => (
    <SearchEntry
      label={t('search.label')}
      testId={testId}
      value={searchTerm}
      setValue={setSearchTerm}
    />
  );

  function handleExcludeAction(review: ProposalReview): void {
    const results = proposalReviews.map((rec) => {
      const el: ProposalReview = rec;
      if (el.id === review.id) {
        const tmp: ScienceReview = el.reviewType as ScienceReview;
        tmp.excludedFromDecision = !tmp.excludedFromDecision;
        updateReview(el);
      }
      return el;
    });
    setProposalReviews(results);
  }

  return (
    <>
      <PageBannerPMT title={t('reviewDecisionsList.title')} />
      <Spacer size={BANNER_PMT_SPACER} axis={SPACER_VERTICAL} />
      <Grid
        container
        direction="row"
        sx={{
          alignItems: 'center',
          justifyContent: 'space-around'
        }}
      >
        <Grid
          size={{ sm: 4, md: 5, lg: 6 }}
          sx={{
            mt: -1
          }}
        >
          {searchEntryField('searchId')}
        </Grid>
      </Grid>
      <Grid
        container
        direction="row"
        sx={{
          p: 5,
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <Grid size={{ sm: 12 }}>
          <div>
            {filteredData && (
              <TableReviewDecision
                data={filteredData}
                excludeFunction={handleExcludeAction}
                updateFunction={updateDecisionAction}
                refreshShown={refreshShown}
              />
            )}
          </div>
        </Grid>
      </Grid>
      <Spacer size={FOOTER_SPACER} axis={SPACER_VERTICAL * 2} />
    </>
  );
}
