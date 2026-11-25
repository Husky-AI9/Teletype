// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Resampler } from './resampler';

/** Split x at the given cut points (fractions of its length). */
function chunks(x: Float32Array, cuts: number[]): Float32Array[] {
  const at = [...new Set(cuts.map((c) => Math.floor(c * x.length)))].sort((a, b) => a - b);
  const out: Float32Array[] = [];
  let prev = 0;
  for (const c of [...at, x.length]) {
    out.push(x.subarray(prev, c));
    prev = c;
  }
  return out;
}
function concat(parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
/** Frequency from zero crossings, skipping the filter's start-up. */
function freq(y: Float32Array, sr: number): number {
  let first = -1, last = -1, n = 0;
  for (let i = 201; i < y.length; i++) {
    if ((y[i - 1] < 0) !== (y[i] < 0)) {
      if (first < 0) first = i; else n++;
      last = i;
    }
  }
  return (n / 2) / ((last - first) / sr);
}

describe('Resampler properties', () => {
  it('Property 1: for any signal and any split into chunks, the output is the same as one push', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(44100, 48000, 16000),
        fc.array(fc.float({ min: -1, max: 1, noNaN: true }), { minLength: 1, maxLength: 3000 }),
        fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { maxLength: 12 }),
        (sr, values, cuts) => {
          const x = Float32Array.from(values);
          const whole = new Resampler(sr).push(x);
          const r = new Resampler(sr);
          const parts = concat(chunks(x, cuts).map((c) => r.push(c)));
          expect(parts).toEqual(whole);
        },
      ),
      { seed: 8000, numRuns: 150 },
    );
  });

  it('Property 2: for any tone from 1000 to 2200 Hz at 44.1 or 48 kHz, the 8 kHz frequency is within 1%', () => {
    fc.assert(
      fc.property(fc.constantFrom(44100, 48000), fc.integer({ min: 1000, max: 2200 }), (sr, hz) => {
        const x = new Float32Array(Math.round(0.5 * sr));
        for (let i = 0; i < x.length; i++) x[i] = 0.5 * Math.sin((2 * Math.PI * hz * i) / sr);
        const y = new Resampler(sr).push(x);
        expect(Math.abs(freq(y, 8000) - hz) / hz).toBeLessThan(0.01);
      }),
      { seed: 1400, numRuns: 60 },
    );
  });
});
