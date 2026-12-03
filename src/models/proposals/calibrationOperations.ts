import GetCalibratorList from '@services/axios/get/getCalibratorList/getCalibratorList';
import { AxiosAuthClient } from '@services/axios/axiosAuthClient/axiosAuthClient';
import { REFERENCE_COORDINATE_TYPE_SSO } from '@/utils/constants';
import { generateCalibrationId } from '@/utils/helpers';
import { CalibrationStrategy, Calibrator } from '@/utils/types/calibrationStrategy';
import type { ObservationInput } from './observations';
import Target from '@/utils/types/target';
import {
  clearCalibratorLookupFailure,
  isLatestCalibratorLookup,
  recordCalibratorLookupFailure,
  startCalibratorLookup
} from './calibratorLookupFailures';

// Calibration operations: everything that creates or replaces a calibration strategy, including
// the calibrator lookup. Kept apart from the calibrationStrategy slice so its mappers stay free
// of service calls.

// Because the first lookups after oso-services startup can fail because the service is still initializing, we wait a short while and retry
const CALIBRATOR_RETRY_DELAY_MS = 2000;

// If the calibrator needs an integration time, retrying the same request won't help.
const LOOKUP_NOT_POSSIBLE = 'error.CALIBRATOR_REQUIRES_INTEGRATION_TIME';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Looks up the calibrators for a target observed by an observation. There are none for a solar
 * system object, or when the lookup fails.
 */
export const lookupCalibrators = (
  authAxiosClient: AxiosAuthClient,
  observation: ObservationInput,
  target: Target
): Promise<Calibrator[] | null> =>
  runLookup(startCalibratorLookup(observation.id, target.id), authAxiosClient, observation, target);

const runLookup = async (
  lookup: number,
  authAxiosClient: AxiosAuthClient,
  observation: ObservationInput,
  target: Target
): Promise<Calibrator[] | null> => {
  // Only the latest lookup for the observation decides whether its lookup has failed
  const settle = (failed: boolean) => {
    if (!isLatestCalibratorLookup(observation.id, lookup)) {
      return;
    }
    if (failed) {
      recordCalibratorLookupFailure(observation.id, target.id);
    } else {
      clearCalibratorLookupFailure(observation.id);
    }
  };

  if (target.kind === REFERENCE_COORDINATE_TYPE_SSO.value) {
    settle(false);
    return null;
  }
  let response = await GetCalibratorList(authAxiosClient, observation, target);
  if (response === LOOKUP_NOT_POSSIBLE) {
    settle(false);
    return null;
  }
  if (typeof response === 'string') {
    await wait(CALIBRATOR_RETRY_DELAY_MS);
    response = await GetCalibratorList(authAxiosClient, observation, target);
  }
  if (typeof response === 'string') {
    settle(true);
    return null;
  }
  settle(false);
  return response;
};

type StrategyRequestType = {
  observation: ObservationInput;
  target: Target;
  notes?: string | null;
};

const newStrategy = (
  observation: ObservationInput,
  calibrators: Calibrator[] | null,
  notes: string | null = null
): CalibrationStrategy => ({
  observatoryDefined: true,
  id: generateCalibrationId(),
  observationIdRef: observation.id,
  calibrators,
  notes
});

/**
 * A new observatory-defined calibration strategy for an observation of a target, with its
 * calibrators looked up.
 */
export const buildCalibrationStrategy = async (
  authAxiosClient: AxiosAuthClient,
  { observation, target, notes }: StrategyRequestType
): Promise<CalibrationStrategy> =>
  newStrategy(observation, await lookupCalibrators(authAxiosClient, observation, target), notes);

/**
 * As buildCalibrationStrategy, but none when a newer lookup for the observation has started
 * meanwhile: its strategy would replace a more recent one.
 */
export const buildCurrentCalibrationStrategy = async (
  authAxiosClient: AxiosAuthClient,
  { observation, target, notes }: StrategyRequestType
): Promise<CalibrationStrategy | null> => {
  const lookup = startCalibratorLookup(observation.id, target.id);
  const calibrators = await runLookup(lookup, authAxiosClient, observation, target);
  return isLatestCalibratorLookup(observation.id, lookup)
    ? newStrategy(observation, calibrators, notes)
    : null;
};

/**
 * The strategies with the one for the given strategy's observation replaced by it. The notes
 * already there are kept: a strategy is built before its calibrator lookup, so the author may have
 * edited the notes while it ran.
 */
export const withCalibrationFor = (
  strategies: CalibrationStrategy[],
  strategy: CalibrationStrategy
): CalibrationStrategy[] => {
  const current = strategies.find((cal) => cal.observationIdRef === strategy.observationIdRef);
  return [
    ...strategies.filter((cal) => cal.observationIdRef !== strategy.observationIdRef),
    current ? { ...strategy, notes: current.notes } : strategy
  ];
};

/** The notes already given for an observation's calibration, so a new strategy keeps them. */
export const calibrationNotesFor = (strategies: CalibrationStrategy[], observationId: string) =>
  strategies.find((cal) => cal.observationIdRef === observationId)?.notes ?? null;
