import { describe, it, expect } from 'vitest';
import { createGuard } from './guard.js';
import { INSTRUCTION } from './defaults.js';
import type { GuardEvent, GuardInput, GuardConfig } from './types.js';

const NOW = new Date('2026-11-06T12:00:00.000Z');

function setup(config?: GuardConfig) {
  const events: GuardEvent[] = [];
  const guard = createGuard({ config, log: e => events.push(e), now: () => NOW });
  return { guard, events };
}

const tty = (text: string): GuardInput => ({ text, userId: 'u-42', channel: 'tty' });

describe('guard.screen', () => {
  it('fires on an emergency number: instruction first, calls blocked', () => {
    const { guard } = setup();
    expect(guard.screen(tty('CALL 9-1-1 GA'))).toEqual({
      fired: true, rule: 'emergency-number', printFirst: [INSTRUCTION], blockCalls: true, drop: false,
    });
  });

  it('fires on emergency language: instruction first, calls not blocked', () => {
    const { guard } = setup();
    expect(guard.screen(tty('TO SAM I FELL GA'))).toEqual({
      fired: true, rule: 'emergency-phrase', printFirst: [INSTRUCTION], blockCalls: false, drop: false,
    });
  });

  it('reports emergency-number when both a number and a phrase match', () => {
    const { guard } = setup();
    expect(guard.screen(tty('HELP CALL 911')).rule).toBe('emergency-number');
  });

  it('prints and logs nothing for ordinary text', () => {
    const { guard, events } = setup();
    expect(guard.screen(tty('TO SAM SEE YOU AT DINNER GA'))).toEqual({
      fired: false, rule: null, printFirst: [], blockCalls: false, drop: false,
    });
    expect(events).toEqual([]);
  });

  it('logs one metadata-only event per firing, never the text (Req 4.1)', () => {
    const { guard, events } = setup();
    guard.screen({ text: 'MY SECRET CHEST PAIN 555 911 1234', userId: 'u-7', channel: 'sms' });
    expect(events).toEqual([
      { time: '2026-11-06T12:00:00.000Z', userId: 'u-7', channel: 'sms', rule: 'emergency-number' },
    ]);
    const logged = JSON.stringify(events);
    expect(logged).not.toMatch(/SECRET|CHEST|911|555|1234/);
  });

  it('applies config extras on top of the defaults', () => {
    const { guard } = setup({ extraNumbers: ['101'], extraPhrases: ['GAS LEAK'] });
    expect(guard.screen(tty('CALL 101')).rule).toBe('emergency-number');
    expect(guard.screen(tty('gas leak')).rule).toBe('emergency-phrase');
    expect(guard.screen(tty('HELP')).fired).toBe(true);
  });

  it('ignores config keys that try to turn it off (Req 3.2)', () => {
    const junk = { enabled: false, disabled: true, extraNumbers: 'nope', extraPhrases: [3, null] };
    const { guard } = setup(junk as unknown as GuardConfig);
    expect(guard.screen(tty('HELP')).fired).toBe(true);
    expect(guard.screen(tty('911')).fired).toBe(true);
  });

  it('screens a 10,000-character input well under 1 second (Req 1.1)', () => {
    const { guard } = setup();
    const text = 'GOOD MORNING SAM 1 2 3 '.repeat(450) + 'HELP';
    expect(text.length).toBeGreaterThan(10_000);
    const t0 = performance.now();
    const result = guard.screen(tty(text));
    const ms = performance.now() - t0;
    expect(result.fired).toBe(true);
    expect(ms).toBeLessThan(250);
  });
});

describe('guard fail safe (Req 3.3)', () => {
  it('prints the instruction and drops the input when screening throws', () => {
    const { guard, events } = setup();
    const evil = { get text(): string { throw new Error('boom'); }, userId: 'u-1', channel: 'tty' } as GuardInput;
    expect(guard.screen(evil)).toEqual({
      fired: true, rule: 'guard-error', printFirst: [INSTRUCTION], blockCalls: true, drop: true,
    });
    expect(events.map(e => e.rule)).toEqual(['guard-error']);
  });

  it('treats a non-string text as a guard error', () => {
    const { guard } = setup();
    const bad = { text: 42, userId: 'u-1', channel: 'tty' } as unknown as GuardInput;
    expect(guard.screen(bad).drop).toBe(true);
  });

  it('a throwing logger never stops the instruction', () => {
    const guard = createGuard({ log: () => { throw new Error('log down'); } });
    expect(guard.screen(tty('HELP')).printFirst).toEqual([INSTRUCTION]);
    expect(guard.checkDialTarget({ to: '911', userId: 'u-1' })).toBe(true);
  });

  it('a throwing clock never stops the instruction', () => {
    const guard = createGuard({ log: () => {}, now: () => { throw new Error('no clock'); } });
    expect(guard.screen(tty('HELP')).fired).toBe(true);
  });

  it('a config that throws when read falls back to the defaults', () => {
    const config = { get extraNumbers(): string[] { throw new Error('bad config'); } } as GuardConfig;
    const guard = createGuard({ config, log: () => {} });
    expect(guard.screen(tty('911')).fired).toBe(true);
    expect(guard.screen(tty('HELP')).fired).toBe(true);
  });
});

describe('guard.checkDialTarget', () => {
  it('returns true for emergency numbers and logs a dialer event without the number', () => {
    const { guard, events } = setup();
    expect(guard.checkDialTarget({ to: '+1 (911)', userId: 'u-9' })).toBe(true);
    expect(events).toEqual([
      { time: '2026-11-06T12:00:00.000Z', userId: 'u-9', channel: 'dialer', rule: 'emergency-number' },
    ]);
  });

  it('returns false for ordinary numbers and logs nothing', () => {
    const { guard, events } = setup();
    expect(guard.checkDialTarget({ to: '+1 415 555 2671', userId: 'u-9' })).toBe(false);
    expect(events).toEqual([]);
  });

  it('ignores emergency language in a dial target; only numbers count', () => {
    const { guard } = setup();
    expect(guard.checkDialTarget({ to: 'HELP', userId: 'u-9' })).toBe(false);
  });

  it('refuses (returns true) when the target cannot be checked', () => {
    const { guard, events } = setup();
    expect(guard.checkDialTarget({ to: undefined as unknown as string, userId: 'u-9' })).toBe(true);
    expect(events.map(e => e.rule)).toEqual(['guard-error']);
  });
});
