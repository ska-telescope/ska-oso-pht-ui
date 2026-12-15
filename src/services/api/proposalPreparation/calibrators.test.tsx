import { beforeEach, describe, expect, test, vi } from 'vitest';
import { BAND_1_STR, SA_AA2 } from '@utils/constants.ts';
import {
  newObservation,
  newSvObservation,
  OBSERVING_MODE,
  type ObservationInput
} from '@/models/proposals/observations';
import {
  newTarget,
  RADIAL_MOTION_TYPE,
  REFERENCE_COORDINATE_KIND,
  type TargetInput,
  targetsToPdm
} from '@/models/proposals/targets';
import { MockCalibratorBackendList } from '@/models/proposals/testing/mockCalibratorsPdm';
import { MockCalibratorFrontendList } from '@/models/proposals/testing/mockCalibrators';
import { UNKNOWN_API_ERROR } from '../apiResult';
import {
  CALIBRATOR_NOT_SUPPORTED_FOR_SSO,
  CALIBRATOR_REQUIRES_COORDINATES,
  CALIBRATOR_REQUIRES_INTEGRATION_TIME,
  findCalibrators
} from './calibrators';

const { mockGetCalibrators } = vi.hoisted(() => ({ mockGetCalibrators: vi.fn() }));

vi.mock('../client', () => ({
  osoApiBasePath: '',
  api: { proposals: { getCalibratorsOsoApiV17PhtCalibratorsPost: mockGetCalibrators } }
}));

const target: TargetInput = {
  ...newTarget('target-1', REFERENCE_COORDINATE_KIND.ICRS),
  name: 'M89',
  referenceCoordinate: {
    kind: REFERENCE_COORDINATE_KIND.ICRS,
    raStr: '12:35:39.8073',
    decStr: '12:33:22.831'
  },
  radialMotion: { type: RADIAL_MOTION_TYPE.REDSHIFT, redshift: 0.000914 }
};

// LOW, for 1 h
const observation = newSvObservation(OBSERVING_MODE.CONTINUUM, 15);

beforeEach(() => {
  vi.resetAllMocks();
});

describe('findCalibrators', () => {
  test('returns an SSO error without calling the API', async () => {
    const sso: TargetInput = {
      ...newTarget('target-1', REFERENCE_COORDINATE_KIND.SPECIAL),
      name: 'Venus',
      referenceCoordinate: { kind: REFERENCE_COORDINATE_KIND.SPECIAL, name: 'Venus' }
    };

    await expect(findCalibrators(observation, sso)).resolves.toEqual({
      error: CALIBRATOR_NOT_SUPPORTED_FOR_SSO
    });
    expect(mockGetCalibrators).not.toHaveBeenCalled();
  });

  test('returns an error without calling the API while the integration time is missing', async () => {
    const noTime = {
      ...observation,
      integrationTime: { value: null, unit: 'h' }
    } as ObservationInput;

    await expect(findCalibrators(noTime, target)).resolves.toEqual({
      error: CALIBRATOR_REQUIRES_INTEGRATION_TIME
    });
    expect(mockGetCalibrators).not.toHaveBeenCalled();
  });

  test('returns an error without calling the API while the integration time is not positive', async () => {
    const zeroTime = {
      ...observation,
      integrationTime: { value: 0, unit: 'h' }
    } as ObservationInput;

    await expect(findCalibrators(zeroTime, target)).resolves.toEqual({
      error: CALIBRATOR_REQUIRES_INTEGRATION_TIME
    });
    expect(mockGetCalibrators).not.toHaveBeenCalled();
  });

  test.each([
    ['a missing right ascension', { raStr: '' }],
    ['a right ascension out of range', { raStr: '25:00:00' }],
    ['a badly formatted declination', { decStr: '12:33' }],
    ['a declination out of range', { decStr: '-91:00:00' }]
  ])(
    'returns an error without calling the API for a target with %s',
    async (_reason, coordinates) => {
      const badTarget = {
        ...target,
        referenceCoordinate: {
          ...target.referenceCoordinate,
          ...coordinates
        } as TargetInput['referenceCoordinate']
      };

      await expect(findCalibrators(observation, badTarget)).resolves.toEqual({
        error: CALIBRATOR_REQUIRES_COORDINATES
      });
      expect(mockGetCalibrators).not.toHaveBeenCalled();
    }
  );

  describe('for a target in galactic coordinates', () => {
    const galactic = (l: number | null, b: number | null): TargetInput => ({
      ...newTarget('g1', REFERENCE_COORDINATE_KIND.GALACTIC),
      name: 'G1',
      referenceCoordinate: { kind: REFERENCE_COORDINATE_KIND.GALACTIC, l, b }
    });

    test('calls the API when the coordinates are valid', async () => {
      mockGetCalibrators.mockResolvedValue({ data: MockCalibratorBackendList });

      await findCalibrators(observation, galactic(120.5, -30));

      expect(mockGetCalibrators).toHaveBeenCalled();
    });

    test.each([
      ['a missing longitude', null, 10],
      ['a longitude of 360', 360, 10],
      ['a missing latitude', 10, null],
      ['a latitude out of range', 10, 91]
    ])('returns an error without calling the API for %s', async (_reason, l, b) => {
      await expect(findCalibrators(observation, galactic(l, b))).resolves.toEqual({
        error: CALIBRATOR_REQUIRES_COORDINATES
      });
      expect(mockGetCalibrators).not.toHaveBeenCalled();
    });
  });

  test('sends the telescope, scan duration, target and strategy, and maps the calibrators', async () => {
    mockGetCalibrators.mockResolvedValue({ data: MockCalibratorBackendList });

    await expect(findCalibrators(observation, target)).resolves.toEqual({
      data: MockCalibratorFrontendList
    });
    expect(mockGetCalibrators).toHaveBeenCalledExactlyOnceWith(
      'ska_low',
      3600000,
      targetsToPdm([target])[0],
      'highest_elevation'
    );
  });

  test('sends the scan duration of an integration time in minutes', async () => {
    mockGetCalibrators.mockResolvedValue({ data: MockCalibratorBackendList });

    await findCalibrators(
      {
        ...newObservation(BAND_1_STR, SA_AA2, OBSERVING_MODE.CONTINUUM, {}),
        integrationTime: { value: 30, unit: 'min' }
      } as ObservationInput,
      target
    );

    const [telescope, scanDurationMs] = mockGetCalibrators.mock.calls[0];
    expect(telescope).toBe('ska_mid');
    expect(scanDurationMs).toBe(1800000);
  });

  test('returns the standard error when the response is not a list', async () => {
    mockGetCalibrators.mockResolvedValue({ data: { not: 'an array' } });

    await expect(findCalibrators(observation, target)).resolves.toEqual({
      error: UNKNOWN_API_ERROR
    });
  });

  test('returns the error from a failed request', async () => {
    mockGetCalibrators.mockRejectedValue(new Error('Network Error'));

    await expect(findCalibrators(observation, target)).resolves.toEqual({
      error: 'Network Error'
    });
  });
});
