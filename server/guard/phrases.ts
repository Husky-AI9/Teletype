// Emergency language detection (design.md, Emergency language). Pure.

import { DEFAULT_EMERGENCY_PHRASES } from './defaults.js';
import { tokenize, collapseRepeats, type Token } from './normalize.js';

/** Join tokens with no spaces and collapse repeated letters. */
function keyOf(tokens: readonly Token[]): string {
  return collapseRepeats(tokens.map(t => t.text).join(''));
}

/**
 * Phrase keys: the defaults plus any string extras that contain letters or
 * digits. A key is the phrase with spaces and punctuation removed and repeated
 * letters collapsed: CAN NOT BREATHE becomes CANOTBREATHE.
 */
export function phraseKeys(extras: readonly unknown[] = []): ReadonlySet<string> {
  const keys = new Set<string>();
  for (const p of [...DEFAULT_EMERGENCY_PHRASES, ...extras]) {
    if (typeof p !== 'string') continue;
    const key = keyOf(tokenize(p));
    if (key.length > 0) keys.add(key);
  }
  return keys;
}

/**
 * True when some run of whole tokens, joined, equals a phrase key. Matches
 * start and end at token boundaries, so HELPFUL does not match HELP.
 */
export function containsEmergencyPhrase(tokens: readonly Token[], keys: ReadonlySet<string>): boolean {
  let maxLen = 0;
  for (const k of keys) maxLen = Math.max(maxLen, k.length);

  for (let start = 0; start < tokens.length; start++) {
    let joined = '';
    for (let end = start; end < tokens.length; end++) {
      joined = collapseRepeats(joined + tokens[end].text);
      if (joined.length > maxLen) break;
      if (keys.has(joined)) return true;
    }
  }
  return false;
}
