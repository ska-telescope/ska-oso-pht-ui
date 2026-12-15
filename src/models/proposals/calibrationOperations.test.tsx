import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { MockCalibratorBackendList } from '@services/axios/get/getCalibratorList/mockCalibratorListBackend.tsx';
import { AxiosAuthClient } from '@services/axios/axiosAuthClient/axiosAuthClient';
import * as helpers from '@/utils/helpers';
import type { CalibrationStrategyInput } from './calibrationStrategy';
import { mockTarget } from '@/utils/autoLinking/mockTarget';
import { newSvObservation, OBSERVING_MODE } from './observations';
import { REFERENCE_COORDINATE_KIND } from './targets';
import { mockCalibration } from '@/utils/autoLinking/mockCalibration';
import {
  buildCalibrationStrategy,
  calibrationNotesFor,
  lookupCalibrators,
  withCalibrationFor
} from './calibrationOperations';
import { onCalibratorLookupFailed } from './calibratorLookupFailures';

const mockObservation = { ...newSvObservation(OBSERVING_MODE.CONTINUUM, 15), id: 'obs-123' };

const authClient = { post: vi.fn() };
const client = authClient as unknown as AxiosAuthClient;

const strategy = (
  observationIdRef: string,
  notes: string | null = null
): CalibrationStrategyInput => ({
  observatoryDefined: true,
  id: `cal-${observationIdRef}`,
  observationIdRef,
  calibrators: null,
  notes
});

describe('buildCalibrationStrategy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(helpers, 'generateCalibrationId').mockReturnValue('cal-0000000');
  });

  test('creates an observatory-defined strategy with the calibrators looked up', async () => {
    authClient.post.mockResolvedValue({ data: MockCalibratorBackendList });

    const calibration = await buildCalibrationStrategy(client, {
      observation: mockObservation,
      target: mockTarget
    });

    expect(calibration).toEqual(mockCalibration);
  });

  test('keeps the notes it is given', async () => {
    authClient.post.mockResolvedValue({ data: MockCalibratorBackendList });

    const calibration = await buildCalibrationStrategy(client, {
      observation: mockObservation,
      target: mockTarget,
      notes: 'Keep these'
    });

    expect(calibration?.notes).toBe('Keep these');
  });

  test('looks up no calibrators for a solar system object', async () => {
    const calibration = await buildCalibrationStrategy(client, {
      observation: mockObservation,
      target: {
        ...mockTarget,
        name: 'Mars',
        referenceCoordinate: { kind: REFERENCE_COORDINATE_KIND.SPECIAL, name: 'Mars' }
      }
    });

    expect(calibration).toEqual(expect.objectContaining({ calibrators: null }));
    expect(authClient.post).not.toHaveBeenCalled();
  });

  test('has no calibrators when the lookup fails', async () => {
    vi.useFakeTimers();
    authClient.post.mockRejectedValue(new Error('unavailable'));

    const pending = buildCalibrationStrategy(client, {
      observation: mockObservation,
      target: mockTarget
    });
    await vi.runAllTimersAsync();
    const calibration = await pending;
    vi.useRealTimers();

    expect(calibration).toEqual(expect.objectContaining({ calibrators: null }));
  });
});

