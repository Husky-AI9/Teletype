---
inclusion: fileMatch
fileMatchPattern: ["server/intents/**", "server/turns/**", "server/relay/**", "server/bridge/**", "emulator/**"]
---

# TTY etiquette

TTY users have conventions that the system must follow and produce.

| Convention | Meaning | What Teletype does |
|---|---|---|
| `GA` | Go ahead (your turn) | Ends every outgoing turn printed to the TTY; marks the end of a user's turn |
| `SK` | Stop keying (I'm hanging up) | `GA OR SK` offers to end; `SK SK` ends the session |
| `Q` | Question mark (many users type Q) | Treat `Q` after a sentence as `?` when relaying to voice |
| `XXXX` | User mistyped and is correcting | Do not speak the X run; speak the corrected text |
| All caps | TTYs print uppercase | Output to the TTY is uppercase |

## Commands the user types
- `TO <contact> <message> GA`: send an SMS to an allowlisted contact.
- `CALL <number or contact> GA`: start a voice relay call.
- `MORE GA`: print the full verbatim text after a summary.
- `HELP GA`: print the short command list (and, because "HELP" is emergency language, the emergency instruction first).

## Turn-taking
- Never transmit while the TTY is transmitting (carrier detected). Wait for a pause of at least 1 s or `GA`.
- Keep printed turns short; long text is paced (see pacing spec).
