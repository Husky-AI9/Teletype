import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { placeCall, type CallTransport } from './dialer.js';
import { EmergencyNumberError, DEFAULT_EMERGENCY_NUMBERS } from '../guard/index.js';
import { formattedNumber } from '../../tests/guard-arbitraries.js';

describe('dialer properties', () => {
  it('any emergency number in any formatting, from any caller, throws and never reaches the transport (Req 5.5)', () => {
    const target = fc.constantFrom(...DEFAULT_EMERGENCY_NUMBERS).chain(formattedNumber);
    const userId = fc.string({ maxLength: 16 });
    fc.assert(
      fc.property(target, userId, (to, uid) => {
        let transportCalls = 0;
        const transport: CallTransport = { placeCall: async () => { transportCalls++; return { callId: 'x' }; } };
        expect(() => placeCall({ to, userId: uid }, { transport, log: () => {} }), JSON.stringify(to))
          .toThrow(EmergencyNumberError);
        expect(transportCalls).toBe(0);
      }),
      { numRuns: 300, seed: 840 },
    );
  });
});
