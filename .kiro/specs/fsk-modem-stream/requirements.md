# Requirements Document

## Introduction

Listen mode makes the TTY's acoustic coupler real. One device plays real Baudot tones out loud, as the Try the TTY page already does. A second device (or the same one) hears them through its microphone, decodes them live with the streaming decoder from `server/modem`, and prints them on the paper.

This replaces the earlier live-call scope (Twilio Media Streams). For the hackathon, Teletype uses no phone network. The live-call design is kept as "Future: live phone line" at the end of design.md.

## Glossary

- **Listen mode:** the state in which the TTY page captures the microphone and decodes it.
- **Heard text:** text decoded from the microphone. It prints on the tape labelled `HEARD BY MIC`.
- **Heard turn:** heard text up to a line break or the end of a carrier, whichever comes first.
- **Sending:** this device's line is playing tones (its own typing, or Teletype, Sam or the pharmacy in the demo), or stopped less than 300 ms ago.
- **Hear my own tones:** a test toggle that keeps decoding while this device is sending, for a demo on one laptop.
- **Processing off:** `echoCancellation`, `noiseSuppression` and `autoGainControl` all false (audio-path.md).

## Requirements

### Requirement 1: Microphone input

**User Story:** As someone with two devices, I want one device to hear the other's tones through its microphone, so that the demo works like a real acoustic coupler.

#### Acceptance Criteria

1. THE SYSTEM SHALL ask for the microphone only WHEN the person presses the Listen button, and never on page load.
2. WHEN Listen is pressed THE SYSTEM SHALL request audio with `getUserMedia` with processing off, and capture it with an `AudioWorklet`. THE SYSTEM SHALL NOT play the captured audio back.
3. WHILE listening THE SYSTEM SHALL show the word "Listening" and a Stop button. WHEN Stop is pressed, or the person leaves the TTY page, THE SYSTEM SHALL stop every microphone track and close the audio graph.
4. THE SYSTEM SHALL say plainly, next to the Listen button, that audio stays on this device and is never recorded or sent.
5. THE SYSTEM SHALL keep captured audio in memory only, as short chunks passed straight to the decoder. It SHALL NOT store, upload or log audio or heard text.

### Requirement 2: Streaming decode

**User Story:** As the person listening, I want what the other device sends to print on my paper as it arrives.

#### Acceptance Criteria

1. THE SYSTEM SHALL resample captured audio to 8000 Hz when the capture rate differs, with an anti-alias low-pass filter, and feed it in order to one `Demodulator` and one `createDecoder` from `server/modem`. It SHALL NOT change `server/modem`.
2. THE SYSTEM SHALL print each heard character on the tape as it is decoded, on a line labelled `HEARD BY MIC`, and SHALL end the line at a decoded line break or when the carrier ends.
3. WHILE listening THE SYSTEM SHALL drive the carrier lamp from the microphone decoder's carrier events (on if either the microphone or this device's line has carrier), and the CONF meter and LCD static from the confidence of the characters it decodes.
4. WHEN a heard turn ends THE SYSTEM SHALL pass its text through `runGuarded` from `server/guard` with channel `tty`. WHEN the guard fires THE SYSTEM SHALL print the instruction and show the EmergencyBanner, as for typed input.
5. THE SYSTEM SHALL NOT run Teletype commands (`TO`, `CALL`, `HELP`, `MORE`, `SK`) on heard text. Heard text is the other TTY's words, not this user's commands.
6. THE SYSTEM SHALL print heard text exactly as decoded: uppercase, and only characters a TTY cannot print are shown as `?`.

### Requirement 3: Half-duplex

**User Story:** As a TTY user, I don't want my own transmission printed back to me as if someone else sent it.

#### Acceptance Criteria

1. WHILE this device is sending THE SYSTEM SHALL pause decoding the microphone, and SHALL reset the microphone decoder when it resumes, so a half-heard character is dropped rather than misprinted.
2. WHERE the "Hear my own tones" toggle is on THE SYSTEM SHALL keep decoding while sending, so a single laptop can hear itself.
3. THE "Hear my own tones" toggle SHALL be off by default, labelled as a test setting, and reset to off when the page reloads.

### Requirement 4: Errors in plain words

**User Story:** As someone trying Listen mode, I want to know what went wrong and what to do.

#### Acceptance Criteria

1. IF microphone permission is denied THEN THE SYSTEM SHALL say "Microphone access is blocked. To listen, allow the microphone for this site in your browser settings, then press Listen again." and return to the Listen button.
2. IF no microphone is found, or the browser cannot capture audio, THEN THE SYSTEM SHALL say so in one plain sentence and return to the Listen button.
3. WHILE listening, IF no TTY tones are heard for 10 seconds, THEN THE SYSTEM SHALL say "No TTY tones heard. Turn up the other device's volume and hold it closer." and keep listening. THE SYSTEM SHALL clear the message when tones are heard. Time spent sending (Requirement 3.1) SHALL NOT count.

### Requirement 5: Accessibility

**User Story:** As a deaf or deafblind user, I want Listen mode to work with a keyboard, a screen reader and a Braille display.

#### Acceptance Criteria

1. THE SYSTEM SHALL make the Listen and Stop buttons and the test toggle real buttons, reachable and usable by keyboard, with the Kit's focus ring.
2. THE SYSTEM SHALL announce listening state changes and error messages through a `role="status"` region, and SHALL show the state in words ("Listening" / "Not listening"), never by colour alone.
3. Heard lines SHALL reach the paper's polite log only when finished, like every other tape line.

### Requirement 6: How it works

**User Story:** As a judge, I want to know what Listen mode is.

#### Acceptance Criteria

1. THE SYSTEM SHALL add one short paragraph about Listen mode to the How it works page, saying that audio stays on the device.

### Requirement 7: Tests

**User Story:** As the developer, I want the microphone path tested without a microphone.

#### Acceptance Criteria

1. THE SYSTEM SHALL have unit tests for the resampler and the streaming decode path, fed with the clips in `fixtures/audio/`.
2. THE SYSTEM SHALL have a Playwright test that launches Chromium with `--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream` and `--use-file-for-fake-audio-capture` pointing at a fixture WAV, presses Listen, and checks that the fixture's text prints on the tape.
3. THE SYSTEM SHALL keep `npm run test` and `npm run typecheck` under 60 seconds each.

### Requirement 8: Correctness properties

**User Story:** As the developer, I want property tests on the parts that must be exact.

#### Acceptance Criteria

The property tests (fast-check, seeded) SHALL check:

1. **Chunking does not matter:** for any input and any split into chunks, the streaming resampler's output equals its output for the whole input at once, and the streaming decode of a fixture clip gives the same text.
2. **Tones survive resampling:** for any tone from 1000 to 2200 Hz at 44100 or 48000 Hz, the resampled tone at 8000 Hz has the same frequency within 1%.
3. **Fixtures decode:** for every clip in `fixtures/audio/`, split into random chunks at its own rate (and the 8 kHz clips also upsampled to 48 kHz), the decoded text equals the clip's `.txt`.
4. **Never hears itself:** for any interleaving of sending and microphone audio with "Hear my own tones" off, no character decoded from audio captured while sending is printed.
