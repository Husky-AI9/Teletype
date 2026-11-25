import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { encodeWav, decodeWav } from './wav.js';

// ─── Header structure checks ──────────────────────────────────────────────────

describe('encodeWav — header', () => {
  it('starts with RIFF/WAVE signature', () => {
    const wav = encodeWav(new Float32Array(16), 8000);
    const dec = new TextDecoder();
    expect(dec.decode(wav.slice(0, 4))).toBe('RIFF');
    expect(dec.decode(wav.slice(8, 12))).toBe('WAVE');
  });

  it('fmt sub-chunk is at offset 12 with id "fmt "', () => {
    const wav = encodeWav(new Float32Array(8), 8000);
    const dec = new TextDecoder();
    expect(dec.decode(wav.slice(12, 16))).toBe('fmt ');
  });

  it('fmt sub-chunk size is 16 (PCM)', () => {
    const wav = encodeWav(new Float32Array(8), 8000);
    const view = new DataView(wav.buffer);
    expect(view.getUint32(16, true)).toBe(16);
  });

  it('AudioFormat field is 1 (PCM)', () => {
    const wav = encodeWav(new Float32Array(8), 8000);
    const view = new DataView(wav.buffer);
    expect(view.getUint16(20, true)).toBe(1);
  });

  it('NumChannels field is 1 (mono)', () => {
    const wav = encodeWav(new Float32Array(8), 8000);
    const view = new DataView(wav.buffer);
    expect(view.getUint16(22, true)).toBe(1);
  });

  it('SampleRate field matches the argument', () => {
    for (const sr of [8000, 48000, 22050]) {
      const wav  = encodeWav(new Float32Array(4), sr);
      const view = new DataView(wav.buffer);
      expect(view.getUint32(24, true), `sr=${sr}`).toBe(sr);
    }
  });

  it('BitsPerSample field is 16', () => {
    const wav  = encodeWav(new Float32Array(4), 8000);
    const view = new DataView(wav.buffer);
    expect(view.getUint16(34, true)).toBe(16);
  });

  it('total file length is header (44) + 2 × numSamples', () => {
    const n   = 100;
    const wav = encodeWav(new Float32Array(n), 8000);
    expect(wav.length).toBe(44 + 2 * n);
  });

  it('RIFF ChunkSize field equals fileLength − 8', () => {
    const n   = 64;
    const wav = encodeWav(new Float32Array(n), 8000);
    const view = new DataView(wav.buffer);
    expect(view.getUint32(4, true)).toBe(wav.length - 8);
  });

  it('data sub-chunk size field equals 2 × numSamples', () => {
    const n   = 32;
    const wav = encodeWav(new Float32Array(n), 8000);
    const view = new DataView(wav.buffer);
    expect(view.getUint32(40, true)).toBe(n * 2);
  });
});

// ─── decodeWav error cases ────────────────────────────────────────────────────

describe('decodeWav — validation', () => {
  it('throws on non-RIFF input', () => {
    expect(() => decodeWav(new Uint8Array([0, 1, 2, 3]))).toThrow(/RIFF/);
  });

  it('throws on RIFF non-WAVE input', () => {
    const b = new Uint8Array(12);
    b.set(new TextEncoder().encode('RIFF'), 0);
    b.set(new TextEncoder().encode('AIFF'), 8);
    expect(() => decodeWav(b)).toThrow(/WAVE/);
  });
});

// ─── Round-trip property ─────────────────────────────────────────────────────

describe('WAV round-trip property', () => {
  it('encodeWav → decodeWav preserves sample count and sample rate', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 512 }),
        fc.constantFrom(8000, 48000, 22050),
        (n, sr) => {
          const original = new Float32Array(n);
          const { samples, sampleRate } = decodeWav(encodeWav(original, sr));
          expect(samples.length).toBe(n);
          expect(sampleRate).toBe(sr);
        },
      ),
      { numRuns: 100, seed: 500 },
    );
  });

  it('encodeWav → decodeWav reconstructs samples within 16-bit quantization error', () => {
    // Max quantization error for 16-bit PCM is 1/32767 ≈ 3.05e-5.
    fc.assert(
      fc.property(
        fc.array(fc.float({ min: -1, max: 1, noNaN: true }), { minLength: 1, maxLength: 64 }),
        (rawSamples) => {
          const original = new Float32Array(rawSamples);
          const { samples } = decodeWav(encodeWav(original, 8000));
          for (let i = 0; i < original.length; i++) {
            expect(
              Math.abs(samples[i] - original[i]),
              `sample[${i}]: original=${original[i]}, decoded=${samples[i]}`,
            ).toBeLessThanOrEqual(2 / 32767);
          }
        },
      ),
      { numRuns: 100, seed: 501 },
    );
  });

  it('silence (all zeros) survives the round trip exactly', () => {
    const silence = new Float32Array(256);
    const { samples } = decodeWav(encodeWav(silence, 8000));
    for (const s of samples) expect(s).toBe(0);
  });
});
