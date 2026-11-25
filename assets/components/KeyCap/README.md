# KeyCap

A raised hardware key with an indicator strip, borrowed from vintage console buttons. It covers the on-screen TTY keyboard and any physical-feeling action.

**The consumer provides** a `<button type="button">` with the key's character, an optional `.tt-key__legend` (the figures-shift character or what the key does), and `aria-pressed` for latching keys (FIGS/LTRS, tones on).

**Variants**
- default: letters and figures.
- `.tt-key--ga`: Go Ahead, the one `signal` fill on the keyboard. Ends a turn.
- `.tt-key--sk`: Stop Keying. Same weight as GA but no fill, so it is never hit by mistake.
- `.tt-key--wide`: the space bar.
- `aria-pressed="true"` or `.tt-key--lit`: the strip lights `signal` and the key sits pressed.

**Do** make every key reachable by Tab and operable with Enter/Space; the physical keyboard types directly into the tape too.
**Don't** use colour alone for a latched key: the pressed position and the legend carry the state.
