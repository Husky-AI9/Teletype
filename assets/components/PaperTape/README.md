# PaperTape

Thermal paper coming out of the printer: tractor-feed holes and perforations at both edges, a serrated tear bar at the top, and every line printed word for word. It is the main reading surface.

**Print styles**
- Classic print (default): Courier Prime bold at `print` (21px), slightly inked, like an impact printer.
- Clear print, `.tt-tape--clear`: Atkinson Hyperlegible Mono at `tape`, chosen in Settings for low vision.
- Large print, `.tt-tape--large`: `print-lg` / `tape-lg`.

**The consumer provides** lines as `.tt-tape__line` with a `.tt-tape__who` label (`YOU`, `SAM · SMS`, `PHARMACY · VOICE`); its square is orange for the TTY user and teal for the hearing world.

**Accessibility.** The paper is `role="log"` with `aria-live="polite"`. Paper and ink keep 4.5:1 or better in every mode. `GA` prints boxed.

**Ghosting (functional spook).** Words the speech recognizer is unsure of print smudged, like a double strike, with a wavy rule, followed by a boxed `(?)`. The smudge never lowers contrast, and the `(?)` is real text that Braille and screen readers get.

**Don't** summarize, reword or truncate on the paper.
