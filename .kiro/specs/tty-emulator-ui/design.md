# Design Document: tty-emulator-ui

## Overview

A five-page website in `emulator/` (React 19 + Vite 8 + TypeScript) that rebuilds
`assets/teletype-prototype.html` from the Night Desk Kit, with a real signal path
on the Try the TTY page:

```
keystroke → encodeText (incremental) → modulate → [Web Audio | silent] → Demodulator → createDecoder → tape
                                                                                            │
                                                     Enter / GA → runGuarded → command handlers → Teletype replies (over the same line)
```

Everything that prints on Grandma's paper, apart from the emergency instruction,
has gone through `server/modem` as audio and been decoded. Every turn goes
through `server/guard`'s `runGuarded`. The pharmacy call is placed through
`server/twilio`'s `placeCall` with a transport that only exists in the browser.

The logic lives in a pure TypeScript core (`emulator/src/core/`) with no React or
DOM, driven by an injected clock and audio sink. Tests can therefore run the
whole line deterministically in Node. React components only render core state
and send user actions into it.

### Decisions

#### 1. The prototype is the reference, not the source

The Kit's `tokens.css` and `bundle.css` are loaded unchanged from `assets/`. The
prototype's own page CSS (top bar, hero, emu grid, phone, path, settings grid,
980px and 640px breakpoints) is rewritten in `emulator/src/styles/site.css` using
only Kit tokens. Copy and layout follow the prototype. Behaviour follows the
requirements wherever the prototype breaks a rule:

| Prototype | This design | Why |
|---|---|---|
| Tones only, nothing decodes | Loopback through `Demodulator` + `createDecoder` | Req 5.3 |
| 1.5 stop bits, no leading LTRS, own Baudot table | `server/modem` (2.0 stop bits, LTRS first) | Req 14.1, tech.md |
| Hard-coded SNR 21dB / CONF .94, ladder lit per keystroke | Only measured values, "--" otherwise | Req 9, product.md honesty rules |
| Printing animation off makes printing instant | Print speed always applies | Req 8.4, pacing promise |
| 120-char scrolling input as LCD | Last 20 characters of the turn | LcdDisplay README |
| Erase key | No erase; XXXX hint | A TTY cannot unsend (Req 5.10) |
| No FIGS key | Latching FIGS key | Figures from the on-screen keys |
| Instruction at normal size, no "No call placed" lamp | Large print, call lamp says "No call placed" | EmergencyScreen README |
| No header theme switch | ThemeSwitch in every header | ThemeSwitch README |
| Mirror tape `aria-hidden` | Mirror is a `role="log"` | PaperTape README |

#### 2. Screen the typed turn at once, act on the decoded turn

Characters go onto the line as they are typed. A "Try these" command, though, is
one burst of about 3 seconds, so the decoded turn can finish well after Enter. To
show the instruction within 1 second (Req 7.1), `runGuarded` screens the **typed**
turn the moment Enter or GA is pressed. Its handler then waits for the **decoded**
turn and acts only on that. The handler screens the decoded text again before
acting; if that fires and the first screening did not, the instruction prints
then. The dialer refuses emergency numbers regardless (emergency-guard Req 1.3).

#### 3. Pacing by stop bits

`modulate` takes a `stopBits` option, and stop bits are mark, the line's idle
state. Incoming text is paced by stretching each character's stop bits so that
one character takes `60 / (5 × wpm)` seconds:

```
stopBits = (45.45 × 12 / wpm) − 6      // 6 = start bit + 5 data bits
```

At 25 wpm that is about 15.8 stop bits per character (480 ms). At 45 wpm it is
6.1, still at or above the 2.0 default. One `modulate` call per segment keeps the
phase continuous, so there are no clicks. The demodulator reads one stop bit and
then hunts through the rest of the mark. The Braille profile splits a message
after each `.`, `!` or `?` and adds 900 ms of extra mark there (`leadInMs` of the
next segment). Segment joins happen only in mark. The audio sink applies a 5 ms
gain ramp at each join, and the decoder receives exactly the same faded samples.

Typed characters use the default 2.0 stop bits. The person's own typing sets
their pace.

#### 4. One half-duplex line, one decoder

