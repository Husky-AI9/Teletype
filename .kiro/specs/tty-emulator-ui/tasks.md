# Implementation Plan

## Overview

Builds the five-page Teletype site in `emulator/` (see requirements.md and
design.md). The pure core comes first, test first: settings, theme, turn encoder,
pacing, line, tape, script, commands and session, with Properties 1–6. Then the
Kit components, the shell and the five pages, then the accessibility checks and
evidence. `server/modem`, `server/guard`, `server/twilio` and `assets/` are
imported, never edited.

## Task Dependency Graph

Tasks in the same wave do not depend on each other and can run in parallel.

```json
{
  "waves": [
    { "id": 1, "tasks": ["1"] },
    { "id": 2, "tasks": ["2", "4", "5", "8", "9"] },
    { "id": 3, "tasks": ["3", "6", "10"] },
    { "id": 4, "tasks": ["7", "11", "12"] },
    { "id": 5, "tasks": ["13", "14"] },
    { "id": 6, "tasks": ["15", "16", "17", "18", "19"] },
    { "id": 7, "tasks": ["20"] },
    { "id": 8, "tasks": ["21"] }
  ],
  "dependencies": {
    "2": ["1"], "4": ["1"], "5": ["1"], "8": ["1"], "9": ["1"],
    "3": ["2"],
    "6": ["5"],
    "7": ["6"],
    "10": ["8", "9"],
    "11": ["4", "6", "8", "9", "10"],
    "12": ["1"],
    "13": ["12"],
    "14": ["3", "11", "12"],
    "15": ["13", "14"],
    "16": ["7", "11", "13", "14"],
    "17": ["11", "13", "14"],
    "18": ["13", "14"],
    "19": ["2", "3", "13", "14"],
    "20": ["15", "16", "17", "18", "19"],
    "21": ["20"]
  }
}
```

## Tasks

