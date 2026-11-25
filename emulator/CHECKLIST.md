# Manual checks for the Teletype website

Some things neither jsdom (`npm run test:emulator`) nor Playwright (`npm run test:e2e`) can judge. This list says what they are and records honestly what has been checked.

Status key: **checked** (done by a person, with date), **not checked** (still to do), **automated** (covered by a test, listed for completeness).

## Automated (for reference)

| What | Where | Status |
|---|---|---|
| axe-core rules on all five pages in dark, light and high contrast, and with the emergency banner showing (color-contrast off: jsdom has no layout or computed colours) | `src/a11y.test.tsx` | automated |
| No horizontal scroll at 640 and 320 CSS px on every page, with the web fonts and with them blocked (system fallbacks) | `e2e/layout.spec.ts` | automated |
| Side column beside the device at 1000px, below it at 960px | `e2e/layout.spec.ts` | automated |
| Device keeps its size while printing, past the paper window, and with the banner | `e2e/layout.spec.ts` | automated |
| Banner shows within 1 s of Enter and lies inside the device box | `e2e/layout.spec.ts` | automated |
| Keyboard-only flow: skip link, Try the TTY, `TO SAM HI GA`, `SENT TO SAM GA`, Settings theme | `e2e/keyboard.spec.ts` | automated |
| No request to another origin on any page (fonts are self-hosted) | `e2e/checks.spec.ts` | automated |
| Text contrast measured by axe-core in Chromium: 4.5:1 (`color-contrast`) in dark and light, 7:1 (`color-contrast-enhanced`) in high contrast, all five pages, no violations | `e2e/checks.spec.ts` | automated, partly (see below) |
| `prefers-reduced-motion`: no running CSS animation on any page | `e2e/checks.spec.ts` | automated |
| Printing animation off: no running CSS animation, without the OS setting | `e2e/checks.spec.ts` | automated |
| Every Tab stop on every page has a 2px outline or focus shadow | `e2e/checks.spec.ts` | automated |

The Playwright checks use a narrow window to stand in for 200% zoom. They do not use the browser's own zoom control.

axe-core cannot judge text drawn over gradients or textures. On the last run (2026-11-06) it left 244 text nodes undecided in dark and in light, and 17 in high contrast. Those need a person or a pixel-sampling tool.

## Needs a person

| What to check | How | Status |
|---|---|---|
| Tones are heard, sound like a TTY and have no clicks between bits | Open Try the TTY with sound on, type a few letters | not checked |
| Tones stop when Audible tones is turned off, and printing carries on at the same speed | Toggle it while Sam's reply is printing | not checked |
| "Tones off · no audio" chip appears in a browser with Web Audio blocked | Block sound for the site in browser settings | not checked |
| Contrast of text over gradients and textures (keycaps, plastic plates, paper, LCD, CRT), which axe could not decide | Look at every page in each theme; sample colours with devtools where unsure | not checked |
| Control borders at least 3:1 against their background | Devtools colour picker on keys, toggles, selectors and the fader | not checked |
| The focus ring is easy to see by eye in each theme (the test only checks it exists) | Tab through every page in each theme | not checked |
| Real 200% browser zoom (Ctrl and +) on a 1280px window: nothing cut off, no horizontal scroll | Zoom each page | not checked |
| Screen reader pass: finished tape lines are read once each; the line still printing is not read character by character; the banner is announced at once | NVDA with Firefox or Chrome, or VoiceOver with Safari | not checked |
| Refreshable Braille display shows the finished tape lines | A Braille display with a screen reader | not checked |

When you check an item, replace "not checked" with "checked, YYYY-MM-DD, by NAME" and note anything that failed.
