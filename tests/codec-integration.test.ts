// Task 8: Full pipeline integration tests.
//
// Wires encodeText → modulate → Demodulator → createDecoder into one chain
// and checks the Req 4.1 / 4.2 / 4.3 / 6.4 requirements.
//
// Per-test timeout: 10 s to fail fast rather than hang.
// The 10 dB noise test uses 119 characters and runs in well under a second.

import { describe, it, expect } from 'vitest';
import { encodeText }   from '../server/modem/encoder.js';
import { modulate }     from '../server/modem/modulator.js';
import { Demodulator }  from '../server/modem/demodulator.js';
import { createDecoder } from '../server/modem/decoder.js';
import type { DemodulatorEvent } from '../server/modem/types.js';

const TIMEOUT = 10_000;

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Full pipeline: text → encode → modulate → demodulate → decode → text. */
function roundTrip(text: string, sampleRate: number): string {
  const { codes } = encodeText(text);
  const audio     = modulate(codes, { sampleRate });
  const charCodes = collectCodes(audio, sampleRate);
  return createDecoder().push(charCodes);
}

/** Feed audio into a fresh Demodulator and return the received char codes. */
function collectCodes(audio: Float32Array, sampleRate: number): number[] {
  const codes: number[] = [];
  const demod = new Demodulator({ sampleRate }, (e: DemodulatorEvent) => {
    if (e.type === 'char') codes.push(e.code);
  });
  demod.push(audio);
  return codes;
}

/**
 * Add white Gaussian noise at a given SNR (dB) to an audio buffer.
 * Uses a seeded LCG so the result is reproducible.
 */
function addNoise(audio: Float32Array, snrDb: number, seed = 0xdeadbeef): Float32Array {
  // Measure signal RMS
  let sumSq = 0;
  for (let i = 0; i < audio.length; i++) sumSq += audio[i] ** 2;
  const signalRms = Math.sqrt(sumSq / audio.length);

  // Target noise RMS: noise_rms = signal_rms / 10^(snrDb/20)
  const noiseRms = signalRms / Math.pow(10, snrDb / 20);

  // Box-Muller using a seeded LCG (reproducible, no Math.random)
  const noisy = new Float32Array(audio.length);
  let s = seed >>> 0;
  for (let i = 0; i < audio.length; i++) {
    // Two uniform samples
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const u1 = (s >>> 0) / 0x100000000;
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const u2 = (s >>> 0) / 0x100000000;
    // Box-Muller → normal(0,1)
    const n = Math.sqrt(-2 * Math.log(u1 + 1e-12)) * Math.cos(2 * Math.PI * u2);
    noisy[i] = audio[i] + n * noiseRms;
  }
  return noisy;
}

/**
 * Simulate sender baud-rate drift by linearly resampling the audio.
 * A drift of +0.02 means the sender ran 2% faster (shorter bits), so we
 * compress the audio by 1/(1+drift) to simulate what the receiver sees.
 * Equivalently: stretch the audio by (1+drift) so bits appear longer.
 */
function applyDrift(audio: Float32Array, drift: number): Float32Array {
  const newLength = Math.round(audio.length * (1 + drift));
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

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('codec integration (full pipeline)', () => {

  it('round-trip at 8 kHz: encode→modulate→demodulate→decode (Req 4.1, 6.4)',
    { timeout: TIMEOUT }, () => {
      expect(roundTrip('HELLO GA', 8000)).toBe('HELLO GA');
      expect(roundTrip('THE QUICK BROWN FOX', 8000)).toBe('THE QUICK BROWN FOX');
    });

  it('round-trip at 48 kHz (Req 3.1, 6.4)',
    { timeout: TIMEOUT }, () => {
      expect(roundTrip('HELLO GA', 48000)).toBe('HELLO GA');
      expect(roundTrip('TEST 123', 48000)).toBe('TEST 123');
    });

  it('round-trip with digits and punctuation at 8 kHz',
    { timeout: TIMEOUT }, () => {
      // Tests FIGS shift codes survive the full pipeline
      expect(roundTrip('CALL 555-1234', 8000)).toBe('CALL 555-1234');
    });

  it('+2% baud-rate drift: round-trip recovers exact text (Req 4.3)',
    { timeout: TIMEOUT }, () => {
      const { codes } = encodeText('HELLO GA');
      const audio   = modulate(codes, { sampleRate: 8000 });
      const drifted = applyDrift(audio, +0.02);
      const received = createDecoder().push(collectCodes(drifted, 8000));
      expect(received).toBe('HELLO GA');
    });

  it('-2% baud-rate drift: round-trip recovers exact text (Req 4.3)',
    { timeout: TIMEOUT }, () => {
      const { codes } = encodeText('HELLO GA');
      const audio   = modulate(codes, { sampleRate: 8000 });
      const drifted = applyDrift(audio, -0.02);
      const received = createDecoder().push(collectCodes(drifted, 8000));
      expect(received).toBe('HELLO GA');
    });

  it('10 dB SNR noise: character error rate ≤ 1% over 100+ characters (Req 4.2)',
    { timeout: TIMEOUT }, () => {
      // A fixed 119-character string of letters and spaces, so the only shift
      // code is the initial LTRS and noise is the only source of errors.
      // CER is measured on the decoded text against this string; shift codes
      // are not characters and are not counted.
      const text = 'THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG ' +
                   'PACK MY BOX WITH FIVE DOZEN LIQUOR JUGS ' +
                   'HOW VEXINGLY QUICK DAFT ZEBRAS JUMP';
      expect(text.length).toBeGreaterThanOrEqual(100);

      const { codes } = encodeText(text);
      const audio   = modulate(codes, { sampleRate: 8000 });
      const noisy   = addNoise(audio, 10 /* dB */, 0xcafe1234);

      const charCodes = collectCodes(noisy, 8000);
      const decoded   = createDecoder().push(charCodes);

      // CER: edit distance / reference length, ignoring case (already upper)
      const ref = text.toUpperCase();

      // Compute Levenshtein distance (simple DP; strings are short)
      function levenshtein(a: string, b: string): number {
        const m = a.length, n = b.length;
        const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
        for (let i = 1; i <= m; i++) {
          let prev = i;
          for (let j = 1; j <= n; j++) {
            const val = a[i - 1] === b[j - 1]
              ? dp[j - 1]
              : 1 + Math.min(dp[j - 1], dp[j], prev);
            dp[j - 1] = prev;
            prev = val;
          }
          dp[n] = prev;
        }
        return dp[n];
      }

      const editDist = levenshtein(ref, decoded);
      const cer = editDist / ref.length;

      // Report in failure message
      expect(cer,
        `CER ${(cer * 100).toFixed(1)}% (${editDist}/${ref.length} chars) — ` +
        `expected ≤1%.\nref:     "${ref}"\ndecoded: "${decoded}"`
      ).toBeLessThanOrEqual(0.01);
    });

});