- [x] 1. Scaffold `emulator/` and scripts
  - Add `react`, `react-dom` and the five `@fontsource` font packages (runtime), plus `vite`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`, `jsdom`, `@testing-library/react`, `@testing-library/user-event` and `axe-core` (dev), at exact latest versions.
  - `emulator/index.html` (theme bootstrap, no Google Fonts link), `vite.config.ts` (root `emulator/`, `server.fs.allow` the repo root), `tsconfig.json`, `src/main.tsx` importing `assets/tokens.css`, `assets/components/bundle.css` and `src/styles/site.css`, inside `.tt-root.tt-desk`.
  - Root `vitest.config.ts` with `node` and `emulator` projects. Scripts `emulator:dev`, `emulator:build`, `test:emulator`; extend `typecheck`.
  - A smoke test renders the app and finds the wordmark.
  - Done when: `npm run test:emulator`, `npm run test`, `npm run typecheck` and `npm run emulator:build` pass.
  - _Requirements: 14.1–14.5_

- [x] 2. Settings store (`core/settings.ts`)
  - Write `settings.test.ts` first: defaults; every key round trips; invalid and missing values fall back; storage that throws; Braille saves and restores the previous wpm.
  - `settings.prop.test.ts`: Property 6.
  - _Requirements: 2.4, 2.5, 8.2, 15.6_

- [x] 3. Theme controller (`core/theme.ts`)
  - Write `theme.test.ts` first, with injected `document` and `matchMedia`: auto removes `data-theme`; a pick sets it and is saved; the effective theme follows system changes only in auto; contrast is never chosen automatically.
  - _Requirements: 2.1–2.3_

- [x] 4. Turn encoder (`core/turnEncoder.ts`)
  - Write `turnEncoder.test.ts` first: new codes only; `end()` adds ` GA` + CR LF, except after GA or SK; substitutions reported; FIGS letters.
  - `turnEncoder.prop.test.ts`: Property 2.
  - _Requirements: 5.1, 5.6, 5.7, 5.9, 15.2_

- [x] 5. Pacing (`core/pacing.ts`)
  - Write `pacing.test.ts` first: the stopBits formula at 10, 25 and 45 wpm; Braille splits after `.`/`!`/`?` with a 900 ms pause; segments decode back to the text through `Demodulator` + `decodeCodes`.
  - `pacing.prop.test.ts`: Property 4 (offline decode, character timing within 5%).
  - _Requirements: 8.1–8.3, 15.4_

- [x] 6. Line (`core/line.ts`) with `FakeClock` and `SilentSink`
  - Write `line.test.ts` first: one burst at a time in FIFO order; lead-in when idle; carrier events from the demodulator only; characters tagged with their burst; `burst-end` after the last character; 5 ms ramps at segment joins, and the decoder gets the same samples.
  - `line.prop.test.ts`: Property 1.
  - _Requirements: 5.2–5.4, 9.1, 15.1_

- [x] 7. Audio sinks and clocks (`audio/webAudioSink.ts`, `audio/clocks.ts`)
  - Write `webAudioSink.test.ts` first against a mocked `AudioContext`: lazy creation on first gesture, back-to-back scheduling, gain ramps, fallback to `SilentSink` when the context cannot start.
  - _Requirements: 5.2_

- [x] 8. Tape model (`core/tape.ts`)
  - Write `tape.test.ts` first: characters go to their burst's line; a line completes on burst end; `printDirect` adds a finished large line ahead of queued output; decorate boxes a trailing GA and splits `WORD (?)`; CR/LF are not shown; nothing is dropped or reordered.
  - _Requirements: 7.2, 8.3, 8.5, 8.6_

- [x] 9. Script and contacts (`core/script.ts`)
  - Write `script.test.ts` first: `maskNumber` gives `***-***-NNNN`; every scripted string encodes with no substitutions; contact numbers are not emergency numbers (checked with `server/guard`); one pharmacy line holds `(?)`.
  - _Requirements: 6.2, 6.4, 12.3_

- [x] 10. Commands (`core/commands.ts`)
  - Write `commands.test.ts` first: every command in Requirement 6, including the not-on-list and empty TO replies, CALL to another target, HELP text with only TTY characters, all SK forms, MORE, in-call speech and the unknown reply.
  - _Requirements: 6.2–6.10_

- [x] 11. Session (`core/session.ts`)
  - Write `session.test.ts` first: typing goes onto the line and prints only when decoded; `endTurn` runs `runGuarded` on the typed turn and acts on the decoded one; the instruction prints directly in large print and the banner shows within 1 s (FakeClock); the call lamp says "No call placed"; the pharmacy call goes through `placeCall` with the demo transport; Teletype replies go over the line; Sam's messages are paced; state survives as long as the session exists.
  - `session.prop.test.ts`: Property 3 and Property 5.
  - _Requirements: 1.5, 5.4, 5.5, 6.1, 6.11, 7.1–7.6, 9.1–9.4, 10.2, 10.4, 15.3, 15.5_

- [x] 12. Kit controls (`components/` Chip, DymoLabel, Module, KeyCap, Toggle, Selector, Fader, ThemeSwitch, Lamp)
  - Write `controls.test.tsx` first: Kit class names; `role="switch"` + `aria-checked` + ON/OFF; native radios and range with labels; `aria-pressed` on latching keys and theme buttons; lamps always render their word; keyboard operation.
  - _Requirements: 2.2, 9.5, 13.1, 13.4, 13.7_

- [x] 13. Kit displays (`components/` LcdDisplay, LedLadder, PaperTape, Transcript, CrtScreen, EmergencyBanner, TtyDevice)
  - Write `displays.test.tsx` first: LCD shows the last 20 characters and its static comes from props; the ladder shows readouts and "--"; the tape log holds only completed lines and the printing line is `aria-hidden`; GA boxed and `(?)` ghosted; the banner is `role="alert"` with the fixed text and no motion classes; TtyDevice part order.
  - _Requirements: 4.1, 4.2, 5.5, 7.5, 8.5, 8.6, 9.3, 9.4, 13.3_

- [x] 14. App shell and router (`App.tsx`, `styles/site.css`)
  - Write `App.test.tsx` first: five hash routes, unknown routes go Home; skip link first; header with nav, ThemeSwitch and prototype chip; footer; `aria-current`, `document.title` and focus on `h1` after navigation; one `main` and one `h1` per page; the session survives navigation.
  - _Requirements: 1.1–1.5, 13.1_

- [x] 15. Home page (`pages/Home.tsx`)
  - Write `Home.test.tsx` first: hero copy and both links; three steps; four groups; never-911 strip with the prototype chip; examples labelled as examples; no measured-looking numbers.
  - _Requirements: 3.1–3.3, 13.8_

- [x] 16. Try the TTY page (`pages/Tty.tsx`)
  - Write `Tty.test.tsx` first: physical typing reaches the turn; on-screen keys, FIGS latch, GA and SK; Enter ends the turn; the four "Try these" buttons; the banner overlays the device; the CRT log; lamps and ladder from session state; the demo chip; Backspace hint.
  - _Requirements: 4.1–4.5, 5.5–5.10, 6.1, 7.1–7.5, 9.1–9.5, 13.2_

- [x] 17. Text as Sam page (`pages/Sam.tsx`)
  - Write `Sam.test.tsx` first: the thread log; the labelled message field and Send; a sent message reaches Grandma's line and tape; the mirror is a log with the same print style and large print; Grandma's messages show in the thread; the explanation text.
  - _Requirements: 10.1–10.5_

- [x] 18. How it works page (`pages/How.tsx`)
  - Write `How.test.tsx` first: the six ordered steps with 1400/1800 Hz and 45.45 baud; three promises with their "simulated here" notes; the prototype statement.
  - _Requirements: 11.1–11.3_

- [x] 19. Settings page (`pages/Settings.tsx`)
  - Write `Settings.test.tsx` first: each control applies at once and is saved; both wpm faders stay in sync; Braille sets 15 and Standard restores the previous speed; masked contacts with what each can do; the privacy notice and chip.
  - _Requirements: 2.2–2.4, 8.2, 12.1–12.4_

- [x] 20. Accessibility and browser checks
  - `a11y.test.tsx`: `axe-core` on all five pages in dark, light and contrast, with no violations among the rules jsdom supports.
  - Add `@playwright/test`, install Chromium, and write `emulator/playwright.config.ts` plus `emulator/e2e/*.spec.ts` for Requirement 16: reflow at 640 and 320 px, 980px stacking, fixed device size, banner overlay, keyboard-only flow. Add the `test:e2e` script.
  - Write `emulator/CHECKLIST.md` for what neither jsdom nor Playwright can judge (tones heard, contrast by eye, a screen-reader pass), and record honestly what was and was not checked.
  - _Requirements: 4.2, 4.3, 13.1–13.6, 16.1–16.5_

- [x] 21. Evidence and status
  - Add `docs/KIRO_USAGE.md` evidence rows where a spec line, hook or steering rule changed what was built.
  - Run `npm run test` and `npm run typecheck`; set tty-emulator-ui to `built` in `docs/SPEC_QUEUE.md`.
  - _Requirements: 14.4_

## Notes

- **Kit authorship:** the Kit and prototype in `assets/` were made with Kiro.
- **Prototype deviations:** these are deliberate and listed in design.md, Decision 1.
- **Prerequisite done:** the US TTY figures table in `server/modem` was corrected first, as baudot-codec Task 14.
