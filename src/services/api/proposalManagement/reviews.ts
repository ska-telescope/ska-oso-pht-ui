import { ProposalReview } from '@utils/types/proposalReview.tsx';
import {
  type ReviewPDM,
  reviewFromPdm,
  reviewsFromPdm,
  reviewToPdm
} from '@/models/reviews/reviews';
import { type ApiResult, callApi, UNKNOWN_API_ERROR } from '../apiResult';
import { api } from '../client';

export const listMyReviews = (): Promise<ApiResult<ProposalReview[]>> =>
  callApi(
    () => api.reviews.getReviewsForUserOsoApiV17PhtReviewsUsersReviewsGet(),
    (data) => {
      if (!Array.isArray(data)) {
        throw new Error(UNKNOWN_API_ERROR);
      }
      return reviewsFromPdm(data as ReviewPDM[]);
    }
  );

// The review's own cycle takes precedence over cycleId. A review created already submitted is
// stamped as submitted now.
export const createReview = (review: ProposalReview, cycleId: string): Promise<ApiResult<string>> =>
  callApi(() =>
    api.reviews.createReviewOsoApiV17PhtReviewsCreatePost(
      reviewToPdm(
        { ...review, submittedOn: review.submittedBy ? new Date().toISOString() : null },
        cycleId
      )
    )
  );

// Unlike createReview, submittedOn is sent unchanged
export const updateReview = (review: ProposalReview): Promise<ApiResult<ProposalReview>> =>
  callApi(
    () => api.reviews.updateReviewOsoApiV17PhtReviewsReviewIdPut(review.id, reviewToPdm(review)),
    (data) => reviewFromPdm(data as ReviewPDM)
  );
