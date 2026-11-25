# Design Document: fsk-modem-stream (Listen mode)

## Overview

Listen mode adds a second input to the TTY page: the microphone. Audio is
captured by an `AudioWorklet`, resampled to 8000 Hz, and decoded by a
`MicDecoder` that wraps one `Demodulator` and one `createDecoder` from
`server/modem`. The session prints heard characters on the tape as
`HEARD BY MIC`, drives the carrier lamp and CONF meter from them, and screens each
heard turn with `runGuarded`. While the page's own line is sending, microphone
decoding pauses, unless the "Hear my own tones" test toggle is on.

```
mic ──getUserMedia(processing off)──▶ AudioWorklet (128-frame blocks)
     ──port.postMessage──▶ session.micAudio(chunk)
        ├─ sending and not hearOwn? → drop, mark paused
        └─ MicDecoder: Resampler(48k→8k) → Demodulator(8k) → createDecoder
               └─ events → tape (HEARD BY MIC), lamps, meters, guard
```

### Decisions

#### 1. Resample in the core, in TypeScript, not in the worklet

The worklet only copies blocks out (`port.postMessage` with a transferred
buffer). Resampling and decoding run on the main thread in `core/`, which is
plain TypeScript and testable under Node with the fixture clips. At 48 kHz that is
375 messages a second of 128 samples; the decode cost was already acceptable for
the loopback line, which runs the same `Demodulator` at 48 kHz.

#### 2. Resampler: windowed-sinc low-pass, then interpolation at exact positions

- Low-pass FIR at the input rate: 63 taps, Blackman window, cutoff
  `min(3400 Hz, 0.45 × inputRate)`, normalised to unity gain at DC. TTY tones are
  1400 and 1800 Hz, so 3400 Hz keeps them and removes what would alias at 8 kHz.
- Output sample k is taken at input position `k × inRate / outRate`, computed from
  k each time (not accumulated), by linear interpolation between the two
  filtered samples around it. Linear interpolation is enough after the low-pass:
  at a ratio of 6 the filtered signal is heavily oversampled.
- State: the last 62 input samples and the absolute counts of input and output
  samples. Because every output depends only on absolute positions, any split
  into chunks gives exactly the same output (Property 1).
- When the rates are equal the resampler copies.

#### 3. MicDecoder owns its own Demodulator and decoder

The loopback `Line` already has a demodulator for this device's own bursts. The
microphone gets a second, independent one, so a pause or reset on one never
affects the other. `reset()` replaces the demodulator, decoder and resampler, and
reports `carrier-off` if the carrier was on, so a character cut by a pause is
dropped, not misprinted.

#### 4. Sending, and the 300 ms tail

"Sending" is `line.busy`, or less than 300 ms since it was last busy. The tail
covers speaker output latency and room echo. While sending (and the toggle is
off), chunks are dropped; on the first chunk after sending ends, the
`MicDecoder` is reset.

#### 5. Heard turns are screened, never acted on

A heard turn ends at a decoded LF or at carrier-off. Its text goes through
`runGuarded(guard, { text, userId, channel: 'tty' }, handler, print)` with a
handler that returns no lines, so the instruction prints and the banner shows when
the guard fires (never-911.md rule 1), but no command runs. Heard text is the
other TTY's words. Running commands on it would, in the one-laptop test mode,
also run every command twice.

#### 6. Carrier lamp and meters

The carrier lamp is on when either the loopback line or the microphone decoder
reports carrier. Heard characters feed the same confidence average as loopback
characters, so CONF and the LCD static show the latest real decode, whichever
input it came from.

#### 7. No-tones message

While listening, a 500 ms timer checks how long it has been since the last
microphone carrier, or since sending stopped, or since listening started. After
10 s it sets the message, and keeps listening. The next `carrier-on` clears it.

#### 7a. The tape keeps one open line per input (found while building)

With "Hear my own tones" on, loopback and microphone characters arrive
interleaved. The tape had one open line, so each switch finished the line and
started a new one, cutting both texts into pieces. `Tape` now keeps one open line
for the loopback and one for the microphone, and `PaperTape` shows every line
still printing (hidden from the log until finished).

