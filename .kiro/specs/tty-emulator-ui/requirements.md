# Requirements Document

## Introduction

The tty-emulator-ui spec builds the Teletype website in `emulator/`: five pages (Home, Try the TTY, Text as Sam, How it works, Settings) in React + Vite + TypeScript. It replaces the seed's two-pane description. Judges and families use it without any hardware.

On the Try the TTY page, the person plays Grandma on a browser TTY. Typing produces real Baudot tones from `server/modem`. A loopback decodes those same tones, and the paper prints what was decoded. Every finished line goes through `runGuarded` from `server/guard` before any command runs, so an emergency number or phrase shows the 911 instruction and never dials.

The reference for every page is `assets/teletype-prototype.html`, built from the Night Desk UI kit in `assets/`. The site runs on a local dev server only. There is no backend, no Twilio and nothing deployed. Replies from Sam and the pharmacy are scripted and labelled as simulated.

## Glossary

- **Kit:** the read-only Night Desk UI kit in `assets/`: `tokens.css`, `components/bundle.css`, component READMEs and the prototype. It was made with Kiro.
- **Line:** the simulated phone line between Grandma's TTY and Teletype. It carries one audio burst at a time (half-duplex).
- **Loopback:** feeding the exact audio samples that are played (or would be played, with tones off) into a `server/modem` `Demodulator` and `createDecoder`, so the tape prints decoded text.
- **Turn:** one line the TTY user types, ended by `GA` or Enter.
- **Hearing world:** Sam and the pharmacy. Their side is shown on the CrtScreen and on Sam's phone.
- **Instruction:** `FOR EMERGENCY HANG UP AND DIAL 911 NOW` (from `server/guard`).
- **Print speed:** words per minute at which incoming text prints, 10–45 wpm. One word is 5 characters.
- **Measured value:** a number or level computed from the modem's real output (carrier events, decode confidence) or from the line's real state. Anything else is not a measured value.

## Requirements

### Requirement 1: Site shell and navigation

**User Story:** As a judge or family member, I want a clear five-page site, so that I can find the TTY, the family's side and the explanation without help.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide five pages at the hash routes `#home`, `#tty`, `#sam`, `#how` and `#settings`. An empty or unknown hash SHALL show Home.
2. THE SYSTEM SHALL show on every page a header with the wordmark (set in type), a navigation landmark labelled "Main" with a link to each page, the ThemeSwitch and the chip `Prototype · not FCC certified`. It SHALL also show a footer that repeats that Teletype is a prototype and that emergencies need a direct 911 call from the TTY.
3. WHEN a page is shown THE SYSTEM SHALL mark its nav link with `aria-current="page"` and set `document.title` to the page name followed by "· Teletype". WHEN the person navigates to a page (not on the first load, so the skip link stays first) THE SYSTEM SHALL move focus to the page's `h1`.
4. THE SYSTEM SHALL give each page exactly one `main` landmark and one `h1`, and provide a "Skip to content" link as the first focusable element.
5. WHEN the person moves between pages THE SYSTEM SHALL keep the line, the tape, Sam's thread and any call running, so nothing printing is lost.

### Requirement 2: Theme and saved settings

**User Story:** As a TTY user or helper, I want my display choices remembered on this device, so that the site looks right every time I open it.

#### Acceptance Criteria

1. WHEN no theme has been chosen on this device THE SYSTEM SHALL follow `prefers-color-scheme`: dark when the system prefers dark, otherwise light. It SHALL never choose high contrast automatically.
2. WHEN the person picks a theme in the ThemeSwitch or in Settings THE SYSTEM SHALL apply it at once by setting `data-theme` on `<html>` to `dark`, `light` or `contrast`, save the choice on this device, and stop following the system.
3. WHERE "Match my device" is chosen in Settings THE SYSTEM SHALL follow the system again, including when the system setting changes while the page is open.
4. THE SYSTEM SHALL save and restore on this device: theme, print style (`classic` / `clear`, default `classic`), large print (default off), printing animation (default on), print speed (default 25 wpm), reading profile (`standard` / `braille`, default `standard`) and audible tones (default on).
5. IF saved settings are missing, unreadable or out of range THEN THE SYSTEM SHALL use the defaults for those settings and keep working.
6. THE SYSTEM SHALL use only the Kit's tokens for colour, so every component keeps its shape and position across the three themes.

