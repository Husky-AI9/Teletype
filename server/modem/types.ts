// Shared TypeScript types for server/modem

/** One substitution record produced by encodeText when a character is not in the TTY charset. */
export interface Substitution {
  /** 0-based index into the original input string. */
  index: number;
  /** The original character that was replaced. */
  original: string;
}

/** Result of encodeText(). */
export interface EncodeResult {
  /** Baudot code values (0–31) in transmission order. */
  codes: Uint8Array;
  /** Substitution records for characters that had no TTY representation. */
  substitutions: Substitution[];
}

/** Internal state carried by a stateful decoder. */
export interface DecoderState {
  /** Current shift set. */
  shift: 'LTRS' | 'FIGS';
  /** Whether USOS (unshift-on-space) is enabled. */
  usos: boolean;
}

/** Options for modulate(). */
export interface ModulateOptions {
  /** PCM sample rate in Hz. Default 8000. */
  sampleRate?: number;
  /** Mark (logical 1 / idle) frequency in Hz. Default 1400. */
  markHz?: number;
  /** Space (logical 0) frequency in Hz. Default 1800. */
  spaceHz?: number;
  /** Number of stop bits. Default 2.0. */
  stopBits?: number;
  /** Mark lead-in duration in milliseconds. Default 150. */
  leadInMs?: number;
}

/** Options for new Demodulator(). */
export interface DemodulatorOptions {
  /** PCM sample rate in Hz. Default 8000. */
  sampleRate?: number;
  /** Mark frequency in Hz. Default 1400. */
  markHz?: number;
  /** Space frequency in Hz. Default 1800. */
  spaceHz?: number;
  /** Minimum number of mark-power bit periods to declare carrier-on. Default 2. */
  carrierOnBits?: number;
  /** Number of below-threshold bit periods to declare carrier-off. Default 5. */
  carrierOffBits?: number;
}

/** Events emitted by the Demodulator via its callback. */
export type DemodulatorEvent =
  | { type: 'carrier-on' }
  | { type: 'carrier-off' }
  | { type: 'char'; code: number; confidence: number }
  | { type: 'framing-error' };
