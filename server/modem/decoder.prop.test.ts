import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { encodeText } from './encoder.js';
import { createDecoder, decodeCodes } from './decoder.js';
import { TTY_CHARSET } from './table.js';

const TTY_PRINTABLE = Array.from(TTY_CHARSET).filter(
  ch => ch !== '\r' && ch !== '\n' && ch !== '\0',
);

const ttyString = fc
  .array(fc.constantFrom(...TTY_PRINTABLE), { minLength: 1, maxLength: 40 })
  .map(arr => arr.join(''));

describe('decoder property tests', () => {
  it('text round-trip: decode(encode(s)) === s.toUpperCase() (Req 6.1)', () => {
    fc.assert(
      fc.property(ttyString, (s) => {
        const { codes } = encodeText(s);
        const decoded = decodeCodes(codes);
        expect(decoded).toBe(s.toUpperCase());
      }),
      { numRuns: 300, seed: 100 },
    );
  });

  it('chunk invariance: any chunking of codes gives the same text (Req 6.3)', () => {
    fc.assert(
      fc.property(
        ttyString,
        fc.integer({ min: 1, max: 30 }),
        (s, chunkSize) => {
          const { codes } = encodeText(s);
          const expected = decodeCodes(codes);

          const dec = createDecoder();
          let result = '';
          for (let i = 0; i < codes.length; i += chunkSize) {
            result += dec.push(codes.slice(i, i + chunkSize));
          }
          expect(result).toBe(expected);
        },
      ),
      { numRuns: 200, seed: 101 },
    );
  });
});
