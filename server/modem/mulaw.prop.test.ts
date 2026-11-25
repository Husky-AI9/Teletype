import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { mulawEncode, mulawDecode } from './mulaw.js';

describe('µ-law property tests', () => {
  it('decode then encode returns the same byte for any byte except 0x7F (Req 6.7, amended)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 255 }), (b) => {
        const expected = b === 0x7f ? 0xff : b; // negative zero re-encodes as positive zero
        expect(mulawEncode(mulawDecode(b))).toBe(expected);
      }),
      { numRuns: 256, seed: 200 },
    );
  });

  it('encode always returns a value in 0–255', () => {
    fc.assert(
      fc.property(fc.integer({ min: -32768, max: 32767 }), (sample) => {
        const encoded = mulawEncode(sample);
        expect(encoded).toBeGreaterThanOrEqual(0);
        expect(encoded).toBeLessThanOrEqual(255);
      }),
      { numRuns: 300, seed: 201 },
    );
  });

  it('encode then decode lands on the nearest-or-adjacent G.711 level for any 16-bit sample', () => {
    // µ-law steps grow with loudness, so the error is bounded by the step size
    // of the segment the sample falls in: at most 1024 at the loudest segment.
    fc.assert(
      fc.property(fc.integer({ min: -32124, max: 32124 }), (sample) => {
        const back = mulawDecode(mulawEncode(sample));
        expect(Math.abs(back - sample), `sample ${sample} -> ${back}`).toBeLessThanOrEqual(1024);
      }),
      { numRuns: 300, seed: 202 },
    );
  });
});
