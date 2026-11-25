import { describe, it, expect } from 'vitest';
import {
  LTRS, FIGS,
  CODE_LTRS, CODE_FIGS, CODE_SP, CODE_CR, CODE_LF,
  charToCode, TTY_CHARSET, BELL,
} from './table.js';

describe('LTRS / FIGS arrays', () => {
  it('have exactly 32 entries each', () => {
    expect(LTRS).toHaveLength(32);
    expect(FIGS).toHaveLength(32);
  });

  it('LTRS[CODE_LTRS] is null (shift marker)', () => {
    expect(LTRS[CODE_LTRS]).toBeNull();
  });

  it('FIGS[CODE_FIGS] is null (shift marker)', () => {
    expect(FIGS[CODE_FIGS]).toBeNull();
  });

  it('SP appears at CODE_SP in both sets', () => {
    expect(LTRS[CODE_SP]).toBe(' ');
    expect(FIGS[CODE_SP]).toBe(' ');
  });

  it('CR appears at CODE_CR in both sets', () => {
    expect(LTRS[CODE_CR]).toBe('\r');
    expect(FIGS[CODE_CR]).toBe('\r');
  });

  it('LF appears at CODE_LF in both sets', () => {
    expect(LTRS[CODE_LF]).toBe('\n');
    expect(FIGS[CODE_LF]).toBe('\n');
  });
});

describe('US TTY figures table (TIA-825 / minimodem 0.24 src/baudot.c, "U.S. figs")', () => {
  // Pinned in full so a wrong entry cannot slip through again. The minimodem
  // oracle test only used letters, so it never exercised these codes.
  // null = shift code (27 FIGS, 31 LTRS); '\0' = NUL; '\u0007' = BELL (non-printing).
  const US_FIGS: ReadonlyArray<string | null> = [
    '\0', '3', '\n', '-', ' ', '\u0007', '8', '7',
    '\r', '$', '4', "'", ',', '!', ':', '(',
    '5', '"', ')', '2', '#', '6', '0', '1',
    '9', '?', '&', null, '.', '/', ';', null,
  ];

  it('matches all 32 entries', () => {
    expect([...FIGS]).toEqual(US_FIGS);
  });

  it('code 5 (S) is BELL, code 9 (D) is $, code 11 (J) is an apostrophe', () => {
    expect(FIGS[5]).toBe(BELL);
    expect(FIGS[9]).toBe('$');
    expect(FIGS[11]).toBe("'");
  });

  it("encodes $ on code 9 and ' on code 11, both in FIGS", () => {
    expect(charToCode('$')).toEqual({ code: 9, set: 'FIGS' });
    expect(charToCode("'")).toEqual({ code: 11, set: 'FIGS' });
  });

  it('BELL is not part of the printable TTY character set and cannot be encoded as text', () => {
    expect(TTY_CHARSET.has(BELL)).toBe(false);
    expect(charToCode(BELL)).toBeNull();
  });
});

describe('charToCode', () => {
  it('returns null for characters not in the TTY charset', () => {
    expect(charToCode('@')).toBeNull();
    expect(charToCode('~')).toBeNull();
    expect(charToCode('a')).toBeNull(); // lowercase not in table; only uppercase
  });

  it('A → code 3, set LTRS', () => {
    const entry = charToCode('A');
    expect(entry).not.toBeNull();
    expect(entry!.code).toBe(3);
    expect(entry!.set).toBe('LTRS');
  });

  it('E → code 1, set LTRS', () => {
    const entry = charToCode('E');
    expect(entry).not.toBeNull();
    expect(entry!.code).toBe(1);
    expect(entry!.set).toBe('LTRS');
  });

  it('"3" → code 1, set FIGS', () => {
    const entry = charToCode('3');
    expect(entry).not.toBeNull();
    expect(entry!.code).toBe(1);
    expect(entry!.set).toBe('FIGS');
  });

  it('" " (space) → BOTH', () => {
    const entry = charToCode(' ');
    expect(entry).not.toBeNull();
    expect(entry!.set).toBe('BOTH');
  });

  it('\\r (CR) → BOTH', () => {
    const entry = charToCode('\r');
    expect(entry).not.toBeNull();
    expect(entry!.set).toBe('BOTH');
  });

  it('\\n (LF) → BOTH', () => {
    const entry = charToCode('\n');
    expect(entry).not.toBeNull();
    expect(entry!.set).toBe('BOTH');
  });

  it('every character in LTRS (non-null, non-NUL, non-shift) appears in charToCode', () => {
    for (let i = 0; i < 32; i++) {
      if (i === CODE_LTRS || i === CODE_FIGS) continue;
      const ch = LTRS[i];
      if (ch === null || ch === '\0') continue;
      expect(charToCode(ch), `LTRS[${i}] = ${JSON.stringify(ch)}`).not.toBeNull();
    }
  });

  it('every printing character in FIGS (non-null, non-NUL, non-shift, not BELL) appears in charToCode', () => {
    for (let i = 0; i < 32; i++) {
      if (i === CODE_LTRS || i === CODE_FIGS) continue;
      const ch = FIGS[i];
      if (ch === null || ch === '\0' || ch === BELL) continue;
      expect(charToCode(ch), `FIGS[${i}] = ${JSON.stringify(ch)}`).not.toBeNull();
    }
  });

  it('TTY_CHARSET contains all charToCode-able characters', () => {
    const sampleChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 \r\n-.,!?';
    for (const ch of sampleChars) {
      if (charToCode(ch) !== null) {
        expect(TTY_CHARSET.has(ch), `${JSON.stringify(ch)} should be in TTY_CHARSET`).toBe(true);
      }
    }
  });
});
