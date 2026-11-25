// The browser clock: performance.now() with setInterval / setTimeout timers.
import type { Clock } from '../core/clock';

export const performanceClock: Clock = {
  now: () => performance.now() / 1000,
  every: (ms, fn) => {
    const id = setInterval(fn, ms);
    return () => clearInterval(id);
  },
  after: (ms, fn) => {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
};
