// Text normalisation for the emergency guard (design.md, Normalizer).
// Pure: ECMAScript built-ins only.

/** One word or number from the input. */
export interface Token {
  /** Uppercase A–Z with repeated letters collapsed, or a run of digits 0–9. */
  text: string;
  /** Digit value: the digits of a numeric token, or of a spelled digit word; else null. */
  digits: string | null;
}

/** Characters removed without splitting a word (so CAN'T reads as CANT). */
const APOSTROPHES = /['’‘`ʼ]/g;

/**
 * Spelled digits, keyed by their collapsed form (THREE becomes THRE).
 * OH is read as 0 because people say "nine one oh". ELEVEN covers "NINE ELEVEN".
 */
const DIGIT_WORDS: ReadonlyMap<string, string> = new Map([
  ['ZERO', '0'], ['OH', '0'],
  ['ONE', '1'], ['TWO', '2'], ['THRE', '3'], ['FOUR', '4'], ['FIVE', '5'],
  ['SIX', '6'], ['SEVEN', '7'], ['EIGHT', '8'], ['NINE', '9'], ['NINER', '9'],
  ['ELEVEN', '11'],
]);

/** Collapse runs of the same letter A–Z. Digits are never collapsed. */
export function collapseRepeats(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c >= 'A' && c <= 'Z' && i > 0 && s[i - 1] === c) continue;
    out += c;
  }
  return out;
}

/**
 * Split text into tokens: NFKC, uppercase, drop apostrophes, split letters from
 * digits, treat everything else as a separator, collapse repeated letters.
 */
export function tokenize(text: string): Token[] {
  const cleaned = text.normalize('NFKC').toUpperCase().replace(APOSTROPHES, '');
  const tokens: Token[] = [];
  const parts = cleaned.match(/[A-Z]+|[0-9]+/g);
  if (parts === null) return tokens;
  for (const part of parts) {
    if (part[0] >= '0' && part[0] <= '9') {
      tokens.push({ text: part, digits: part });
    } else {
      const word = collapseRepeats(part);
      tokens.push({ text: word, digits: DIGIT_WORDS.get(word) ?? null });
    }
  }
  return tokens;
}