#### 8. The microphone behind an interface

`MicSource.start(onChunk) → Promise<{ sampleRate, stop }>`. `browserMic`
uses `navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false,
noiseSuppression: false, autoGainControl: false, channelCount: 1 } })`, a new
`AudioContext`, and `audioWorklet.addModule` for `mic-worklet.js`. The worklet node
goes through a zero-gain node to the destination so the graph is pulled, but
nothing is heard. `stop()` stops every track and closes the context. Tests pass
a fake `MicSource` into `App`.

Errors are mapped to plain sentences by `name`: `NotAllowedError` and
`SecurityError` (blocked), `NotFoundError` and `OverconstrainedError` (no
microphone), anything else (the browser cannot capture audio).

## Architecture

```
emulator/src/
├── core/resampler.ts        # Resampler (pure)
├── core/micDecoder.ts       # MicDecoder: Resampler → Demodulator → decoder (pure)
├── core/session.ts          # + listen state, micAudio, setHearOwn, heard turns
├── core/line.ts             # Speaker gains 'HEARD BY MIC'
├── audio/mic.ts             # MicSource, browserMic, micErrorMessage
├── audio/mic-worklet.js     # AudioWorkletProcessor that posts blocks
├── pages/Tty.tsx            # Listen panel under the device
└── pages/How.tsx            # one paragraph
emulator/e2e/listen.spec.ts  # fake-microphone Chromium project
```

## Components and Interfaces

```typescript
class Resampler { constructor(inRate: number, outRate?: number); push(x: Float32Array): Float32Array }

type MicEvent = { type: 'carrier'; on: boolean } | { type: 'char'; text: string; confidence: number } | { type: 'framing-error' };
class MicDecoder { constructor(opts: { inputRate: number; onEvent(e: MicEvent): void }); push(x: Float32Array): void; reset(): void }

interface ListenState { status: 'off' | 'starting' | 'listening'; message: string | null; hearOwn: boolean }
session.listenStarting(): void
session.listenStarted(sampleRate: number): void
session.micAudio(samples: Float32Array): void
session.listenStopped(message?: string | null): void
session.setHearOwn(on: boolean): void
```

The TTY page has a Listen panel directly below the device, outside it, so the
device keeps its fixed 640 × 760 size: a status line (`role="status"`) reading
"Not listening", "Starting the microphone…" or "Listening", the message line, a
Listen or Stop button, the privacy sentence, and the "Hear my own tones (test)"
toggle.

## Correctness Properties

### Property 1: Chunking does not matter
*For any* signal and any split into chunks, `Resampler.push` over the chunks
concatenates to the same samples as one push of the whole signal; and a fixture
clip decoded through `MicDecoder` in random chunks gives the same text as in one
chunk. **Validates: Requirements 8.1, 2.1**

### Property 2: Tones survive resampling
*For any* tone from 1000 to 2200 Hz at 44100 or 48000 Hz, the zero-crossing
frequency of the 8 kHz output is within 1% of the input's.
**Validates: Requirements 8.2, 2.1**

### Property 3: Fixtures decode
*For each* clip in `fixtures/audio/`, in random chunks at its own rate, and the
8 kHz clips also upsampled to 48 kHz first, the decoded text equals the `.txt`.
**Validates: Requirements 8.3, 7.1**

### Property 4: Never hears itself
*For any* interleaving of typed bursts and microphone chunks with the toggle off,
no character from a chunk captured while sending appears on the tape as
`HEARD BY MIC`. **Validates: Requirements 8.4, 3.1**

## Error Handling

| Situation | Behaviour |
|---|---|
| Permission denied | Requirement 4.1 message; back to Listen |
| No microphone | "No microphone was found. Connect one, then press Listen again." |
| Other capture failure | "This browser could not start the microphone." |
| No tones for 10 s | Requirement 4.3 message; keeps listening |
| Leaving the TTY page | Microphone stopped; state back to off, no message |

## Testing Strategy

- `resampler.test.ts`, `resampler.prop.test.ts`: pass-through, DC gain, length,
  alias rejection (a 6 kHz tone at 48 kHz comes out at least 40 dB down),
  Properties 1 and 2.
