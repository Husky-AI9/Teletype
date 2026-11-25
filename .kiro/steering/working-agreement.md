---
inclusion: always
---

# Working agreement

Credits are limited. Make every call count.

- **Stay inside the current task.** Do not create files, refactor or "improve" code outside it. If something else needs work, add it as a note at the end of your reply.
- **Small tasks.** One module or one test file per task. If a task grows, stop and propose a split.
- **Tests first** for pure logic (modem, guard, intents, pacing): write the failing test, then the code.
- **Run the relevant npm script** before saying a task is done, and report the result in one line.
- **Never guess an external API.** Check Context7 or the vendor docs; if unsure, stop and ask.
- **No new runtime dependencies without asking.**
- **Never fake results.** If something does not work, say so plainly. No placeholder numbers in docs or UI.
- **Keep evidence.** When a spec line, hook or steering rule changes what you build, add one row to `docs/KIRO_USAGE.md` (date, feature, what happened).
- Plain words in code comments, errors and docs. Halloween flavor belongs only in the README headline and the demo.