### Requirement 3: Home page

**User Story:** As a judge or family member deciding whether to care, I want one page that says what Teletype is and how to try it.

#### Acceptance Criteria

1. THE SYSTEM SHALL show a hero with the Kit's category label, one headline, a lede naming the two real commands (`TO SAM HI GA`, `CALL PHARMACY GA`), and two calls to action: "Try the TTY" (GA keycap style, goes to `#tty`) and "Text Grandma as Sam" (goes to `#sam`).
2. THE SYSTEM SHALL show a "How a conversation goes" section in three steps, a "Who it's for" section with four groups (deafblind readers, deaf seniors, rural users, anyone in an outage), and the never-911 promise with the chip `Prototype · not FCC certified`.
3. THE SYSTEM SHALL mark example tapes and meters on Home as examples and SHALL NOT show any number on Home that was not measured.

### Requirement 4: The TTY device and page layout

**User Story:** As someone playing Grandma, I want the machine to stay put, so that I can read the paper and type without the layout jumping.

#### Acceptance Criteria

1. THE SYSTEM SHALL build the TTY from the Kit's TtyDevice parts, top to bottom: head (badge and coupler), PaperTape, LcdDisplay, status row (lamps and LedLadder), keyboard well, foot (print speed Fader and audible tones Toggle), grille.
2. THE SYSTEM SHALL keep the device at a fixed size while it is used. The paper and the CRT screen are fixed-height windows that scroll inside, lamp labels have fixed widths, and the EmergencyBanner overlays the device instead of resizing it.
3. THE SYSTEM SHALL place a "Try these" list and the hearing-world CrtScreen beside the device. Below 980px CSS width, they stack as "Try these", then the device, then the CrtScreen. (Amended 2026-11-07: was "device first".)
7. THE SYSTEM SHALL lay the device out at a fixed 640 CSS px wide and at most 760px tall at every viewport width, with its grid column the same width. WHERE the space is narrower than 640px THE SYSTEM SHALL scale the device down as one unit instead of reflowing it. (Added 2026-11-07.)
8. THE SYSTEM SHALL let the header scroll away with the page at every width, so it never covers the machine, and SHALL keep it to one row of at most 64px at 1280 CSS px and wider, so the whole machine fits a 1280×800 screen. (Added 2026-11-07; widened from "below 980px" the same day.)
4. WHEN new text prints and the person has not scrolled the paper up THE SYSTEM SHALL keep the newest line in view. WHEN the person has scrolled up THE SYSTEM SHALL leave their scroll position alone.
5. THE SYSTEM SHALL show the chip `Demo line · simulated, nothing is really sent` on the TTY page.

### Requirement 5: Typing, tones and loopback decode

**User Story:** As someone playing Grandma, I want my typing to make real TTY tones and the paper to print what was actually received, so that the demo shows the real signal path.

#### Acceptance Criteria

