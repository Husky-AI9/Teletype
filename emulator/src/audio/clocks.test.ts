// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { performanceClock } from './clocks';

describe('performanceClock', () => {
  it('reads performance.now() in seconds and runs timers', () => {
    vi.useFakeTimers();
    try {
      const calls: string[] = [];
      const stopEvery = performanceClock.every(20, () => calls.push('tick'));
      const stopAfter = performanceClock.after(50, () => calls.push('once'));
      vi.advanceTimersByTime(60);
      stopEvery();
      stopAfter();
      vi.advanceTimersByTime(100);
      expect(calls).toEqual(['tick', 'tick', 'once', 'tick']);
      expect(typeof performanceClock.now()).toBe('number');
    } finally {
      vi.useRealTimers();
    }
  });
});
