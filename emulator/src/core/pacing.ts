// Print pacing (design.md, Decision 3). Incoming text is paced by stretching each
// character's stop bits: stop bits are mark, the line's idle state, so the text
// decodes the same and simply arrives at the chosen speed.

import { encodeText, modulate } from '../../../server/modem/index.js';
import type { Profile } from './settings';
import { toTtyText } from './graphemes';

/**
 * US TTY baud rate (TIA-825). server/modem uses the same value but does not
 * export it from index.ts; pacing.test.ts pins the two together.
 */
export const BAUD_RATE = 45.45;

/** Fade at the start and end of every segment, inside mark, so joins never click. */
export const FADE_MS = 5;
/** Extra pause after . ! ? in the Braille profile. */
export const BRAILLE_PAUSE_MS = 900;
export const BRAILLE_WPM = 15;

/** Seconds per character at `wpm` words per minute (5 characters per word). */
export function secondsPerChar(wpm: number): number {
  return 60 / (5 * wpm);
}

/** Stop bits that make one character (start + 5 data + stop) last secondsPerChar(wpm). */
export function stopBitsFor(wpm: number): number {
  return BAUD_RATE * secondsPerChar(wpm) - 6;
}

/** Return a copy with linear fades over the first and last FADE_MS. */
export function fadeEdges(samples: Float32Array, sampleRate: number): Float32Array {
  const out = new Float32Array(samples);
  const n = Math.min(Math.round((FADE_MS / 1000) * sampleRate), Math.floor(out.length / 2));
  for (let i = 0; i < n; i++) {
    const g = i / n;
    out[i] *= g;
    out[out.length - 1 - i] *= g;
  }
  return out;
}

export interface PaceOptions {
  wpm: number;
  profile: Profile;
  sampleRate: number;
  /** Mark before the first character: 150 ms when the line was idle, else 1 ms (one bit). */
  leadInMs: number;
}

/** Split after each . ! or ? (Braille profile), keeping the punctuation with its sentence. */
function sentences(text: string): string[] {
  const parts = text.match(/[^.!?]*[.!?]+|[^.!?]+$/g) ?? [text];
  return parts.filter(p => p.length > 0);
}

/**
 * Text → faded audio segments for the line. One segment in the Standard profile;
 * in Braille, one per sentence, each after a 900 ms pause, at 15 wpm.
 */
export function pacedSegments(text: string, opts: PaceOptions): Float32Array[] {
  const wpm = opts.profile === 'braille' ? BRAILLE_WPM : opts.wpm;
  const stopBits = stopBitsFor(wpm);
  const tty = toTtyText(text).text; // one ? per grapheme a TTY cannot print
  const pieces = opts.profile === 'braille' ? sentences(tty) : [tty];
  return pieces.map((piece, i) => {
    const { codes } = encodeText(piece);
    const leadInMs = i === 0 ? Math.max(1, opts.leadInMs) : BRAILLE_PAUSE_MS;
    return fadeEdges(modulate(codes, { sampleRate: opts.sampleRate, stopBits, leadInMs }), opts.sampleRate);
  });
}

/** One typed burst: default 2.0 stop bits, faded, with a lead-in of at least one bit. */
export function typedSegment(codes: Uint8Array, sampleRate: number, leadInMs: number): Float32Array {
  return fadeEdges(modulate(codes, { sampleRate, leadInMs: Math.max(1, leadInMs) }), sampleRate);
}