- `micDecoder.test.ts`, `micDecoder.prop.test.ts`: every fixture clip, at its
  rate and upsampled, in random chunks (Property 3); reset drops a cut
  character.
- `session.test.ts` (new cases): heard text prints as `HEARD BY MIC`; carrier lamp
  and CONF follow the microphone; a heard emergency turn shows the banner and runs
  no command; pause while sending and resume with a reset; the toggle; the 10 s
  message; Property 4.
- `Tty.test.tsx` (new cases): Listen asks the fake microphone only on press;
  "Listening" and Stop; the privacy sentence; permission-denied message; Stop and
  leaving the page stop the microphone; keyboard use; status announced.
- `e2e/listen.spec.ts`: a separate Playwright project whose Chromium starts with
  `--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream` and
  `--use-file-for-fake-audio-capture=<fixtures/audio/clean-48k.wav>`. Chromium
  loops the file, so the test waits for the clip's full text to appear on a
  `HEARD BY MIC` line.

---

## Future: live phone line

The original scope for this spec targeted live calls through Twilio. It is not
built for the hackathon and is kept here, as drafted on 2026-11-06, for the
roadmap.

### Summary

So far the modem has only run offline and in the browser's local loopback. This spec puts it on a real call. The browser TTY emulator places a call through the Twilio Voice JS SDK, with PCMU (G.711 µ-law) as the only codec and browser audio processing off. Twilio connects the call to Teletype's server through a bidirectional Media Stream. The server decodes the caller's µ-law audio with the streaming `Demodulator` and sends Baudot tones back on the same stream.

What the server hears and sends goes to a small per-call event bus that later specs (turn-taking, intents, SMS bridge, voice relay) subscribe to. If tones cannot survive a call, a clearly labelled text fallback keeps the demo working, as audio-path.md allows.

Exit: text typed in the emulator is decoded on the server, and text from the server prints on the emulator, over a real call.

### Glossary (live call)
- **Media Stream:** Twilio's WebSocket connection that carries a call's audio. Bidirectional when started with `<Connect><Stream>`. Inbound audio arrives as `media` messages whose `payload` is base64 `audio/x-mulaw` at 8000 Hz. The server may send `media`, `mark` and `clear` messages back. (Source: Twilio docs, "Media Streams WebSocket Messages", checked 2026-11-06.)
- **Stream handler:** the server code that owns one Media Stream: it parses messages, demodulates inbound audio and modulates outbound text.
- **Line event bus:** the per-call publish/subscribe channel for line events.
- **Line events:** `call-start`, `call-end`, `carrier-on`, `carrier-off`, `char` (text and confidence), `framing-error`, `line` (a completed line of decoded text), `tx-start`, `tx-end`, `fallback-on`, `fallback-off`.
- **Live call mode:** the emulator's opt-in mode that uses a real call instead of the local loopback.
- **Fallback:** text carried between the emulator and the server over a data channel instead of tones. It is shown on screen whenever it is active.
- **Instruction:** `FOR EMERGENCY HANG UP AND DIAL 911 NOW` (never-911.md).

### Requirements (live call)
#### Live-call requirement 1: Answer the call and open the stream

**User Story:** As the developer, I want the emulator's call to reach Teletype's server as live audio, so that the modem can work on a real call.

##### Acceptance Criteria

1. WHEN Twilio requests the voice webhook for a call from the emulator THE SYSTEM SHALL respond with TwiML that connects the call to the server's stream endpoint with `<Connect><Stream>`, over `wss://`.
2. THE SYSTEM SHALL validate the `X-Twilio-Signature` header on the voice webhook and on the stream's WebSocket upgrade, and SHALL refuse any request that fails validation without opening a stream.
3. WHEN a stream sends its `start` message THE SYSTEM SHALL create exactly one stream handler for that `streamSid`, with its own `Demodulator`, decoder and line event bus, and SHALL publish `call-start`.
4. WHEN the stream sends `stop`, or the WebSocket closes, THE SYSTEM SHALL publish `call-end`, release the handler's resources and drop any queued outbound audio.
5. THE SYSTEM SHALL check every Twilio SDK and API call it makes against the vendor documentation (Context7 or twilio.com) and cite the page in design.md.

