# LedLadder

A column-of-LEDs meter, after the graphic equalizers on vintage consoles. It shows live modem levels: mark power, space power, signal-to-noise and decode confidence.

**The consumer provides** per column a label, a 0–10 level and a readout value, as `role="meter"` with `aria-valuenow`. Lit cells use `.tt-ladder__cell--on`; the top two cells use `--hot` when the level is high.

**Use it** in the TTY module's status strip and on the operator dashboard. Values come from the demodulator's events; never animate fake activity.

**Do** keep the numeric readout visible under every column, so the meter never relies on light alone.
