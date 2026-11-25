// Public API of server/modem (Req 7.1). Matches the list in
// .kiro/specs/baudot-codec/design.md, "Public API".

// Text ↔ codes
export { encodeText } from './encoder.js';
export { createDecoder, decodeCodes } from './decoder.js';

// Codes ↔ audio
export { modulate } from './modulator.js';
export { Demodulator } from './demodulator.js';

// G.711 µ-law
export { mulawEncode, mulawDecode } from './mulaw.js';

// Types
export type {
  EncodeResult,
  Substitution,
  DecoderState,
  ModulateOptions,
  DemodulatorOptions,
  DemodulatorEvent,
} from './types.js';
