# EmulatorScreen

Example page: the browser TTY during a relayed call to a pharmacy. The TTY machine is on the left. On the right are two CRT terminals for the hearing world: the voice call and Sam's texts. Use the switch at the top right for Dark (black plastic), Light (beige plastic) and High contrast.

**Layout.** TtyDevice takes about three fifths of the width; the CRTs stack beside it with `space-8` between. Below 900px everything stacks, TTY first.

**Flow.** Typing (physical or on-screen) lights the LCD and plays real Baudot tones; decoded text prints on the paper; `GA` ends the turn and the turn lamp switches to `Their turn`. Each message appears on both sides: printed on the paper and as a phosphor line on the matching CRT.

**The consumer provides** live state from the modem, turn manager and bridge; every meter and lamp shows measured values.
