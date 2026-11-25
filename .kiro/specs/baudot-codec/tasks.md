# Implementation Plan

## Overview

Builds the offline Baudot codec in `server/modem/` (see requirements.md and
design.md): the character table, text ↔ code encoder and decoder, FSK modulator
and demodulator, G.711 µ-law helpers, WAV helpers, a manual CLI and the public API.
Tests come first for each pure module, then integration, golden-audio and
minimodem oracle tests. All 13 tasks are complete.

## Task Dependency Graph

Tasks in the same wave do not depend on each other and can run in parallel.

```json
{
  "waves": [
    { "id": 1, "tasks": ["1"] },
    { "id": 2, "tasks": ["2", "13"] },
    { "id": 3, "tasks": ["3", "5"] },
    { "id": 4, "tasks": ["4", "6"] },
    { "id": 5, "tasks": ["7"] },
    { "id": 6, "tasks": ["8", "9", "12"] },
    { "id": 7, "tasks": ["10", "11"] }
  ],
  "dependencies": {
    "2": ["1"],
    "3": ["2"],
    "4": ["3"],
    "5": ["2"],
    "6": ["3"],
    "7": ["4", "5", "6"],
    "8": ["7"],
    "9": ["7"],
    "10": ["9"],
    "11": ["9"],
    "12": ["5", "7"],
    "13": ["1"]
  }
}
```

## Tasks

- [x] 1. Add npm scripts (hook script contract)
  - Add `test:codec`, `test:minimodem`, `test:golden` and `test` to `package.json` with the exact names in `tech.md`:
    `test:codec` = `vitest run server/modem`, `test:minimodem` = `vitest run tests/minimodem.test.ts`,
    `test:golden` = `vitest run tests/golden-audio.test.ts`, `test` = `vitest run`.
  - Install `vitest` and `fast-check` (latest stable, check Context7) as dev dependencies so every later task can run its tests.
  - Done when: `npm run test:codec` exits 0. With no test files yet, add `--passWithNoTests` to `test:codec`. The other three scripts may exit non-zero until their test files exist.
  - _Requirements: 7.3_

- [x] 2. Character table (`server/modem/table.ts`)
  - Two readonly arrays `LTRS: ReadonlyArray<string | null>` and `FIGS: ReadonlyArray<string | null>`, 32 entries each, indexed by 5-bit code.
  - Named constants `CODE_LTRS = 31`, `CODE_FIGS = 27`, `CODE_SP = 4`, `CODE_CR = 8`, `CODE_LF = 2`, `CODE_NULL = 0`.
  - A comment block at the top reproducing the full 32-row table and citing the source:
    `// Source: Kamal Mostafa, minimodem 0.24, src/baudot.c (GPLv3+)`, `// http://www.whence.com/minimodem`,
    `// Used as a reference; no minimodem code is copied here.`
  - Helper `charToCode(ch: string): { code: number; set: 'LTRS' | 'FIGS' | 'BOTH' | null }`.
  - Write `server/modem/table.test.ts` first: every LTRS and FIGS character appears in `charToCode` output; `charToCode` returns null for characters in neither set; SP, CR and LF are in both sets; smoke-test known codes ('A' → code 3 LTRS, '3' → code 1 FIGS).
  - Done when: `npm run test:codec` passes.
  - _Requirements: 1, 2_

- [x] 3. Encoder (`server/modem/encoder.ts`)
  - Write `server/modem/encoder.test.ts` first, then implement `encodeText`.
  - Tests cover: `"HELLO"` encodes to the expected codes; LTRS first (Req 1.2); exactly one shift when crossing sets (Req 1.3); no shift when the character is in the current set; lowercase encoded as uppercase (Req 1.4); `?` substitution with records (Req 1.5); `\n` as CR, LF (Req 1.7); USOS re-shift after space before a FIGS-only character (Req 1.6); USOS can be disabled.
  - `server/modem/encoder.prop.test.ts` (fast-check): text round trip `decodeCodes(encodeText(s).codes) === s.toUpperCase()`; minimal shifts (Req 6.2).
  - Done when: `npm run test:codec` passes.
  - _Requirements: 1.1–1.7, 6.2_

- [x] 4. Decoder (`server/modem/decoder.ts`)
  - Write `server/modem/decoder.test.ts` first, then implement `createDecoder` / `decodeCodes`.
  - Tests cover: LTRS and FIGS switch state without output (Req 2.1); USOS space returns to LTRS when enabled (Req 2.2); a code with no character in the current set gives placeholder `·` and an error event (Req 2.3); starts in LTRS (Req 2.5); splitting a known code array at every index gives the same text (Req 2.4).
  - `server/modem/decoder.prop.test.ts` (fast-check): text round trip (Req 6.1); chunk invariance (Req 6.3).
  - Done when: `npm run test:codec` passes.
  - _Requirements: 2.1–2.5, 6.1, 6.3_

