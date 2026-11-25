import { describe, it, expect } from 'vitest';
import { levenshtein, cer } from './cer.js';

describe('levenshtein and cer', () => {
  it('known distances', () => {
    expect(levenshtein('', '')).toBe(0);
    expect(levenshtein('ABC', 'ABC')).toBe(0);
    expect(levenshtein('ABC', 'ABD')).toBe(1);
    expect(levenshtein('ABC', 'AC')).toBe(1);
    expect(levenshtein('ABC', 'ABCD')).toBe(1);
    expect(levenshtein('KITTEN', 'SITTING')).toBe(3);
    expect(levenshtein('', 'XYZ')).toBe(3);
  });

  it('CER is distance over the sent length', () => {
    expect(cer('HELLO', 'HELLO')).toBe(0);
    expect(cer('HELLO', 'HELO')).toBeCloseTo(0.2);
    expect(cer('HELLO', '')).toBe(1);
    expect(cer('AB', 'XYZW')).toBe(2);
  });

  it('CER of an empty sent text is 0 only for an empty result', () => {
    expect(cer('', '')).toBe(0);
    expect(cer('', 'A')).toBe(1);
  });
});