1. WHEN the person types a character on the physical keyboard or the on-screen keys THE SYSTEM SHALL encode it with `server/modem` (`encodeText`) as part of the current turn, send only codes not already sent, and modulate them with `modulate` at the line's sample rate. A typed space SHALL go out with the next character or with the end of the turn, because unshift-on-space needs to know what follows it.
2. WHERE audible tones are on THE SYSTEM SHALL play every burst through Web Audio with no clicks. WHERE tones are off, or audio is unavailable, THE SYSTEM SHALL still run the burst through the line silently, in real time.
3. THE SYSTEM SHALL feed the same samples, as they play, into one `Demodulator` and one `createDecoder` for the line. The tape SHALL print each character only when it has been decoded.
4. THE SYSTEM SHALL carry one burst on the line at a time, in order. Typing while the other side is printing SHALL wait until the line is free, and the turn lamp SHALL say whose turn it is.
5. THE SYSTEM SHALL show the last 20 characters of the current turn on the LcdDisplay, uppercase, over the ghost cells.
6. THE SYSTEM SHALL provide the on-screen keyboard: three letter rows (`QWERTYUIOP`, `ASDFGHJKL`, `ZXCVBNM`), a latching FIGS key, Space, `SK` ("Hang up") and `GA` ("Your turn"). Each letter key's figure legend SHALL be what `server/modem`'s figures table holds for that key's code (`BEL` for S). WHILE FIGS is latched, letter keys type their figure. S in figures (BELL) SHALL send nothing in this demo and SHALL say so next to the display.
7. WHEN the person presses Enter or `GA` THE SYSTEM SHALL end the turn: transmit ` GA` (unless the turn already ends in `GA` or `SK`) and a line break, then hand the decoded line to the command handler (Requirement 6).
8. WHEN the person activates a "Try these" entry THE SYSTEM SHALL type that command onto the line as one burst and end the turn, exactly as if typed.
9. WHEN a typed character has no TTY representation THE SYSTEM SHALL send the documented replacement `?` and say so in plain words next to the display.
10. WHERE the person presses Backspace THE SYSTEM SHALL NOT unsend characters already on the line. It SHALL show the hint "A TTY can't unsend. Type XXXX to mark a mistake."
11. WHEN text arrives by paste, `beforeinput` (`insertText`, `insertLineBreak`) or `input` events (mobile keyboards, assistive tools) THE SYSTEM SHALL type each grapheme exactly as a key press would, and end the turn at a line break. (Added 2026-11-07.)

### Requirement 6: Commands on the TTY page

**User Story:** As someone playing Grandma, I want the real Teletype commands to work locally, so that I can see texting and a relayed call end to end.

#### Acceptance Criteria

1. WHEN the person ends a turn THE SYSTEM SHALL pass it through `runGuarded` from `server/guard`, with channel `tty`, before any command handler runs. Command handlers SHALL act on the turn as decoded from the line, and the decoded text SHALL be screened again before it is acted on.
2. WHEN the turn is `TO SAM <message> GA` THE SYSTEM SHALL add the message to Sam's thread and the CRT verbatim, print `SENT TO SAM GA`, and after a pause deliver Sam's next scripted reply onto the line.
3. WHEN the turn is `TO <name> …` for a name not on the contact list THE SYSTEM SHALL print `<NAME> IS NOT ON YOUR CONTACT LIST GA`. WHEN the message after `TO SAM` is empty THE SYSTEM SHALL print `WHAT SHOULD I SEND TO SAM Q GA`.
4. WHEN the turn is `CALL PHARMACY GA` THE SYSTEM SHALL place the call through `placeCall` from `server/twilio` with a simulated in-browser transport. It SHALL show the relay announcement `This is an automated text relay call for a deaf caller.` on the CRT first, then run the scripted pharmacy call. One word SHALL be marked `(?)`.
5. WHILE a call is active, WHEN the person ends a turn that is not a command THE SYSTEM SHALL show it on the CRT as "Spoken for Grandma" and continue the script.
6. WHEN the turn is `CALL <target>` for anything other than PHARMACY THE SYSTEM SHALL print `IN THIS DEMO YOU CAN CALL PHARMACY GA` and place no call.
7. WHEN the turn is `HELP GA` THE SYSTEM SHALL print the instruction first (HELP is emergency language) and then the command list, using only characters a TTY can print.
8. WHEN the turn is `SK`, `SK SK` or `GA OR SK SK` THE SYSTEM SHALL end any call (CRT "Call ended.") and print `GOODBYE SK SK`.
9. WHEN the turn is `MORE GA` THE SYSTEM SHALL print `NOTHING TO EXPAND. EVERYTHING ABOVE IS WORD FOR WORD GA`.
10. WHEN the turn matches no command, no call is active and the guard did not fire for it, THE SYSTEM SHALL print `TRY: TO SAM HI GA OR CALL PHARMACY GA`. WHEN the guard fired and nothing matched, THE SYSTEM SHALL print nothing after the instruction.
11. THE SYSTEM SHALL send everything Teletype prints (except the emergency instruction, Requirement 7.2) over the line through the loopback, so it is decoded before it prints.

### Requirement 7: Emergency on the TTY page

