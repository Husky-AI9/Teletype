import {
  CODE_LTRS, CODE_FIGS, CODE_SP, CODE_CR, CODE_LF,
  charToCode, TTY_CHARSET,
  LTRS, FIGS,
} from './table.js';
import type { EncodeResult, Substitution } from './types.js';

export type { EncodeResult, Substitution };

/** Replacement character used when input is not in the TTY charset. */
export const SUBSTITUTION_CHAR = '?';

export interface EncodeOptions {
  /**
   * Unshift-on-space compatibility: after a space, if the next character is
   * FIGS-only, re-emit FIGS. Default: true.
   */
  usos?: boolean;
}

/**
 * Encode a string to a sequence of 5-bit Baudot codes.
 *
 * - Input is uppercased before encoding (Req 1.4).
 * - An initial LTRS code is always emitted (Req 1.2).
 * - Shift codes are emitted exactly once when crossing sets (Req 1.3).
 * - `\n` is encoded as CR, LF (Req 1.7).
 * - Characters outside the TTY charset are replaced with `?`; a substitution
 *   record is added for each one (Req 1.5).
 * - USOS re-shifts after space when next char is FIGS-only (Req 1.6).
 */
export function encodeText(text: string, options: EncodeOptions = {}): EncodeResult {
  const usos = options.usos !== false; // default true
  const substitutions: Substitution[] = [];
  const codes: number[] = [];

  // Expand \n to CR LF and uppercase the input
  const chars: Array<{ ch: string; origIndex: number }> = [];
  for (let i = 0; i < text.length; i++) {
    const raw = text[i];
    if (raw === '\n') {
      chars.push({ ch: '\r', origIndex: i });
      chars.push({ ch: '\n', origIndex: i });
    } else {
      const up = raw.toUpperCase();
      chars.push({ ch: up, origIndex: i });
    }
  }

  // Substitute characters not in the TTY charset
  const sanitized: Array<{ ch: string; origIndex: number }> = chars.map(({ ch, origIndex }) => {
    if (ch === '\r' || ch === '\n') return { ch, origIndex };
    if (!TTY_CHARSET.has(ch)) {
      substitutions.push({ index: origIndex, original: text[origIndex] });
      return { ch: SUBSTITUTION_CHAR, origIndex };
    }
    return { ch, origIndex };
  });

  // Initial LTRS (Req 1.2)
  codes.push(CODE_LTRS);
  let currentSet: 'LTRS' | 'FIGS' = 'LTRS';

  for (let i = 0; i < sanitized.length; i++) {
    const { ch } = sanitized[i];
    const entry = charToCode(ch);
    if (entry === null) continue; // should not happen after substitution

    // Determine which set to use
    let targetSet: 'LTRS' | 'FIGS';
    if (entry.set === 'BOTH') {
      targetSet = currentSet; // use whatever set we're already in
    } else {
      targetSet = entry.set;
    }

    // Emit shift if needed (Req 1.3)
    if (targetSet !== currentSet) {
      codes.push(targetSet === 'FIGS' ? CODE_FIGS : CODE_LTRS);
      currentSet = targetSet;
    }

    codes.push(entry.code);

    // USOS: after a space, if next char is FIGS-only, re-emit FIGS (Req 1.6)
    if (usos && ch === ' ') {
      // Look ahead to find the next non-BOTH character
      for (let j = i + 1; j < sanitized.length; j++) {
        const next = sanitized[j];
        const nextEntry = charToCode(next.ch);
        if (nextEntry === null) continue;
        if (nextEntry.set === 'BOTH') continue;
        if (nextEntry.set === 'FIGS') {
          codes.push(CODE_FIGS);
          currentSet = 'FIGS';
        } else {
          // next is LTRS — we're already in LTRS after USOS, nothing to do
          currentSet = 'LTRS';
        }
        break;
      }
    }
  }

  return { codes: new Uint8Array(codes), substitutions };
}

/**
 * Helper: determine which set a character belongs to.
 * Used by property tests.
 */
export function charSetOf(ch: string): 'LTRS' | 'FIGS' | 'BOTH' | null {
  const entry = charToCode(ch);
  return entry ? entry.set : null;
}

/**
 * Count the minimum number of shift codes a string requires.
 * = number of set transitions + 1 (initial LTRS) + USOS re-shifts.
 */
export function countMinShifts(text: string, usos = true): number {
  const { codes } = encodeText(text, { usos });
  let count = 0;
  for (const code of codes) {
    if (code === CODE_LTRS || code === CODE_FIGS) count++;
  }
  return count;
}
