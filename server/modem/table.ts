// Source: Kamal Mostafa, minimodem 0.24, src/baudot.c (GPLv3+)
// http://www.whence.com/minimodem
// Used as a reference only; no minimodem code is copied here.
//
// US TTY (ITA2) character table — 32-entry LTRS and FIGS arrays
// Index = 5-bit Baudot code value (0–31).
//
// Code | LTRS | FIGS  | Notes
// -----+------+-------+-----------------------------
//   0  |  \0  |  \0   | NUL (null)
//   1  |  E   |  3    |
//   2  | \n   | \n    | LF  (line feed, in both sets)
//   3  |  A   |  -    |
//   4  |  SP  |  SP   | Space (in both sets)
//   5  |  S   |  BEL  | Bell (non-printing; the decoder reports it, prints nothing)
//   6  |  I   |  8    |
//   7  |  U   |  7    |
//   8  | \r   | \r    | CR  (carriage return, in both sets)
//   9  |  D   |  $    |
//  10  |  R   |  4    |
//  11  |  J   |  '    | apostrophe
//  12  |  N   |  ,    |
//  13  |  F   |  !    |
//  14  |  C   |  :    |
//  15  |  K   |  (    |
//  16  |  T   |  5    |
//  17  |  Z   |  "    |
//  18  |  L   |  )    |
//  19  |  W   |  2    |
//  20  |  H   |  #    |
//  21  |  Y   |  6    |
//  22  |  P   |  0    |
//  23  |  Q   |  1    |
//  24  |  O   |  9    |
//  25  |  B   |  ?    |
//  26  |  G   |  &    |
//  27  | FIGS | FIGS  | Figure shift (special)
//  28  |  M   |  .    |
//  29  |  X   |  /    |
//  30  |  V   |  ;    |
//  31  | LTRS | LTRS  | Letter shift (special)

// Special code values
export const CODE_NULL = 0;
export const CODE_LF   = 2;
export const CODE_SP   = 4;
export const CODE_CR   = 8;
export const CODE_FIGS = 27;
export const CODE_LTRS = 31;

// null means "no printable character" for that slot.
// The FIGS/LTRS slots are marked null here; callers use CODE_FIGS / CODE_LTRS
// constants to identify them before looking up the table.

export const LTRS: ReadonlyArray<string | null> = [
  '\0', 'E', '\n', 'A', ' ', 'S', 'I', 'U',  //  0– 7
  '\r', 'D',  'R', 'J', 'N', 'F', 'C', 'K',  //  8–15
  'T',  'Z',  'L', 'W', 'H', 'Y', 'P', 'Q',  // 16–23
  'O',  'B',  'G', null, 'M', 'X', 'V', null, // 24–31 (27=FIGS, 31=LTRS)
];

/** BELL, FIGS code 5. Non-printing: not in TTY_CHARSET; the decoder calls onBell. */
export const BELL = '\u0007';
export const CODE_BELL = 5;

export const FIGS: ReadonlyArray<string | null> = [
  '\0', '3', '\n', '-', ' ', BELL, '8', '7',  //  0– 7
  '\r', '$',  '4', "'", ',', '!', ':', '(',  //  8–15
  '5',  '"',  ')', '2', '#', '6', '0', '1',  // 16–23
  '9',  '?',  '&', null, '.', '/', ';', null, // 24–31 (27=FIGS, 31=LTRS)
];

// Which set(s) contain a given character.
export type CharSet = 'LTRS' | 'FIGS' | 'BOTH';

export interface CharEntry {
  code: number;
  set: CharSet;
}

// Build a lookup map from character to { code, set } at module load time.
// For characters in both sets, 'BOTH' is returned with the LTRS code (same code value applies).
const _charMap = new Map<string, CharEntry>();

for (let i = 0; i < 32; i++) {
  if (i === CODE_FIGS || i === CODE_LTRS || i === CODE_NULL) continue;
  const l = LTRS[i];
  const f = FIGS[i];
  if (l !== null && l !== '\0') {
    if (f !== null && f !== '\0' && l === f) {
      // Same character in both sets (SP, CR, LF)
      _charMap.set(l, { code: i, set: 'BOTH' });
    } else {
      if (!_charMap.has(l)) {
        _charMap.set(l, { code: i, set: 'LTRS' });
      }
    }
  }
  if (f !== null && f !== '\0' && f !== BELL) { // BELL is non-printing: decode-only
    if (!_charMap.has(f)) {
      _charMap.set(f, { code: i, set: 'FIGS' });
    }
  }
}

/**
 * Look up a single character in the US TTY character table.
 * Returns null if the character is not in either set.
 */
export function charToCode(ch: string): CharEntry | null {
  return _charMap.get(ch) ?? null;
}

/** The set of all characters encodable in the US TTY character set. */
export const TTY_CHARSET: ReadonlySet<string> = new Set(_charMap.keys());