**User Story:** As a TTY user in an emergency, I want to be told at once to dial 911 directly, so that I don't waste time on a demo relay.

#### Acceptance Criteria

1. WHEN the person ends a turn containing an emergency number or phrase THE SYSTEM SHALL show the EmergencyBanner (`role="alert"`) over the device within 1 second of Enter or `GA`, even if earlier audio is still on the line.
2. THE SYSTEM SHALL print the instruction on the paper first, in large print, ahead of anything still waiting to print, labelled `TELETYPE`.
3. THE SYSTEM SHALL set the call lamp to "No call placed" and add a CRT notice that holds only metadata (time, "No call placed", "Message text is not logged").
4. THE SYSTEM SHALL NOT place, relay or transfer a call for an emergency number. A CALL to an emergency number, or to a contact that resolves to one, SHALL be refused by `placeCall`.
5. THE SYSTEM SHALL keep the banner until the person types again. It SHALL NOT dismiss it on a timer and SHALL NOT apply static, glow, animation or Halloween styling to it in any theme.
6. WHEN a `TO SAM` message contains emergency language THE SYSTEM SHALL print the instruction first and then send the message, as emergency-guard Requirement 2.1 states.

### Requirement 8: Printing and pacing

**User Story:** As a deafblind reader on a Braille TTY, I want incoming text to arrive at my reading speed, word for word, so that I never miss anything.

#### Acceptance Criteria

1. THE SYSTEM SHALL deliver incoming text (Sam, pharmacy, Teletype messages) at the chosen print speed, by spacing characters on the line with idle mark. At N wpm, each character SHALL take 60 / (5 × N) seconds, within 5%.
2. WHERE the Braille reading profile is chosen THE SYSTEM SHALL use 15 wpm and add a pause after each `.`, `!` or `?`. WHEN the person switches back to Standard THE SYSTEM SHALL restore the print speed they had before.
3. THE SYSTEM SHALL print text exactly as sent: uppercase, with each grapheme a TTY cannot print (one emoji, one accented letter) replaced by one `?`. It SHALL never drop, reorder, reword or summarize text.
4. WHERE printing animation is off, or `prefers-reduced-motion` is set, THE SYSTEM SHALL stop all decorative motion (print animation, blinking cursors, pulsing lamps) and SHALL still apply the print speed.
5. WHEN decoded text contains a word followed by `(?)` THE SYSTEM SHALL print that word ghosted (Kit `.tt-tape__ghost`) and the `(?)` boxed as real text.
6. THE SYSTEM SHALL box a trailing `GA`. It SHALL label each tape line with who it is from: `YOU`, `SAM · SMS`, `PHARMACY · VOICE`, `RELAY` or `TELETYPE`.

### Requirement 9: Lamps and meters show only real values

**User Story:** As a judge, I want every light and number on the machine to mean something, so that the demo is honest.

#### Acceptance Criteria

1. THE SYSTEM SHALL drive the carrier lamp ("Carrier" / "Idle") only from the loopback Demodulator's `carrier-on` and `carrier-off` events.
2. THE SYSTEM SHALL drive the turn lamp ("Your turn" / "Their turn") from the line state, and the call lamp ("No call" / "Voice call" / "No call placed") from the call state.
3. THE SYSTEM SHALL show on the LedLadder four columns: MARK, SPACE, SNR and CONF. CONF SHALL show the measured decode confidence with its numeric readout, and "--" while there is no carrier. MARK, SPACE and SNR SHALL show "--" with the text "Not measured yet". THE SYSTEM SHALL NOT light or animate any cell for a value that was not measured.
4. THE SYSTEM SHALL drive the LCD static overlay (`--tt-static`, 0–1) only from measured decode confidence: 0 at full confidence, 1 at the decode limit.
5. THE SYSTEM SHALL announce lamp changes through `role="status"` only for state changes a person needs: turn and call. It SHALL NOT announce the carrier lamp on every character.

### Requirement 10: Text as Sam page

**User Story:** As Sam, I want to text Grandma from an ordinary phone and see what her paper prints, so that I understand the family's side.

#### Acceptance Criteria

