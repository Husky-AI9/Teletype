---
inclusion: fileMatch
fileMatchPattern: ["server/relay/**", "server/bridge/**", "server/intents/**", "server/pacing/**"]
---

# Verbatim first

The TTY user must get exactly what was said or written, not an AI's version of it.

- Relay and SMS text is **word for word** by default. ASR output is printed as transcribed; fix only casing and characters the TTY cannot print.
- Summaries exist only in catch-up mode, only when the user turned it on, and always start with `SUMMARY:`. `MORE GA` prints the verbatim text.
- The LLM may **never** add, drop or reword content in either direction. It may only: classify intents, choose DTMF digits in phone trees, and draft catch-up summaries.
- What the TTY user typed is spoken as typed (TTS may expand common TTY abbreviations like `GA` and `SK`, never rephrase sentences).
- Mark uncertain ASR words with `(?)` rather than guessing.
- When text must be cut for pacing, queue the rest; never drop it.
