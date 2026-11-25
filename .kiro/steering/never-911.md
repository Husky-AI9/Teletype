---
inclusion: always
---

# Never 911

Teletype **never** places, relays or transfers an emergency call. TTY users must dial 911 directly: US 911 centers are required to accept TTY calls directly (28 CFR 35.162), and a relay adds delay and failure points.

## Rules for all code
1. When a user types anything emergency-like, print exactly `FOR EMERGENCY HANG UP AND DIAL 911 NOW` on the TTY within 1 second, before any other output.
2. The emergency guard runs **before** every intent handler. Nothing can skip it: no config flag, environment variable, test mode or user setting may disable it.
3. **Defense in depth:** the single outbound dialer in `server/twilio/` refuses emergency numbers (911, 112, 999, 000 and any configured local numbers, in any formatting, including spelled out) even if the guard was bypassed.
4. Prefer false positives. Printing the instruction when it was not needed is acceptable; missing a real emergency is not.
5. Log only metadata for guard events (time, user id, which rule fired). Never log the message text.
6. Every change under `server/intents/`, `server/relay/`, `server/bridge/`, `server/guard/` or `server/twilio/` must keep `npm run test:guard` green.

If a requested change conflicts with these rules, stop and say so.
