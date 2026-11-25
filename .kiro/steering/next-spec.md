---
inclusion: manual
---

# /next-spec

Set up the next spec from the queue.

1. Read `docs/SPEC_QUEUE.md`. Find the first row whose status is `queued`.
2. Create `.kiro/specs/<name>/requirements.md` from that row's seed:
   - An Introduction (what and why, 2–4 sentences), a Glossary if needed, then numbered requirements.
   - Each requirement has a user story and acceptance criteria in EARS form: `WHEN <event> THE SYSTEM SHALL <behavior>` (also `WHERE`, `IF … THEN`, `WHILE` forms).
   - Add a "Correctness properties" requirement listing the properties that property-based tests must check.
   - Add an "Open questions" section for anything the seed leaves unclear. Do not invent answers.
3. Follow every steering file. Do not write design.md, tasks.md or code yet.
4. In `docs/SPEC_QUEUE.md`, change that row's status to `requirements drafted`.
5. Stop and ask me to review the requirements.
