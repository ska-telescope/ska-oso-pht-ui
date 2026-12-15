import { afterEach, describe, expect, it } from 'vitest';
import { env } from '@/env';
import { getRequestTimeoutMs } from './requestTimeout';

describe('getRequestTimeoutMs', () => {
  afterEach(() => {
    delete env.REQUEST_TIMEOUT_MS;
  });

  it('defaults to 20 seconds when REQUEST_TIMEOUT_MS is not set', () => {
    expect(getRequestTimeoutMs()).toBe(20000);
  });

  it('uses REQUEST_TIMEOUT_MS when it is set', () => {
    env.REQUEST_TIMEOUT_MS = '60000';
    expect(getRequestTimeoutMs()).toBe(60000);
  });

  it.each(['', 'abc', '0', '-5'])('defaults when REQUEST_TIMEOUT_MS is %j', (value) => {
    env.REQUEST_TIMEOUT_MS = value;
    expect(getRequestTimeoutMs()).toBe(20000);
  });
});
