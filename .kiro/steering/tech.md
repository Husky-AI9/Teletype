---
inclusion: always
---

# Tech

## Stack
- **TypeScript on Node 22** for the server and modem. ES modules. Strict mode.
- **Twilio** Programmable Voice, bidirectional Media Streams (8 kHz µ-law over WebSocket) and Messaging.
- **React + Vite** for the browser TTY emulator and the operator dashboard.
- **Vitest** for tests; **fast-check** for property-based tests.
- ASR, TTS and LLM sit behind provider-agnostic interfaces; pick vendors in the voice-relay spec.
- Hosting: one container on Fly.io or Railway.
- Use Context7 (MCP) to check current library APIs (Twilio SDKs, fast-check, Vite) instead of guessing.

## TTY signal facts (verify in design.md against minimodem `tdd` and TIA-825; cite the source)
- 45.45 baud, so one bit lasts about 22 ms (about 176 samples at 8 kHz).
- 5-bit Baudot (ITA2, US TTY variant) with two shift sets switched by **LTRS** and **FIGS** codes.
- Frame: 1 start bit (space), 5 data bits least significant bit first, stop bits (mark). minimodem `tdd` uses 2.0 stop bits.
- FSK tones in the US: mark ≈ 1400 Hz, space ≈ 1800 Hz. Mark is the idle state.
- Half-duplex: only one side transmits at a time; collisions garble text.
- Some TTYs return to LTRS after a space ("unshift on space").
- About 6 characters per second.

## Audio path (see audio-path.md)
Force PCMU (G.711 µ-law) end to end. Turn off echo cancellation, noise suppression and automatic gain control on the emulator's microphone track.

## Dependencies
- Keep the modem free of runtime dependencies; it is pure math.
- Ask before adding any new runtime dependency. State what it replaces and its license.
- **minimodem is GPL**: use it only from tests as an external command. Never import, vendor or ship it.

## Hook script contract
Hooks in `.kiro/hooks/` call these npm scripts with `npm run --if-present`. Add each script when its spec needs it, and keep the names exactly:

| Script | Runs |
|---|---|
| `test:codec` | Baudot codec unit tests and property tests |
| `test:minimodem` | Cross-check against minimodem; skips with a message if minimodem is missing |
| `test:golden` | Decodes every clip in `fixtures/audio/` and diffs against expected text |
| `test:guard` | Emergency-guard unit and property tests |
| `bench:latency` | Relay latency on recorded fixtures; prints a table |
| `test` | Everything above that is fast (under 60 s) |

Each script must finish in under 60 seconds and exit non-zero on failure.
