// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { Resampler } from './resampler';

export function tone(hz: number, seconds: number, sr: number, amp = 0.5): Float32Array {
  const out = new Float32Array(Math.round(seconds * sr));
  for (let i = 0; i < out.length; i++) out[i] = amp * Math.sin((2 * Math.PI * hz * i) / sr);
  return out;
}
function rms(x: Float32Array, from = 0): number {
  let s = 0;
  for (let i = from; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, x.length - from));
}

describe('Resampler', () => {
  it('copies when the rates are equal', () => {
    const r = new Resampler(8000);
    const x = tone(1400, 0.1, 8000);
    expect(r.push(x)).toEqual(x);
  });

  it('makes one output sample per 6 input samples at 48 kHz (and 44.1/8 at 44.1 kHz)', () => {
    expect(new Resampler(48000).push(new Float32Array(48000)).length).toBe(8000);
    const n = new Resampler(44100).push(new Float32Array(44100)).length;
    expect(Math.abs(n - 8000)).toBeLessThanOrEqual(1);
  });

  it('keeps DC and the TTY tones at full level', () => {
    const dc = new Resampler(48000).push(new Float32Array(48000).fill(0.25));
    expect(dc[dc.length - 1]).toBeCloseTo(0.25, 3);
    for (const hz of [1400, 1800]) {
      const y = new Resampler(48000).push(tone(hz, 1, 48000));
      expect(rms(y, 400) / (0.5 / Math.SQRT2)).toBeGreaterThan(0.97);
    }
  });

  it('removes what would alias: a 6 kHz tone at 48 kHz comes out at least 40 dB down', () => {
    for (const sr of [44100, 48000]) {
      const y = new Resampler(sr).push(tone(6000, 1, sr));
      const db = 20 * Math.log10(rms(y, 400) / (0.5 / Math.SQRT2));
      expect(db, `${sr} Hz`).toBeLessThan(-40);
    }
  });

  it('rejects a non-positive or non-finite rate', () => {
    expect(() => new Resampler(0)).toThrow();
    expect(() => new Resampler(Number.NaN)).toThrow();
  });
});
