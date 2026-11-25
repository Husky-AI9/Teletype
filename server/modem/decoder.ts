import {
  LTRS, FIGS, BELL,
  CODE_LTRS, CODE_FIGS, CODE_SP,
} from './table.js';
import type { DecoderState } from './types.js';

export type { DecoderState };

/** Visible placeholder emitted when a code has no character in the current shift set. */
export const DECODE_PLACEHOLDER = '·';

/** Callback for error events emitted by the decoder. */
export type DecoderErrorCallback = (code: number, shift: 'LTRS' | 'FIGS') => void;

export interface DecoderOptions {
  /** Unshift-on-space: when a space is received, switch to LTRS. Default: true. */
  usos?: boolean;
  /** Called whenever a code has no printable character in the current set. */
  onError?: DecoderErrorCallback;
  /** Called for BELL (FIGS code 5). BELL prints nothing. */
  onBell?: () => void;
}

export interface Decoder {
  /**
   * Decode a chunk of Baudot codes into text.
   * State (shift, usos) carries across calls.
   */
  push(codes: Uint8Array | number[]): string;
  /** Current decoder state (for inspection in tests). */
  readonly state: DecoderState;
  /** Reset decoder to initial state. */
  reset(): void;
}

/**
 * Create a stateful Baudot decoder.
 *
 * Starts in LTRS (Req 2.5). Processes codes in any chunk size (Req 2.4).
 */
export function createDecoder(options: DecoderOptions = {}): Decoder {
  const usos = options.usos !== false;
  const onError = options.onError;
  const onBell = options.onBell;

  let shift: 'LTRS' | 'FIGS' = 'LTRS';

  function push(codes: Uint8Array | number[]): string {
    let out = '';
    for (const code of codes) {
      if (code === CODE_LTRS) {
        shift = 'LTRS';
        continue; // Req 2.1
      }
      if (code === CODE_FIGS) {
        shift = 'FIGS';
        continue; // Req 2.1
      }

      const table = shift === 'LTRS' ? LTRS : FIGS;
      const ch = table[code];

      // USOS: space switches back to LTRS (Req 2.2)
      if (usos && ch === ' ') {
        shift = 'LTRS';
      }

      if (ch === BELL) {
        onBell?.();
        continue; // a bell event, not a character
      }

      if (ch === null || ch === '\0') {
        // No character in this set (Req 2.3)
        onError?.(code, shift);
        out += DECODE_PLACEHOLDER;
        continue;
      }

      out += ch;
    }
    return out;
  }

  function reset(): void {
    shift = 'LTRS';
  }

  return {
    push,
    reset,
    get state(): DecoderState {
      return { shift, usos };
    },
  };
}

/**
 * Convenience: decode an entire code array at once.
 * Each call creates a fresh decoder, so this is stateless.
 */
export function decodeCodes(codes: Uint8Array | number[], options?: DecoderOptions): string {
  return createDecoder(options).push(codes);
}
