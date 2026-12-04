import GetCalibratorList from '@services/axios/get/getCalibratorList/getCalibratorList';
import { AxiosAuthClient } from '@services/axios/axiosAuthClient/axiosAuthClient';
import { REFERENCE_COORDINATE_TYPE_SSO } from '@/utils/constants';
import { generateCalibrationId } from '@/utils/helpers';
import { CalibrationStrategy, Calibrator } from '@/utils/types/calibrationStrategy';
import type { ObservationInput } from './observations';
import Target from '@/utils/types/target';
import { reportCalibratorLookupFailure } from './calibratorLookupFailures';

// Calibration operations: everything that creates or replaces a calibration strategy, including
// the calibrator lookup. Kept apart from the calibrationStrategy slice so its mappers stay free
// of service calls.

// The first lookups after oso-services starts can fail while it is still initialising, so a
// failed lookup is tried once more after a short wait
const CALIBRATOR_RETRY_DELAY_MS = 2000;

// When the observation has no integration time: asking again won't help, and it isn't a failure
const LOOKUP_NOT_POSSIBLE = 'error.CALIBRATOR_REQUIRES_INTEGRATION_TIME';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const hasFailed = (response: Calibrator[] | string) =>
  typeof response === 'string' && response !== LOOKUP_NOT_POSSIBLE;

/**
 * Looks up the calibrators for a target observed by an observation. There are none for a solar
 * system object, or when the lookup fails. A failed lookup is retried once, and if that fails
 * too it is reported, so the author is told rather than finding the calibrators blank. Callers
 * check the result is still wanted before using it, as a change may have asked again meanwhile.
 */
export const lookupCalibrators = async (
  authAxiosClient: AxiosAuthClient,
  observation: ObservationInput,
  target: Target
): Promise<Calibrator[] | null> => {
  if (target.kind === REFERENCE_COORDINATE_TYPE_SSO.value) {
    return null;
  }
  let response = await GetCalibratorList(authAxiosClient, observation, target);
  if (hasFailed(response)) {
    await wait(CALIBRATOR_RETRY_DELAY_MS);
    response = await GetCalibratorList(authAxiosClient, observation, target);
    if (hasFailed(response)) {
      reportCalibratorLookupFailure({ observationId: observation.id, targetId: target.id });
    }
  }
  return typeof response === 'string' ? null : response;
};

/**
 * A new observatory-defined calibration strategy for an observation of a target, with its
 * calibrators looked up.
 */
export const buildCalibrationStrategy = async (
  authAxiosClient: AxiosAuthClient,
  {
    observation,
    target,
    notes = null
  }: {
    observation: ObservationInput;
    target: Target;
    notes?: string | null;
  }
): Promise<CalibrationStrategy> => ({
  observatoryDefined: true,
  id: generateCalibrationId(),
  observationIdRef: observation.id,
  calibrators: await lookupCalibrators(authAxiosClient, observation, target),
  notes
});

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
