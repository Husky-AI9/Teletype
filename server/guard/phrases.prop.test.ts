import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { tokenize } from './normalize.js';
import { phraseKeys, containsEmergencyPhrase } from './phrases.js';
import { DEFAULT_EMERGENCY_PHRASES } from './defaults.js';
import { randomCase, repeatALetter, safeText } from '../../tests/guard-arbitraries.js';

const KEYS = phraseKeys();
const PUNCT = ['.', ',', '!', '?', '-', ';', ':', '"', '(', ')', "'"];

/** A phrase with random punctuation inserted between characters and spaces swapped for punctuation. */
function mangled(phrase: string): fc.Arbitrary<string> {
  const slots = phrase.length;
  return fc.tuple(
    fc.array(fc.option(fc.constantFrom(...PUNCT), { freq: 4 }), { minLength: slots, maxLength: slots }),
    fc.array(fc.constantFrom(' ', '  ', '-', '.', ', '), { minLength: slots, maxLength: slots }),
  ).map(([inserts, spaces]) =>
    [...phrase].map((c, i) => (c === ' ' ? spaces[i] : c + (inserts[i] ?? ''))).join(''),
  ).chain(randomCase).chain(repeatALetter);
}

describe('emergency language properties', () => {
  it('any default phrase with random case, punctuation, repeated letters and surrounding text is detected', () => {
    const arb = fc.constantFrom(...DEFAULT_EMERGENCY_PHRASES)
      .chain(p => fc.tuple(fc.constant(p), safeText(5), mangled(p), safeText(5)));
    fc.assert(
      fc.property(arb, ([p, before, phrase, after]) => {
        const text = `${before} ${phrase} ${after}`;
        expect(containsEmergencyPhrase(tokenize(text), KEYS), `${p}: ${JSON.stringify(text)}`).toBe(true);
      }),
      { numRuns: 300, seed: 810 },
    );
  });
});
