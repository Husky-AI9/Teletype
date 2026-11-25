# Fader

A console fader for one continuous setting, built on a native `<input type="range">` so keyboard, screen readers and Braille displays work unchanged.

**The consumer provides** a `<label>`, the input with `min`/`max`/`step`, an `<output>` readout in LCD style, optional scale marks and a help line linked by `aria-describedby`.

**Primary use:** pacing, 10–45 wpm, with the Braille preset marked at 15. Also tone volume.

**Do** update the readout on every input.
**Don't** use a fader for choices with names (modes, profiles): that is the Selector.