`Line` owns a FIFO of bursts. Each burst has a speaker (YOU, SAM · SMS,
PHARMACY · VOICE, RELAY, TELETYPE) and its audio. Only one burst is on the line at
a time. A burst starts with a 150 ms mark lead-in when the line was idle, so the
carrier comes on. The line is silent between bursts, so `carrier-off` happens. As
playback time advances, the line feeds the burst's samples to the single
`Demodulator` in 20 ms chunks. Each decoded character belongs to the burst on the
line at that moment. Typing while the other side transmits is queued (Req 5.4).

**Half-duplex hold (added during implementation).** The reverse also applies.
While the person is mid-turn (the `TurnEncoder` has typed text), bursts from
the other side and from Teletype are held. They are released, in order, when
the turn ends. Without the hold, a Sam reply could land between two of the
user's keystrokes. Its LTRS/FIGS codes would then change the decoder's shift
state in the middle of the user's turn, and the user's later characters would
decode in the wrong shift. On a real line this is a collision, which TTY users
avoid by waiting for GA.

#### 5. Tape lines announce whole lines, not characters

The visible paper fills in character by character as text is decoded. Screen
readers and Braille displays need whole lines, though, not one announcement per
character. The `role="log"` region therefore holds only completed lines. The line
still printing renders in an `aria-hidden` span after the log, and moves into the
log when its burst ends.

#### 6. Measured values only

`server/modem` exposes `carrier-on`, `carrier-off`, `char` (with confidence) and
`framing-error`. The UI shows only those:
- the carrier lamp follows the carrier events;
- the LedLadder shows a CONF column, the mean confidence of the last 8 decoded
  characters, as a level from 0 to 10 with its two-decimal readout, and "--"
  while there is no carrier;
- MARK, SPACE and SNR show "--" and the text "Not measured yet" (decided
  2026-11-06), with no lit cells;
- the LCD static is `1 − (confidence − 0.5) / 0.5`, clamped to 0–1, and 0 when
  there is no carrier.

#### 7. Spaces wait for the next character

`encodeText` uses unshift-on-space. After a space it looks ahead and emits FIGS
again if the next printing character is a figure, so the codes for a space depend
on what follows. `TurnEncoder` therefore holds trailing spaces back. Once the turn
ends in a non-space character, the codes already sent can never change, and the
next keystroke sends exactly the new suffix. The space goes out with the next
character or with the end of the turn.

#### 8. The line keeps its own time

The line, the decoder and the tape run on a `performance.now()` clock. The audio
sink only plays: each segment is scheduled at
`audioContext.currentTime + (startTime − clock.now())`, and never earlier than
"now". If audio stalls or is blocked, decoding and printing carry on. The line
works at a fixed 48,000 Hz in the browser. `AudioBuffer`s are created at that
rate whatever the device rate is, and the browser resamples. Tests use 8,000 Hz.

#### 9. Sam's texts are not screened

The guard screens only what the TTY user sends (decided 2026-11-06). Sam's
messages and the scripted pharmacy lines print verbatim, even if they contain
words like HELP, and `runGuarded` is never called for them.

#### 10. Fonts are self-hosted

`main.tsx` imports the `@fontsource` CSS for Big Shoulders Display (700, 800),
Atkinson Hyperlegible Next (400, 700), Atkinson Hyperlegible Mono (500, 700),
Courier Prime (700) and VT323 (400). Vite bundles the font files, so the site
makes no request to Google. The Kit's `tokens.css` font stacks, with their
system fallbacks, are used as they are.

---

## Architecture

