// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { encodeText, decodeCodes } from '../../../server/modem/index.js';
import { toTtyText, graphemes } from './graphemes';

const SEED = 20261106;

describe('toTtyText properties', () => {
  it('for any text, each grapheme becomes itself or exactly one ?, and the modem then makes no substitutions', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme', maxLength: 40 }), (s) => {
        const input = graphemes(s);
        const { text, replaced } = toTtyText(s);
        const output = graphemes(text);
        expect(output).toHaveLength(input.length);
        let count = 0;
        output.forEach((g, i) => {
          if (g !== input[i]) {
            expect(g).toBe('?');
            count++;
          }
        });
        expect(replaced).toBe(count);
        expect(encodeText(text).substitutions).toEqual([]);
      }),
      { seed: SEED, numRuns: 300 },
    );
  });

  it('for any text, the decoded tape shows one character per grapheme (line breaks aside)', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme', maxLength: 40 }).filter((s) => !/[\r\n]/.test(s)), (s) => {
        const decoded = decodeCodes(encodeText(toTtyText(s).text).codes);
        expect([...decoded]).toHaveLength(graphemes(s).length);
      }),
      { seed: SEED, numRuns: 300 },
    );
  });
});