- [x] 5. µ-law helpers (`server/modem/mulaw.ts`)
  - Write `server/modem/mulaw.test.ts` first, then implement G.711 µ-law encode/decode.
  - Originally planned checks: at least 8 spot checks against ITU-T G.711 Table 1; `mulawDecode(mulawEncode(sample))` within ±4; byte round trip for all 256 bytes.
  - `server/modem/mulaw.prop.test.ts` (fast-check): µ-law byte round-trip property (Req 6.7).
  - Outcome: `mulaw.ts` uses the standard G.711 table; tests assert exact values for 12 bytes. The "within ±4" check was replaced by those exact-value checks (±4 cannot hold for µ-law), and the round trip follows Req 6.7 as amended on 2026-11-06 (0x7F re-encodes as 0xFF).
  - Done when: `npm run test:codec` passes.
  - _Requirements: 3.6, 6.7_

- [x] 6. Modulator (`server/modem/modulator.ts`)
  - Write `server/modem/modulator.test.ts` first, then implement `modulate`.
  - Tests cover: output length within ±1 sample of the expected total at 8 kHz and 48 kHz (Req 3.1, 3.2); mark lead-in of at least `leadInMs` of 1400 Hz, default 150 ms (Req 3.5); phase continuity, `|sample[i] - sample[i-1]|` never above the bound from the maximum per-sample phase advance (Req 3.4); default 1400 Hz mark and 1800 Hz space (Req 3.2); `stopBits` can be overridden.
  - `server/modem/modulator.prop.test.ts` (fast-check): originally planned as the audio round trip (Req 6.4), wired fully in Task 8.
  - Outcome: modulator-only properties are in `modulator.prop.test.ts`; the audio round-trip property is in `demodulator.prop.test.ts`.
  - Done when: `npm run test:codec` passes.
  - _Requirements: 3.1–3.5, 6.4_

- [x] 7. Demodulator (`server/modem/demodulator.ts`)
  - Write `server/modem/demodulator.test.ts` first, then implement `Demodulator`.
  - Tests cover: clean audio from our modulator decodes exactly (Req 4.1); `carrier-on` / `carrier-off` (Req 4.4, 4.5); `framing-error` for a hand-built bad-stop-bit frame; `char` confidence in (0, 1] (Req 4.5); 8 kHz µ-law input via `mulawDecode` (Req 4.7); silence and white noise emit no characters (Req 4.4); 64-sample chunks give the same events as one push (Req 4.6).
  - `server/modem/demodulator.prop.test.ts` (fast-check): chunk invariance (Req 6.5); drift tolerance in [−2%, +2%] (Req 6.6, 4.3).
  - Done when: `npm run test:codec` passes.
  - _Requirements: 4.1–4.7, 6.5, 6.6_

- [x] 8. Integration test (`tests/codec-integration.test.ts`)
  - Full chain `encodeText` → `modulate` → `Demodulator` → `createDecoder`, text equals the original (uppercased).
  - Tests cover: round trip at 8 kHz; round trip at 48 kHz; 10 dB white noise with ≤1% character error rate over 100+ characters (Req 4.2); +2% and −2% baud-rate drift (Req 4.3).
  - Outcome: the 10 dB noise case uses 119 characters.
  - Done when: `npm run test` passes.
  - _Requirements: 4.1, 4.2, 4.3, 6.4_

- [x] 9. Golden audio fixtures and test (`fixtures/audio/`, `tests/golden-audio.test.ts`)
  - Write `tests/generate-fixtures.ts`: generates the five clips in design.md (`clean-8k`, `clean-48k`, `noisy-10db`, `drift-plus2`, `drift-minus2`) as `.wav`, `.txt` and `.json` siblings in `fixtures/audio/`. Run once to populate; do not re-run in CI.
  - Write `tests/golden-audio.test.ts`: demodulates every `.wav` with a `.txt` sibling and asserts the text matches; prints a diff on failure and never weakens the assertion.
  - `.json` metadata contains at least `{ "generator": "teletype/tests/generate-fixtures.ts", "sampleRate": 8000, "snrDb": null, "driftPct": 0, "date": "2026-11-06" }`.
  - Outcome: WAV helpers are in `server/modem/wav.ts`.
  - Done when: `npm run test:golden` passes.
  - _Requirements: 5.5_

