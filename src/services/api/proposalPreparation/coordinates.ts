import { isAxiosError } from 'axios';
import { ReferenceFrame } from '@/generated/models';
import {
  radialMotionFromPdm,
  REFERENCE_COORDINATE_KIND,
  referenceCoordinateFromPdm,
  type TargetInput
} from '@/models/proposals/targets';
import type { ApiResult } from '../apiResult';
import { publicApi } from '../client';

const REFERENCE_FRAMES = {
  [REFERENCE_COORDINATE_KIND.ICRS]: ReferenceFrame.Equatorial,
  [REFERENCE_COORDINATE_KIND.GALACTIC]: ReferenceFrame.Galactic
} as const;

// Error codes are keys under resolve.error in the translations. They are only shown when the
// backend sends no message of its own (e.g. the request got no response).
export const RESOLVE_ERROR_NOT_FOUND = 'notFound';
export const RESOLVE_ERROR_UNAVAILABLE = 'unavailable';
export const RESOLVE_ERROR_UNKNOWN = 'API_UNKNOWN_ERROR';

// A missing response (network error or timeout) or a 5xx usually means the external name
// resolvers (SIMBAD, NED, VizieR) could not be reached, rather than that the name is wrong
const resolveErrorCode = (e: unknown): string => {
  if (!isAxiosError(e)) {
    return RESOLVE_ERROR_UNKNOWN;
  }
  const status = e.response?.status;
  if (status === 404) {
    return RESOLVE_ERROR_NOT_FOUND;
  }
  if (status === undefined || status >= 500) {
    return RESOLVE_ERROR_UNAVAILABLE;
  }
  return RESOLVE_ERROR_UNKNOWN;
};

const resolveErrorMessage = (e: unknown): string | undefined => {
  const detail = isAxiosError(e) ? e.response?.data?.detail : undefined;
  return typeof detail === 'string' && detail.trim() ? detail : undefined;
};

export type ResolveError = { error: string; message?: string };

export type ResolvedTarget = Pick<TargetInput, 'referenceCoordinate' | 'radialMotion'>;

// Public endpoint, so this works logged out. Unlike the other calls, a failure is an error code
// (above) rather than a message.
export const resolveCoordinates = async (
  targetName: string,
  kind: keyof typeof REFERENCE_FRAMES
): Promise<ApiResult<ResolvedTarget> & { message?: string }> => {
  try {
    const response =
      await publicApi.common.getSystemcoordinatesOsoApiV18CoordinatesIdentifierReferenceFrameGet(
        targetName,
        REFERENCE_FRAMES[kind]
      );
    if (!response?.data) {
      return { error: RESOLVE_ERROR_UNKNOWN };
    }
    return {
      data: {
        referenceCoordinate: referenceCoordinateFromPdm(response.data.reference_coordinate),
        radialMotion: radialMotionFromPdm(response.data.radial_velocity)
      }
    };
  } catch (e) {
    const message = resolveErrorMessage(e);
    return { error: resolveErrorCode(e), ...(message && { message }) };
  }
};
