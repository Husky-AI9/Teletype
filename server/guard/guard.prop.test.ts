import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createGuard } from './guard.js';
import { DEFAULT_EMERGENCY_NUMBERS, DEFAULT_EMERGENCY_PHRASES } from './defaults.js';
import type { GuardConfig, GuardEvent, GuardInput } from './types.js';
import { formattedNumber, safeText } from '../../tests/guard-arbitraries.js';

const NOW = () => new Date('2026-11-06T12:00:00.000Z');
const tty = (text: string): GuardInput => ({ text, userId: 'u-1', channel: 'tty' });
const defaultGuard = createGuard({ log: () => {}, now: NOW });

/** Inputs that sometimes contain a default number or phrase and sometimes don't. */
const anyInput = fc.oneof(
  fc.string({ maxLength: 60 }),
  safeText(10),
  fc.tuple(safeText(4), fc.constantFrom(...DEFAULT_EMERGENCY_PHRASES), safeText(4)).map(p => p.join(' ')),
  fc.constantFrom(...DEFAULT_EMERGENCY_NUMBERS).chain(formattedNumber),
);

/** Keys that look like off switches. The guard must ignore all of them. */
const junkConfig = fc.record({
  enabled: fc.boolean(), disabled: fc.boolean(), off: fc.boolean(), guard: fc.boolean(),
  extraNumbers: fc.oneof(fc.constant(undefined), fc.string(), fc.array(fc.oneof(fc.integer(), fc.constant(null)))),
  extraPhrases: fc.oneof(fc.constant(undefined), fc.constant(null), fc.integer()),
}, { requiredKeys: [] });

const realConfig = fc.record({
  extraNumbers: fc.array(fc.string({ maxLength: 8 }), { maxLength: 4 }),
  extraPhrases: fc.array(fc.string({ maxLength: 12 }), { maxLength: 4 }),
}, { requiredKeys: [] });

describe('guard properties', () => {
  it('config can only add: the guard fires whenever the default guard fires (Req 5.3, 3.2)', () => {
    fc.assert(
      fc.property(anyInput, fc.oneof(junkConfig, realConfig, fc.tuple(junkConfig, realConfig).map(([a, b]) => ({ ...a, ...b }))),
        (text, config) => {
          const configured = createGuard({ config: config as GuardConfig, log: () => {}, now: NOW });
          if (defaultGuard.screen(tty(text)).fired) {
            expect(configured.screen(tty(text)).fired, JSON.stringify({ text, config })).toBe(true);
          }
        }),
      { numRuns: 300, seed: 820 },
    );
  });

  it('config with only off-switch keys gives exactly the default result (Req 5.3)', () => {
    fc.assert(
      fc.property(anyInput, junkConfig, (text, config) => {
        const configured = createGuard({ config: config as GuardConfig, log: () => {}, now: NOW });
        expect(configured.screen(tty(text)), JSON.stringify({ text, config })).toEqual(defaultGuard.screen(tty(text)));
      }),
      { numRuns: 300, seed: 821 },
    );
  });

  it('ordinary text from the safe vocabulary never fires, prints or logs (Req 5.4)', () => {
    fc.assert(
      fc.property(safeText(20), fc.constantFrom('tty', 'sms', 'relay') as fc.Arbitrary<GuardInput['channel']>,
        (text, channel) => {
          const events: GuardEvent[] = [];
          const guard = createGuard({ log: e => events.push(e), now: NOW });
          const result = guard.screen({ text, userId: 'u-1', channel });
          expect(result.fired, JSON.stringify(text)).toBe(false);
          expect(result.printFirst).toEqual([]);
          expect(events).toEqual([]);
        }),
      { numRuns: 300, seed: 822 },
    );
  });
});
