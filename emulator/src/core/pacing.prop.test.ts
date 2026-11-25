// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Demodulator, decodeCodes, type DemodulatorEvent } from '../../../server/modem/index.js';
import { pacedSegments, secondsPerChar } from './pacing';

const SR = 8000;
const letters = fc.array(fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZ '.split('')), { minLength: 2, maxLength: 12 })
  .map(a => a.join(''))
  .filter(s => s.trim().length > 0);

describe('pacing properties (Property 4, Req 15.4)', () => {
  it('for any text and 10–45 wpm, decoded text equals sent text and each character takes 60/(5·wpm) s within 5%', () => {
    fc.assert(
      fc.property(letters, fc.integer({ min: 10, max: 45 }), (text, wpm) => {
        const segs = pacedSegments(text, { wpm, profile: 'standard', sampleRate: SR, leadInMs: 150 });
        const codes: number[] = [];
        const times: number[] = [];
        let fed = 0;
        const demod = new Demodulator({ sampleRate: SR }, (e: DemodulatorEvent) => {
          if (e.type === 'char') { codes.push(e.code); times.push(fed / SR); }
        });
        for (const seg of segs) {
          for (let i = 0; i < seg.length; i += 16) {
            const chunk = seg.subarray(i, Math.min(i + 16, seg.length));
            fed += chunk.length;
            demod.push(chunk);
          }
        }
        demod.push(new Float32Array(SR / 5));
        expect(decodeCodes(codes), `${wpm} wpm: ${JSON.stringify(text)}`).toBe(text);

        // codes[0] is the initial LTRS; letters and spaces need no other shifts,
        // so every later code is one character frame.
        const per = secondsPerChar(wpm);
        for (let i = 2; i < times.length; i++) {
          const dt = times[i] - times[i - 1];
          expect(Math.abs(dt - per), `${wpm} wpm, char ${i}: ${dt.toFixed(4)} s vs ${per.toFixed(4)} s`).toBeLessThanOrEqual(per * 0.05);
        }
      }),
      { numRuns: 100, seed: 920 },
    );
  });
});
