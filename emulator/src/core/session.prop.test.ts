// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { INSTRUCTION, DEFAULT_EMERGENCY_NUMBERS, DEFAULT_EMERGENCY_PHRASES } from '../../../server/guard/index.js';
import { formattedNumber, safeText, SAFE_WORDS } from '../../../tests/guard-arbitraries.js';
import { FakeClock, silentSink } from './clock';
import { createSession } from './session';
import { DEFAULT_SETTINGS } from './settings';

const SR = 8000;

function harness() {
  const clock = new FakeClock();
  const dialed: string[] = [];
  const session = createSession({
    clock, sink: silentSink, sampleRate: SR,
    settings: () => ({ ...DEFAULT_SETTINGS, wpm: 45 }),
    onDial: (to) => dialed.push(to),
  });
  const run = async (seconds: number) => {
    for (let ms = 0; ms < seconds * 1000; ms += 100) {
      clock.advance(Math.min(100, seconds * 1000 - ms));
      for (let i = 0; i < 20; i++) await Promise.resolve(); // let pending promise chains settle
    }
  };
  return { session, dialed, run };
}

/** Tape lines a TTY prints for a Sam message: verbatim, uppercase, split at line breaks. */
const tapeLinesFor = (s: string) => `${s.trim()} GA`.toUpperCase().split('\n');

const emergencyTurn = fc.oneof(
  fc.tuple(fc.constantFrom('CALL', 'TO SAM', 'NOTE'), fc.constantFrom(...DEFAULT_EMERGENCY_NUMBERS).chain(formattedNumber))
    .map(([pre, n]) => `${pre} ${n}`),
  fc.tuple(safeText(3), fc.constantFrom(...DEFAULT_EMERGENCY_PHRASES), safeText(3))
    .map(([a, p, b]) => `${a} ${p} ${b}`.trim()),
);

describe('session properties', () => {
  it('Property 3 (guard first): any turn with an emergency number or phrase shows the banner and prints the instruction at once; nothing is dialed', async () => {
    await fc.assert(
      fc.asyncProperty(emergencyTurn, async (turn) => {
        const { session, dialed, run } = harness();
        for (const ch of turn) session.type(ch);
        const before = session.getState().tape.length;
        session.endTurn();
        const s = session.getState();
        expect(s.banner, turn).toBe(true);
        expect(s.tape.slice(before)[0]?.text, turn).toBe(INSTRUCTION);
        await run(12);
        const others = session.getState().tape.filter(l => l.speaker !== 'YOU');
        expect(others[0]?.text, turn).toBe(INSTRUCTION);
        expect(dialed, turn).toEqual([]);
        session.dispose();
      }),
      { numRuns: 60, seed: 940 },
    );
  });

  it('Property 5 (nothing lost): every line sent appears on the tape exactly once, in order', async () => {
    const op = fc.oneof(
      safeText(4, 1).map(t => ({ kind: 'sam' as const, text: t })),
      fc.array(fc.constantFrom(...SAFE_WORDS.filter(w => !['TO', 'CALL', 'SK', 'GA'].includes(w))), { minLength: 1, maxLength: 3 })
        .map(ws => ({ kind: 'turn' as const, text: `NOTE ${ws.join(' ')}` })),
    );
    await fc.assert(
      fc.asyncProperty(fc.array(op, { minLength: 1, maxLength: 3 }), async (ops) => {
        const { session, run } = harness();
        const expectedSam: string[] = [];
        const expectedYou: string[] = [];
        for (const o of ops) {
          if (o.kind === 'sam') {
            session.samSends(o.text);
            expectedSam.push(...tapeLinesFor(o.text));
          } else {
            for (const ch of o.text) session.type(ch);
            session.endTurn();
            expectedYou.push(`${o.text} GA`);
          }
          await run(1);
        }
        // Each op prints at most ~40 characters at 45 wpm (~11 s); allow 20 s each.
        await run(20 * ops.length + 10);
        const tape = session.getState().tape;
        expect(tape.every(l => l.complete)).toBe(true);
        expect(tape.filter(l => l.speaker === 'SAM · SMS').map(l => l.text)).toEqual(expectedSam);
        expect(tape.filter(l => l.speaker === 'YOU').map(l => l.text)).toEqual(expectedYou);
        expect(tape.filter(l => l.speaker === 'TELETYPE')).toHaveLength(expectedYou.length);
        session.dispose();
      }),
      { numRuns: 30, seed: 941 },
    );
  });
});
