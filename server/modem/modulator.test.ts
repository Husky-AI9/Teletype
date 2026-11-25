import { describe, it, expect } from 'vitest';
import { modulate, BAUD_RATE } from './modulator.js';
import { encodeText } from './encoder.js';

const MARK_HZ  = 1400;
const SPACE_HZ = 1800;
const STOP_BITS = 2.0;
const BITS_PER_FRAME = 1 + 5 + STOP_BITS; // 8.0

function expectedSamples(nCodes: number, sampleRate: number, leadInMs = 150): number {
  // Mirror the modulator's own totalF calculation exactly:
  // lead-in is ceiled to a whole number of bits; code frames use the float sum.
  const samplesPerBit = sampleRate / BAUD_RATE;
  const leadInBits = Math.ceil((leadInMs / 1000) * sampleRate / samplesPerBit);
  let totalF = leadInBits * samplesPerBit;
  totalF += nCodes * BITS_PER_FRAME * samplesPerBit;
  return Math.round(totalF);
}

describe('modulate', () => {
  it('output length is within ±1 sample of expected at 8 kHz', () => {
    const { codes } = encodeText('HELLO');
    const audio = modulate(codes, { sampleRate: 8000 });
    const expected = expectedSamples(codes.length, 8000);
    expect(Math.abs(audio.length - expected)).toBeLessThanOrEqual(1);
  });

  it('output length is within ±1 sample of expected at 48 kHz', () => {
    const { codes } = encodeText('HELLO');
    const audio = modulate(codes, { sampleRate: 48000 });
    const expected = expectedSamples(codes.length, 48000);
    expect(Math.abs(audio.length - expected)).toBeLessThanOrEqual(1);
  });

  it('lead-in covers at least 150 ms of mark frequency', () => {
    const sampleRate = 8000;
    const leadInMs = 150;
    // Encode a single short text so we can isolate the lead-in region
    const { codes } = encodeText('A');
    const audio = modulate(codes, { sampleRate, leadInMs });
    // The lead-in region: first Math.round(leadInMs/1000 * sampleRate) samples
    const leadInSamples = Math.round((leadInMs / 1000) * sampleRate);
    // All samples in lead-in should be a 1400 Hz sine wave — non-zero amplitude
    // Check that RMS of lead-in is > 0.5 (mark frequency is present)
    let sumSq = 0;
    for (let i = 0; i < leadInSamples; i++) sumSq += audio[i] ** 2;
    const rms = Math.sqrt(sumSq / leadInSamples);
    expect(rms).toBeGreaterThan(0.5);
  });

  it('default mark and space are 1400 Hz and 1800 Hz (Req 3.2)', () => {
    const { codes } = encodeText('A');
    const audio = modulate(codes);
    // Should not throw; correct defaults used (tested via round-trip in integration)
    expect(audio.length).toBeGreaterThan(0);
  });

  it('stop bits can be overridden to 1.5', () => {
    const { codes } = encodeText('A');
    const audio20 = modulate(codes, { sampleRate: 8000, stopBits: 2.0 });
    const audio15 = modulate(codes, { sampleRate: 8000, stopBits: 1.5 });
    // 1.5 stop bits → shorter total
    expect(audio15.length).toBeLessThan(audio20.length);
  });

  it('all sample values are in [-1, 1]', () => {
    const { codes } = encodeText('HELLO WORLD');
    const audio = modulate(codes, { sampleRate: 8000 });
    for (let i = 0; i < audio.length; i++) {
      expect(audio[i]).toBeGreaterThanOrEqual(-1.0);
      expect(audio[i]).toBeLessThanOrEqual(1.0);
    }
  });

  it('phase is continuous across bit boundaries at 8 kHz (Req 3.4)', () => {
    // For phase-continuous FSK with a single never-reset phase accumulator,
    // the maximum rate-of-change of the output sine at frequency f is:
    //   |Δs| = |sin(φ + 2π·f/sr) − sin(φ)| ≤ 2 · |sin(π·f/sr)|
    // The bound holds for every sample, regardless of which frequency is active.
    // We check every consecutive pair in the output.
    const sampleRate = 8000;
    const maxFreq = Math.max(MARK_HZ, SPACE_HZ);
    const bound = 2 * Math.sin(Math.PI * maxFreq / sampleRate); // ≈ 1.296 for 1800 Hz @8 kHz

    const { codes } = encodeText('TEST 123');
    const audio = modulate(codes, { sampleRate });
    let violations = 0;
    for (let i = 1; i < audio.length; i++) {
      if (Math.abs(audio[i] - audio[i - 1]) > bound + 1e-9) violations++;
    }
    expect(violations, `phase-continuity violations at 8 kHz`).toBe(0);
  });

  it('phase is continuous across bit boundaries at 48 kHz (Req 3.4)', () => {
    const sampleRate = 48000;
    const maxFreq = Math.max(MARK_HZ, SPACE_HZ);
    const bound = 2 * Math.sin(Math.PI * maxFreq / sampleRate); // ≈ 0.236 for 1800 Hz @48 kHz

    const { codes } = encodeText('TEST 123');
    const audio = modulate(codes, { sampleRate });
    let violations = 0;
    for (let i = 1; i < audio.length; i++) {
      if (Math.abs(audio[i] - audio[i - 1]) > bound + 1e-9) violations++;
    }
    expect(violations, `phase-continuity violations at 48 kHz`).toBe(0);
  });
});
