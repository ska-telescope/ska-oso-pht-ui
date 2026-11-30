import { OSO_SERVICES_CALIBRATORS_PATH, SKA_OSO_SERVICES_URL } from '@utils/constants.ts';
import { AxiosAuthClient } from '../../axiosAuthClient/axiosAuthClient.ts';
import {
  CalibrationWhen,
  CalibratorChoice,
  type Target as TargetTransport
} from '@/generated/models';
import type { CalibratorInput } from '@/models/proposals/calibrationStrategy';
import {
  INTEGRATION_TIME_UNIT_HOURS,
  type ObservationInput
} from '@/models/proposals/observations';
import {
  REFERENCE_COORDINATE_KIND,
  type TargetInput,
  targetsToPdm
} from '@/models/proposals/targets';

// One calibrator as the calibrator endpoint returns it
export type CalibratorBackend = {
  calibrator: TargetTransport;
  when: CalibrationWhen;
};

/*****************************************************************************************************************************/
/*********************************************************** mapping *********************************************************/

// at least duration should eventually come from the backend in future
const DEFAULT_SELECTION_STRATEGY = CalibratorChoice.HighestElevation;
const DEFAULT_DURATION_SECS = 600;

function calibratorMapping(data: CalibratorBackend): CalibratorInput {
  return {
    targetId: data.calibrator.target_id as string,
    name: data.calibrator.name as string,
    calibrationIntent: 'flux',
    durationSeconds: DEFAULT_DURATION_SECS,
    selectionStrategy: DEFAULT_SELECTION_STRATEGY,
    notes: null,
    relativeToScan: data.when
  };
}

/*****************************************************************************************************************************/

async function GetCalibratorList(
  authAxiosClient: AxiosAuthClient,
  observation: ObservationInput,
  target: TargetInput
): Promise<CalibratorInput[] | string> {
  if (target.referenceCoordinate.kind === REFERENCE_COORDINATE_KIND.SPECIAL) {
    return 'error.CALIBRATOR_NOT_SUPPORTED_FOR_SSO';
  }

  const { value, unit } = observation.integrationTime;
  if (value === null || unit === null) {
    return 'error.CALIBRATOR_REQUIRES_INTEGRATION_TIME';
  }
  const scanDurationMs = value * INTEGRATION_TIME_UNIT_HOURS[unit] * 3600 * 1000;

  // this isn't great, but works ahead of the SV call - we should/could extend the
  // add an oso-services endpoint that takes a list of targets, and then returns
  // calibrators for every target in the proposal. For now, this works for SV calls.
  const pdm_target = targetsToPdm([target])[0];

  try {
    const params = new URLSearchParams({
      telescope: observation.telescope,
      scan_duration_ms: String(scanDurationMs),
      strategy: DEFAULT_SELECTION_STRATEGY
    });
    const URL_PATH = `${OSO_SERVICES_CALIBRATORS_PATH}?${params.toString()}`;

    const result = await authAxiosClient.post(`${SKA_OSO_SERVICES_URL}${URL_PATH}`, pdm_target);

    if (!result || !Array.isArray(result.data)) {
      return 'error.API_UNKNOWN_ERROR';
    }

    return result.data.map(calibratorMapping);
  } catch (e) {
    if (e instanceof Error) {
      return e.message;
    }
    return 'error.API_UNKNOWN_ERROR';
  }
}

export default GetCalibratorList;
