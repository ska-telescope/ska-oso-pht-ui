import { useSyncExternalStore } from 'react';

// The observations whose calibrator lookup failed even after its retry. Kept in memory only, not
// with the proposal: the lookup runs while the author is on another page, so the Calibration page
// needs to know about the failure later, and a reload simply looks the calibrators up again.

const failedObservationIds = new Set<string>();
// The latest lookup started for each observation: only its outcome counts, as an older one has
// been replaced by a change since (a lookup with its retry can take a minute)
const latestLookups = new Map<string, { lookup: number; targetId: string }>();
let lastLookup = 0;
const changeListeners = new Set<() => void>();
const failureListeners = new Set<(failure: CalibratorLookupFailureType) => void>();

export type CalibratorLookupFailureType = { observationId: string; targetId: string };

const notifyChange = () => changeListeners.forEach((listener) => listener());

export const recordCalibratorLookupFailure = (observationId: string, targetId: string) => {
  failedObservationIds.add(observationId);
  notifyChange();
  failureListeners.forEach((listener) => listener({ observationId, targetId }));
};

export const clearCalibratorLookupFailure = (observationId: string) => {
  if (failedObservationIds.delete(observationId)) {
    notifyChange();
  }
};

/** Starts a lookup for the observation of the target, returning its number. */
export const startCalibratorLookup = (observationId: string, targetId: string) => {
  lastLookup += 1;
  latestLookups.set(observationId, { lookup: lastLookup, targetId });
  return lastLookup;
};

/**
 * Ignores the outcome of the observation's lookup for the target, now that it has no use for one.
 * A lookup since started for another target is left alone, as that target is still wanted.
 */
export const cancelCalibratorLookup = (observationId: string, targetId: string) => {
  if (latestLookups.get(observationId)?.targetId !== targetId) return;
  latestLookups.delete(observationId);
  clearCalibratorLookupFailure(observationId);
};

/** Whether no newer lookup for the observation has started since this one. */
export const isLatestCalibratorLookup = (observationId: string, lookup: number) =>
  latestLookups.get(observationId)?.lookup === lookup;

export const hasCalibratorLookupFailed = (observationId: string) =>
  failedObservationIds.has(observationId);

/** Calls the listener each time a lookup fails for good. Returns the unsubscribe function. */
export const onCalibratorLookupFailed = (
  listener: (failure: CalibratorLookupFailureType) => void
) => {
  failureListeners.add(listener);
  return () => {
    failureListeners.delete(listener);
  };
};

const subscribe = (listener: () => void) => {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
};

/** Whether the calibrator lookup for the observation failed, kept up to date as lookups run. */
export const useCalibratorLookupFailed = (observationId: string) =>
  useSyncExternalStore(subscribe, () => hasCalibratorLookupFailed(observationId));

/** For tests: forgets every recorded failure and lookup. */
export const resetCalibratorLookupFailures = () => {
  failedObservationIds.clear();
  latestLookups.clear();
  notifyChange();
};
