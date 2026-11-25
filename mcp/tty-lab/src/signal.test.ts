import { describe, it, expect } from 'vitest';
import { makeRng, addNoise, applyDrift, mix, rms } from './signal.js';

function tone(hz: number, seconds: number, sr = 8000): Float32Array {
  const out = new Float32Array(Math.round(seconds * sr));
  for (let i = 0; i < out.length; i++) out[i] = 0.5 * Math.sin((2 * Math.PI * hz * i) / sr);
  return out;
}
function crossings(x: Float32Array): number {
  let n = 0;
  for (let i = 1; i < x.length; i++) if ((x[i - 1] < 0) !== (x[i] < 0)) n++;
  return n;
}

describe('makeRng', () => {
  it('repeats exactly for the same seed and differs for another', () => {
    const a = makeRng(42), b = makeRng(42), c = makeRng(43);
    const sa = Array.from({ length: 5 }, a), sb = Array.from({ length: 5 }, b), sc = Array.from({ length: 5 }, c);
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
    sa.forEach((v) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); });
  });
});

describe('addNoise', () => {
  it('adds noise at the requested SNR (within 0.5 dB on a long signal)', () => {
    const clean = tone(1400, 4);
    for (const snr of [20, 10, 0, -5]) {
      const { samples } = addNoise(clean, snr, 7);
      const noise = samples.map((v, i) => v - clean[i]);
      const measured = 20 * Math.log10(rms(clean) / rms(noise));
      expect(Math.abs(measured - snr), `${snr} dB`).toBeLessThan(0.5);
    }
  });

  it('is deterministic for a seed', () => {
    const clean = tone(1800, 0.5);
    expect(addNoise(clean, 5, 1).samples).toEqual(addNoise(clean, 5, 1).samples);
    expect(addNoise(clean, 5, 1).samples).not.toEqual(addNoise(clean, 5, 2).samples);
  });

  it('counts samples that would clip a 16-bit file', () => {
    expect(addNoise(tone(1400, 1), 40, 3).clipped).toBe(0);
    expect(addNoise(tone(1400, 1), -10, 3).clipped).toBeGreaterThan(0);
  });
});

describe('applyDrift', () => {
  it('+2% shortens the signal by 2% and raises the tone by 2%', () => {
    const x = tone(1400, 2);
    const y = applyDrift(x, 2);
    expect(y.length / x.length).toBeCloseTo(1 / 1.02, 3);
    expect(crossings(y) / y.length / (crossings(x) / x.length)).toBeCloseTo(1.02, 2);
  });

  it('-3% lengthens the signal and lowers the tone', () => {
    const x = tone(1800, 2);
    const y = applyDrift(x, -3);
    expect(y.length / x.length).toBeCloseTo(1 / 0.97, 3);
    expect(crossings(y) / y.length / (crossings(x) / x.length)).toBeCloseTo(0.97, 2);
  });

  it('0% returns the same samples', () => {
    const x = tone(1400, 0.1);
    expect(applyDrift(x, 0)).toEqual(x);
  });
});

describe('mix', () => {
  it('adds B into A at the offset and runs to the end of the later signal', () => {
    const a = new Float32Array([0.1, 0.1, 0.1, 0.1]);
    const b = new Float32Array([0.2, 0.2, 0.2]);
    const { samples, normalized } = mix(a, b, 2);
    expect(Array.from(samples).map((v) => +v.toFixed(3))).toEqual([0.1, 0.1, 0.3, 0.3, 0.2]);
    expect(normalized).toBe(false);
  });

  it('scales the whole mix down to a peak of 1 when it would clip', () => {
    const { samples, normalized } = mix(new Float32Array([0.8, -0.8]), new Float32Array([0.8, 0.4]), 0);
    expect(normalized).toBe(true);
    expect(Math.max(...Array.from(samples, Math.abs))).toBeCloseTo(1, 6);
    expect(samples[1] / samples[0]).toBeCloseTo(-0.4 / 1.6, 6);
  });
});
