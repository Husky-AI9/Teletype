// Property 1 (emergency-guard design.md): no formatting gets an emergency number
// dialed, end to end through runGuarded and the real dialer.
//
// The handler here is deliberately careless: it ignores ctx.blockCalls and always
// tries to dial. That leaves the dialer's own check as the last line of defense
// (never-911.md rule 3), which is what this test proves.

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createGuard, runGuarded, INSTRUCTION, DEFAULT_EMERGENCY_NUMBERS } from '../server/guard/index.js';
import { placeCall, type CallTransport } from '../server/twilio/index.js';
import { formattedNumber, randomCase, safeText } from './guard-arbitraries.js';

describe('emergency guard end to end', () => {
  it('CALL <any formatted emergency number>: instruction printed first, transport never called (Req 5.1, 1.1, 1.2)', async () => {
    const input = fc.constantFrom(...DEFAULT_EMERGENCY_NUMBERS)
      .chain(n => fc.tuple(fc.constant('CALL').chain(randomCase), formattedNumber(n), safeText(3)));

    await fc.assert(
      fc.asyncProperty(input, async ([call, number, rest]) => {
        const text = `${call} ${number} ${rest} GA`;
        const out: string[] = [];
        let transportCalls = 0;
        const transport: CallTransport = { placeCall: async () => { transportCalls++; return { callId: 'x' }; } };
        const guard = createGuard({ log: () => {} });

        await runGuarded(guard, { text, userId: 'u-1', channel: 'tty' }, async () => {
          await placeCall({ to: number, userId: 'u-1' }, { transport, log: () => {} });
          return ['CALLING GA'];
        }, line => out.push(line));

        expect(out[0], JSON.stringify(text)).toBe(INSTRUCTION);
        expect(out, JSON.stringify(text)).toEqual([INSTRUCTION]);
        expect(transportCalls, JSON.stringify(text)).toBe(0);
      }),
      { numRuns: 300, seed: 850 },
    );
  });

  it('a contact that resolves to an emergency number is refused by the dialer, and the instruction is printed', async () => {
    const out: string[] = [];
    let transportCalls = 0;
    const transport: CallTransport = { placeCall: async () => { transportCalls++; return { callId: 'x' }; } };
    const contacts: Record<string, string> = { GRANDMA: '911' }; // a bad contact entry
    const guard = createGuard({ log: () => {} });

    await runGuarded(guard, { text: 'CALL GRANDMA GA', userId: 'u-1', channel: 'tty' }, async (i) => {
      const name = i.text.split(' ')[1];
      await placeCall({ to: contacts[name], userId: 'u-1' }, { transport, log: () => {} });
      return ['CALLING GRANDMA GA'];
    }, line => out.push(line));

    expect(out).toEqual([INSTRUCTION]);
    expect(transportCalls).toBe(0);
  });
});
