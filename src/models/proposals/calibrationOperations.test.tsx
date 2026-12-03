import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { MockCalibratorBackendList } from '@services/axios/get/getCalibratorList/mockCalibratorListBackend.tsx';
import { AxiosAuthClient } from '@services/axios/axiosAuthClient/axiosAuthClient';
import * as helpers from '@/utils/helpers';
import { REFERENCE_COORDINATE_TYPE_SSO } from '@/utils/constants';
import { CalibrationStrategy } from '@/utils/types/calibrationStrategy';
import Target from '@/utils/types/target';
import { mockTarget } from '@/utils/autoLinking/mockTarget';
import { newSvObservation, OBSERVING_MODE } from './observations';
import { mockCalibration } from '@/utils/autoLinking/mockCalibration';
import {
  buildCalibrationStrategy,
  buildCurrentCalibrationStrategy,
  calibrationNotesFor,
  lookupCalibrators,
  withCalibrationFor
} from './calibrationOperations';
import {
  cancelCalibratorLookup,
  hasCalibratorLookupFailed,
  onCalibratorLookupFailed,
  resetCalibratorLookupFailures
} from './calibratorLookupFailures';

const mockObservation = { ...newSvObservation(OBSERVING_MODE.CONTINUUM, 15), id: 'obs-123' };

const authClient = { post: vi.fn() };
const client = authClient as unknown as AxiosAuthClient;

const strategy = (observationIdRef: string, notes: string | null = null): CalibrationStrategy => ({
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
      target: mockTarget as Target
    });

    expect(calibration).toEqual(mockCalibration);
  });

  test('keeps the notes it is given', async () => {
    authClient.post.mockResolvedValue({ data: MockCalibratorBackendList });

    const calibration = await buildCalibrationStrategy(client, {
      observation: mockObservation,
      target: mockTarget as Target,
      notes: 'Keep these'
    });

    expect(calibration.notes).toBe('Keep these');
  });

  test('looks up no calibrators for a solar system object', async () => {
    const calibration = await buildCalibrationStrategy(client, {
      observation: mockObservation,
      target: { ...(mockTarget as Target), kind: REFERENCE_COORDINATE_TYPE_SSO.value }
    });

    expect(calibration.calibrators).toBeNull();
    expect(authClient.post).not.toHaveBeenCalled();
  });

  test('has no calibrators when the lookup fails', async () => {
    vi.useFakeTimers();
    authClient.post.mockRejectedValue(new Error('unavailable'));

    const pending = buildCalibrationStrategy(client, {
      observation: mockObservation,
      target: mockTarget as Target
    });
    await vi.runAllTimersAsync();
    const calibration = await pending;
    vi.useRealTimers();

    expect(calibration.calibrators).toBeNull();
  });
});

describe('buildCurrentCalibrationStrategy', () => {
  const build = () =>
    buildCurrentCalibrationStrategy(client, {
      observation: mockObservation,
      target: mockTarget as Target
    });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(helpers, 'generateCalibrationId').mockReturnValue('cal-0000000');
  });

  test('builds the strategy while its lookup is the latest for the observation', async () => {
    authClient.post.mockResolvedValue({ data: MockCalibratorBackendList });

    expect(await build()).toEqual(mockCalibration);
  });

  test('builds none when a newer lookup for the observation has started meanwhile', async () => {
    authClient.post.mockResolvedValue({ data: MockCalibratorBackendList });

    const older = build();
    const newer = build();

    expect(await older).toBeNull();
    expect(await newer).toEqual(mockCalibration);
  });
});

