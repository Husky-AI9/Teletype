# Requirements Document

## Introduction

tty-lab is a small MCP server in `mcp/tty-lab/` that wraps Teletype's modem (`server/modem`) as tools, so Kiro can make, damage and decode real TTY audio while building later specs. It encodes text to a WAV file, decodes a WAV file back to text and events, adds seeded noise, applies clock drift, and mixes two signals to simulate a collision. It is a development tool: it runs locally over stdio, is never deployed, and writes only inside its own output folder.

The first real use is a measurement: a noise sweep and a drift sweep on a 100-character message, reported in `docs/MODEM_LAB.md`.

## Glossary

- **Tool:** an MCP tool exposed by the server: `encode_tdd`, `decode_tdd`, `add_noise`, `apply_drift`, `simulate_collision`.
- **Repo root:** the folder that holds `package.json`, found from the server's own file location, not from the working directory.
- **Output folder:** `mcp/tty-lab/out/`. The only place the server writes.
- **TTY-printable string:** a string of characters in the modem's `TTY_CHARSET` other than CR, LF and NUL.
- **SNR:** signal-to-noise ratio in dB, measured against the RMS of the whole input signal.
- **Drift:** a sender clock error of `percent`. The signal is time-scaled by `1 / (1 + percent/100)`, so +2% plays 2% fast (higher tones, shorter bits), and the file keeps its sample rate.
- **CER (character error rate):** Levenshtein edit distance between the sent text and the decoded text, divided by the sent text's length.

## Requirements

### Requirement 1: Server and transport

**User Story:** As Kiro, I want the modem as MCP tools, so that I can test audio behaviour while building without writing scratch scripts.

#### Acceptance Criteria

1. THE SYSTEM SHALL be a TypeScript MCP server on Node 22 using the official `@modelcontextprotocol/sdk` over the stdio transport, started with `tsx` like the modem CLI.
2. THE SYSTEM SHALL expose exactly five tools: `encode_tdd`, `decode_tdd`, `add_noise`, `apply_drift` and `simulate_collision`, each with a description and a validated input schema.
3. THE SYSTEM SHALL import `server/modem` only through its public `index.ts` (plus `server/modem/wav.ts` for WAV files) and SHALL NOT copy or change any modem file.
4. THE SYSTEM SHALL write nothing to stdout except MCP protocol messages; diagnostics go to stderr.
5. THE SYSTEM SHALL be registered in `.kiro/settings/mcp.json` next to `context7`, with `autoApprove` listing exactly the five tools.

### Requirement 2: encode_tdd

**User Story:** As Kiro, I want text turned into a TTY WAV file, so that I have known audio to test with.

#### Acceptance Criteria

1. WHEN `encode_tdd(text, sampleRate = 8000)` is called THE SYSTEM SHALL encode the text with `encodeText`, modulate it with `modulate` at `sampleRate`, write a 16-bit mono WAV to the output folder and return its path.
2. THE SYSTEM SHALL also return the sample rate, duration in milliseconds, number of codes and any substitutions (position and original character) the modem made.
3. IF `text` is empty or longer than 2000 characters, or `sampleRate` is not an integer from 8000 to 48000, THEN THE SYSTEM SHALL return a tool error and write nothing.

### Requirement 3: decode_tdd

**User Story:** As Kiro, I want any TTY WAV decoded with its events, so that I can see exactly what the demodulator heard.

#### Acceptance Criteria

1. WHEN `decode_tdd(wavPath)` is called THE SYSTEM SHALL decode the WAV, run it through one `Demodulator` and one `createDecoder` at the file's sample rate, and return the decoded text.
2. THE SYSTEM SHALL return every event in order, each with its time in milliseconds: `carrier-on`, `carrier-off`, `char` (code, the decoded text it produced, confidence) and `framing-error`.
3. THE SYSTEM SHALL return summary counts (characters, framing errors, carrier-on events) and the mean and minimum character confidence, or null for both when no character was decoded.

### Requirement 4: add_noise

**User Story:** As Kiro, I want repeatable noise, so that a test result can be reproduced exactly.

