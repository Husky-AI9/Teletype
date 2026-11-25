// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { encodeText, decodeCodes } from '../../../server/modem/index.js';
import { TTY_CHARSET } from '../../../server/modem/table.js';
import { FakeClock, silentSink } from './clock';
import { Line, type LineEvent } from './line';
import { TurnEncoder } from './turnEncoder';
import { typedSegment } from './pacing';

const SR = 8000;
const PRINTABLE = [...TTY_CHARSET].filter(c => c !== '\r' && c !== '\n').sort();
const keystrokes = fc.array(
  fc.tuple(fc.constantFrom(...PRINTABLE), fc.integer({ min: 0, max: 600 })),
  { minLength: 1, maxLength: 16 },
);

describe('line properties (Property 1, Req 15.1)', () => {
  it('a turn typed one keystroke at a time, with random gaps, decodes to decodeCodes(encodeText(turn))', () => {
    fc.assert(
      fc.property(keystrokes, (keys) => {
        const clock = new FakeClock();
        let decoded = '';
        const line = new Line({ clock, sink: silentSink, sampleRate: SR, onEvent: (e: LineEvent) => {
          if (e.type === 'char') decoded += e.text;
        } });
        const enc = new TurnEncoder();
        let turn = '';
        let n = 0;
        for (const [ch, gapMs] of keys) {
          turn += ch;
          const { codes } = enc.append(ch);
          if (codes.length > 0) line.send({ id: `k${n++}`, speaker: 'YOU', segments: [typedSegment(codes, SR, 1)] });
          clock.advance(gapMs);
        }
        const rest = enc.flush();
        if (rest.length > 0) line.send({ id: 'end', speaker: 'YOU', segments: [typedSegment(rest, SR, 1)] });
        clock.advance(keys.length * 400 + 2000);
        expect(decoded, JSON.stringify(turn)).toBe(decodeCodes(encodeText(turn).codes));
        line.dispose();
      }),
      { numRuns: 100, seed: 930 },
    );
  });
});
