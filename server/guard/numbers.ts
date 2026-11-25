// Emergency number detection (design.md, Emergency numbers). Pure.

import { DEFAULT_EMERGENCY_NUMBERS } from './defaults.js';
import { tokenize, type Token } from './normalize.js';

/** Repeat counts for DOUBLE / TRIPLE before a single digit ("TRIPLE NINE"). */
const REPEATERS: ReadonlyMap<string, number> = new Map([['DOUBLE', 2], ['TRIPLE', 3]]);

/**
 * The emergency number set: the defaults plus any extras that reduce to digits.
 * Extras that are not strings or contain non-digit words are ignored.
 */
export function emergencyNumberSet(extras: readonly unknown[] = []): ReadonlySet<string> {
  const set = new Set<string>(DEFAULT_EMERGENCY_NUMBERS);
  for (const extra of extras) {
    if (typeof extra !== 'string') continue;
    const runs = digitRuns(tokenize(extra));
    if (runs.length !== 1) continue; // no digits, or digits mixed with other words
    const joined = runs[0].join('');
    if (joined.length > 0 && tokenize(extra).every(t => t.digits !== null || REPEATERS.has(t.text))) {
      set.add(joined);
    }
  }
  return set;
}

/**
 * Split tokens into runs of consecutive digit tokens. Each run is a list of
 * digit groups. "DOUBLE x" / "TRIPLE x" (x one digit) count as one group.
 */
export function digitRuns(tokens: readonly Token[]): string[][] {
  const runs: string[][] = [];
  let run: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const times = REPEATERS.get(t.text);
    const next = tokens[i + 1];
    if (times !== undefined && next !== undefined && next.digits !== null && next.digits.length === 1) {
      run.push(next.digits.repeat(times));
      i++;
    } else if (t.digits !== null) {
      run.push(t.digits);
    } else if (run.length > 0) {
      runs.push(run);
      run = [];
    }
  }
  if (run.length > 0) runs.push(run);
  return runs;
}

/**
 * True when any contiguous group sequence in a digit run spells an emergency
 * number. At the start of a run, a leading 1 is ignored ("+1 911", "1911").
 */
export function containsEmergencyNumber(tokens: readonly Token[], set: ReadonlySet<string>): boolean {
  let maxLen = 0;
  for (const n of set) maxLen = Math.max(maxLen, n.length);
  const limit = maxLen + 1;

  for (const run of digitRuns(tokens)) {
    for (let start = 0; start < run.length; start++) {
      let candidate = '';
      for (let end = start; end < run.length; end++) {
        candidate += run[end];
        if (candidate.length > limit) break;
        if (set.has(candidate)) return true;
        if (start === 0 && candidate[0] === '1' && set.has(candidate.slice(1))) return true;
      }
    }
  }
  return false;
}
