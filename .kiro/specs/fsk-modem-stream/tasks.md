# Implementation Plan

## Overview

Builds Listen mode (see requirements.md and design.md): a streaming resampler and
microphone decoder in `emulator/src/core/`, session support for heard text, the
browser microphone source, the Listen panel on the TTY page, the How it works
paragraph, and a fake-microphone Playwright test. Pure modules first, tests first.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 1, "tasks": ["1"] },
    { "id": 2, "tasks": ["2"] },
    { "id": 3, "tasks": ["3"] },
    { "id": 4, "tasks": ["4"] },
    { "id": 5, "tasks": ["5"] },
    { "id": 6, "tasks": ["6", "7"] },
    { "id": 7, "tasks": ["8"] }
  ],
  "dependencies": {
    "2": ["1"], "3": ["2"], "4": ["3"], "5": ["4"], "6": ["5"], "7": ["5"], "8": ["6", "7"]
  }
}
```

## Tasks

- [x] 1. Resampler (`core/resampler.ts`)
  - Write `resampler.test.ts` and `resampler.prop.test.ts` first: pass-through, DC gain, output length, alias rejection; Properties 1 (chunking) and 2 (tone frequency).
  - _Requirements: 2.1, 8.1, 8.2_

- [x] 2. Microphone decoder (`core/micDecoder.ts`)
  - Write `micDecoder.test.ts` and `micDecoder.prop.test.ts` first, with the `fixtures/audio/` clips: each decodes to its `.txt` at its own rate and upsampled to 48 kHz, in random chunks (Property 3); events for carrier and confidence; `reset()` drops a cut character and reports carrier-off.
  - _Requirements: 2.1, 7.1, 8.1, 8.3_

- [x] 3. Session: heard text (`core/session.ts`, `core/line.ts`)
  - Write the new `session.test.ts` cases first: `HEARD BY MIC` lines; line ends at LF and at carrier-off; carrier lamp and CONF from the microphone; heard emergency turn shows the banner and runs no command; pause while sending with reset on resume; the "Hear my own tones" toggle; the 10 s no-tones message and that sending time does not count; Property 4 in `session.prop.test.ts`.
  - _Requirements: 2.2–2.6, 3.1–3.3, 4.3, 8.4_

- [x] 4. Browser microphone (`audio/mic.ts`, `audio/mic-worklet.js`)
  - Write `mic.test.ts` first: constraints have processing off; errors map to the plain messages; `stop()` stops tracks and closes the context (with mocked browser objects).
  - _Requirements: 1.2, 1.3, 1.5, 4.1, 4.2_

- [x] 5. Listen panel on the TTY page (`pages/Tty.tsx`, `App.tsx`, test helpers)
  - Write the new `Tty.test.tsx` cases first with a fake `MicSource`: no microphone request before Listen; "Listening" and Stop; privacy sentence; permission-denied message; Stop and leaving the page stop the microphone; toggle; keyboard; status region.
  - _Requirements: 1.1, 1.3, 1.4, 3.2, 3.3, 4.1, 4.2, 5.1–5.3_

- [x] 6. How it works paragraph (`pages/How.tsx`)
  - Add the case to `How.test.tsx` first.
  - _Requirements: 6.1_

- [x] 7. Fake-microphone browser test (`e2e/listen.spec.ts`, `playwright.config.ts`)
  - A second Playwright project with the fake-media flags and a fixture WAV; press Listen; the clip's text prints on a `HEARD BY MIC` line.
  - _Requirements: 7.2_

- [x] 8. Evidence and status
  - Add `docs/KIRO_USAGE.md` rows (re-scope and what Listen mode changed). Leave the Disclosure sections unchanged.
  - Run `npm run test`, `npm run typecheck` and `npm run test:e2e`; set fsk-modem-stream to `built` in `docs/SPEC_QUEUE.md`.
  - _Requirements: 7.3_
