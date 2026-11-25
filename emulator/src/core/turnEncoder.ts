// Incremental Baudot encoding for the turn being typed (design.md, Decision 7).
//
// encodeText applies unshift-on-space: after a space it looks ahead and may emit
// FIGS again, so the codes for a space depend on the next printing character.
// Trailing spaces are therefore held back. Once the typed text ends in a
// non-space character, encodeText's output for it can no longer change, so each
// keystroke sends exactly the new suffix of encodeText(typed).

import { encodeText, type Substitution } from '../../../server/modem/index.js';

/** True when the turn already ends with GA or SK as a whole word. */
export function endsWithGaOrSk(text: string): boolean {
  return /(^|\s)(GA|SK)\s*$/.test(text.toUpperCase());
}

export class TurnEncoder {
  private text = '';
  private sent: number[] = [];
  private reportedSubs = 0;

  /** What has been typed in this turn so far (as typed, not yet uppercased). */
  get typed(): string {
    return this.text;
  }

  /** Add typed text; returns only codes not sent before, and any new substitutions. */
  append(chars: string): { codes: Uint8Array; substitutions: Substitution[] } {
    this.text += chars;
    const cut = this.text.replace(/ +$/, '').length;
    const { codes, substitutions } = encodeText(this.text.slice(0, cut));
    const fresh = substitutions.slice(this.reportedSubs);
    this.reportedSubs = substitutions.length;
    return { codes: this.extend(codes), substitutions: fresh };
  }

  /** Send any held spaces now, without ending the turn. */
  flush(): Uint8Array {
    return this.extend(encodeText(this.text).codes);
  }

  /** End the turn: add " GA" (unless it ends in GA or SK) and CR LF; returns the rest. */
  end(): Uint8Array {
    const tail = endsWithGaOrSk(this.text) ? '\n' : ' GA\n';
    const rest = this.extend(encodeText(this.text + tail).codes);
    this.text = '';
    this.sent = [];
    this.reportedSubs = 0;
    return rest;
  }

  private extend(full: Uint8Array): Uint8Array {
    for (let i = 0; i < this.sent.length; i++) {
      if (full[i] !== this.sent[i]) {
        throw new Error('TurnEncoder: encoding is not an extension of the codes already sent');
      }
    }
    const fresh = full.slice(this.sent.length);
    this.sent.push(...fresh);
    return fresh;
  }
}
