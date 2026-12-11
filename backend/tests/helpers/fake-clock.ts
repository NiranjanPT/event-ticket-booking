import type { Clock } from '../../src/shared/clock';

export class FakeClock implements Clock {
  private current: Date;

  constructor(iso = '2026-12-01T10:00:00.000Z') {
    this.current = new Date(iso);
  }

  now(): Date {
    // A copy, so callers can't move the clock by mutating the returned Date.
    return new Date(this.current);
  }

  set(iso: string): void {
    this.current = new Date(iso);
  }
}
