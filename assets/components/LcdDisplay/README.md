# LcdDisplay

The single-line LED-style display from a real TTY: the last 20 characters typed, lit `lcd-ink` cells over unlit `lcd-ghost` cells on `lcd-glass`.

**The consumer provides** the text (uppercase, at most 20 characters for the main display), a matching ghost string of `8`s, and `role="status"` with a label when the content changes.

**Sizes** `lcd` (34px) for the main display; `.tt-lcd--sm` (`lcd-sm`, 22px) for readouts: wpm, counters, signal-to-noise.

**Static overlay (functional spook).** `.tt-lcd__static` draws scan-line static at the opacity set by `--tt-static` (0–1). Drive it from the demodulator's real signal quality: 0 on a clean line, 1 at the decode limit. Never animate static that isn't there.

**Do** keep the LCD glass dark in every theme; it is hardware.
**Don't** use the LCD face for running text or anything longer than a line; VT323 is a display face. Long text goes on the PaperTape.