describe('lookupCalibrators', () => {
  const lookup = () => lookupCalibrators(client, mockObservation, mockTarget);
  const failed = vi.fn();
  let unsubscribe = () => {};

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    unsubscribe = onCalibratorLookupFailed(failed);
  });

  afterEach(() => {
    unsubscribe();
    vi.useRealTimers();
  });

  // The pending lookup with its retry wait run out
  const settle = async <T,>(pending: Promise<T>) => {
    await vi.runAllTimersAsync();
    return pending;
  };

  test('retries once when the lookup fails, and uses the calibrators it then finds', async () => {
    authClient.post
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce({ data: MockCalibratorBackendList });

    const calibrators = await settle(lookup());

    expect(authClient.post).toHaveBeenCalledTimes(2);
    expect(calibrators).toEqual(mockCalibration.calibrators);
    expect(failed).not.toHaveBeenCalled();
  });

  test('reports the failure when the retry fails too', async () => {
    authClient.post.mockRejectedValue(new Error('unavailable'));

    const calibrators = await settle(lookup());

    expect(authClient.post).toHaveBeenCalledTimes(2);
    expect(calibrators).toBeNull();
    expect(failed).toHaveBeenCalledExactlyOnceWith({
      observationId: mockObservation.id,
      targetId: mockTarget.id
    });
  });

  test('neither uses nor reports a failed lookup that a newer one for the observation has replaced', async () => {
    authClient.post
      .mockRejectedValueOnce(new Error('unavailable')) // older lookup
      .mockResolvedValueOnce({ data: MockCalibratorBackendList }) // newer lookup
      .mockRejectedValue(new Error('unavailable')); // any retry

    const older = lookup();
    const newer = lookup();
    const [olderCalibrators, newerCalibrators] = await settle(Promise.all([older, newer]));

    expect(olderCalibrators).toBeUndefined();
    expect(newerCalibrators).toEqual(mockCalibration.calibrators);
    expect(authClient.post).toHaveBeenCalledTimes(2);
    expect(failed).not.toHaveBeenCalled();
  });

  test('does not use a lookup that finishes after a newer one for the observation', async () => {
    let finishOlder: (value: unknown) => void = () => {};
    authClient.post
      .mockReturnValueOnce(new Promise((resolve) => (finishOlder = resolve))) // older lookup
      .mockResolvedValueOnce({ data: MockCalibratorBackendList }); // newer lookup

    const older = lookup();
    const newer = await settle(lookup());
    finishOlder({ data: MockCalibratorBackendList });

    expect(newer).toEqual(mockCalibration.calibrators);
    expect(await settle(older)).toBeUndefined();
  });

  test('does not use an earlier lookup once the target is changed to a solar system object', async () => {
    let finishOlder: (value: unknown) => void = () => {};
    authClient.post.mockReturnValueOnce(new Promise((resolve) => (finishOlder = resolve)));

    const older = lookup();
    const solarSystem = lookupCalibrators(client, mockObservation, {
      ...mockTarget,
      referenceCoordinate: { kind: REFERENCE_COORDINATE_KIND.SPECIAL, name: 'Mars' }
    });
    finishOlder({ data: MockCalibratorBackendList });

    expect(await settle(solarSystem)).toBeNull();
    expect(await settle(older)).toBeUndefined();
  });

  test('keeps the lookups for different observations apart', async () => {
    authClient.post.mockResolvedValue({ data: MockCalibratorBackendList });

    const first = lookup();
    const other = lookupCalibrators(client, { ...mockObservation, id: 'obs-other' }, mockTarget);

    expect(await settle(first)).toEqual(mockCalibration.calibrators);
    expect(await settle(other)).toEqual(mockCalibration.calibrators);
  });

  test('neither asks nor reports a failure when the target has no valid coordinates', async () => {
    const calibrators = await settle(
      lookupCalibrators(client, mockObservation, {
        ...mockTarget,
        referenceCoordinate: { kind: REFERENCE_COORDINATE_KIND.ICRS, raStr: '', decStr: '' }
      })
    );

    expect(calibrators).toBeNull();
    expect(authClient.post).not.toHaveBeenCalled();
    expect(failed).not.toHaveBeenCalled();
  });

  test('neither retries nor reports a failure when the observation has no integration time', async () => {
    const noIntegrationTime = {
      ...mockObservation,
      integrationTime: { ...mockObservation.integrationTime, value: null }
    };

    const calibrators = await settle(lookupCalibrators(client, noIntegrationTime, mockTarget));

    expect(calibrators).toBeNull();
    expect(authClient.post).not.toHaveBeenCalled();
    expect(failed).not.toHaveBeenCalled();
  });
});

describe('withCalibrationFor', () => {
  test("replaces only the strategy for the new strategy's observation", () => {
    const replacement = { ...strategy('obs-2'), id: 'cal-new' };

    expect(withCalibrationFor([strategy('obs-1'), strategy('obs-2')], replacement)).toEqual([
      strategy('obs-1'),
      replacement
    ]);
  });

  test('adds the strategy when its observation has none yet', () => {
    expect(withCalibrationFor([strategy('obs-1')], strategy('obs-2'))).toEqual([
      strategy('obs-1'),
      strategy('obs-2')
    ]);
  });

  test('keeps the notes edited while the new strategy was being built', () => {
    const built = { ...strategy('obs-1', 'Notes when the lookup started'), id: 'cal-new' };

    expect(withCalibrationFor([strategy('obs-1', 'Notes edited since')], built)).toEqual([
      { ...built, notes: 'Notes edited since' }
    ]);
  });
});

describe('calibrationNotesFor', () => {
  test("returns the observation's notes, or null when it has none", () => {
    const strategies = [strategy('obs-1', 'Notes for 1'), strategy('obs-2')];

    expect(calibrationNotesFor(strategies, 'obs-1')).toBe('Notes for 1');
    expect(calibrationNotesFor(strategies, 'obs-2')).toBeNull();
    expect(calibrationNotesFor(strategies, 'obs-3')).toBeNull();
  });
});
