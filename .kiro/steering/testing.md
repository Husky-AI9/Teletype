---
inclusion: fileMatch
fileMatchPattern: ["**/*.test.ts", "**/*.prop.test.ts", "tests/**", "fixtures/**"]
---

# Testing

- **Property-based tests with fast-check** for every pure module. Name the property in the test title in plain words ("decode(encode(s)) equals s for any TTY string").
- Seed every random generator; print the seed on failure so a failure can be replayed.
- Keep each npm test script under 60 seconds. Use `numRuns` sensibly (100–500) and put slow suites behind their own script.
- **Golden audio:** each clip in `fixtures/audio/` has a sibling `.txt` with the expected text and a `.json` noting how it was made (generator settings or recording source, consent).
- **minimodem** is an external oracle: call it with `child_process`, never import it. Skip (do not fail) with a clear message when it is not installed.
- Tests never touch the network or real Twilio. Mock at the `server/twilio/` boundary.
- Never weaken a test to make it pass. If a requirement seems wrong, stop and say so.
