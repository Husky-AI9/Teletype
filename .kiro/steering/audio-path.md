---
inclusion: fileMatch
fileMatchPattern: ["server/modem/**", "server/twilio/**", "server/turns/**", "emulator/**", "mcp/tty-lab/**", "fixtures/audio/**"]
---

# Audio path

FSK tones are fragile. Anything that "improves" voice audio damages them.

- **Codec:** PCMU (G.711 µ-law) only, end to end. In the Twilio Voice JS SDK, set the preferred codec list to PCMU only; never Opus.
- **Browser microphone:** request the track with `echoCancellation: false`, `noiseSuppression: false`, `autoGainControl: false`.
- **Server:** Twilio bidirectional Media Streams deliver 8 kHz µ-law frames; decode µ-law to linear before demodulating; encode linear to µ-law before sending tones back.
- **Sample rates:** the modem works at any rate; 8000 Hz on the phone path, 48000 Hz in the browser. Resample at the edges, not inside the modem.
- **Phase-continuous FSK** (no clicks at bit boundaries).
- **Fallback (label it in the UI):** if a real call distorts tones beyond decoding, the emulator may send text over a data channel while still playing tones. Never hide that the fallback is active.
- **Physical TTY (stretch):** analog telephone adapter on a Twilio SIP domain, G.711 only, echo cancellation and VAD off.
