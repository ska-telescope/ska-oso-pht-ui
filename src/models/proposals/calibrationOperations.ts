import GetCalibratorList, {
  CALIBRATOR_LOOKUP_NOT_POSSIBLE
} from '@services/axios/get/getCalibratorList/getCalibratorList';
import { AxiosAuthClient } from '@services/axios/axiosAuthClient/axiosAuthClient';
import { generateCalibrationId } from '@/utils/helpers';
import type { CalibrationStrategyInput, CalibratorInput } from './calibrationStrategy';
import type { ObservationInput } from './observations';
import { REFERENCE_COORDINATE_KIND, type TargetInput } from './targets';
import { reportCalibratorLookupFailure } from './calibratorLookupFailures';

// Calibration operations: everything that creates or replaces a calibration strategy, including
// the calibrator lookup. Kept apart from the calibrationStrategy slice so its mappers stay free
// of service calls.

// It is possible for the calibrator lookup to fail. So far this has only been seen in the first calibrator lookup after oso-services starts downloads the astronomical (IERS) data it needs.
// A failed lookup is tried once more, after a short wait
const CALIBRATOR_RETRY_DELAY_MS = 2000;

// Without a valid integration time or target coordinates, no lookup is made since asking again won't help.
const LOOKUP_NOT_POSSIBLE: string[] = Object.values(CALIBRATOR_LOOKUP_NOT_POSSIBLE);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const hasFailed = (response: CalibratorInput[] | string) =>
  typeof response === 'string' && !LOOKUP_NOT_POSSIBLE.includes(response);

// The latest lookup started for each observation. Lookups can finish out of order, so one that a
// newer lookup for its observation has replaced is neither used nor reported: the newer one,
// started for a change since, decides the calibrators.
const latestLookups = new Map<string, number>();
let lookupCount = 0;

/**
 * Looks up the calibrators for a target observed by an observation. There are none for a solar
 * system object, or when the lookup fails. A failed lookup is retried once, and if that fails
 * too it is reported, so the author is told rather than finding the calibrators blank.
 * Resolves to undefined when a newer lookup for the observation has started meanwhile: callers
 * then leave the calibration to it.
 */
export const lookupCalibrators = async (
  authAxiosClient: AxiosAuthClient,
  observation: ObservationInput,
  target: TargetInput
): Promise<CalibratorInput[] | null | undefined> => {
  lookupCount += 1;
  const lookup = lookupCount;
  latestLookups.set(observation.id, lookup);
  const isLatest = () => latestLookups.get(observation.id) === lookup;

  if (target.referenceCoordinate.kind === REFERENCE_COORDINATE_KIND.SPECIAL) {
    return null;
  }
  let response = await GetCalibratorList(authAxiosClient, observation, target);
  if (hasFailed(response) && isLatest()) {
    await wait(CALIBRATOR_RETRY_DELAY_MS);
    if (isLatest()) {
      response = await GetCalibratorList(authAxiosClient, observation, target);
    }
  }
  if (!isLatest()) {
    return undefined;
  }
  if (hasFailed(response)) {
    reportCalibratorLookupFailure({ observationId: observation.id, targetId: target.id });
  }
  return typeof response === 'string' ? null : response;
};

/**
 * A new observatory-defined calibration strategy for an observation of a target, with its
 * calibrators looked up. None when a newer lookup for the observation has started meanwhile.
 */
export const buildCalibrationStrategy = async (
  authAxiosClient: AxiosAuthClient,
  {
    observation,
    target,
    notes = null
  }: {
    observation: ObservationInput;
    target: TargetInput;
    notes?: string | null;
  }
): Promise<CalibrationStrategyInput | null> => {
  const calibrators = await lookupCalibrators(authAxiosClient, observation, target);
  return calibrators === undefined
    ? null
    : {
        observatoryDefined: true,
        id: generateCalibrationId(),
        observationIdRef: observation.id,
        calibrators,
        notes
      };
};

/**
 * The strategies with the one for the given strategy's observation replaced by it. The notes
 * already there are kept: a strategy is built before its calibrator lookup, so the author may have
 * edited the notes while it ran.
 */
export const withCalibrationFor = (
  strategies: CalibrationStrategyInput[],
  strategy: CalibrationStrategyInput
): CalibrationStrategyInput[] => {
  const current = strategies.find((cal) => cal.observationIdRef === strategy.observationIdRef);
  return [
    ...strategies.filter((cal) => cal.observationIdRef !== strategy.observationIdRef),
    current ? { ...strategy, notes: current.notes } : strategy
  ];
};

/** The notes already given for an observation's calibration, so a new strategy keeps them. */
export const calibrationNotesFor = (
  strategies: CalibrationStrategyInput[],
  observationId: string
) => strategies.find((cal) => cal.observationIdRef === observationId)?.notes ?? null;
