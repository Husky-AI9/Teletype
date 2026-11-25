// Modulator-only property tests (Task 6, Req 3.1–3.5).
// No demodulator here: these check the audio the modulator produces.

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { modulate, BAUD_RATE } from './modulator.js';

const MARK_HZ  = 1400;
const SPACE_HZ = 1800;
const AMPLITUDE = 1; // modulate() writes Math.sin(), so peak amplitude is 1

// Any sequence of 5-bit codes, 1–12 long.
const codeSequence = fc.array(fc.integer({ min: 0, max: 31 }), { minLength: 1, maxLength: 12 });
const sampleRate   = fc.constantFrom(8000, 48000);

describe('modulator property tests', () => {
  it(
    'output length equals lead-in plus frames × bit length, within 1 sample per bit (Req 3.2, 3.5)',
    () => {
      fc.assert(
        fc.property(
          codeSequence,
          sampleRate,
          fc.integer({ min: 0, max: 300 }),  // leadInMs
          fc.constantFrom(1.5, 2.0),         // stopBits
          (codes, sr, leadInMs, stopBits) => {
            const audio = modulate(codes, { sampleRate: sr, leadInMs, stopBits });
            const spb = sr / BAUD_RATE;
            // The modulator rounds the lead-in up to whole bits.
            const leadInBits = Math.ceil((leadInMs / 1000) * sr / spb);
            const frameBits  = codes.length * (1 + 5 + stopBits);
            const totalBits  = leadInBits + frameBits;
            const expected   = totalBits * spb;
            expect(
              Math.abs(audio.length - expected),
              `sr=${sr} leadInMs=${leadInMs} stopBits=${stopBits} codes=${codes.length}`,
            ).toBeLessThanOrEqual(Math.ceil(totalBits));
          },
        ),
        { numRuns: 200, seed: 700 },
      );
    },
  );

  it('every sample stays within ±amplitude for any code sequence (Req 3.1)', () => {
    fc.assert(
      fc.property(codeSequence, sampleRate, (codes, sr) => {
        const audio = modulate(codes, { sampleRate: sr });
        let peak = 0;
        for (let i = 0; i < audio.length; i++) peak = Math.max(peak, Math.abs(audio[i]));
        expect(peak, `sr=${sr}`).toBeLessThanOrEqual(AMPLITUDE);
      }),
      { numRuns: 100, seed: 701 },
    );
  });

  it(
    'phase stays continuous for any code sequence: |s[n+1] − s[n]| ≤ 2A·sin(π·fmax/sr) at 8 and 48 kHz (Req 3.4)',
    () => {
      // A sine of amplitude A and frequency f advances 2π·f/sr radians per
      // sample, so two consecutive samples differ by at most 2A·sin(π·f/sr)
      // (which is ≤ A·2π·f/sr). A phase reset at a bit boundary breaks this.
      fc.assert(
        fc.property(codeSequence, sampleRate, (codes, sr) => {
          const audio = modulate(codes, { sampleRate: sr });
          const bound = 2 * AMPLITUDE * Math.sin(Math.PI * Math.max(MARK_HZ, SPACE_HZ) / sr) + 1e-6;
          for (let n = 1; n < audio.length; n++) {
            const step = Math.abs(audio[n] - audio[n - 1]);
            if (step > bound) {
              expect.fail(`sr=${sr}: step ${step} at sample ${n} exceeds bound ${bound}`);
            }
          }
        }),
        { numRuns: 100, seed: 702 },
      );
    },
  );
});
