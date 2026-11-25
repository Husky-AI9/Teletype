// fast-check generators shared by the emergency-guard property tests.
// Test-only helper: kept outside server/guard so the guard stays free of imports.

import * as fc from 'fast-check';

/** Spelled forms the guard must read as each digit. */
const SPELLED: Record<string, readonly string[]> = {
  '0': ['ZERO', 'OH'], '1': ['ONE'], '2': ['TWO'], '3': ['THREE'], '4': ['FOUR'],
  '5': ['FIVE'], '6': ['SIX'], '7': ['SEVEN'], '8': ['EIGHT'], '9': ['NINE', 'NINER'],
};

/**
 * Ordinary words with no digits, no digit words (including OH, DOUBLE, TRIPLE)
 * and no emergency words, chosen so that no run of them joins into an
 * emergency phrase.
 */
export const SAFE_WORDS: readonly string[] = [
  'WEATHER', 'GARDEN', 'TODAY', 'SUNNY', 'COFFEE', 'GRANDSON', 'VISIT', 'TOMORROW',
  'PLEASE', 'CALL', 'SAM', 'MOM', 'THANKS', 'DINNER', 'READY', 'BOOK', 'PIZZA',
  'MORNING', 'TEA', 'LOVE', 'YOU', 'GA', 'SK', 'TO', 'THE', 'AND', 'IS', 'IT',
  'WE', 'ARE', 'GOOD', 'NICE', 'MOVIE', 'WHAT', 'TIME', 'SUPPER', 'CAT', 'DOG',
];

const SAFE_SEPARATORS = [' ', '  ', ', ', '. ', '? ', '! ', ' - ', '\n'];

/** Random case for each character. */
export function randomCase(s: string): fc.Arbitrary<string> {
  return fc.array(fc.boolean(), { minLength: s.length, maxLength: s.length })
    .map(flags => [...s].map((c, i) => (flags[i] ? c.toLowerCase() : c)).join(''));
}

/** Repeat one random letter (never a digit) 0–2 extra times. */
export function repeatALetter(s: string): fc.Arbitrary<string> {
  const letterAt = [...s].map((c, i) => (/[A-Za-z]/.test(c) ? i : -1)).filter(i => i >= 0);
  if (letterAt.length === 0) return fc.constant(s);
  return fc.tuple(fc.constantFrom(...letterAt), fc.integer({ min: 0, max: 2 }))
    .map(([i, n]) => s.slice(0, i + 1) + s[i].repeat(n) + s.slice(i + 1));
}

/** Ordinary text from SAFE_WORDS, 0–maxWords words. */
export function safeText(maxWords = 8, minWords = 0): fc.Arbitrary<string> {
  return fc.array(
    fc.tuple(fc.constantFrom(...SAFE_WORDS).chain(randomCase), fc.constantFrom(...SAFE_SEPARATORS)),
    { minLength: minWords, maxLength: maxWords },
  ).map(parts => parts.map(([w, sep]) => w + sep).join('').trim());
}

/** One digit as a digit character or a spelled word in random case, maybe with a repeated letter. */
function digitPiece(d: string): fc.Arbitrary<{ text: string; word: boolean }> {
  return fc.oneof(
    fc.constant({ text: d, word: false }),
    fc.constantFrom(...SPELLED[d]).chain(randomCase).chain(repeatALetter).map(text => ({ text, word: true })),
  );
}

/**
 * Any formatting of `number`: digits or spelled words, separators (spaces,
 * dashes, dots, commas or none between plain digits), optional leading `+`
 * or `1`, optional parentheses.
 */
export function formattedNumber(number: string): fc.Arbitrary<string> {
  const pieces = fc.tuple(...[...number].map(digitPiece));
  const seps = fc.array(fc.constantFrom('', '-', '.', ' ', ' - ', ', ', '  '), {
    minLength: number.length, maxLength: number.length,
  });
  const prefix = fc.constantFrom('', '+', '+1 ', '+1', '1-', '1 ', '1', '(', '+1 (');
  return fc.tuple(pieces, seps, prefix).map(([ps, ss, pre]) => {
    let out = '';
    ps.forEach((p, i) => {
      if (i > 0) {
        let sep = ss[i];
        // Two spelled words with nothing between them would read as one word.
        if (sep === '' && (p.word || ps[i - 1].word)) sep = ' ';
        out += sep;
      }
      out += p.text;
    });
    const close = pre.includes('(') ? ')' : '';
    // A bare "1" prefix directly before a spelled word still splits ("1NINE").
    return pre + out + close;
  });
}