#### Live-call requirement 2: Decode inbound audio

**User Story:** As a TTY user on a call, I want what I type to be understood by Teletype, so that my commands and messages reach it.

##### Acceptance Criteria

1. WHEN a `media` message arrives on the inbound track THE SYSTEM SHALL base64-decode its payload, convert it with `mulawDecode` from `server/modem`, and push the samples to the handler's `Demodulator` at 8000 Hz.
2. THE SYSTEM SHALL publish `carrier-on`, `carrier-off` and `framing-error` as the `Demodulator` reports them, and a `char` event for each decoded character with its confidence.
3. WHEN a carriage return or line feed is decoded THE SYSTEM SHALL publish a `line` event holding the text decoded since the previous line end, exactly as decoded.
4. IF a message is not valid JSON, has an unknown `event`, or has a payload that is not valid base64 THEN THE SYSTEM SHALL drop it, count it in the handler's metadata, and keep the stream open.
5. THE SYSTEM SHALL import `server/modem` only through its public `index.ts` and SHALL NOT change it.

#### Live-call requirement 3: Send tones back

**User Story:** As a TTY user on a call, I want Teletype's replies to print on my TTY, so that I can read them.

##### Acceptance Criteria

1. WHEN a module asks the handler to send text THE SYSTEM SHALL encode it with `encodeText`, modulate it at 8000 Hz with `modulate`, convert it with `mulawEncode`, and send it as base64 `media` messages with the stream's `streamSid` and no file header bytes.
2. THE SYSTEM SHALL split outbound audio into frames of at most 20 ms (160 samples), so a `clear` can stop output quickly.
3. THE SYSTEM SHALL send a `mark` after each outbound line, and SHALL publish `tx-end` for that line only when Twilio returns the matching `mark`.
4. THE SYSTEM SHALL send outbound lines one at a time, in the order requested, and SHALL publish `tx-start` when a line's first frame is sent.
5. THE SYSTEM SHALL keep the audio phase-continuous across frames and lines, so there are no clicks (audio-path.md).

#### Live-call requirement 4: Half-duplex minimum

**User Story:** As a TTY user, I want Teletype never to talk over me, so that my typing is not garbled.

##### Acceptance Criteria

1. WHILE the inbound carrier is detected THE SYSTEM SHALL NOT start sending an outbound line.
2. WHEN outbound text is waiting THE SYSTEM SHALL start sending it only after a decoded `GA` or at least 1 second without inbound carrier (tty-etiquette.md).
3. WHILE the emulator in live call mode is receiving tones from the server THE SYSTEM SHALL hold the user's typed characters and send them when the line is free, as the loopback already does.
4. THE SYSTEM SHALL keep these rules in one place that the turn-taking spec can replace without changing the stream handler.

#### Live-call requirement 5: Emergency guard on the live line

**User Story:** As a TTY user in an emergency, I want the instruction at once even on a live call, so that I dial 911 directly.

##### Acceptance Criteria

1. WHEN a decoded line, or decoded text ending in `GA`, contains an emergency number or phrase THE SYSTEM SHALL pass it through `runGuarded` from `server/guard` with channel `tty` before any subscriber acts on it.
2. WHEN the guard fires THE SYSTEM SHALL start sending the instruction within 1 second of the end of that text, ahead of any queued outbound text (using `clear` if other audio is buffered), and SHALL then resend whatever was cleared.
3. THE SYSTEM SHALL NOT place, relay or transfer any call in this spec. Any outbound call goes only through `placeCall` in `server/twilio/`.
4. WHILE in live call mode THE SYSTEM SHALL also screen each typed turn in the emulator and show the EmergencyBanner within 1 second of Enter or `GA`, as the loopback does (defense in depth).
5. THE SYSTEM SHALL keep `npm run test:guard` green.

#### Live-call requirement 6: Line event bus

**User Story:** As the developer of later specs, I want one place to hear what is happening on a call, so that turn-taking, intents and the bridges don't each parse audio.