```
emulator/
├── index.html                 # fonts link, <html> theme bootstrap, #root
├── vite.config.ts             # root = emulator/, server.fs.allow repo root, react plugin
├── tsconfig.json              # jsx react-jsx, lib DOM, includes ../server/{modem,guard,twilio}
└── src/
    ├── main.tsx               # imports kit CSS + site.css, mounts <App/> in .tt-root.tt-desk
    ├── styles/site.css        # page layout only, Kit tokens only
    ├── core/                  # pure TS: no React, no DOM, no Web Audio
    │   ├── settings.ts        # load/save/validate settings (Storage injected)
    │   ├── theme.ts           # resolve theme, apply to <html> (injected doc + matchMedia)
    │   ├── turnEncoder.ts     # incremental encodeText for the current turn
    │   ├── pacing.ts          # text + wpm + profile → audio segments
    │   ├── line.ts            # half-duplex line: queue, clock, sink, demodulator, decoder
    │   ├── tape.ts            # tape lines, speakers, GA / (?) decoration, completion
    │   ├── script.ts          # contacts (masked), Sam replies, pharmacy call script
    │   ├── commands.ts        # decoded turn → command result
    │   └── session.ts         # wires everything; the one store the UI reads
    ├── audio/
    │   ├── webAudioSink.ts    # AudioContext playback with junction ramps
    │   └── clocks.ts          # AudioContext clock, performance.now clock
    ├── components/            # Kit components as React (one file each)
    ├── pages/                 # Home, Tty, Sam, How, Settings
    └── App.tsx                # shell: skip link, header, nav, ThemeSwitch, chip, footer, router
```

`emulator/src/core` imports `server/modem`, `server/guard` and `server/twilio`
only through their `index.ts`.

---

## Components and Interfaces

### Core interfaces

```typescript
interface Clock { now(): number /* seconds */; every(ms: number, fn: () => void): () => void }
interface AudioSink {
  readonly sampleRate: number;
  /** Schedule samples to start at `at` seconds on the clock; returns when they end. */
  play(samples: Float32Array, at: number): number;
}
```

- `FakeClock` (tests) advances only when told to. `SilentSink` keeps time without
  sound, for tones off or no audio.
- `WebAudioSink` creates one `AudioContext` lazily on the first user gesture. It
  schedules each segment as an `AudioBufferSourceNode` (Decision 8 explains the
  timing). The 5 ms ramps are already in the samples. If the context cannot
  start, the session keeps running silently and shows the Chip
  `Tones off · no audio`.

### TurnEncoder (`core/turnEncoder.ts`)

`append(text): Uint8Array` returns only the new codes. It re-encodes the whole
turn with `encodeText` and slices off what was already sent. If the result is not
an extension of what was sent (Property 2 says it always is), it throws, and the
session fails safe by ending the turn. `end(): Uint8Array` appends ` GA` (unless
the turn ends in GA or SK) plus `\n` (CR LF). Substitutions from `encodeText`
feed the "replaced with ?" hint (Req 5.9).

### Pacing (`core/pacing.ts`)

`pacedSegments(text, { wpm, profile, sampleRate }): Float32Array[]` returns one or
more segments built with `modulate(codes, { sampleRate, stopBits, leadInMs })`,
using the formula in Decision 3. With the Braille profile, wpm becomes 15 and a
segment ends after each `.`, `!` or `?`. The next segment's `leadInMs` is the
900 ms pause.

### Line (`core/line.ts`)

```typescript
class Line {
  constructor(deps: { clock: Clock; sink: AudioSink; onEvent: (e: LineEvent) => void })
  send(burst: { speaker: Speaker; segments: Float32Array[]; id: string }): void
  readonly busy: boolean
}
type LineEvent =
  | { type: 'burst-start' | 'burst-end'; id: string; speaker: Speaker }
  | { type: 'char'; id: string; speaker: Speaker; text: string; confidence: number }
  | { type: 'carrier'; on: boolean }
  | { type: 'framing-error'; id: string };
```

On each clock tick the line feeds the `Demodulator` every sample whose play time
has passed. It turns each `char` code into text with one `createDecoder` (USOS
on) and tags it with the burst on the line. `burst-end` fires after the burst's
last sample has been fed plus one bit of silence, so the last character is out.

### Tape (`core/tape.ts`)

Lines are `{ id, speaker, text, complete, large? }`. `appendChar` adds to the line
for the burst. `complete(id)` closes it. `printDirect(text, { large })` adds a
finished line at once, used only for the instruction. `decorate(text)` splits a
line into parts:
- a trailing `GA`, which renders boxed;
- `WORD (?)`, which renders as a ghosted word plus a boxed `(?)`;
- plain text.

CR and LF end a line and are not shown.

### Script (`core/script.ts`)

