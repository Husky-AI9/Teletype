# EmergencyScreen

Example page: the moment the TTY user types emergency language. The banner sits on top of the machine, outside the hardware styling, and nothing spooky happens anywhere on the screen.

**Order of events**
1. EmergencyBanner appears at the top of the device within 1 second (`role="alert"`).
2. The same instruction prints first on the paper, in large print.
3. The lamp reads `No call placed`. Teletype never dials, transfers or relays the call.
4. The hearing-world CRT explains what happened; the operator log is metadata only.

**Rules.** No static, smudge, glow pulse or animation on this screen, in any mode.
