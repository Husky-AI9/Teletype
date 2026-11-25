import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { encodeText } from './encoder.js';
import { decodeCodes } from './decoder.js';
import { TTY_CHARSET, charToCode, CODE_LTRS, CODE_FIGS } from './table.js';
import { DECODE_PLACEHOLDER } from './decoder.js';

// Build an array of all single-character TTY strings (printable, excluding control chars)
const TTY_PRINTABLE = Array.from(TTY_CHARSET).filter(
  ch => ch !== '\r' && ch !== '\n' && ch !== '\0',
);

// Arbitrary that picks a random string of TTY-printable characters (1–40 chars)
// fc.stringOf was removed in fast-check v4; use fc.array().map(arr => arr.join('')) instead.
const ttyString = fc
  .array(fc.constantFrom(...TTY_PRINTABLE), { minLength: 1, maxLength: 40 })
  .map(arr => arr.join(''));

describe('encoder property tests', () => {
  it('text round-trip: decode(encode(s)) === s.toUpperCase() for any TTY string', () => {
    fc.assert(
      fc.property(ttyString, (s) => {
        const { codes } = encodeText(s);
        const decoded = decodeCodes(codes);
        // Strip placeholder chars that came from unrecognised codes (should be none)
        expect(decoded).toBe(s.toUpperCase());
      }),
      { numRuns: 200, seed: 42 },
    );
  });

  it('minimal shifts: shift count equals required set transitions + 1 initial LTRS', () => {
    fc.assert(
      fc.property(ttyString, (s) => {
        const upper = s.toUpperCase();
        const { codes } = encodeText(upper, { usos: false });
        const allCodes = Array.from(codes);
        const shiftCount = allCodes.filter(c => c === CODE_LTRS || c === CODE_FIGS).length;

        // Count required transitions
        let transitions = 1; // initial LTRS
        let currentSet: 'LTRS' | 'FIGS' = 'LTRS';
        for (const ch of upper) {
          const entry = charToCode(ch);
          if (!entry || entry.set === 'BOTH') continue;
          if (entry.set !== currentSet) {
            transitions++;
            currentSet = entry.set;
          }
        }

        expect(shiftCount).toBe(transitions);
      }),
      { numRuns: 200, seed: 43 },
    );
  });

  it('encode produces no substitutions for pure TTY-charset strings', () => {
    fc.assert(
      fc.property(ttyString, (s) => {
        const { substitutions } = encodeText(s);
        expect(substitutions).toHaveLength(0);
      }),
      { numRuns: 200, seed: 44 },
    );
  });
});
