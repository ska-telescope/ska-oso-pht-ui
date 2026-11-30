import { describe, expect, test, vi } from 'vitest';
import { createWriteQueue } from './writeQueue';

// A write that finishes when the test says so
function heldWrite<T>() {
  let finish: (value: T) => void = () => {};
  const promise = new Promise<T>((resolve) => (finish = resolve));
  return { write: vi.fn(() => promise), finish };
}

function write<T>(value: T) {
  return vi.fn(() => Promise.resolve(value));
}

describe('createWriteQueue', () => {
  test('runs a write straight away when nothing is running', async () => {
    const queue = createWriteQueue<string>();
    await expect(queue.enqueue('a', write('done'))).resolves.toBe('done');
  });

  test('waits for the running write to finish before starting the next', async () => {
    const queue = createWriteQueue<string>();
    const first = heldWrite<string>();
    const second = write('second');

    const firstResult = queue.enqueue('a', first.write);
    const secondResult = queue.enqueue('a', second);
    await Promise.resolve();
    expect(second).not.toHaveBeenCalled();

    first.finish('first');
    await expect(firstResult).resolves.toBe('first');
    await expect(secondResult).resolves.toBe('second');
  });

  test('replaces a waiting write with a newer one of the same key, whose result both get', async () => {
    const queue = createWriteQueue<string>();
    const first = heldWrite<string>();
    const replaced = write('replaced');
    const newest = write('newest');

    queue.enqueue('a', first.write);
    const replacedResult = queue.enqueue('a', replaced);
    const newestResult = queue.enqueue('a', newest);
    first.finish('first');

    await expect(newestResult).resolves.toBe('newest');
    await expect(replacedResult).resolves.toBe('newest');
    expect(replaced).not.toHaveBeenCalled();
  });

  test('keeps a waiting write of one key when a write of another key is queued', async () => {
    const queue = createWriteQueue<string>();
    const first = heldWrite<string>();
    const order: string[] = [];
    const recorded = (value: string) => () => {
      order.push(value);
      return Promise.resolve(value);
    };

    queue.enqueue('a', first.write);
    const a = queue.enqueue('a', recorded('latest a'));
    const b = queue.enqueue('b', recorded('latest b'));
    first.finish('first');

    await expect(a).resolves.toBe('latest a');
    await expect(b).resolves.toBe('latest b');
    expect(order).toEqual(['latest a', 'latest b']);
  });

  test('still runs a waiting write after the one ahead of it fails', async () => {
    const queue = createWriteQueue<string>();
    const failing = queue.enqueue('a', () => Promise.reject(new Error('Network Error')));
    const next = queue.enqueue('a', write('next'));

    await expect(failing).rejects.toThrow('Network Error');
    await expect(next).resolves.toBe('next');
  });

  test('cancels a waiting write, which resolves with the given result and never runs', async () => {
    const queue = createWriteQueue<string>();
    const first = heldWrite<string>();
    const cancelled = write('cancelled');
    const other = write('other');

    queue.enqueue('a', first.write);
    const cancelledResult = queue.enqueue('a', cancelled);
    const otherResult = queue.enqueue('b', other);
    queue.cancelWaiting('a', 'not written');

    await expect(cancelledResult).resolves.toBe('not written');
    first.finish('first');
    await expect(otherResult).resolves.toBe('other');
    expect(cancelled).not.toHaveBeenCalled();
  });

  test('cancels nothing when no write of that key is waiting', async () => {
    const queue = createWriteQueue<string>();
    const first = heldWrite<string>();
    const firstResult = queue.enqueue('a', first.write);

    queue.cancelWaiting('a', 'not written');
    first.finish('first');
    await expect(firstResult).resolves.toBe('first');
  });

  test('keeps separate queues apart', async () => {
    const first = heldWrite<string>();
    createWriteQueue<string>().enqueue('a', first.write);
    await expect(createWriteQueue<string>().enqueue('a', write('other'))).resolves.toBe('other');
  });
});
