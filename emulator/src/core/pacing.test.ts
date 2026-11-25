// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { Demodulator, decodeCodes, createDecoder, type DemodulatorEvent } from '../../../server/modem/index.js';
import { BAUD_RATE as MODEM_BAUD_RATE } from '../../../server/modem/modulator.js';
import { pacedSegments, stopBitsFor, secondsPerChar, fadeEdges, FADE_MS, BRAILLE_PAUSE_MS, BAUD_RATE } from './pacing';

const SR = 8000;

/** Decode segments offline; returns the text and the time (s) of each decoded character (not shift codes). */
function decode(segments: Float32Array[], sr = SR) {
  const codes: number[] = [];
  const times: number[] = [];
  let fed = 0;
  const decoder = createDecoder();
  const demod = new Demodulator({ sampleRate: sr }, (e: DemodulatorEvent) => {
    if (e.type !== 'char') return;
    codes.push(e.code);
    for (const _ of decoder.push([e.code])) times.push(fed / sr);
  });
  const all = segments.flatMap(s => [s]);
  for (const seg of all) {
    for (let i = 0; i < seg.length; i += 16) {
      const chunk = seg.subarray(i, Math.min(i + 16, seg.length));
      fed += chunk.length;
      demod.push(chunk);
    }
  }
  demod.push(new Float32Array(Math.round(sr * 0.2))); // let the last frame finish
  return { text: decodeCodes(codes), codes, times };
}

describe('pacing', () => {
  it("uses the modem's baud rate", () => {
    expect(BAUD_RATE).toBe(MODEM_BAUD_RATE);
  });

  it('stop bits stretch each character to 60 / (5 × wpm) seconds', () => {
    expect(secondsPerChar(25)).toBeCloseTo(0.48, 10);
    expect(secondsPerChar(10)).toBeCloseTo(1.2, 10);
    expect(secondsPerChar(45)).toBeCloseTo(60 / 225, 10);
    for (const wpm of [10, 25, 45]) {
      expect((6 + stopBitsFor(wpm)) / 45.45).toBeCloseTo(secondsPerChar(wpm), 10);
    }
    expect(stopBitsFor(45)).toBeGreaterThanOrEqual(2);
  });

  it('paced audio decodes back to the text, word for word', () => {
    const text = 'HI GRAN! ALL GOOD HERE. COMING SUNDAY? GA\n';
    const segs = pacedSegments(text, { wpm: 45, profile: 'standard', sampleRate: SR, leadInMs: 150 });
    expect(segs).toHaveLength(1);
    expect(decode(segs).text).toBe(text.replace('\n', '\r\n'));
  });

  it('characters arrive at the chosen speed (25 wpm: 480 ms each)', () => {
    const segs = pacedSegments('ABCDEFGH', { wpm: 25, profile: 'standard', sampleRate: SR, leadInMs: 150 });
    const { times } = decode(segs);
    for (let i = 1; i < times.length; i++) {
      expect(Math.abs(times[i] - times[i - 1] - 0.48)).toBeLessThan(0.48 * 0.05);
    }
  });

  it('Braille prints at 15 wpm and splits after . ! ? with a 900 ms pause', () => {
    const text = 'YES. OK! WHY? FINE';
    const segs = pacedSegments(text, { wpm: 40, profile: 'braille', sampleRate: SR, leadInMs: 150 });
    expect(segs).toHaveLength(4);
    const { text: decoded, times } = decode(segs);
    expect(decoded).toBe(text);
    const per = secondsPerChar(15);
    // the gap after "YES." includes the pause
    const gapAfterYes = times[4] - times[3];
    expect(gapAfterYes).toBeGreaterThan(per + BRAILLE_PAUSE_MS / 1000 - 0.05);
    expect(Math.abs(times[1] - times[0] - per)).toBeLessThan(per * 0.05);
  });

  it('each segment fades in and out over 5 ms, inside mark', () => {
    const segs = pacedSegments('HI', { wpm: 25, profile: 'standard', sampleRate: SR, leadInMs: 1 });
    const s = segs[0];
    const n = Math.round(FADE_MS / 1000 * SR);
    expect(s[0]).toBe(0);
    expect(Math.abs(s[s.length - 1])).toBeLessThan(1e-6);
    let peakInside = 0;
    for (let i = n; i < s.length - n; i++) peakInside = Math.max(peakInside, Math.abs(s[i]));
    expect(peakInside).toBeGreaterThan(0.9);
  });

  it('fadeEdges leaves the middle of the signal untouched', () => {
    const x = new Float32Array(1000).fill(1);
    const y = fadeEdges(x, SR);
    expect(y[500]).toBe(1);
    expect(y[0]).toBe(0);
    expect(x[0]).toBe(1); // input is not modified
  });
});
