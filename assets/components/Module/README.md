# Module

A molded console plate: plastic with grain, two screws, a dymo-tape name at top left and an optional LCD readout at top right. It groups controls on screens other than the TTY itself (settings, dashboard, landing page).

**The consumer provides** an `h2.tt-module__tab` (linked with `aria-labelledby`), the content, and optionally `.tt-module__meta` (a short readout) and `.tt-module__ruler` (engraved ticks, `aria-hidden`).

**Variants** default orange tape (TTY side); `.tt-module--hearing` teal tape (anything about the hearing world).

**Don't** nest plates, and don't use a plate for the TTY itself; that is TtyDevice.
