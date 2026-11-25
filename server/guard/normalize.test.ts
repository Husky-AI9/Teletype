import { describe, it, expect } from 'vitest';
import { tokenize, collapseRepeats } from './normalize.js';

const texts  = (s: string) => tokenize(s).map(t => t.text);
const digits = (s: string) => tokenize(s).map(t => t.digits);

describe('tokenize', () => {
  it('uppercases and splits on spaces and punctuation', () => {
    expect(texts('help, me!  now?')).toEqual(['HELP', 'ME', 'NOW']);
    expect(texts('a-b.c/d(e)f+g')).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  });

  it('removes apostrophes instead of splitting on them', () => {
    expect(texts("can't")).toEqual(['CANT']);
    expect(texts('CAN’T')).toEqual(['CANT']);
    expect(texts('can`t')).toEqual(['CANT']);
  });

  it('splits letters from digits', () => {
    expect(texts('CALL911')).toEqual(['CAL', '911']);
    expect(texts('9one1')).toEqual(['9', 'ONE', '1']);
  });

  it('collapses repeated letters in words (Req 2.4)', () => {
    expect(texts('HEEELLLP')).toEqual(['HELP']);
    expect(texts('fell')).toEqual(['FEL']);
    expect(texts('THREE')).toEqual(['THRE']);
  });

  it('never collapses repeated digits', () => {
    expect(texts('911 000 1112')).toEqual(['911', '000', '1112']);
  });

  it('applies NFKC, so full-width digits and letters are read normally', () => {
    expect(texts('９１１')).toEqual(['911']);
    expect(texts('ＨＥＬＰ')).toEqual(['HELP']);
  });

  it('treats anything outside A–Z and 0–9 as a separator', () => {
    expect(texts('HELP\u00a0ME\tNOW\n')).toEqual(['HELP', 'ME', 'NOW']);
    expect(texts('café')).toEqual(['CAF']);
    expect(texts('')).toEqual([]);
    expect(texts('!!! ... ---')).toEqual([]);
  });

  it('gives each digit token its digit string', () => {
    expect(digits('911 call 1-800')).toEqual(['911', null, '1', '800']);
  });

  it('reads spelled digits, in any case and with repeated letters', () => {
    expect(digits('zero oh one two three four five six seven eight nine niner eleven'))
      .toEqual(['0', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '9', '11']);
    expect(digits('NIIINE ONNE oNe THREEE')).toEqual(['9', '1', '1', '3']);
  });

  it('does not read ordinary words as digits', () => {
    expect(digits('TO FOR ONCE NONE TEN')).toEqual([null, null, null, null, null]);
  });
});

describe('collapseRepeats', () => {
  it('collapses runs of the same letter and leaves digits alone', () => {
    expect(collapseRepeats('HEARTATTACK')).toBe('HEARTATACK');
    expect(collapseRepeats('CANNOTBREATHE')).toBe('CANOTBREATHE');
    expect(collapseRepeats('A911B')).toBe('A911B');
    expect(collapseRepeats('')).toBe('');
  });
});