##### Acceptance Criteria

1. THE SYSTEM SHALL provide one line event bus per call, with typed events (Glossary), exported with its types from the owning module's `index.ts`.
2. THE SYSTEM SHALL deliver events to every subscriber in the order they were published.
3. IF a subscriber throws THEN THE SYSTEM SHALL keep delivering to the other subscribers and keep the stream running, and SHALL record only that an error happened (no event content).
4. THE SYSTEM SHALL keep event text in memory only. Events SHALL NOT be written to disk or logs.

#### Live-call requirement 7: Live call mode in the emulator

**User Story:** As a judge, I want to switch the browser TTY from the demo loopback to a real call, so that I can see the modem work over the phone network.

##### Acceptance Criteria

1. THE SYSTEM SHALL keep the local demo loopback as the default. Live call mode SHALL be a separate, clearly labelled choice on the TTY page, and SHALL be unavailable, with a plain reason, when the server is not configured.
2. WHEN live call mode starts THE SYSTEM SHALL create the Voice SDK `Device` with `codecPreferences` set to PCMU only (the SDK default also includes Opus).
3. THE SYSTEM SHALL send the emulator's tones as the call's audio by giving the `Device` a `getUserMedia` override that returns a stream from the page's Web Audio graph. Any real microphone track SHALL be requested with `echoCancellation`, `noiseSuppression` and `autoGainControl` set to false.
4. THE SYSTEM SHALL decode the server's tones from the call's remote stream (`Call.getRemoteStream()`) with the same line, `Demodulator` and decoder the loopback uses, at the page's audio sample rate, and print them on the tape only once decoded.
5. THE SYSTEM SHALL show the call state in words on the call lamp (for example "Calling", "Live call", "Call ended") and SHALL drive the carrier lamp from the remote stream's decoder.
6. WHEN the person presses SK twice (`SK SK`) or leaves live call mode THE SYSTEM SHALL hang up the call.
7. THE SYSTEM SHALL keep every accessibility rule of the tty-emulator-ui spec in live call mode, and SHALL keep the Disclosure sections of README.md and docs/KIRO_USAGE.md unchanged.

#### Live-call requirement 8: Labelled data-channel fallback

**User Story:** As a judge on a bad connection, I want the demo to keep working if the tones get mangled, and I want to be told when that happens.

##### Acceptance Criteria

1. THE SYSTEM SHALL provide a data channel between the emulator and the server that carries the same text the tones carry.
2. WHILE the fallback is active THE SYSTEM SHALL keep playing tones on the call, SHALL show a chip and a lamp with words such as `Fallback · text sent over data link`, and SHALL publish `fallback-on` on the line event bus. WHEN it ends THE SYSTEM SHALL publish `fallback-off` and remove the label.
3. THE SYSTEM SHALL mark every `char` and `line` event with its source (`tones` or `data`), so no later module or display can treat fallback text as decoded audio.
4. THE SYSTEM SHALL screen fallback text with the emergency guard exactly as it screens decoded tones.
5. THE SYSTEM SHALL NOT turn the fallback on silently. The label SHALL appear before or at the moment the first fallback character arrives.

#### Live-call requirement 9: Privacy and secrets

**User Story:** As a TTY user, I want my call audio and words kept private.

##### Acceptance Criteria

1. THE SYSTEM SHALL process call audio in memory only, and SHALL NOT write it to disk, logs or fixtures.
2. THE SYSTEM SHALL NOT put decoded text, fallback text or full phone numbers in logs, errors or analytics. Numbers SHALL be masked as `***-***-1234`.
3. THE SYSTEM SHALL read Twilio credentials and the public base URL from environment variables only, and SHALL add any new variable names (no values) to `.env.example`.
4. THE SYSTEM SHALL issue Voice SDK access tokens that are short-lived and allow only the emulator's outgoing call to the Teletype application.
5. Handler logs SHALL hold metadata only: stream id, timestamps, message counts, dropped-message counts, carrier changes, fallback changes and guard rule names.

#### Live-call requirement 10: Tests and measurement

**User Story:** As the developer, I want the live path tested without a live call, so that it stays correct as later specs build on it.

