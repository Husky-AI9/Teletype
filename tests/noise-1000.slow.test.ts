// Req 4.2: at 10 dB SNR white noise, the character error rate must stay at or
// below 1% over at least 1,000 random characters.
//
// Slow suite: run with `npm run test:codec:slow`. Excluded from `npm run test`
// so the main suite stays fast.
//
// Method
// ======
// 1. Generate 1,000 random printable TTY characters with a seeded generator.
// 2. encodeText → modulate at 8000 Hz (the phone-path rate).
// 3. Add white Gaussian noise at 10 dB SNR (seeded), measured against the RMS
//    of the whole clean signal.
// 4. Demodulate and collect the received codes.
// 5. CER = edit distance (Levenshtein) between the sent and received code
//    sequences, divided by the number of sent codes. Shift codes count as
//    codes, because a lost shift corrupts the text after it.

import { describe, it, expect } from 'vitest';
import { encodeText }  from '../server/modem/encoder.js';
import { modulate }    from '../server/modem/modulator.js';
import { Demodulator } from '../server/modem/demodulator.js';
import { TTY_CHARSET } from '../server/modem/table.js';
import type { DemodulatorEvent } from '../server/modem/types.js';

const CHAR_COUNT  = 1000;
const SNR_DB      = 10;
const SAMPLE_RATE = 8000;
const TEXT_SEED   = 0x1000c0de;
const NOISE_SEED  = 0x5eed1000;
const MAX_CER     = 0.01;

/** Printable TTY characters: letters, figures and space (no CR, LF or NUL). */
const PRINTABLE = Array.from(TTY_CHARSET).filter(
  ch => ch !== '\r' && ch !== '\n' && ch !== '\0',
).sort();

/** Seeded linear congruential generator returning floats in [0, 1). */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function randomTtyText(n: number, seed: number): string {
  const rng = makeRng(seed);
  let out = '';
  for (let i = 0; i < n; i++) out += PRINTABLE[Math.floor(rng() * PRINTABLE.length)];
  return out;
}

/** Add white Gaussian noise (Box-Muller, seeded) at the given SNR in dB. */
function addNoise(audio: Float32Array, snrDb: number, seed: number): Float32Array {
  let sumSq = 0;
  for (let i = 0; i < audio.length; i++) sumSq += audio[i] * audio[i];
  const noiseRms = Math.sqrt(sumSq / audio.length) / Math.pow(10, snrDb / 20);

  const rng = makeRng(seed);
  const out = new Float32Array(audio.length);
  for (let i = 0; i < audio.length; i++) {
    const u1 = Math.max(rng(), 1e-12);
    const u2 = rng();
    out[i] = audio[i] + Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * noiseRms;
  }
  return out;
}

/** Levenshtein distance between two number sequences (two-row DP). */
function editDistance(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let prev = new Array<number>(b.length + 1);
  let curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}

describe('Req 4.2: noise tolerance over 1,000 characters (slow)', () => {
  it(
    `character error rate ≤ 1% for ${CHAR_COUNT} random TTY characters at ${SNR_DB} dB SNR`,
    { timeout: 60_000 },
    () => {
      const text = randomTtyText(CHAR_COUNT, TEXT_SEED);
      const { codes: sent } = encodeText(text);
      const noisy = addNoise(modulate(sent, { sampleRate: SAMPLE_RATE }), SNR_DB, NOISE_SEED);

      const received: number[] = [];
      let framingErrors = 0;
      const demod = new Demodulator({ sampleRate: SAMPLE_RATE }, (e: DemodulatorEvent) => {
        if (e.type === 'char') received.push(e.code);
        if (e.type === 'framing-error') framingErrors++;
      });
      demod.push(noisy);

      const distance = editDistance(sent, received);
      const cer = distance / sent.length;

      console.log(
        `[noise-1000] ${CHAR_COUNT} chars, ${sent.length} codes sent, ${received.length} received, ` +
        `edit distance ${distance}, framing errors ${framingErrors}, ` +
        `CER ${(cer * 100).toFixed(2)}% (limit ${(MAX_CER * 100).toFixed(0)}%), ` +
        `textSeed 0x${TEXT_SEED.toString(16)}, noiseSeed 0x${NOISE_SEED.toString(16)}`,
      );

      expect(text.length).toBe(CHAR_COUNT);
      expect(cer, `CER ${(cer * 100).toFixed(2)}% exceeds 1%`).toBeLessThanOrEqual(MAX_CER);
    },
  );
});
