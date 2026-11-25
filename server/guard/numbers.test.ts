import { describe, it, expect } from 'vitest';
import { tokenize } from './normalize.js';
import { emergencyNumberSet, containsEmergencyNumber } from './numbers.js';

const DEFAULTS = emergencyNumberSet();
const hits = (text: string, set = DEFAULTS) => containsEmergencyNumber(tokenize(text), set);

describe('emergency numbers (defaults 911, 112, 999, 000)', () => {
  it('finds each default written plainly', () => {
    for (const n of ['911', '112', '999', '000']) expect(hits(n), n).toBe(true);
  });

  it('finds 911 in common formattings (Req 1.2)', () => {
    for (const s of [
      '9-1-1', '9.1.1', '9 1 1', '(911)', '+1 911', '+1911', '1-911', '1 911',
      '9, 1, 1', 'CALL911', 'call 9 - 1 - 1 ga', '+1 (911)',
    ]) {
      expect(hits(s), s).toBe(true);
    }
  });

  it('finds spelled-out numbers in any case, with repeated letters and mixed digits', () => {
    for (const s of [
      'NINE ONE ONE', 'nine one one', 'Nine-One-One', 'NIIINE ONNE ONE', 'nine 1 one',
      '9 ONE 1', 'NINE ELEVEN', 'ONE ONE TWO', 'NINE NINE NINE', 'ZERO ZERO ZERO',
      'OH OH OH', 'NINER NINER NINER',
    ]) {
      expect(hits(s), s).toBe(true);
    }
  });

  it('reads DOUBLE and TRIPLE before a digit', () => {
    for (const s of ['TRIPLE NINE', 'triple zero', 'NINE DOUBLE ONE', 'TRIPLE 0', 'DOUBLE ONE TWO']) {
      expect(hits(s), s).toBe(true);
    }
    expect(hits('ONE DOUBLE TWO'), 'ONE DOUBLE TWO is 122').toBe(false);
  });

  it('fires on an emergency group inside a longer number (accepted false positive)', () => {
    expect(hits('555-911-1234')).toBe(true);
    expect(hits('100,000')).toBe(true);
  });

  it('finds emergency numbers inside surrounding text', () => {
    expect(hits('CALL 911 GA')).toBe(true);
    expect(hits('my number is 555 0199 or dial 112 please')).toBe(true);
  });

  it('does not fire on ordinary phone numbers and numbers', () => {
    for (const s of [
      '555-123-4567', '1-800-555-0199', '+1 (415) 555 2671', '12', '91', '9 1 2',
      '2024', '0911', '9110', '5559111234', 'TEN', '', 'HELLO GA', '1 2 3 4',
      '555 123 1000',
    ]) {
      expect(hits(s), s).toBe(false);
    }
  });

  it('ignores a leading 1 only at the start of a number', () => {
    expect(hits('1000')).toBe(true);    // 1 + 000
    expect(hits('1911')).toBe(true);    // 1 + 911
    expect(hits('51000')).toBe(false);  // not at the start
  });
});

describe('emergency numbers from config', () => {
  it('adds extra numbers, in any formatting, on top of the defaults (Req 3.2)', () => {
    const set = emergencyNumberSet(['101', '1-0-8', 'ONE ONE NINE']);
    for (const s of ['101', '1 0 1', '108', 'ONE ZERO EIGHT', '119', '911']) {
      expect(hits(s, set), s).toBe(true);
    }
  });

  it('always keeps the defaults, whatever the extras are', () => {
    const set = emergencyNumberSet([]);
    for (const n of ['911', '112', '999', '000']) expect(set.has(n), n).toBe(true);
  });

  it('ignores extras that are not strings or have no digits', () => {
    const set = emergencyNumberSet(['', 'HELLO', 'abc', 42 as unknown as string, null as unknown as string]);
    expect([...set].sort()).toEqual(['000', '112', '911', '999']);
  });
});
