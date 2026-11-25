// Per-grapheme replacement (Req 8.3). server/modem replaces each code point a TTY
// cannot print with ?, so an emoji made of several code points ("❤️" is two,
// a family emoji is many) would print as several ?. A person sees one symbol, so
// the emulator replaces each user-perceived character (grapheme) with one ?
// before the text reaches the modem.
import { encodeText } from '../../../server/modem/index.js';

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** Split text into graphemes (what a person sees as one character). */
export function graphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), (s) => s.segment);
}

/** True when the modem can send this grapheme without any substitution. */
function printable(g: string): boolean {
  if (g === '\r\n' || g === '\n' || g === '\r') return true;
  return encodeText(g).substitutions.length === 0;
}

/** Replace each grapheme a TTY cannot print with one ?. Case is left to the modem. */
export function toTtyText(text: string): { text: string; replaced: number } {
  let replaced = 0;
  const out = graphemes(text).map((g) => {
    if (printable(g)) return g;
    replaced++;
    return '?';
  });
  return { text: out.join(''), replaced };
}
