// Calibrator lookups run in the background, often while the author is on another page, so a
// lookup that fails for good is announced here, for the page that is open to tell the author
// rather than just leaving the calibrators blank.

export type CalibratorLookupFailureType = { observationId: string; targetId: string };

const failureListeners = new Set<(failure: CalibratorLookupFailureType) => void>();

export const reportCalibratorLookupFailure = (failure: CalibratorLookupFailureType) =>
  failureListeners.forEach((listener) => listener(failure));

/** Calls the listener each time a lookup fails for good. Returns the unsubscribe function. */
export const onCalibratorLookupFailed = (
  listener: (failure: CalibratorLookupFailureType) => void
) => {
  failureListeners.add(listener);
  return () => {
    failureListeners.delete(listener);
  };
};
