import { describe, it, expect } from 'vitest';
import { encodeText, SUBSTITUTION_CHAR } from './encoder.js';
import { decodeCodes } from './decoder.js';
import {
  CODE_LTRS, CODE_FIGS, CODE_CR, CODE_LF,
  charToCode,
} from './table.js';

// Known code values from the table
const CODE_H = charToCode('H')!.code; // 20
const CODE_E = charToCode('E')!.code; // 1
const CODE_L = charToCode('L')!.code; // 18
const CODE_O = charToCode('O')!.code; // 24

describe('encodeText', () => {
  it('always emits LTRS as the first code (Req 1.2)', () => {
    const { codes } = encodeText('A');
    expect(codes[0]).toBe(CODE_LTRS);
  });

  it('encodes "HELLO" to known codes with leading LTRS', () => {
    const { codes } = encodeText('HELLO');
    expect(codes[0]).toBe(CODE_LTRS);
    expect(codes[1]).toBe(CODE_H);
    expect(codes[2]).toBe(CODE_E);
    expect(codes[3]).toBe(CODE_L);
    expect(codes[4]).toBe(CODE_L);
    expect(codes[5]).toBe(CODE_O);
    expect(codes).toHaveLength(6);
  });

  it('lowercases input before encoding (Req 1.4)', () => {
    const lower = encodeText('hello');
    const upper = encodeText('HELLO');
    expect(lower.codes).toEqual(upper.codes);
  });

  it('emits FIGS shift before a figure, not before a letter (Req 1.3)', () => {
    // "A1B" — A in LTRS, 1 in FIGS, B in LTRS
    const { codes } = encodeText('A1B');
    // Expected: LTRS, A, FIGS, 1, LTRS, B
    const figsIdx = Array.from(codes).indexOf(CODE_FIGS);
    expect(figsIdx).toBeGreaterThan(0);
    const ltrsIdx2 = Array.from(codes).lastIndexOf(CODE_LTRS);
    expect(ltrsIdx2).toBeGreaterThan(figsIdx);
  });

  it('does not emit a shift when the character is already in the current set (Req 1.3)', () => {
    const { codes } = encodeText('ABC');
    // All letters — only one LTRS at start, no FIGS
    const allCodes = Array.from(codes);
    expect(allCodes.filter(c => c === CODE_FIGS)).toHaveLength(0);
    expect(allCodes.filter(c => c === CODE_LTRS)).toHaveLength(1); // only initial
  });

  it('encodes \\n as CR, LF (Req 1.7)', () => {
    const { codes } = encodeText('\n');
    const allCodes = Array.from(codes);
    const crIdx = allCodes.indexOf(CODE_CR);
    const lfIdx = allCodes.indexOf(CODE_LF);
    expect(crIdx).toBeGreaterThanOrEqual(0);
    expect(lfIdx).toBe(crIdx + 1);
  });

  it('substitutes ? for unsupported characters and records them (Req 1.5)', () => {
    const { codes, substitutions } = encodeText('A@B');
    expect(substitutions).toHaveLength(1);
    expect(substitutions[0].index).toBe(1);
    expect(substitutions[0].original).toBe('@');
    // The ? should appear in the decoded output
    const decoded = decodeCodes(codes);
    expect(decoded).toContain(SUBSTITUTION_CHAR);
  });

  it('no substitutions for a fully-encodable string', () => {
    const { substitutions } = encodeText('HELLO GA');
    expect(substitutions).toHaveLength(0);
  });

  it('USOS: re-emits FIGS after space when next char is figures-only (Req 1.6)', () => {
    // "A 3" — A in LTRS, space in BOTH, 3 in FIGS
    // After space, USOS should push a FIGS code
    const { codes } = encodeText('A 3', { usos: true });
    const allCodes = Array.from(codes);
    const spaceCode = charToCode(' ')!.code; // 4
    const spIdx = allCodes.indexOf(spaceCode);
    expect(spIdx).toBeGreaterThan(0);
    // The code after the space should be FIGS (re-shift)
    expect(allCodes[spIdx + 1]).toBe(CODE_FIGS);
  });

  it('USOS disabled: no FIGS re-shift after space for back-to-back figures (Req 1.6)', () => {
    // "2 3": both 2 and 3 are FIGS-only.
    // USOS=on:  LTRS FIGS 2 SP FIGS 3  (re-shift after SP because receiver would have reset to LTRS)
    // USOS=off: LTRS FIGS 2 SP 3        (no re-shift; receiver stays in FIGS)
    const { codes: codesOff } = encodeText('2 3', { usos: false });
    const { codes: codesOn  } = encodeText('2 3', { usos: true });
    // USOS=on should have exactly one extra code (the FIGS re-shift after SP)
    expect(codesOn.length).toBe(codesOff.length + 1);
  });

  it('round-trip: encodeText then decodeCodes returns the same text (uppercase)', () => {
    const input = 'HELLO WORLD 123';
    const { codes } = encodeText(input);
    const decoded = decodeCodes(codes);
    expect(decoded).toBe(input);
  });

  it('round-trip: mixed case input returns uppercase', () => {
    const { codes } = encodeText('hello');
    const decoded = decodeCodes(codes);
    expect(decoded).toBe('HELLO');
  });
});
