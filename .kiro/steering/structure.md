---
inclusion: always
---

# Structure

```
teletype/
├── .kiro/                 # specs, steering, hooks, settings (committed, never gitignored)
├── server/
│   ├── modem/             # Baudot codec, FSK modulator and demodulator (pure, no I/O)
│   ├── turns/             # half-duplex turn manager (carrier detect, GA/SK, collisions)
│   ├── intents/           # parse TO <contact>, CALL <number|name>, MORE, SK
│   ├── guard/             # emergency guard; runs before every intent handler
│   ├── bridge/            # SMS in/out, contact allowlist, message queue for the TTY
│   ├── relay/             # outbound voice leg: TTS, streaming ASR, etiquette, DTMF
│   ├── pacing/            # per-user wpm, Braille profile
│   ├── store/             # users, contacts, queued messages (encrypted at rest)
│   └── twilio/            # webhooks, media stream handler, messaging, the ONE outbound dialer
├── emulator/              # browser TTY (React) + "hearing world" pane
├── dashboard/             # operator view, metadata only
├── mcp/tty-lab/           # MCP server: encode_tdd, decode_tdd, add_noise, simulate_collision
├── fixtures/audio/        # generated and recorded TTY clips with expected text
├── tests/                 # cross-module, golden-audio and end-to-end tests
└── docs/                  # KIRO_USAGE.md, SPEC_QUEUE.md, SAFETY.md, TTY_PRIMER.md, PRIOR_ART.md
```

## Rules
- Module unit tests sit next to the code as `*.test.ts`; property tests as `*.prop.test.ts`.
- `server/modem/` imports nothing from other server folders.
- **Every outbound call goes through one function in `server/twilio/`** so the emergency guard has a single chokepoint.
- Shared types live in the module that owns them and are exported from its `index.ts`.
- One spec per folder in `.kiro/specs/`; spec names are kebab-case and match `docs/SPEC_QUEUE.md`.
