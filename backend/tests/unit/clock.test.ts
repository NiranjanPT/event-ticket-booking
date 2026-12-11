import { afterEach, describe, expect, it, vi } from 'vitest';
import { systemClock } from '../../src/shared/clock';

describe('systemClock', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns the current time', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-24T14:30:00.000Z'));

    expect(systemClock.now().toISOString()).toBe('2026-12-24T14:30:00.000Z');
  });
});