- **Contacts:** SAM (texts, +1 555 555 1234) and PHARMACY (calls, +1 555 555 0190).
  `maskNumber(n)` returns `***-***-` plus the last 4 digits.
- **Sam's replies, cycling:** 'Hi Gran! All good here. Coming Sunday?',
  'Yes, I will bring the pie.', 'Love you too, Gran.'
- **Pharmacy lines:** 'Main Street Pharmacy, how can I help you?',
  'Your refill is ready for pickup after three (?).', 'You are welcome. Goodbye.'
- Every scripted string passes `encodeText` with no substitutions (checked by a
  test).

### Commands (`core/commands.ts`)

`handleTurn(decoded: string, state): CommandResult` is pure. It returns the lines
Teletype will send and the side effects to run (thread message, Sam reply, call
start or end, CRT lines). It matches Requirement 6 in order: SK forms, HELP, MORE,
TO, CALL, in-call speech, then the unknown reply. The HELP text is
`COMMANDS: TO SAM (MESSAGE) GA / CALL PHARMACY GA / HELP GA / SK` (the same
commands, in the same order, as the "Try these" list; `MORE GA` still works but
is not listed), using
parentheses because `<` and `>` cannot be sent.

### Session (`core/session.ts`)

The single store, created once in `App` and read with `useSyncExternalStore`. It
survives route changes (Req 1.5).

- `type(char)`, `endTurn()`, `tryThis(command)`, `samSends(text)`,
  `setSettings(...)`.
- `endTurn()`:
  1. Send the turn's tail codes on the line.
  2. Call `runGuarded(guard, { text: typedTurn, userId: 'demo-grandma', channel: 'tty' }, handler, print)`.
- `print(line)`:
  - if the line is `INSTRUCTION`: `tape.printDirect(line, { large: true })`, show
    the banner, set the call lamp to "No call placed" and add a CRT metadata
    notice;
  - otherwise: send the line on the line as a TELETYPE burst, paced.
- `handler`: awaits the decoded turn, screens it again, runs `handleTurn`, and
  carries out its effects. A call goes through
  `placeCall({ to: contact.number, userId }, { transport: demoTransport, log })`;
  `demoTransport.placeCall` starts the scripted call. A `CALL` to an emergency
  number never reaches the transport.
- **CALL and the guard (added during implementation).** If the guard fired on a
  `CALL` turn because of emergency language (for example `CALL PHARMACY HELP`),
  no call is placed. An emergency number in a `CALL` turn is still passed to
  `placeCall`, so the dialer's own refusal is exercised; it throws
  `EmergencyNumberError` before the transport is called. Other numbers make the
  demo transport throw, which prints `IN THIS DEMO YOU CAN CALL PHARMACY GA`.
