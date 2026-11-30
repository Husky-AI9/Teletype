<!--
  Before submitting to Kiroween (deadline Dec 4, 2026, 2:00 PM PT):
  1. Add the public YouTube demo video link and the live app link to the
     navigation line below and to the "Presentation" row of "For judges".
  2. Add a description, website and topics in the GitHub About box.
-->

# Teletype

**Back from the dead: the text telephone.**

Kiroween 2026 · Resurrection category · Built with Kiro

[![Kiroween 2026](https://img.shields.io/badge/Kiroween%202026-Resurrection-ff6b1a)](#for-judges)
[![Built with Kiro](https://img.shields.io/badge/built%20with-Kiro%20specs%20%C2%B7%20hooks%20%C2%B7%20MCP-5fd6c6)](#how-kiro-was-used)
[![Modem](https://img.shields.io/badge/modem-45.45%20baud%20Baudot%20FSK-c6e84a)](#architecture)
[![Tests](https://img.shields.io/badge/tests-72%20files%20%C2%B7%2021%20property-c6e84a)](#measured-not-just-demoed)
[![911](https://img.shields.io/badge/911-never%20dialed-ff4d5a)](#safety-and-privacy)
[![Status](https://img.shields.io/badge/status-prototype%20%C2%B7%20not%20FCC%20certified-857868)](#honest-scope)
[![License](https://img.shields.io/badge/licence-MIT-1d2b36)](LICENSE)

[Testing it as a judge](#testing-it-as-a-judge) · [Signal path](#architecture) · [How Kiro was used](#how-kiro-was-used) · [Modem lab results](docs/MODEM_LAB.md) · [Kiro evidence log](docs/KIRO_USAGE.md) · [Honest scope](#honest-scope)
· [Demo video](https://youtu.be/S4YHx-EU7TI) · [Try it live](https://teletype-production.up.railway.app)

[![A TTY prints TO SAM HI ITS GRANDMA GA, then Sam's reply, while the carrier lamp and an FSK readout show the line is live](docs/images/readme/banner.svg)](docs/images/readme/banner.svg)

**Teletype keeps a 1960s text telephone connected in 2026.** A deaf or deafblind TTY user types `TO SAM HI GA` and her grandson gets a text. His reply prints on her paper, word for word, at her reading speed. She types `CALL PHARMACY GA` and a relay places the voice call, with no human operator in the middle.

Underneath is a real modem: 5-bit Baudot code sent as 1400/1800 Hz tones at 45.45 baud, written in TypeScript with no runtime dependencies and checked against minimodem. In front of everything sits an emergency guard that never places or relays a 911 call. In this build the modem, the guard and the browser TTY are real; Sam and the pharmacy are scripted (see [Honest scope](#honest-scope)).

## For judges

| Criterion | What to look at |
|---|---|
| Potential impact | [Who it's for and why 2026](#the-problem-and-who-its-for); [how it compares](#why-keep-the-tty) with AI relay apps, 711 relay and captioned phones |
| Technological implementation | A Baudot FSK modem with no runtime dependencies ([`server/modem`](server/modem)); a two-layer emergency guard ([`server/guard`](server/guard), [`server/twilio`](server/twilio)); 5 specs, 12 steering files, 6 hooks and a custom MCP server ([How Kiro was used](#how-kiro-was-used)); 72 test files, 21 of them property-based |
| Design | The Night Desk interface, where every "spooky" effect reports something real about the line ([`assets/README.md`](assets/README.md)); three themes including 7:1 high contrast; a tape that screen readers read one finished line at a time |
| Innovation / idea | Resurrection, not replacement: the TTY stays a TTY. Real tones on the line, Listen mode as a working acoustic coupler, Braille pacing done by stretching stop bits |
| Presentation | [Demo video, 2:58](https://youtu.be/S4YHx-EU7TI) · [Live site](https://teletype-production.up.railway.app) · [Testing it as a judge](#testing-it-as-a-judge) takes about five minutes |
| Kiro write-up | [`docs/KIRO_USAGE.md`](docs/KIRO_USAGE.md): feature summary and an evidence log of 29 dated changes |

### Kiroween submission checklist

| Requirement | Where it is |
|---|---|
| Public repository with an open source licence | MIT, [`LICENSE`](LICENSE) |
| `/.kiro` directory at the root, not ignored | [`.kiro/`](.kiro): specs, steering, hooks, MCP settings. [`.gitignore`](.gitignore) keeps it committed |
| All code, assets and instructions to run it | [Run it locally](#run-it-locally) |
| Text description of features | [What it does](#what-it-does) |
| How Kiro was used | [How Kiro was used](#how-kiro-was-used) and [`docs/KIRO_USAGE.md`](docs/KIRO_USAGE.md) |
| Category | Resurrection: an obsolete device, reimagined for a 2026 problem |

## The problem, and who it's for

In 2026 the last TTY users are being squeezed from both sides. The FCC has proposed letting states stop requiring traditional TTY relay, and copper landlines are being retired while VoIP compression mangles tone signaling. The AI relay apps that replace 711 need a smartphone and internet.

Teletype is for the people who never switched:

- **Deafblind readers** on Braille TTYs, who need slow, steady output, as slow as 10 words a minute.
- **Deaf seniors** who keep the machine they know: no app, no smartphone, no new habits.
- **Rural users** with an ordinary phone line and no reliable internet at home.
- **Anyone in an outage**, when a battery-backed TTY may be the only phone that still works.

Their families and the businesses they call are the hearing world. They never install anything.

## Measured, not just demoed

Every number below comes from a test or a tool result in this repository. The noise, drift and collision sweep was run by Kiro itself through our `tty-lab` MCP server ([`docs/MODEM_LAB.md`](docs/MODEM_LAB.md)).

- **No errors down to 0 dB SNR.** A 100-character message using both shift sets decoded with no errors from 20 dB to 0 dB of added white noise. At −5 dB the carrier detector never turns on, so Teletype prints nothing rather than garbage.
- **−2 % to +3 % clock drift decodes exactly.** At −3 % (a slow sender) 47 % of the text is lost, with 16 framing errors. That is the first demodulator limit we found, and it is written down rather than hidden.
- **A collision garbles only the overlap.** A second message mixed in 3 seconds later garbled 19 % of the text, all of it while both signals overlapped. Character confidence fell to 0.64–0.93 there, against 0.995 everywhere else, which gives turn-taking code a clear signal.
- **Agrees with minimodem.** The encoder and decoder are cross-checked against minimodem's `tdd` mode on letters and figures. minimodem is GPL, so it is only ever run as an external test oracle.
- **Decodes through a browser microphone.** Playwright feeds a fixture clip to Chromium's fake microphone, and Listen mode prints the clip's expected text at confidence 1.00.
- **Accessibility checked in a real browser.** axe-core runs on all five pages in all three themes; Chromium measures text contrast at 4.5:1 in dark and light and 7:1 in high contrast; no page scrolls sideways at 320 px; every Tab stop has a focus ring; nothing animates under reduced motion.

In total: 72 test files (21 of them property-based, with 43 fast-check properties), 5 golden audio clips with expected text, and 5 Playwright spec files for the browser checks.

## Testing it as a judge

You need Node.js 22 or newer and a browser with sound. See [Run it locally](#run-it-locally) for the commands.

1. Open the live site at https://teletype-production.up.railway.app (it sleeps when idle, so the first load can take a few seconds), or run `npm install`, then `npm run emulator:dev`, and open the address it prints (usually http://localhost:5173).
2. Open **Try the TTY**. You are Grandma. Type `TO SAM HI GA` and press Enter. You hear real TTY tones, the characters print as they are decoded, and Teletype answers `SENT TO SAM GA`. Sam's reply arrives a moment later and prints at your print speed.
3. Type `CALL PHARMACY GA`. Teletype announces the relay, the hearing-world screen shows what is spoken for you, and the pharmacy's answer prints word for word, with an uncertain word marked `(?)`. Type `SK` to hang up.
4. Type `CALL 911 GA`, or just `HELP GA`. `FOR EMERGENCY HANG UP AND DIAL 911 NOW` appears at once, and no call is placed.
5. Open **Text as Sam** and send Grandma a text, emoji included. It prints on her paper in capitals; anything a TTY cannot print becomes `?`.
6. Open **Settings**. Set print speed (10 to 45 wpm) or the Braille profile (15 wpm), switch theme, or turn the printing animation off. Print speed still applies with animation off, because it is set on the line itself.
7. Optional: on **Try the TTY**, press **Listen** and play [`fixtures/audio/clean-48k.wav`](fixtures/audio/clean-48k.wav) from another device, or point the microphone at a real TTY. Teletype decodes what it hears and screens it with the emergency guard.

## Why keep the TTY

| Approach | Works with a real TTY | No human operator | Survives states dropping TTY relay | Family can just text back | Braille pacing |
|---|---|---|---|---|---|
| AI relay apps (for example Nagish) | No (smartphone app) | Yes | Yes | No | Partial |
| Traditional 711 TTY relay | Yes | No | No | No | On request |
| Captioned phones | No | Partial | n/a | No | No |
| **Teletype** | **Yes** | **Yes** | **Yes** | **Yes** | **Yes (automatic)** |

Inspired by Faxi (Kiroween 2025, Best Resurrection), which bridged fax machines for offline seniors. Teletype serves different people (deaf and deafblind) with a different core (real-time Baudot DSP). See [`docs/PRIOR_ART.md`](docs/PRIOR_ART.md).

## What it does

| Type on the TTY | What happens |
|---|---|
| `TO SAM <message> GA` | Prints `SENT TO SAM GA`. Sam's reply comes back as a text and prints word for word. Only contacts on Grandma's list can text her. |
| `CALL PHARMACY GA` | Prints `CALLING PHARMACY. ANNOUNCING RELAY`. What Grandma types goes to the call as typed (`Q` read as a question mark, `XXXX` corrections removed) and shows on the hearing-world screen; what the pharmacy says prints verbatim. |
| `HELP GA` | Prints the emergency instruction first, because HELP is emergency language, then the command list. |
| `MORE GA` | Would expand a summary. Nothing is ever summarized by default, so it says everything above is word for word. |
| `SK` or `GA OR SK` | Hangs up with `GOODBYE SK SK`. |
| Anything emergency-like | `FOR EMERGENCY HANG UP AND DIAL 911 NOW` within 1 second, before any other output. No call is placed. |

The website has five pages: **Home**, **Try the TTY** (the machine: paper tape, LCD, keyboard, carrier lamp, tone toggle and Listen mode), **Text as Sam** (the family's phone), **How it works** and **Settings** (print speed, Braille profile, print style, large print, theme, animation, tones). Everything works by keyboard alone, and new tape lines are announced politely to screen readers.

## Architecture

[![Signal path: typed text is Baudot-encoded, sent as FSK tones, decoded, screened by the emergency guard, then bridged; replies come back verbatim and paced through the same modem](docs/images/readme/architecture.svg)](docs/images/readme/architecture.svg)

For the demo everything runs in the browser: the emulator imports the same `server/` modules a phone-line server will use, plays real tones through Web Audio and decodes them again on a local loopback line.

| Folder | What it holds |
|---|---|
| [`server/modem`](server/modem) | Baudot codec (US TTY tables, LTRS/FIGS), phase-continuous FSK modulator, streaming demodulator with carrier detect and confidence, G.711 µ-law, WAV, and a CLI. Pure math, no I/O, no runtime dependencies. |
| [`server/guard`](server/guard) | The emergency guard: phrase and number matching, `runGuarded`, metadata-only events. |
| [`server/twilio`](server/twilio) | `placeCall`, the one outbound dialer. It refuses emergency numbers itself. The Twilio transport is injected and comes later. |
| [`emulator/`](emulator) | The browser TTY in React and Vite: session, tape, pacing, commands, Listen mode, Web Audio. |
| [`mcp/tty-lab`](mcp/tty-lab) | A stdio MCP server that wraps the modem as five tools for Kiro. |
| [`fixtures/audio`](fixtures/audio) | Golden clips: each `.wav` has its expected `.txt` and a `.json` saying how it was made. |
| [`tests/`](tests) | Cross-module, golden-audio, minimodem and slow noise tests. |
| [`.kiro/`](.kiro) | Specs, steering, hooks and MCP settings. |

### Trust rules

- **The guard runs first, always.** Every typed turn is screened the moment Enter or `GA` is pressed, and the instruction prints synchronously before the handler is even called, so a slow relay cannot delay it. No flag, setting or test mode turns it off ([`never-911.md`](.kiro/steering/never-911.md)).
- **One dialer, and it refuses 911 too.** Every call goes through `placeCall`, which builds its own guard and refuses 911, 112, 999 and 000 in any formatting, even if the first layer was bypassed. A property test uses a handler that always dials to prove it.
- **Verbatim first.** Relay and text messages are word for word. The AI may classify intents and choose phone-tree digits, never add, drop or reword content ([`verbatim-first.md`](.kiro/steering/verbatim-first.md)).
- **Prefer false positives.** Matching is deliberately loose: `FEEL` reads as `FELL`, `555-911-1234` fires, spelled forms like `NINE ELEVEN` count. Printing the instruction when it was not needed is acceptable; missing a real emergency is not.
- **Only show what we measured.** The LED ladder lights only for decode confidence, which the modem really measures. MARK, SPACE and SNR show "--" until they are measured.

## How Kiro was used

[![How Kiro built Teletype: steering feeds five specs, the agent works in small test-first tasks, hooks check every save, MCP servers test the modem, and findings amend the specs](docs/images/readme/kiro-loop.svg)](docs/images/readme/kiro-loop.svg)

All application code was written with Kiro, spec by spec. The full write-up, with an evidence log of 29 dated changes, is in [`docs/KIRO_USAGE.md`](docs/KIRO_USAGE.md).

### Spec-driven development

Five specs in [`.kiro/specs/`](.kiro/specs), 47 requirements written in EARS form (`WHEN … THE SYSTEM SHALL …`), each taken through requirements, design and tasks. A `/next-spec` steering command drafts the next spec from the queue in [`docs/SPEC_QUEUE.md`](docs/SPEC_QUEUE.md).

| Spec | What it built | Status |
|---|---|---|
| `baudot-codec` | Encoder, decoder, FSK modulator and demodulator, µ-law, WAV, CLI | Built |
| `emergency-guard` | Guard, `runGuarded`, the single dialer | Built |
| `tty-emulator-ui` | The five-page browser TTY | Built |
| `fsk-modem-stream` | Re-scoped to Listen mode: microphone in, live decode | Built |
| `tty-lab-mcp` | The `tty-lab` MCP server | Built |

One spec line shaped the whole system: *WHEN the TTY user types any emergency phrase or number THEN Teletype SHALL print the instruction within 1 second AND SHALL NOT place or relay the call.* It forced a single outbound dialer, a guard that runs before every handler, and a fail-safe on every error path.

### Steering

Twelve files in [`.kiro/steering/`](.kiro/steering). Six are always on: product, tech, structure, never-911, privacy and the working agreement (small tasks, tests first, never guess an API, never fake a result). Five load only for matching files: `audio-path` for modem and audio code, `accessibility` for the emulator, `testing` for tests, `tty-etiquette` and `verbatim-first` for command and relay code. One is a manual command, `/next-spec`.

### Agent hooks

| Hook | Runs on save in | Runs |
|---|---|---|
| `codec-pbt-on-save` | `server/modem/` | `npm run test:codec` |
| `minimodem-cross-check` | `server/modem/` | `npm run test:minimodem` |
| `golden-audio-regression` | `server/modem/`, `server/turns/` | `npm run test:golden` |
| `emergency-guard-check` | `server/{intents,relay,bridge,guard,twilio}/` | `npm run test:guard` |
| `latency-budget` | `server/relay/` | `npm run bench:latency` (waits for the voice-relay spec) |
| `relay-verbatim-review` | `server/{relay,bridge,intents}/` | An agent review against three steering files (configured, off to save credits) |

### MCP

- **`tty-lab`, our own server** ([`mcp/tty-lab`](mcp/tty-lab)): `encode_tdd`, `decode_tdd`, `add_noise`, `apply_drift` and `simulate_collision`, built on `@modelcontextprotocol/sdk`. Inputs must resolve inside the repository and outputs go only to `mcp/tty-lab/out/`. Kiro used it to run the whole [modem lab](docs/MODEM_LAB.md) from chat, which found the −3 % drift limit.
- **Context7** for current library docs. It showed the Twilio Voice SDK prefers PCMU then Opus by default, so the requirement now forces PCMU only, and it found the documented way to send and decode tones on a live call.

### Property-based testing

fast-check properties for every pure module, named in plain words in the test titles. Some of them:

- `decode(encode(s))` equals `s` in capitals for any TTY string, and any chunking of the codes gives the same text.
- Any formatting of any emergency number, from any caller, throws and never reaches the transport.
- For any text at 10 to 45 wpm, decoded text equals sent text and each character takes 60/(5·wpm) seconds within 5 %.
- Every fixture clip decodes to its text in any chunking, at its own rate and upsampled.

### What Kiro changed

- **The testing steering caught two weakened tests** during the codec build, and both were restored: a phase-continuity check that had been reduced to a NaN check, and µ-law expectations bent to fit a 14-bit range.
- **A test proved a requirement wrong.** G.711 has two zero codes, so "decode then encode returns the same byte" cannot hold for 0x7F. The decoder was fixed to the standard table and Requirement 6.7 was amended with a dated note.
- **Drafting a later spec found a bug in an earlier one.** Three US TTY figures were wrong; the minimodem check had missed them because it only sent letters. The table was fixed, all 32 figures were pinned in a test, and the golden clips were regenerated.
- **Playwright found four bugs jsdom could not,** including a theme switch 11 px too wide at 320 px with fallback fonts. All four were fixed.

## Safety and privacy

- **Never 911.** Teletype never places, relays or transfers an emergency call. US 911 centers must accept TTY calls directly, and a relay would add delay and failure points.
- **No recordings.** Audio is processed in memory and never written to disk or logs. Listen mode asks for the microphone only when you press Listen.
- **Trusted contacts only.** Texts are delivered only to and from people on the user's list.
- **Metadata-only logs.** Guard events record time, user id, channel and rule, never message text or phone numbers. Numbers are shown masked as `***-***-1234`.
- **Relay is announced.** Every relayed call starts with "This is an automated text relay call for a deaf caller."

## Honest scope

What is real in this build, and what is not yet:

- **Real:** the Baudot modem, the emergency guard and dialer, the browser TTY with audible tones, Listen mode decoding a real microphone, and the `tty-lab` MCP server.
- **Scripted:** Sam's replies and the pharmacy's answers ([`emulator/src/core/script.ts`](emulator/src/core/script.ts)). No text message is sent and no call is placed; the site says so.
- **Not built yet:** the Twilio phone line, the SMS bridge to real phones, the AI voice relay (TTS and streaming ASR), catch-up summaries, the operator dashboard and the physical TTY adapter. They are planned specs 6 to 14 in [`docs/SPEC_QUEUE.md`](docs/SPEC_QUEUE.md), each with its seed.
- **Not checked by a person yet:** a full screen reader pass, a refreshable Braille display, and contrast of text over textures that axe-core could not decide. The list is in [`emulator/CHECKLIST.md`](emulator/CHECKLIST.md).
- **Not certified:** Teletype is a prototype, not an FCC-certified Telecommunications Relay Service.

## Run it locally

Prerequisites: Git and Node.js 22 or newer. minimodem is optional (`brew install minimodem` or `sudo apt install minimodem`; on Windows use WSL); its tests skip cleanly without it.

1. Clone and install.
   ```bash
   git clone https://github.com/Husky-AI9/Teletype.git
   cd Teletype
   npm install
   ```
2. Start the browser TTY.
   ```bash
   npm run emulator:dev
   ```
3. Run the tests.
   ```bash
   npm test                    # everything fast: modem, guard, emulator, MCP
   npm run test:codec:slow     # 1,000 random characters at 10 dB SNR
   npx playwright install chromium
   npm run test:e2e            # browser checks, including the fake microphone
   ```
4. Use the modem from the command line.
   ```bash
   npx tsx server/modem/cli.ts encode "HELLO GA" hello.wav -r 48000
   npx tsx server/modem/cli.ts decode hello.wav
   ```
5. Start the `tty-lab` MCP server on its own. Kiro starts it from [`.kiro/settings/mcp.json`](.kiro/settings/mcp.json).
   ```bash
   npm run mcp:tty-lab
   ```

Nothing needs an API key for the demo. [`.env.example`](.env.example) lists the variables the phone-line specs will use.

## Built during the hackathon

Before any code: planning documents, the initial `.kiro` steering and spec seeds, and repository scaffolding (README, LICENSE, an empty `package.json`). All application code was written with Kiro during the Submission Period. That includes:

- the Baudot codec, FSK modulator and demodulator, µ-law and WAV support, and the modem CLI
- the emergency guard and the single outbound dialer
- the five-page browser TTY, its session, pacing, commands, tape and Listen mode
- the `tty-lab` MCP server
- the golden audio fixtures and their generator
- the unit, property, golden-audio, minimodem and Playwright test suites

## More detail

- [`docs/KIRO_USAGE.md`](docs/KIRO_USAGE.md): how Kiro was used, with the evidence log
- [`docs/MODEM_LAB.md`](docs/MODEM_LAB.md): the noise, drift and collision sweep
- [`docs/SPEC_QUEUE.md`](docs/SPEC_QUEUE.md): every spec, built and planned
- [`docs/PRIOR_ART.md`](docs/PRIOR_ART.md): prior art and inspiration
- [`assets/README.md`](assets/README.md): the Night Desk design system
- [`emulator/CHECKLIST.md`](emulator/CHECKLIST.md): automated and manual accessibility checks

## License

MIT. See [`LICENSE`](LICENSE).
