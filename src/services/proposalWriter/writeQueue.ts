type Write<T> = () => Promise<T>;

type Waiting<T> = {
  key: string;
  write: Write<T>;
  begin: (write: Write<T>) => void;
  cancel: (result: T) => void;
  result: Promise<T>;
};

export type WriteQueue<T> = {
  /**
   * Runs the write once every write ahead of it has finished. Resolves with the result of the
   * write that ran in its place: this one, or a newer one with the same key that replaced it.
   */
  enqueue: (key: string, write: Write<T>) => Promise<T>;
  /** Drops the write waiting with this key, if any, which resolves with the given result. */
  cancelWaiting: (key: string, result: T) => void;
};

/**
 * Runs writes one at a time, so an older write can never land after, and overwrite, a newer one.
 * At most one write waits for each key: a newer write with that key replaces it, as it holds
 * everything the waiting one would have written. A write with another key waits behind it instead.
 */
export function createWriteQueue<T>(): WriteQueue<T> {
  let running = false;
  const waiting: Waiting<T>[] = [];

  const run = (write: Write<T>): Promise<T> => {
    running = true;
    const result = write();
    // Whether this write succeeds or fails, start the one that has waited longest
    const next = () => {
      running = false;
      const queued = waiting.shift();
      queued?.begin(queued.write);
    };
    result.then(next, next);
    return result;
  };

  const enqueue = (key: string, write: Write<T>): Promise<T> => {
    if (!running) {
      return run(write);
    }
    const sameKey = waiting.find((queued) => queued.key === key);
    if (sameKey) {
      sameKey.write = write;
      return sameKey.result;
    }
    let begin: (write: Write<T>) => void = () => {};
    let cancel: (result: T) => void = () => {};
    const result = new Promise<T>((resolve, reject) => {
      begin = (queued) => run(queued).then(resolve, reject);
      cancel = resolve;
    });
    waiting.push({ key, write, begin, cancel, result });
    return result;
  };

  const cancelWaiting = (key: string, result: T) => {
    const index = waiting.findIndex((queued) => queued.key === key);
    if (index >= 0) {
      waiting.splice(index, 1)[0].cancel(result);
    }
  };

  return { enqueue, cancelWaiting };
}
