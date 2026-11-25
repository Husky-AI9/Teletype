---
inclusion: always
---

# Product: Teletype

## One line
Teletype keeps a TTY (text telephone) connected in 2026: the TTY user can text family directly, and an AI relay operator places voice calls for them, with no human operator in the middle.

## Users (in priority order)
1. **Deafblind people** reading on Braille TTYs. They need slow, steady output (as low as 10 wpm).
2. **Deaf seniors** who never moved to smartphones or apps.
3. **Rural users** without reliable internet.
4. **Anyone in an outage**: a battery-backed TTY may be their only phone.

Their family and the businesses they call are the "hearing world" side. They never install anything.

## Why now (the 2026 squeeze)
- The FCC (Jan 2026 NPRM) proposes letting states stop requiring traditional TTY relay. California TTY relay calls fell from over 1M (2021) to 305,388 (2024).
- Copper landlines are being retired; VoIP compression mangles tone signaling.
- AI relay apps exist, but they need a smartphone and internet.

## Features and priority
| Feature | Priority |
|---|---|
| TTY ↔ SMS bridge with a trusted-contact allowlist | Must |
| AI voice relay (TTS out, ASR in, relay announcement, GA/SK etiquette) | Must |
| Braille and reading pacing (10–45 wpm) | Must |
| Emergency guard (never places or relays 911) | Must |
| Browser TTY emulator that judges can use without hardware | Must |
| Catch-up mode (opt-in, labeled summaries; `MORE GA` prints verbatim) | Should |
| Phone-tree navigation (DTMF) | Should |
| Operator dashboard (metadata only) | Could |
| Physical TTY via analog adapter | Stretch, decided by Nov 25 |

**Cut order if behind:** physical TTY → catch-up mode → dashboard polish → phone-tree navigation.
**Never cut:** SMS bridge, voice relay, emergency guard, verbatim default, browser emulator.

## Positioning
Lead with the SMS bridge and the 2026 squeeze, not "AI relay". Last year's Best Resurrection winner (Faxi) bridged fax for seniors; Teletype serves different users (deaf and deafblind) with a different technical core (real-time Baudot DSP over voice calls). Credit Faxi as inspiration in `docs/PRIOR_ART.md`.

## Honesty rules
- Teletype is a prototype, not an FCC-certified relay service. Say so wherever a user could be confused.
- Only show numbers we measured. Never invent statistics, latencies or user counts.