- **Order of output.** A command's effects run before its printed lines. `SENT
  TO SAM GA` is sent with a burst-end callback, and Sam's scripted reply starts
  1800 ms after it finishes printing. The pharmacy replies 1500 ms after each
  spoken turn.
- **Lifetime.** `App` creates the session and the theme controller in effects,
  not in `useMemo`, and disposes them in the effect cleanup. Under React
  StrictMode, effects run, clean up and run again, so a memoised session would be
  disposed (its clock stopped) and then reused. The Playwright suite caught this.
  The App renders nothing until the session exists.
- Guard events go to an in-memory metadata log, shown nowhere except a CRT line
  "Guard fired HH:MM. No call placed. Message text is not logged."

### React components (`components/`)

One component per Kit README: `Chip`, `DymoLabel`, `Module`, `KeyCap`, `Toggle`,
`Selector`, `Fader`, `ThemeSwitch`, `Lamp`, `LcdDisplay`, `LedLadder`,
`PaperTape`, `Transcript`, `CrtScreen`, `EmergencyBanner` and `TtyDevice`. Each
renders the Kit's class names and the ARIA the README requires, and does nothing
else.

### Pages (`pages/`)

| Page | Content (copy follows the prototype unless noted) |
|---|---|
| Home | Hero (Dymo category, headline, lede, two KeyCap links), example TTY (marked "Example"), How a conversation goes (3 steps), Who it's for (4), safety strip with never-911 text and the prototype chip |
| Try the TTY | Intro + demo chip, TtyDevice (banner overlay slot), side column: "Try these" (4 buttons) and CrtScreen with call lamp |
| Text as Sam | Phone (thread log + compose form), mirror PaperTape (log), explanation |
| How it works | Signal path (6 steps: keys, Baudot, FSK tones, line, decode and guard, SMS or voice), three promises plates, prototype strip |
| Settings | Display, Pacing, Trusted contacts, Privacy plates |

The How it works page gets an extra step compared with the prototype, because
Req 11.1 separates keys, Baudot code and FSK tones.

---

## Data Models

### Settings (`localStorage`, prefix `tt.`)

| Key | Type | Default | Valid |
|---|---|---|---|
| `tt.theme` | `'auto' \| 'dark' \| 'light' \| 'contrast'` | `'auto'` | listed values |
| `tt.print` | `'classic' \| 'clear'` | `'classic'` | listed values |
| `tt.large` | `'1' \| '0'` | `'0'` | listed values |
| `tt.motion` | `'1' \| '0'` | `'1'` | listed values |
| `tt.wpm` | integer string | `'25'` | 10–45 |
| `tt.wpmBeforeBraille` | integer string | absent | 10–45 |
| `tt.profile` | `'standard' \| 'braille'` | `'standard'` | listed values |
| `tt.tones` | `'1' \| '0'` | `'1'` | listed values |

Choosing Braille saves the current speed in `tt.wpmBeforeBraille` and sets 15;
choosing Standard restores it. Moving the print speed to anything but 15 while
in Braille switches the profile to Standard at the new speed and clears the
saved speed (added during implementation, so the Braille radio is never checked
at a speed Braille does not use).

Anything else gives that key's default (Req 2.5). `auto` removes `data-theme`, so
`tokens.css` follows the system. The ThemeSwitch shows the effective theme from
`matchMedia('(prefers-color-scheme: dark)')`.

### Session state

```typescript
interface SessionState {
  turn: { typed: string; lcd: string /* last 20 */; figs: boolean; hint: string | null };
  tape: TapeLine[];
  crt: Array<{ kind: 'in' | 'out' | 'system'; meta: string; body: string }>;
  thread: Array<{ from: 'sam' | 'gran'; text: string; at: string }>;
  lamps: { carrier: boolean; turn: 'yours' | 'theirs'; call: 'none' | 'voice' | 'refused' };
  meters: { confidence: number | null; staticLevel: number };
  banner: boolean;
  call: { step: number } | null;
}
```

---

## Correctness Properties

Each property is a seeded fast-check test running the core with `FakeClock` and
`SilentSink` at 8000 Hz.

### Property 1: Loopback is faithful
*For any* turn over the TTY character set, typed one keystroke at a time with
random gaps, the decoded text equals `decodeCodes(encodeText(turn).codes)`.
**Validates: Requirements 15.1, 5.1, 5.3**

### Property 2: Incremental encoding is exact
*For any* string, the concatenation of `TurnEncoder.append` results, one
character at a time, equals `encodeText(string).codes`.
**Validates: Requirements 15.2, 5.1**

### Property 3: Guard first
*For any* turn containing a default emergency number or phrase, the first tape
line created after Enter is the instruction, the banner is on, and the demo
transport is never called.
**Validates: Requirements 15.3, 6.1, 7.1, 7.2, 7.4**

### Property 4: Pacing
*For any* text and wpm in 10–45, the decoded text equals the sent text, and the
time between consecutive decoded characters is within 5% of `60 / (5 × wpm)` s.
**Validates: Requirements 15.4, 8.1, 8.3**

### Property 5: Nothing lost
*For any* sequence of turns and Sam messages, every line sent appears on the tape
exactly once and in order.
**Validates: Requirements 15.5, 1.5, 8.3**

### Property 6: Settings round trip
*For any* valid settings, save then load returns them. *For any* stored strings,
load returns a valid settings object, with defaults where values were invalid.
**Validates: Requirements 15.6, 2.4, 2.5**

---

## Error Handling

| Situation | Behavior | Requirement |
|---|---|---|
| AudioContext blocked or missing | Use `SilentSink`; show `Tones off · no audio` chip; decoding continues | 5.2 |
| Typed character not in the TTY set | Sent as `?`; hint "That key isn't on a TTY. It was sent as ?" | 5.9 |
| Backspace | Nothing unsent; hint about XXXX | 5.10 |
| Typing while the other side transmits | Queued; turn lamp says "Their turn" | 5.4 |
| Framing error on the line | The decoder skips it; no character printed; nothing is invented | 5.3, 9.3 |
| Decoded turn differs from the typed turn | Act on the decoded turn; screen it again | 6.1 |
| TurnEncoder sees a non-extending encode | End the turn; print `TRY: TO SAM HI GA OR CALL PHARMACY GA` | 5.1 |
| Storage unavailable or bad values | Defaults, kept in memory | 2.5 |
| `placeCall` throws `EmergencyNumberError` | `runGuarded` prints the instruction; no call | 7.4 |

---

## Testing Strategy

- **Runner:** Vitest with two projects in a root `vitest.config.ts`:
  - `node`: the existing `server/` and `tests/` suites, unchanged;
  - `emulator`: `emulator/src/**`, with jsdom and the React plugin.
  `npm run test:emulator` runs the emulator project. `npm run test` runs both
  (slow suites still excluded).
- **Core:** unit tests per module plus Properties 1–6, with `FakeClock` and
  `SilentSink`, at 8000 Hz to keep sample counts small. Each property uses
  100 runs and short strings (at most 20 characters) so the suite stays under 60 s.
- **Components and pages:** `@testing-library/react` and `user-event`. Tests
  check roles, names, `aria-current`, `aria-pressed`, `aria-checked`, focus after
  navigation, keyboard-only operation of every control, and that banner and
  tape updates use the right live regions.
- **Automated a11y:** `axe-core` runs on every page in all three themes inside
  jsdom (rules that need layout, such as colour contrast, are not reliable in
  jsdom and are covered by the checklist).
- **Browser checks (Requirement 16):** `@playwright/test` with Chromium,
  `emulator/e2e/*.spec.ts`. `emulator/playwright.config.ts` starts the Vite dev
  server through `webServer` (port 5199, `reuseExistingServer` off in CI). The
  suite covers reflow at 640 and 320 px (with the web fonts and with only the
  system fallbacks), 980px stacking, fixed device size, the
  banner overlay and a keyboard-only flow. What it cannot judge (real tones heard,
  contrast by eye) goes in `emulator/CHECKLIST.md`.
- **Type checks:** `npm run typecheck` adds `tsc --noEmit -p emulator/tsconfig.json`
  and `tsc --noEmit -p emulator/e2e/tsconfig.json`.
- **Fonts:** each weight is imported as `@fontsource/<family>/<weight>`. The
  packages' `exports` map `./*` to `./*.css`, so writing `700.css` resolves to
  `700.css.css` and fails. `src/fontsource.d.ts` declares the modules for
  TypeScript.

### npm scripts

| Script | Command |
|---|---|
| `emulator:dev` | `vite --config emulator/vite.config.ts` |
| `emulator:build` | `vite build --config emulator/vite.config.ts` |
| `test:emulator` | `vitest run --project emulator` |
| `test:e2e` | `playwright test -c emulator/playwright.config.ts` |
| `test` | `vitest run --exclude "**/*.slow.test.ts"` (both projects) |
| `typecheck` | existing two passes plus `tsc --noEmit -p emulator/tsconfig.json` and `tsc --noEmit -p emulator/e2e/tsconfig.json` |

### New dependencies

| Package | Kind | Why |
|---|---|---|
| `react`, `react-dom` | runtime | the site (approved in the seed and tech.md) |
| `@fontsource/big-shoulders-display`, `@fontsource/atkinson-hyperlegible-next`, `@fontsource/atkinson-hyperlegible-mono`, `@fontsource/courier-prime`, `@fontsource/vt323` | runtime | self-hosted Kit fonts (OFL) |
| `vite`, `@vitejs/plugin-react` | dev | dev server and build |
| `@types/react`, `@types/react-dom` | dev | types |
| `jsdom`, `@testing-library/react`, `@testing-library/user-event` | dev | component tests |
| `axe-core` | dev | automated accessibility checks |
| `@playwright/test` | dev | real-browser checks (Requirement 16) |
