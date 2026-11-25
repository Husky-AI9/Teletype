// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { encodeText } from '../../../server/modem/index.js';
import { TTY_CHARSET } from '../../../server/modem/table.js';
import { TurnEncoder } from './turnEncoder';

const PRINTABLE = [...TTY_CHARSET].filter(c => c !== '\r' && c !== '\n').sort();
const ttyString = fc.array(fc.constantFrom(...PRINTABLE), { minLength: 1, maxLength: 20 }).map(a => a.join(''));

describe('TurnEncoder properties (Property 2, Req 15.2)', () => {
  it('codes sent one character at a time, then flushed, equal encodeText(string)', () => {
    fc.assert(
      fc.property(ttyString, (s) => {
        const t = new TurnEncoder();
        const out: number[] = [];
        for (const ch of s) out.push(...t.append(ch).codes);
        out.push(...t.flush());
        expect(out, JSON.stringify(s)).toEqual([...encodeText(s).codes]);
      }),
      { numRuns: 300, seed: 910 },
    );
  });

  it('codes sent in random-sized pieces, then end(), equal encodeText(turn + tail)', () => {
    fc.assert(
      fc.property(ttyString, fc.array(fc.integer({ min: 1, max: 5 }), { minLength: 1, maxLength: 20 }), (s, sizes) => {
        const t = new TurnEncoder();
        const out: number[] = [];
        let i = 0, k = 0;
        while (i < s.length) {
          const n = sizes[k++ % sizes.length];
          out.push(...t.append(s.slice(i, i + n)).codes);
          i += n;
        }
        out.push(...t.end());
        const tail = /(^|\s)(GA|SK)$/.test(s.toUpperCase()) ? '\n' : ' GA\n';
        expect(out, JSON.stringify(s)).toEqual([...encodeText(s + tail).codes]);
      }),
      { numRuns: 300, seed: 911 },
    );
  });
});
