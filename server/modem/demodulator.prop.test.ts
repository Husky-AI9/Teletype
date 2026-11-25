// Demodulator property tests (fast-check).
//
// Kept fast per tech.md (under 60 s total for test:codec):
//   - numRuns: 100 for all audio properties
//   - Max string length: 8 characters for audio round-trips (each char ≈ 100 ms @8 kHz)
//   - Noise / drift tests are in tests/codec-integration.test.ts behind test:codec
//   - The 1,000-character noise stress test is in a separate slow script (test:codec:slow)
//
// Per-test timeout: 10 s so a regression fails fast rather than hanging the suite.

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { encodeText } from './encoder.js';
import { modulate } from './modulator.js';
import { decodeCodes } from './decoder.js';
import { createDecoder } from './decoder.js';
import { Demodulator } from './demodulator.js';
import { TTY_CHARSET } from './table.js';
import type { DemodulatorEvent } from './types.js';

const TEST_TIMEOUT = 10_000;

// Characters safe for audio round-trip tests (no CR/LF/NUL — framing is tricky)
const TTY_PRINTABLE = Array.from(TTY_CHARSET).filter(
  ch => ch !== '\r' && ch !== '\n' && ch !== '\0',
);

// Short strings: max 8 chars per audio round-trip run.
// At 8 kHz, ~8 codes × 8 bits/frame × 176 samples/bit + 150 ms lead-in ≈ 2300 samples.
const shortTtyString = fc
  .array(fc.constantFrom(...TTY_PRINTABLE), { minLength: 1, maxLength: 8 })
  .map(arr => arr.join(''));

function charCodes(events: DemodulatorEvent[]): number[] {
  return events
    .filter(e => e.type === 'char')
    .map(e => (e as Extract<DemodulatorEvent, { type: 'char' }>).code);
}

describe('demodulator property tests', () => {
  it(
    'audio round-trip at 8 kHz: modulate→demodulate→decode returns original text (Req 6.4)',
    { timeout: TEST_TIMEOUT },
    () => {
      fc.assert(
        fc.property(shortTtyString, (s) => {
          const upper = s.toUpperCase();
          const { codes } = encodeText(upper);
          const audio  = modulate(codes, { sampleRate: 8000 });

          const events: DemodulatorEvent[] = [];
          const demod = new Demodulator({ sampleRate: 8000 }, e => events.push(e));
          demod.push(audio);

          const recovered = decodeCodes(charCodes(events));
          expect(recovered, `round-trip for "${upper}"`).toBe(upper);
        }),
        { numRuns: 100, seed: 300 },
      );
    },
  );

  it(
    'audio round-trip at 48 kHz (Req 6.4)',
    { timeout: TEST_TIMEOUT },
    () => {
      fc.assert(
        fc.property(shortTtyString, (s) => {
          const upper = s.toUpperCase();
          const { codes } = encodeText(upper);
          const audio  = modulate(codes, { sampleRate: 48000 });

          const events: DemodulatorEvent[] = [];
          const demod = new Demodulator({ sampleRate: 48000 }, e => events.push(e));
          demod.push(audio);

          const recovered = decodeCodes(charCodes(events));
          expect(recovered, `round-trip at 48 kHz for "${upper}"`).toBe(upper);
        }),
        { numRuns: 100, seed: 301 },
      );
    },
  );

  it(
    'chunk invariance: any chunk size gives the same events (Req 6.5)',
    { timeout: TEST_TIMEOUT },
    () => {
      fc.assert(
        fc.property(
          shortTtyString,
          fc.integer({ min: 1, max: 256 }),
          (s, chunkSize) => {
            const { codes } = encodeText(s.toUpperCase());
            const audio = modulate(codes, { sampleRate: 8000 });

            // All at once
            const eventsAll: DemodulatorEvent[] = [];
            const demodAll = new Demodulator({ sampleRate: 8000 }, e => eventsAll.push(e));
            demodAll.push(audio);

            // Chunked
            const eventsChunked: DemodulatorEvent[] = [];
            const demodChunked = new Demodulator({ sampleRate: 8000 }, e => eventsChunked.push(e));
            for (let i = 0; i < audio.length; i += chunkSize) {
              demodChunked.push(audio.slice(i, i + chunkSize));
            }

            expect(charCodes(eventsChunked), `chunk size ${chunkSize}`).toEqual(charCodes(eventsAll));
          },
        ),
        { numRuns: 100, seed: 302 },
      );
    },
  );

  it(
    'drift tolerance ±2%: round-trip still holds on clean audio (Req 6.6)',
    { timeout: TEST_TIMEOUT },
    () => {
      // Simulate drift by resampling: stretch or compress the audio by a drift factor.
      // Linear interpolation is good enough for this test.
      function applyDrift(audio: Float32Array, driftFactor: number): Float32Array {
        const newLength = Math.round(audio.length * (1 + driftFactor));
        const out = new Float32Array(newLength);
        for (let i = 0; i < newLength; i++) {
          const src = (i / newLength) * audio.length;
          const lo  = Math.floor(src);
          const hi  = Math.min(lo + 1, audio.length - 1);
          const t   = src - lo;
          out[i] = audio[lo] * (1 - t) + audio[hi] * t;
        }
        return out;
      }

      fc.assert(
        fc.property(
          shortTtyString,
          fc.double({ min: -0.02, max: 0.02, noNaN: true }),
          (s, drift) => {
            const upper = s.toUpperCase();
            const { codes } = encodeText(upper);
            const audio   = modulate(codes, { sampleRate: 8000 });
            const drifted = applyDrift(audio, drift);

            const events: DemodulatorEvent[] = [];
            // The demodulator operates at the original sample rate; the drifted
            // audio arrives as if the sender's clock drifted.
            const demod = new Demodulator({ sampleRate: 8000 }, e => events.push(e));
            demod.push(drifted);

            const recovered = decodeCodes(charCodes(events));
            expect(recovered, `drift ${(drift * 100).toFixed(1)}% for "${upper}"`).toBe(upper);
          },
        ),
        { numRuns: 100, seed: 303 },
      );
    },
  );
});