- [x] 10. minimodem oracle test (`tests/minimodem.test.ts`)
  - If minimodem is absent, skip every test with `"minimodem not found – install with: apt install minimodem"` and exit 0 (Req 5.3).
  - Our modulator → `minimodem --rx tdd` → text matches the original (Req 5.1).
  - `minimodem --tx tdd` audio → our demodulator → text matches the original (Req 5.2).
  - Invoke minimodem only through `child_process.spawn`; no import, no vendoring (Req 5.4).
  - Outcome: detection uses `minimodem --version` instead of `which`, so it works on Windows; skips cleanly where minimodem is missing.
  - Done when: `npm run test:minimodem` passes with minimodem installed, and passes (skips) without it.
  - _Requirements: 5.1–5.4_

- [x] 11. CLI (`server/modem/cli.ts`)
  - Two subcommands: `encode <text> <output.wav>` (`encodeText` → `modulate` → WAV file with a minimal header via `fs.writeFileSync`) and `decode <input.wav>` (read WAV, strip header, `Demodulator`, print decoded text to stdout).
  - Node built-ins only; no runtime dependencies. No automated CLI tests; tested manually. A comment at the top of `cli.ts` shows the example commands.
  - Outcome: run with `npx tsx server/modem/cli.ts` or `npm run modem --`; the rate flag accepts `--rate N`, `--rate=N`, `-r N`.
  - Done when: `encode "HELLO GA" test.wav` produces a WAV that `decode test.wav` prints as `HELLO GA`.
  - _Requirements: 7.4_

- [x] 12. Public API and `index.ts` (`server/modem/index.ts`)
  - `server/modem/index.ts` re-exports exactly the symbols listed in design.md.
  - `server/modem/types.ts` holds the shared types (`EncodeResult`, `Substitution`, `DecoderState`, `ModulateOptions`, `DemodulatorOptions`, `DemodulatorEvent`).
  - A smoke test imports from `index.ts` (not the individual files) and checks each export is defined, so a future rename cannot silently break the contract.
  - Outcome: the contract test is `server/modem/index.test.ts`; `decodeCodes` is exported as well, per Req 7.1.
  - Done when: `npm run test:codec` passes and TypeScript compiles with zero errors.
  - _Requirements: 7.1_

- [x] 13. KIRO_USAGE.md entry
  - Append one row to `docs/KIRO_USAGE.md`: 2026-11-06, baudot-codec: character table sourced from minimodem 0.24 (oracle, GPL); stop bits set to 2.0 to match `minimodem tdd`; replacement char is `?`; npm scripts added per the hook script contract in tech.md.
  - Done when: the row is present in `docs/KIRO_USAGE.md`.
  - _Requirements: working-agreement.md (keep evidence)_

## Notes

- **Requirement amended:** Req 6.7 (µ-law round trip) was amended on 2026-11-06 because the standard G.711 table has two zero codes (0x7F and 0xFF). Task 5 follows the amended wording.
- **Dev tools added after asking:** `tsx` (runs the CLI), `typescript` and `@types/node` (for `npm run typecheck`). No runtime dependencies.
- **Req 4.2 (1,000 characters):** covered by `tests/noise-1000.slow.test.ts`, run with `npm run test:codec:slow` (excluded from `npm run test`). 1,000 seeded random characters at 10 dB SNR; measured CER 0.00% against a 1% limit (2026-11-06). Task 8 keeps a 119-character check in the main suite.
- **Windows:** `npm run modem -- … --rate N` drops the rate flag in PowerShell; call `npx tsx server/modem/cli.ts` directly for rates other than 8000 Hz.

## Follow-up fixes

- [x] 14. Correct the US TTY figures table (reopened 2026-11-06)
  - Codes 5, 9 and 11 in FIGS did not match TIA-825 / minimodem's US table: code 5 (S) is BELL, code 9 (D) is `$`, code 11 (J) is `'`. Found while drafting tty-emulator-ui.
  - `table.ts`: corrected entries; `BELL` and `CODE_BELL` exported; BELL is non-printing and kept out of `TTY_CHARSET`.
  - `decoder.ts`: BELL calls the new `onBell` option and prints nothing.
  - Tests: `table.test.ts` pins all 32 FIGS entries; `decoder.test.ts` covers BELL, `$` and `'`; `minimodem.test.ts` adds `IT'S $5, OK?` in both directions (skipped on machines without minimodem).
  - Golden fixtures regenerated, because two clips contained an apostrophe encoded on the old code.
  - _Requirements: 1.1, 2.1, 5.1, 5.2_
