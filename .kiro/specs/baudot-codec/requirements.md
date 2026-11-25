# Requirements Document

## Introduction

The Baudot codec converts text to the 5-bit Baudot code used by TTY devices and back, and converts that code to 45.45-baud FSK audio and back. Every Teletype feature depends on it, and it is the riskiest piece of the project: if text does not survive text → audio → text, nothing else works.

This spec covers offline operation on buffers and files. Streaming over live phone calls is the next spec (`fsk-modem-stream`). The code lives in `server/modem/`, is pure TypeScript and has no runtime dependencies.

## Glossary

- **Code:** a 5-bit Baudot value, 0–31.
- **LTRS / FIGS:** shift codes that select the letters set or the figures set.
- **TTY character set:** every character representable in either shift set of the US TTY variant of ITA2.
- **Mark / space:** the two FSK tones. US TTY: mark ≈ 1400 Hz (logical 1, idle), space ≈ 1800 Hz (logical 0).
- **Frame:** 1 start bit (space), 5 data bits least significant bit first, then stop bits (mark).
- **Unshift on space (USOS):** receiver behavior on some TTYs where a space returns to LTRS.
- **Oracle:** minimodem in `tdd` mode, used only in tests as an independent implementation.

## Requirements

### Requirement 1: Text to codes

**User Story:** As the Teletype server, I want to turn outgoing text into Baudot codes, so that a TTY prints exactly that text.

#### Acceptance Criteria

1. WHEN text contains only characters in the TTY character set THE SYSTEM SHALL produce a code sequence that decodes back to the same text.
2. WHEN encoding starts THE SYSTEM SHALL emit LTRS first so the receiver's shift state is known.
3. WHEN the next character belongs to the other shift set THE SYSTEM SHALL emit exactly one shift code before it, and SHALL NOT emit a shift code when the character is in the current set or in both sets.
4. WHEN text contains lowercase letters THE SYSTEM SHALL encode them as uppercase.
5. WHEN text contains a character outside the TTY character set THE SYSTEM SHALL substitute a documented replacement and report each substitution (position, original character) to the caller.
6. WHERE USOS compatibility is enabled (default: enabled) THE SYSTEM SHALL emit FIGS again after a space when the next character is a figure.
7. THE SYSTEM SHALL encode line breaks as carriage return followed by line feed.

### Requirement 2: Codes to text

**User Story:** As the Teletype server, I want to turn received Baudot codes into text, so that I can understand what the TTY user typed.

#### Acceptance Criteria

1. WHEN the decoder receives LTRS or FIGS THE SYSTEM SHALL switch shift state and SHALL NOT output a character.
2. WHERE USOS compatibility is enabled WHEN the decoder receives a space THE SYSTEM SHALL switch to LTRS.
3. WHEN the decoder receives a code with no character in the current shift set THE SYSTEM SHALL output a visible placeholder, emit an error event and continue decoding.
4. WHEN codes arrive in chunks of any size THE SYSTEM SHALL produce the same output as when they arrive all at once (decoder state carries across chunks).
5. THE SYSTEM SHALL start decoding in LTRS.

### Requirement 3: Codes to audio (modulation)

**User Story:** As the Teletype server, I want to produce real TTY audio, so that a real or emulated TTY can receive text over a phone call.

#### Acceptance Criteria

1. WHEN modulating THE SYSTEM SHALL produce linear PCM at a caller-chosen sample rate, supporting at least 8000 Hz and 48000 Hz.
2. THE SYSTEM SHALL use a bit duration of 1/45.45 s within ±0.5%, and mark and space frequencies that default to 1400 Hz and 1800 Hz and can be configured.
3. THE SYSTEM SHALL frame each code as one start bit (space), five data bits least significant bit first, and configurable stop bits; the default and its source (minimodem `tdd` or TIA-825) SHALL be cited in design.md.
4. THE SYSTEM SHALL keep phase continuous across bit boundaries.
5. WHEN a transmission starts THE SYSTEM SHALL send a mark lead-in of configurable length (default 150 ms).
6. THE SYSTEM SHALL provide µ-law (G.711) encode and decode helpers for 8 kHz telephone audio.

### Requirement 4: Audio to codes (demodulation)

**User Story:** As the Teletype server, I want to decode TTY audio, so that I can read what the user types even on an imperfect line.