##### Acceptance Criteria

1. THE SYSTEM SHALL test the stream handler with generated Media Stream sessions (`connected`, `start`, `media`, `mark`, `stop` messages built from `server/modem` audio) and SHALL NOT touch the network or real Twilio in tests. Mocks SHALL sit at the `server/twilio/` boundary.
2. THE SYSTEM SHALL add at least one generated session to `fixtures/` with a sibling `.txt` (expected text) and `.json` (how it was made), as testing.md requires for audio fixtures.
3. THE SYSTEM SHALL provide `npm run test:stream`, include it in `npm run test`, and keep it under 60 seconds.
4. THE SYSTEM SHALL measure, on recorded or generated sessions, the time from a line's last inbound frame to its `line` event and the time from a send request to the first outbound frame, and SHALL print only measured values.
5. THE SYSTEM SHALL record the result of the real-call exit check (date, browser, network, whether text round-tripped, whether the fallback was needed) in a checklist, and SHALL NOT claim it passed without running it.

#### Live-call requirement 11: Correctness properties

**User Story:** As the developer, I want property-based tests on the stream path, so that what is decoded is exactly what was sent and the safety rules always hold.

##### Acceptance Criteria

The property tests (fast-check, seeded, seed printed on failure) SHALL check:

1. **Stream decode is faithful:** for any string over the TTY character set, modulated at 8000 Hz, µ-law encoded and split into `media` messages of random sizes, the handler's `line` text equals `decodeCodes(encodeText(string).codes)`.
2. **Outbound framing is exact:** for any text, the concatenation of all outbound payloads, base64-decoded, equals `mulawEncode(modulate(encodeText(text).codes))`, and every frame holds at most 160 bytes.
3. **Never talks over the user:** for any interleaving of inbound carrier periods, decoded `GA`s and send requests, no outbound frame is sent while the inbound carrier is on.
4. **Guard first:** for any decoded text containing a default emergency number or phrase, the first outbound line after it is the instruction and the dialer is never called.
5. **Robust to bad input:** for any sequence of malformed, unknown or out-of-order messages mixed with valid ones, the handler never throws and the valid audio still decodes to the same text.
6. **Subscribers are isolated:** for any set of subscribers in which some throw, every non-throwing subscriber receives every event in order.
7. **Nothing private in logs:** for any session, captured logs contain no decoded text and no run of 7 or more digits.

### Open questions (live call, unanswered)
1. **New runtime dependencies (need your approval).** The likely set is:
   - a WebSocket server for Node, for example `ws` (MIT), since Node 22 has no built-in WebSocket server;
   - `twilio` (MIT), the Node helper for access tokens, TwiML and signature validation;
   - `@twilio/voice-sdk` in the emulator (license to be confirmed before adding).
   Should the HTTP side use plain `node:http` (no extra dependency), or a framework?
2. **What the server sends back for the exit check.** This spec has no intent handling yet. Options: echo each decoded line back (for example `HEARD <line> GA`), or a developer command that sends typed text from the server. Which should it be?
3. **Fallback trigger.** Should the fallback start only when the person turns it on, automatically after a measured failure (for example several framing errors or low confidence in a row), or automatically with an on-screen notice? Any of these can satisfy Requirement 8; the threshold for an automatic switch would come from measurements.
4. **Who can get a token.** For the demo, should token issue be limited to localhost, protected by a shared demo secret, or open on the hosted demo with rate limiting?
5. **Where the server runs during development:** a tunnel such as ngrok to a local server, or the Fly.io/Railway container from tech.md? Twilio needs a public `wss://` URL either way.
6. **Module placement.** structure.md puts the media stream handler in `server/twilio/`. The line event bus has no folder yet. Should it live in `server/twilio/` and be exported from its `index.ts`, or get its own folder?
7. **Pacing on the live line.** The emulator already paces incoming text by stretching stop bits. Should the server pace its outbound tones the same way in this spec, or send at full speed until the pacing-and-braille spec?
8. **Inbound calls to the emulator.** The SMS bridge seed says Teletype may call the TTY. Is an incoming call to the emulator in scope here, or only the emulator calling out?
