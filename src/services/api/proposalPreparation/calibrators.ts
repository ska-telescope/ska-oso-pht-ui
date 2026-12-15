import type { TelescopeType } from '@/generated/models';
import {
  INTEGRATION_TIME_UNIT_HOURS,
  type ObservationInput
} from '@/models/proposals/observations';
import {
  REFERENCE_COORDINATE_KIND,
  type TargetInput,
  targetsToPdm,
  validateDeclination,
  validateRightAscension
} from '@/models/proposals/targets';
import {
  calibratorFromPdm,
  type CalibratorInput,
  type CalibratorPdm,
  DEFAULT_CALIBRATOR_SELECTION
} from '@/models/proposals/calibrationStrategy';
import { type ApiResult, callApi, UNKNOWN_API_ERROR } from '../apiResult';
import { api } from '../client';

export const CALIBRATOR_NOT_SUPPORTED_FOR_SSO = 'error.CALIBRATOR_NOT_SUPPORTED_FOR_SSO';
export const CALIBRATOR_REQUIRES_INTEGRATION_TIME = 'error.CALIBRATOR_REQUIRES_INTEGRATION_TIME';
export const CALIBRATOR_REQUIRES_COORDINATES = 'error.CALIBRATOR_REQUIRES_COORDINATES';

/**
 * What is returned, without asking oso-services, when a lookup isn't possible: the calibrators
 * depend on the target's coordinates and the observation's integration time, so asking again
 * won't help until those are given.
 */
export const CALIBRATOR_LOOKUP_NOT_POSSIBLE = {
  SSO: CALIBRATOR_NOT_SUPPORTED_FOR_SSO,
  INTEGRATION_TIME: CALIBRATOR_REQUIRES_INTEGRATION_TIME,
  COORDINATES: CALIBRATOR_REQUIRES_COORDINATES
} as const;

// Whether the target's coordinates are valid, by the same rules as the target form
const hasValidCoordinates = ({ referenceCoordinate: coordinate }: TargetInput) => {
  switch (coordinate.kind) {
    case REFERENCE_COORDINATE_KIND.ICRS:
      return (
        validateRightAscension(coordinate.raStr ?? '') === null &&
        validateDeclination(coordinate.decStr ?? '') === null
      );
    case REFERENCE_COORDINATE_KIND.GALACTIC: {
      const { l, b } = coordinate;
      return (
        typeof l === 'number' && typeof b === 'number' && l >= 0 && l < 360 && b >= -90 && b <= 90
      );
    }
    default:
      return false;
  }
};

export const findCalibrators = async (
  observation: ObservationInput,
  target: TargetInput
): Promise<ApiResult<CalibratorInput[]>> => {
  if (target.referenceCoordinate.kind === REFERENCE_COORDINATE_KIND.SPECIAL) {
    return { error: CALIBRATOR_NOT_SUPPORTED_FOR_SSO };
  }

  const { value, unit } = observation.integrationTime;
  if (value === null || unit === null || !(value > 0)) {
    return { error: CALIBRATOR_REQUIRES_INTEGRATION_TIME };
  }
  if (!hasValidCoordinates(target)) {
    return { error: CALIBRATOR_REQUIRES_COORDINATES };
  }
  const scanDurationMs = value * INTEGRATION_TIME_UNIT_HOURS[unit] * 3600 * 1000;

  // The endpoint takes one target at a time, which is enough for SV calls. An endpoint taking all
  // of a proposal's targets would save a request per target.
  const pdmTarget = targetsToPdm([target])[0];

  return callApi(
    () =>
      api.proposals.getCalibratorsOsoApiV17PhtCalibratorsPost(
        observation.telescope as TelescopeType,
        scanDurationMs,
        pdmTarget,
        DEFAULT_CALIBRATOR_SELECTION
      ),
    (data) => {
      if (!Array.isArray(data)) {
        throw new Error(UNKNOWN_API_ERROR);
      }
      // The generated client doesn't type the response's items, so their shape is given here
      return (data as unknown as CalibratorPdm[]).map(calibratorFromPdm);
    }
  );
};
