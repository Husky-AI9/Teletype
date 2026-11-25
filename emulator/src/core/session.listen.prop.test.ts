// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { encodeText, modulate } from '../../../server/modem/index.js';
import { FakeClock, silentSink } from './clock';
import { createSession } from './session';
import { DEFAULT_SETTINGS } from './settings';

const MIC_RATE = 16000;
const BLOCK = 128;
// What the microphone hears while this device sends: tones, as an echo would be.
const ECHO = modulate(encodeText('THIS IS MY OWN ECHO AND MUST NOT PRINT ').codes, { sampleRate: MIC_RATE, leadInMs: 50 });

type Step = { kind: 'type'; ch: string } | { kind: 'enter' } | { kind: 'sam' } | { kind: 'wait'; ms: number };
const step: fc.Arbitrary<Step> = fc.oneof(
  fc.record({ kind: fc.constant('type' as const), ch: fc.constantFrom('A', 'B', '1', ' ') }),
  fc.constant({ kind: 'enter' as const }),
  fc.constant({ kind: 'sam' as const }),
  fc.record({ kind: fc.constant('wait' as const), ms: fc.integer({ min: 0, max: 3000 }) }),
);

let echoBlocksFed = 0;

describe('Listen mode properties', () => {
  it('Property 4: with "Hear my own tones" off, nothing heard while this device sends is ever printed', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 12 }), async (steps) => {
        const clock = new FakeClock();
        const session = createSession({
          clock, sink: silentSink, sampleRate: 8000,
          settings: () => ({ ...DEFAULT_SETTINGS, wpm: 45 }),
          now: () => new Date(2026, 10, 7, 9, 30),
        });
        session.listenStarting();
        session.listenStarted(MIC_RATE);
        let echoAt = 0;
        // Each microphone block: if the session is paused (this device sending), the room
        // carries this device's tones; otherwise it is silent.
        const advance = async (ms: number) => {
          const blocks = Math.ceil((ms / 1000) * MIC_RATE / BLOCK);
          for (let b = 0; b < blocks; b++) {
            session.micAudio(new Float32Array(0)); // update the paused state for this moment
            let block: Float32Array;
            if (session.getState().listen.paused) {
              block = new Float32Array(BLOCK);
              for (let i = 0; i < BLOCK; i++) block[i] = ECHO[(echoAt + i) % ECHO.length];
              echoAt += BLOCK;
            } else {
              block = new Float32Array(BLOCK);
            }
            session.micAudio(block);
            clock.advance((BLOCK / MIC_RATE) * 1000);
            if (b % 8 === 0) for (let i = 0; i < 5; i++) await Promise.resolve();
          }
        };
        for (const s of steps) {
          if (s.kind === 'type') session.type(s.ch);
          else if (s.kind === 'enter') session.endTurn();
          else if (s.kind === 'sam') session.samSends('OK');
          await advance(s.kind === 'wait' ? s.ms : 100);
        }
        await advance(15000);
        echoBlocksFed += echoAt / BLOCK;
        const heard = session.getState().tape.filter((l) => l.speaker === 'HEARD BY MIC');
        expect(heard).toEqual([]);
        session.dispose();
      }),
      { seed: 300, numRuns: 20 },
    );
    // Not vacuous: the runs did put this device's own tones into the microphone.
    expect(echoBlocksFed).toBeGreaterThan(1000);
  }, 60_000);
});