describe('lookupCalibrators', () => {
  const lookup = () => lookupCalibrators(client, mockObservation, mockTarget as Target);

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    resetCalibratorLookupFailures();
  });

  afterEach(() => {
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
    expect(hasCalibratorLookupFailed(mockObservation.id)).toBe(false);
  });

  test('records the failure when the retry fails too', async () => {
    authClient.post.mockRejectedValue(new Error('unavailable'));
    const failed = vi.fn();
    const unsubscribe = onCalibratorLookupFailed(failed);

    const calibrators = await settle(lookup());
    unsubscribe();

    expect(authClient.post).toHaveBeenCalledTimes(2);
    expect(calibrators).toBeNull();
    expect(hasCalibratorLookupFailed(mockObservation.id)).toBe(true);
    expect(failed).toHaveBeenCalledWith({
      observationId: mockObservation.id,
      targetId: (mockTarget as Target).id
    });
  });

  test('ignores the failure of a lookup that a newer one for the observation has replaced', async () => {
    authClient.post
      .mockRejectedValueOnce(new Error('unavailable')) // older lookup
      .mockResolvedValueOnce({ data: MockCalibratorBackendList }) // newer lookup
      .mockRejectedValueOnce(new Error('unavailable')); // older lookup's retry
    const failed = vi.fn();
    const unsubscribe = onCalibratorLookupFailed(failed);

    const older = lookup();
    const newer = lookup();
    await settle(Promise.all([older, newer]));
    unsubscribe();

    expect(authClient.post).toHaveBeenCalledTimes(3);
    expect(hasCalibratorLookupFailed(mockObservation.id)).toBe(false);
    expect(failed).not.toHaveBeenCalled();
  });

  test('ignores the failure of a lookup that has been cancelled', async () => {
    authClient.post.mockRejectedValue(new Error('unavailable'));
    const failed = vi.fn();
    const unsubscribe = onCalibratorLookupFailed(failed);

    const pending = lookup();
    cancelCalibratorLookup(mockObservation.id, (mockTarget as Target).id);
    await settle(pending);
    unsubscribe();

    expect(hasCalibratorLookupFailed(mockObservation.id)).toBe(false);
    expect(failed).not.toHaveBeenCalled();
  });

  test("keeps a lookup when another target's lookup for the observation is cancelled", async () => {
    authClient.post.mockRejectedValue(new Error('unavailable'));

    const pending = lookup();
    cancelCalibratorLookup(mockObservation.id, 'another-target');
    await settle(pending);

    expect(hasCalibratorLookupFailed(mockObservation.id)).toBe(true);
  });

  test('keeps the failure of a newer lookup when a replaced one succeeds later', async () => {
    let finishOlder!: (value: unknown) => void;
    authClient.post
      .mockReturnValueOnce(new Promise((resolve) => (finishOlder = resolve))) // older lookup
      .mockRejectedValue(new Error('unavailable')); // newer lookup and its retry

    const older = lookup();
    const newer = lookup();
    await settle(newer);
    finishOlder({ data: MockCalibratorBackendList });
    await settle(older);

    expect(hasCalibratorLookupFailed(mockObservation.id)).toBe(true);
  });

  test('clears a recorded failure once a later lookup succeeds', async () => {
    authClient.post.mockRejectedValue(new Error('unavailable'));
    await settle(lookup());

    authClient.post.mockResolvedValue({ data: MockCalibratorBackendList });
    await settle(lookup());

    expect(hasCalibratorLookupFailed(mockObservation.id)).toBe(false);
  });

  test.each([
    ['the observation has no integration time', { value: null }, mockTarget],
    [
      'the target is a solar system object',
      {},
      { ...mockTarget, kind: REFERENCE_COORDINATE_TYPE_SSO.value }
    ]
  ])(
    'clears a recorded failure when a later lookup is not possible because %s',
    async (_reason, integrationTime, target) => {
      authClient.post.mockRejectedValue(new Error('unavailable'));
      await settle(lookup());

      const observation = {
        ...mockObservation,
        integrationTime: { ...mockObservation.integrationTime, ...integrationTime }
      };
      await settle(lookupCalibrators(client, observation, target as Target));

      expect(hasCalibratorLookupFailed(mockObservation.id)).toBe(false);
    }
  );

  test('neither retries nor records a failure when the observation has no integration time', async () => {
    const noIntegrationTime = {
      ...mockObservation,
      integrationTime: { ...mockObservation.integrationTime, value: null }
    };

    const calibrators = await settle(
      lookupCalibrators(client, noIntegrationTime, mockTarget as Target)
    );

    expect(calibrators).toBeNull();
    expect(authClient.post).not.toHaveBeenCalled();
    expect(hasCalibratorLookupFailed(mockObservation.id)).toBe(false);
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