#### Acceptance Criteria

1. WHEN `add_noise(wavPath, snrDb, seed)` is called THE SYSTEM SHALL add white Gaussian noise at `snrDb` relative to the input's RMS and write the result as a new WAV in the output folder.
2. THE SYSTEM SHALL generate the noise from `seed` only, so the same input, SNR and seed always give byte-identical output.
3. IF `snrDb` is outside -20 to 60 or `seed` is not an integer, THEN THE SYSTEM SHALL return a tool error.

### Requirement 5: apply_drift

**User Story:** As Kiro, I want to simulate a sender whose clock runs fast or slow, so that I can test the demodulator's timing recovery.

#### Acceptance Criteria

1. WHEN `apply_drift(wavPath, percent)` is called THE SYSTEM SHALL time-scale the signal as defined in the Glossary, keep the file's sample rate, and write the result to the output folder.
2. THE SYSTEM SHALL be deterministic: the same input and percent always give byte-identical output.
3. IF `percent` is outside -10 to 10 THEN THE SYSTEM SHALL return a tool error.

### Requirement 6: simulate_collision

**User Story:** As Kiro, I want two transmissions mixed as on a half-duplex line, so that I can see what a collision does to decoding.

#### Acceptance Criteria

1. WHEN `simulate_collision(wavA, wavB, offsetMs)` is called THE SYSTEM SHALL add signal B into signal A starting `offsetMs` after A starts, extend the result to the end of the later signal, and write it to the output folder.
2. IF the mix exceeds full scale THEN THE SYSTEM SHALL scale the whole result down to a peak of 1.0, and report that it did.
3. IF the two files have different sample rates, or `offsetMs` is negative or over 60000, THEN THE SYSTEM SHALL return a tool error.

### Requirement 7: Paths and files

**User Story:** As the project owner, I want the tool to touch only what it should, so that an MCP call can't read or overwrite files elsewhere.

#### Acceptance Criteria

1. THE SYSTEM SHALL resolve every input path against the repo root, follow symbolic links, and reject any path whose real location is outside the repo root.
2. THE SYSTEM SHALL reject input files larger than 50 MB, and files that are not 16-bit mono PCM WAV, with a tool error naming the problem.
3. THE SYSTEM SHALL write output only to `mcp/tty-lab/out/`, with names it generates itself (tool name plus a short content hash), and SHALL never take an output path from the caller.
4. THE SYSTEM SHALL return output paths relative to the repo root.
5. `mcp/tty-lab/out/` SHALL be listed in `.gitignore`.

### Requirement 8: Tests and scripts

**User Story:** As the developer, I want the tools tested, so that a measurement made with them can be trusted.

#### Acceptance Criteria

1. THE SYSTEM SHALL have unit tests for each tool's handler, including its errors, and a test that the server lists exactly the five tools.
2. THE SYSTEM SHALL provide `npm run test:mcp` and `npm run mcp:tty-lab`, include the tests in `npm run test` and the code in `npm run typecheck`, and keep the tests under 60 seconds.
3. Tests SHALL write only to a temporary output folder and SHALL clean it up.

### Requirement 9: The modem lab report

**User Story:** As a judge or developer, I want measured numbers on how the modem copes with noise and drift.

#### Acceptance Criteria

1. THE SYSTEM SHALL, through the MCP tools in a Kiro chat, run a noise sweep at 20, 10, 5, 0 and -5 dB SNR and a drift sweep at -3, -2, -1, +1, +2 and +3 % on one 100-character TTY-printable message.
2. THE SYSTEM SHALL record in `docs/MODEM_LAB.md` the message, the seeds, the CER and framing-error count for every step, and how CER was computed. Every number SHALL come from a tool result; none SHALL be estimated.

### Requirement 10: Correctness property

**User Story:** As the developer, I want the round trip checked over many strings.

#### Acceptance Criteria

The property test (fast-check, seeded, seed printed on failure) SHALL check:

1. **Round trip:** for any TTY-printable string, `encode_tdd` then `decode_tdd` returns the same text.
