// Baudot FSK modulator
// Produces linear PCM (Float32Array) from a sequence of 5-bit Baudot codes.
//
// Signal parameters (minimodem tdd, TIA-825-A):
//   Baud rate:    45.45 baud  (1/45.45 ≈ 22.002 ms per bit)
//   Mark (1):     1400 Hz  (idle, stop bits)
//   Space (0):    1800 Hz  (start bit)
//   Frame:        1 start bit (space), 5 data bits LSB-first, 2.0 stop bits (mark)
//   Phase:        continuous across bit boundaries (Req 3.4)
//
// Phase-continuous design
// =======================
// A single float 'phaseRad' accumulates angle in radians across the entire output
// without ever resetting.  Each sample n has angle:
//
//   phaseRad_n = phaseRad_{n-1} + 2π × freq_n / sampleRate
//
// Because phaseRad is never reset, consecutive samples satisfy
//   |sin(phaseRad_{n+1}) − sin(phaseRad_n)| ≤ |Δphase| ≤ 2π × maxFreq / sampleRate
// for the frequency of that bit, which is exactly the Req 3.4 bound.
//
// Sample counting
// ===============
// Bits have a non-integer sample count (sampleRate / 45.45 ≈ 176.00 at 8 kHz).
// We track a float 'floatPos' for the current write position.  For each bit we
// advance floatPos by samplesPerBitF and write samples from floor(previous) to
// floor(current), giving at least 1 sample per bit and never emitting 0 samples.

import type { ModulateOptions } from './types.js';

export type { ModulateOptions };

/** Baud rate for US TTY / TDD (TIA-825-A §4). */
export const BAUD_RATE = 45.45;

const TWO_PI = 2 * Math.PI;

/**
 * Modulate a sequence of 5-bit Baudot codes into linear PCM.
 *
 * @param codes      Array of 5-bit code values (0–31).
 * @param options    Signal parameters; all have defaults matching minimodem tdd.
 * @returns          Float32Array of linear PCM samples in the range [-1, 1].
 */
export function modulate(codes: Uint8Array | number[], options: ModulateOptions = {}): Float32Array {
  const sampleRate = options.sampleRate ?? 8000;
  const markHz    = options.markHz    ?? 1400;
  const spaceHz   = options.spaceHz   ?? 1800;
  const stopBits  = options.stopBits  ?? 2.0;
  const leadInMs  = options.leadInMs  ?? 150;

  const samplesPerBitF = sampleRate / BAUD_RATE;

  // --- Build the (frequency, bitDuration) schedule ---
  // Each entry is a [frequencyHz, durationInBits] pair.
  // Using durations-in-bits rather than durations-in-samples keeps the fractional
  // sample math centralised in one place below.
  const schedule: Array<[number, number]> = [];

  // Lead-in: enough mark bits to cover leadInMs
  const leadInBits = Math.ceil((leadInMs / 1000) * sampleRate / samplesPerBitF);
  schedule.push([markHz, leadInBits]);

  for (const code of codes) {
    schedule.push([spaceHz, 1]);       // start bit
    for (let bit = 0; bit < 5; bit++) {
      schedule.push([((code >> bit) & 1) ? markHz : spaceHz, 1]);
    }
    schedule.push([markHz, stopBits]); // stop bit(s), possibly fractional
  }

  // --- Count total samples ---
  // Accumulate float positions to get the exact integer sample count.
  let totalF = 0;
  for (const [, dur] of schedule) totalF += dur * samplesPerBitF;
  const totalSamples = Math.round(totalF);

  const output = new Float32Array(totalSamples);

  // --- Synthesise ---
  // phaseRad: single continuously-increasing phase accumulator (radians).
  // Never reset — this is what guarantees phase continuity.
  let phaseRad = 0.0;
  let floatPos = 0.0; // float sample-write position

  for (const [freq, durationBits] of schedule) {
    const segmentSamples = durationBits * samplesPerBitF;
    const startSample = Math.round(floatPos);
    const endSample   = Math.round(floatPos + segmentSamples);
    const phaseStep   = TWO_PI * freq / sampleRate;

    for (let i = startSample; i < endSample && i < output.length; i++) {
      output[i] = Math.sin(phaseRad);
      phaseRad += phaseStep;
    }

    // Advance by the exact float amount; the rounding above absorbs error.
    floatPos += segmentSamples;
  }

  return output;
}