1. THE SYSTEM SHALL show a phone with Sam's thread (`role="log"`) and a message field with a visible-to-screen-readers label and a Send button.
2. WHEN Sam sends a message THE SYSTEM SHALL add it to the thread and deliver it onto Grandma's line through the same loopback and pacing as Requirement 8, so it prints on her tape verbatim. Sam's messages SHALL NOT pass through the emergency guard; the guard screens only what the TTY user sends.
3. THE SYSTEM SHALL show beside the phone a live mirror of Grandma's paper. The mirror SHALL be the same tape content with the same print style and large print, exposed as a `role="log"`.
4. THE SYSTEM SHALL show Grandma's messages to Sam in the thread as she sends them from the TTY page.
5. THE SYSTEM SHALL explain in plain words that Sam's words print exactly, in capitals, at her reading speed, and that characters her TTY cannot print become `?`.

### Requirement 11: How it works page

**User Story:** As anyone asking how, I want the signal path and the promises explained simply.

#### Acceptance Criteria

1. THE SYSTEM SHALL show the signal path as an ordered list: keys (Grandma types), Baudot code, FSK tones (1400 Hz mark, 1800 Hz space, 45.45 baud), the phone line, decode and guard, and SMS or voice to the hearing world, with replies coming back.
2. THE SYSTEM SHALL show three promises: never 911, word for word, private. Each SHALL be worded so it is true of Teletype's design, and SHALL say plainly where this site only simulates it.
3. THE SYSTEM SHALL state that Teletype is a prototype, not an FCC-certified relay service, and that this site simulates the line.

### Requirement 12: Settings page

**User Story:** As a TTY user or helper, I want every display and pacing choice in one place.

#### Acceptance Criteria

1. THE SYSTEM SHALL provide, on Kit console plates:
   - **Display:** theme (Match my device / Dark / Light / High contrast), print style (Classic / Clear), large print, printing animation.
   - **Pacing:** print speed fader (10–45 wpm, Braille mark at 15, help text linked by `aria-describedby`), reading profile (Standard / Braille), audible tones.
   - **Trusted contacts:** the allowlist.
   - **Privacy:** the privacy notice.
2. THE SYSTEM SHALL apply every change at once and keep the print speed fader on the TTY page and in Settings in sync.
3. THE SYSTEM SHALL show trusted contacts with numbers masked as `***-***-NNNN`, mark what each contact can do (texts, calls), and state that adding contacts is turned off in this demo.
4. THE SYSTEM SHALL show the plain-language privacy notice and the chip `Prototype · not FCC certified`.

### Requirement 13: Accessibility

**User Story:** As a deaf or deafblind user with a screen reader or Braille display, I want every part of the site to work without sight, sound or a mouse.

#### Acceptance Criteria

1. THE SYSTEM SHALL make every control reachable and usable by keyboard alone, in a logical order, with the Kit's 2px focus ring on every focusable element.
2. WHILE the TTY page is shown THE SYSTEM SHALL let the physical keyboard type straight into the turn.
3. THE SYSTEM SHALL expose the paper as `role="log"` with `aria-live="polite"`, the CRT screen and Sam's thread as `role="log"`, and the EmergencyBanner as `role="alert"`.
4. THE SYSTEM SHALL never convey state by colour or sound alone. Lamps carry words, meters carry numbers, latched keys use `aria-pressed` and sit pressed, and toggles show ON / OFF.
5. THE SYSTEM SHALL reflow at 200% browser zoom (and at 320 CSS px wide) with no horizontal scrolling of the page, and keep paper text at 20px or larger in every print style at the device's full size. Below 640 CSS px the device is scaled as one unit (Requirement 4.7), so its paper text renders smaller on screen; pinch zoom stays enabled. (Amended 2026-11-07.)
6. THE SYSTEM SHALL meet the Kit's contrast rules: text at least 4.5:1 in dark and light, at least 7:1 in high contrast, and control borders at least 3:1.
7. THE SYSTEM SHALL use real form controls for every setting (native radios in Selectors, native range in Faders, `role="switch"` buttons with `aria-checked` in Toggles), each with a visible label.
8. THE SYSTEM SHALL contain no emoji, and SHALL limit Halloween wording to the Home headline and its category label.

