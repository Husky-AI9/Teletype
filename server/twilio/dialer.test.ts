import { describe, it, expect } from 'vitest';
import { placeCall, type CallTransport } from './dialer.js';
import { EmergencyNumberError, type GuardEvent } from '../guard/index.js';

const NOW = () => new Date('2026-11-06T12:00:00.000Z');

function mockTransport() {
  const calls: string[] = [];
  const transport: CallTransport = {
    placeCall: async (to) => { calls.push(to); return { callId: `call-${calls.length}` }; },
  };
  return { calls, transport };
}

describe('placeCall (the one outbound dialer)', () => {
  it('places ordinary calls through the injected transport', async () => {
    const { calls, transport } = mockTransport();
    const events: GuardEvent[] = [];
    await expect(placeCall({ to: '+1 415 555 2671', userId: 'u-1' }, { transport, log: e => events.push(e), now: NOW }))
      .resolves.toEqual({ callId: 'call-1' });
    expect(calls).toEqual(['+1 415 555 2671']);
    expect(events).toEqual([]);
  });

  it('refuses emergency numbers synchronously, before touching the transport (Req 1.3)', () => {
    for (const to of ['911', '+1 (911)', '9-1-1', 'NINE ONE ONE', '112', '999', '000', '1-911', 'triple nine']) {
      const { calls, transport } = mockTransport();
      expect(() => placeCall({ to, userId: 'u-1' }, { transport, log: () => {} }), to).toThrow(EmergencyNumberError);
      expect(calls, to).toEqual([]);
    }
  });

  it('logs one metadata-only dialer event, never the number (Req 4.1)', () => {
    const { transport } = mockTransport();
    const events: GuardEvent[] = [];
    expect(() => placeCall({ to: '+1 911', userId: 'u-5' }, { transport, log: e => events.push(e), now: NOW })).toThrow();
    expect(events).toEqual([
      { time: '2026-11-06T12:00:00.000Z', userId: 'u-5', channel: 'dialer', rule: 'emergency-number' },
    ]);
    expect(JSON.stringify(events)).not.toMatch(/911/);
  });

  it('the thrown error carries the instruction and no digits', () => {
    const { transport } = mockTransport();
    try {
      placeCall({ to: '911', userId: 'u-1' }, { transport, log: () => {} });
      expect.unreachable('placeCall should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(EmergencyNumberError);
      const e = err as EmergencyNumberError;
      expect(e.code).toBe('EMERGENCY_NUMBER');
      expect(e.instruction).toBe('FOR EMERGENCY HANG UP AND DIAL 911 NOW');
      expect(e.message).not.toMatch(/\d/);
    }
  });

  it('also refuses numbers added in config', () => {
    const { calls, transport } = mockTransport();
    expect(() => placeCall({ to: '101', userId: 'u-1' }, { transport, log: () => {}, config: { extraNumbers: ['101'] } }))
      .toThrow(EmergencyNumberError);
    expect(calls).toEqual([]);
  });

  it('config cannot make it allow a default number', () => {
    const { calls, transport } = mockTransport();
    const config = { extraNumbers: [], enabled: false, allowEmergency: true } as unknown as { extraNumbers: string[] };
    expect(() => placeCall({ to: '911', userId: 'u-1' }, { transport, log: () => {}, config })).toThrow(EmergencyNumberError);
    expect(calls).toEqual([]);
  });

  it('refuses a target it cannot check (fail safe, Req 3.3)', () => {
    const { calls, transport } = mockTransport();
    expect(() => placeCall({ to: undefined as unknown as string, userId: 'u-1' }, { transport, log: () => {} }))
      .toThrow(EmergencyNumberError);
    expect(calls).toEqual([]);
  });

  it('refuses even when the logger throws', () => {
    const { calls, transport } = mockTransport();
    expect(() => placeCall({ to: '911', userId: 'u-1' }, { transport, log: () => { throw new Error('log down'); } }))
      .toThrow(EmergencyNumberError);
    expect(calls).toEqual([]);
  });
});