#### Acceptance Criteria

1. WHEN given clean audio produced by our modulator THE SYSTEM SHALL recover the exact code sequence.
2. WHEN white noise is added at the signal-to-noise ratio set in design.md (target: 10 dB) THE SYSTEM SHALL keep the character error rate at or below 1% over at least 1,000 random characters.
3. WHEN the sender's baud rate drifts by up to ±2% THE SYSTEM SHALL still recover the exact code sequence from clean audio.
4. WHEN no TTY carrier is present (silence, noise or speech) THE SYSTEM SHALL emit no characters.
5. THE SYSTEM SHALL emit events: `carrier-on`, `carrier-off`, `char` (with a confidence value) and `framing-error`.
6. WHEN audio is pushed in chunks of any size THE SYSTEM SHALL produce the same events as when it is pushed all at once.
7. THE SYSTEM SHALL accept 8 kHz µ-law input as delivered by Twilio Media Streams.

### Requirement 5: Independent cross-check

**User Story:** As the developer, I want our codec checked against an independent implementation, so that two wrongs can't make a right.

#### Acceptance Criteria

1. WHEN `npm run test:minimodem` runs and minimodem is installed THE SYSTEM SHALL modulate random TTY text with our encoder and decode it with `minimodem --rx tdd`, and the text SHALL match.
2. WHEN `npm run test:minimodem` runs and minimodem is installed THE SYSTEM SHALL decode audio from `minimodem --tx tdd` with our demodulator, and the text SHALL match.
3. WHEN minimodem is not installed THE SYSTEM SHALL skip these tests with a message explaining how to install it, and exit with success.
4. THE SYSTEM SHALL invoke minimodem only as an external command from tests and SHALL NOT import, vendor or ship it.
5. THE SYSTEM SHALL write a small set of generated clips (clean, noisy, drifted) with expected text into `fixtures/audio/` for the golden-audio tests.

### Requirement 6: Correctness properties

**User Story:** As the developer, I want property-based tests, so that the codec is checked on thousands of inputs I would never write by hand.

#### Acceptance Criteria

The property tests (fast-check) SHALL check:

1. **Text round trip:** for any string over the TTY character set, `decodeCodes(encodeText(s)) == s`.
2. **Minimal shifts:** for any string, the number of shift codes emitted equals the number of set changes the string requires (plus the initial LTRS, plus USOS re-shifts when enabled).
3. **Chunk invariance (codes):** for any code sequence and any chunking, decoding gives the same text.
4. **Audio round trip:** for any string over the TTY character set, demodulating our modulated audio returns the same codes, at both 8000 Hz and 48000 Hz.
5. **Chunk invariance (audio):** for any audio buffer and any chunking, the demodulator emits the same events.
6. **Drift tolerance:** for drift in [-2%, +2%], the audio round trip still holds.
7. **µ-law round trip:** for every byte except 0x7F, decoding then encoding returns the same byte; 0x7F (negative zero) re-encodes as 0xFF, since both are zero.
   - *Amended 2026-11-06:* the original wording ("any µ-law byte") cannot hold for the standard G.711 table, where 0x7F and 0xFF both decode to 0 and the encoder can return only one byte for 0.

### Requirement 7: API and scripts

**User Story:** As the developers of later specs, I want a small, stable API, so that the stream, emulator and MCP specs can build on it.

#### Acceptance Criteria

1. THE SYSTEM SHALL export from `server/modem/index.ts`: `encodeText`, `decodeCodes` (stateful decoder), `modulate`, a streaming `Demodulator` with `push(samples)` and an event callback, and the µ-law helpers.
2. THE SYSTEM SHALL have no runtime dependencies in `server/modem/`; fast-check and Vitest are dev dependencies only.
3. THE SYSTEM SHALL add the npm scripts `test:codec`, `test:minimodem` and `test:golden` as named in the hook script contract in `tech.md`, each finishing in under 60 seconds.
4. THE SYSTEM SHALL provide a small CLI for manual checks: text to a WAV file, and a WAV file to text.

## Open questions

1. Which source is authoritative for the US TTY figures set: TIA-825-A or minimodem's table? Decide in design.md and cite it.
2. Default stop bits: 1.5 or 2.0? Decide in design.md with the source.
3. Exact replacement character for unsupported characters (Requirement 1.5).