### Requirement 14: Constraints

**User Story:** As the project owner, I want the website to reuse the tested codec and guard, and to stay local, so that the demo is honest and safe.

#### Acceptance Criteria

1. THE SYSTEM SHALL import `server/modem` and `server/guard` (and `placeCall` from `server/twilio`) through their public `index.ts` files without copying or changing them.
2. THE SYSTEM SHALL load `assets/tokens.css` and `assets/components/bundle.css` unchanged, and SHALL NOT modify anything in `assets/`.
3. THE SYSTEM SHALL run only on a local Vite dev server. It SHALL make no network requests to other origins: the Kit's fonts are self-hosted from `@fontsource` packages, with the Kit's system-font fallbacks kept. It SHALL store data only in this browser and contact no Twilio or other backend.
4. THE SYSTEM SHALL provide `npm run emulator:dev`, `npm run emulator:build`, `npm run test:emulator` and `npm run test:e2e`. It SHALL include the emulator tests in `npm run test` and its type-check in `npm run typecheck`, each finishing in under 60 seconds.
5. THE SYSTEM SHALL add runtime dependencies only for React, React DOM and the `@fontsource` packages for the Kit's five font families, and dev dependencies only for Vite, its React plugin, React types and the test tools named in design.md (including `@playwright/test`).

### Requirement 15: Correctness properties

**User Story:** As the developer, I want property-based tests on the emulator's logic, so that what prints is always what was sent and the guard always comes first.

#### Acceptance Criteria

The property tests (fast-check, seeded) SHALL check:

1. **Loopback is faithful:** for any turn typed as any sequence of keystrokes over the TTY character set, the text decoded through the line equals `decodeCodes(encodeText(turn).codes)`.
2. **Incremental encoding is exact:** for any string typed one character at a time, the concatenation of the codes sent equals `encodeText(string).codes`.
3. **Guard first:** for any turn containing a default emergency number or phrase, the first line printed for that turn is the instruction, the transport is never called, and the banner is shown.
4. **Pacing:** for any incoming text and any print speed from 10 to 45 wpm, the decoded text equals the sent text and the time per character is within 5% of 60 / (5 × wpm) seconds.
5. **Nothing lost:** for any sequence of turns, Sam messages and page changes, every line sent appears on the tape exactly once, in order.
6. **Settings round trip:** for any valid settings, saving and reloading gives the same settings, and any invalid stored value falls back to its default.

### Requirement 16: Browser end-to-end checks

**User Story:** As the developer, I want the layout and keyboard rules checked in a real browser, so that what jsdom cannot see is still tested.

#### Acceptance Criteria

The Playwright suite (`npm run test:e2e`, Chromium, against the local dev server) SHALL check:

1. **Reflow at 200% zoom:** at 640 and 320 CSS px wide (1280 and 640 px windows at 200% zoom), no page scrolls horizontally.
2. **Stacking at 980px:** on the TTY page, the side column sits beside the device at 1000px and below it at 960px.
3. **Fixed device size:** the device keeps its width and height while text prints, while the paper fills past its window, and while the emergency banner shows.
4. **Banner overlay:** after an emergency turn, the banner is visible and lies inside the device's box, and the device has not moved or resized.
5. **Keyboard-only flow:** from page load, using only the keyboard, a person can skip to content, open Try the TTY, type `TO SAM HI GA`, see `SENT TO SAM GA` print, and reach Settings and change the theme.

## Decisions on the drafted open questions (2026-11-06)

- The US TTY figures table in `server/modem` was corrected first, as a baudot-codec fix: code 5 (S) is BELL, code 9 (D) is `$`, code 11 (J) is `'`.
- The LedLadder shows only CONF as a measured value; MARK, SPACE and SNR show "--" with the text "Not measured yet" (Requirement 9.3).
- Sam's incoming texts print verbatim; the guard screens only what the TTY user sends (Requirement 10.2).
- The Disclosure sections of README.md and docs/KIRO_USAGE.md stay unchanged.
- `@playwright/test` is added for Requirement 16.
- Fonts are self-hosted from `@fontsource` packages; the site makes no font requests to Google (Requirement 14.3).
