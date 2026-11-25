# Spec queue

Specs in build order. `/next-spec` in Kiro chat takes the first `queued` row and drafts its requirements from the seed. Update the status as each spec moves on.

Status values: `queued` → `requirements drafted` → `requirements approved` → `design done` → `tasks done` → `built`. `deferred: roadmap` means not built for the hackathon; the seed below is the plan.

| # | Spec | Status | Target week |
|---|---|---|---|
| 1 | baudot-codec | built | Week 1 (Nov 5–11) |
| 2 | emergency-guard | built | Week 1 |
| 3 | tty-emulator-ui | built | Week 1 |
| 4 | fsk-modem-stream | built | Week 2 (Nov 12–18) |
| 5 | tty-lab-mcp | built | Week 2 |
| 6 | turn-taking | deferred: roadmap | Week 2 |
| 7 | intents-and-etiquette | deferred: roadmap | Week 2 |
| 8 | sms-bridge | deferred: roadmap | Week 2 |
| 9 | voice-relay | deferred: roadmap | Week 3 (Nov 19–25) |
| 10 | pacing-and-braille | deferred: roadmap | Week 3 |
| 11 | phone-tree-navigation | deferred: roadmap | Week 3 |
| 12 | privacy-and-consent | deferred: roadmap | Week 3 |
| 13 | catch-up-mode | deferred: roadmap | Week 4 (Nov 26–Dec 2) |
| 14 | operator-dashboard | deferred: roadmap | Week 4 |

**Week exit criteria**
- Week 1: text → audio → text round-trips offline and agrees with minimodem; emulator plays tones locally.
- Week 2: Grandma types on the emulator, Sam's real phone gets the SMS, his reply prints on the tape.
- Week 3: the emulator user completes a relayed call to a test phone tree. Decide on the physical TTY by Nov 25.
- Week 4: full demo recorded. Submit Dec 3.

---

## Seeds

### 3. tty-emulator-ui
A browser TTY in `emulator/` (React + Vite) that looks and behaves like a real TTY: a single-line LED-style display, a scrolling paper tape, a keyboard area, GA and SK keys, a carrier light with a text label, and an audible tone toggle. It uses `server/modem/` (shared via a small browser build) to generate and decode real Baudot audio locally through the Web Audio API. Two panes: left is the TTY; right is the "hearing world" phone, showing SMS sent and received and the transcript of a relayed call (empty until later specs). For this spec, a local loopback mode is enough: typing on the TTY plays tones, the tones are decoded, and the decoded text prints on the tape. Must follow accessibility.md fully.

### 4. fsk-modem-stream
**Re-scoped 2026-11-07 to Listen mode** (the acoustic coupler made real: microphone in, live decode, no phone network). The live-call seed below is kept as the roadmap and lives in the spec's design.md under "Future: live phone line".

Connect the modem to live calls. The emulator places a real call through the Twilio Voice JS SDK with PCMU forced and browser audio processing off. The server receives the call, opens a bidirectional Media Stream, decodes µ-law frames with the streaming Demodulator, and sends Baudot tones back on the same stream. Events (carrier on/off, characters, framing errors) go to a small event bus other modules can subscribe to. Exit: text typed in the emulator is decoded on the server, and server text prints on the emulator, over a real call. Include a labeled data-channel fallback per audio-path.md.

### 5. tty-lab-mcp
An MCP server in `mcp/tty-lab/` that wraps our modem so Kiro can test it while building: `encode_tdd(text, sampleRate) → wav path`, `decode_tdd(wav path) → text and events`, `add_noise(wav, snrDb)`, `apply_drift(wav, percent)`, `simulate_collision(wavA, wavB)`. Register it in `.kiro/settings/mcp.json`. Write it up in KIRO_USAGE.md (custom MCP is a strong judging signal).

### 6. turn-taking
Half-duplex turn manager in `server/turns/`. Tracks who holds the line using carrier detection, pauses and GA/SK. Never transmits while the TTY carrier is present; holds output until a pause of at least 1 s or GA. Recovers from collisions by re-sending the last unacknowledged line. Property: for any generated sequence of typing bursts and pauses, the manager never starts transmitting while carrier is detected.

### 7. intents-and-etiquette
Parse user input in `server/intents/`: `TO <contact> <message> GA`, `CALL <number or contact> GA`, `MORE GA`, `HELP GA`, `SK`, `GA OR SK`. Deterministic parser first; the LLM is used only as a fallback to classify unclear input, never to rewrite it. The emergency guard runs before the parser. Handle `Q` as question mark and `XXXX` corrections per tty-etiquette.md. Properties: the parser is total (every input yields an intent or a clear error), and parsing never changes message content.

### 8. sms-bridge
`server/bridge/`: TTY → SMS and SMS → TTY through Twilio Messaging. Contacts are an allowlist per user (name → number). Outbound: `TO SAM …` sends an SMS from the Teletype number. Inbound: a message from an allowlisted contact is queued; if the user is on a call it prints after their next GA, otherwise Teletype calls the TTY (or holds the message until the user calls in; config). Unknown senders are dropped with a neutral reply. A "Be the grandson" demo page lets a judge add their own number to a demo allowlist and text the emulator. Content encrypted at rest, expires after 7 days.

### 9. voice-relay
`server/relay/`: `CALL …` places an outbound call through the single dialer, plays the announcement ("This is an automated text relay call for a deaf caller."), speaks the user's typed text with TTS, transcribes the other side with streaming ASR, and prints it verbatim on the TTY with pacing applied. Choose ASR and TTS providers here behind interfaces. Follow verbatim-first.md strictly. Measure latency with `bench:latency`.

### 10. pacing-and-braille
`server/pacing/`: per-user output speed from 10 to 45 wpm, with a Braille profile that sets a slow default and inserts pauses at sentence ends. Pacing never drops text; it queues it. Property: for any text and any wpm, output equals input and the timing respects the rate within 5%.

### 11. phone-tree-navigation
During a relayed call, detect phone-tree prompts in the ASR text and choose DTMF digits with the LLM, showing every prompt and choice on the TTY ("MENU: PRESS 2 FOR PHARMACY. PRESSING 2"). The user can override by typing a digit. Never press digits that would reach emergency services.

### 12. privacy-and-consent
Make privacy.md enforceable: encryption at rest for queued messages, 7-day expiry job, number masking helper used by every logger, a lint or test that fails if a log call includes message text or a full phone number, and a plain-language privacy notice shown in the emulator and README.

### 13. catch-up-mode
Opt-in per user. Long inbound SMS threads or voicemails can be printed as a summary that starts with `SUMMARY:`; `MORE GA` prints the verbatim text. Off by default. The summary is never used for anything else.

### 14. operator-dashboard
`dashboard/`: a web view for the operator showing live call state, decoded-signal quality (carrier, error rate), queue sizes and guard events. Metadata only; no message content by default.
