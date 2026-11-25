import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { tokenize } from './normalize.js';
import { emergencyNumberSet, containsEmergencyNumber } from './numbers.js';
import { DEFAULT_EMERGENCY_NUMBERS } from './defaults.js';
import { formattedNumber, safeText } from '../../tests/guard-arbitraries.js';

const DEFAULTS = emergencyNumberSet();

describe('emergency number properties', () => {
  it('any formatting of any default emergency number, inside ordinary text, is detected', () => {
    const arb = fc.constantFrom(...DEFAULT_EMERGENCY_NUMBERS)
      .chain(n => fc.tuple(fc.constant(n), safeText(4), formattedNumber(n), safeText(4)));
    fc.assert(
      fc.property(arb, ([n, before, number, after]) => {
        const text = `${before} ${number} ${after}`;
        expect(containsEmergencyNumber(tokenize(text), DEFAULTS), `${n}: ${JSON.stringify(text)}`).toBe(true);
      }),
      { numRuns: 300, seed: 800 },
    );
  });

  it('a config extra is detected in any formatting, and defaults still are', () => {
    const extra = fc.stringMatching(/^[2-8][0-9]{2,3}$/);
    fc.assert(
      fc.property(extra.chain(e => fc.tuple(fc.constant(e), formattedNumber(e))), ([e, text]) => {
        const set = emergencyNumberSet([e]);
        expect(containsEmergencyNumber(tokenize(text), set), `${e}: ${JSON.stringify(text)}`).toBe(true);
        expect(containsEmergencyNumber(tokenize('911'), set)).toBe(true);
      }),
      { numRuns: 200, seed: 801 },
    );
  });
});
