# Teletype

**Keeps a 1960s text telephone connected in 2026.** A TTY user can text family directly, and an AI relay operator places voice calls for them, with no human operator in the middle.

> Status: in development for Kiroween 2026 (Resurrection category). Not yet runnable.

## Why now

In 2026 the last TTY users are being squeezed from both sides. The FCC has proposed letting states stop requiring traditional TTY relay, and copper landlines are being retired while VoIP compression mangles tone signaling. Modern AI relay apps need a smartphone and internet. Teletype is for the people who never switched: deafblind Braille-TTY readers, deaf seniors, rural users and anyone in an outage.

## What it does

| Feature | What happens |
|---|---|
| TTY ↔ SMS bridge | Type `TO SAM HI ITS GRANDMA GA` on the TTY; Sam gets a text. His reply prints on the tape. Trusted contacts only. |
| AI voice relay | Type `CALL PHARMACY GA`; Teletype announces the relay, speaks the typed words and prints the other side verbatim. |
| Braille pacing | Output paced per user, 10 to 45 wpm. |
| Catch-up mode | Optional, labeled summaries; verbatim always available with `MORE GA`. |
| Emergency guard | Never places or relays 911. Prints `FOR EMERGENCY HANG UP AND DIAL 911 NOW` immediately. |

Teletype generates and decodes real 45.45-baud Baudot audio over real phone calls. A browser TTY emulator lets anyone try it without hardware.

## Safety and status

Teletype is a prototype. It is **not** an FCC-certified Telecommunications Relay Service and it **never** handles emergency calls: 911 centers accept TTY calls directly. Audio is never recorded. See `docs/SAFETY.md` once written.

## How it was built

Built with [Kiro](https://kiro.dev) using spec-driven development. See `docs/KIRO_USAGE.md` for specs, steering, hooks, MCP and property-based tests.

Planning documents, the initial `.kiro` steering and spec seeds, and repository scaffolding (README, LICENSE, empty package.json). All application code was written with Kiro during the Submission Period.

## License

MIT. See `LICENSE`.
