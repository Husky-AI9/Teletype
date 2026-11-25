---
inclusion: fileMatch
fileMatchPattern: ["emulator/**", "dashboard/**"]
---

# Accessibility

The users are deaf and deafblind. The web UI must be usable without sound and with a screen reader or refreshable Braille display.

- Every control is reachable and usable by keyboard alone; visible focus ring on every focusable element.
- New tape text is announced through an `aria-live="polite"` region; the emergency instruction uses `aria-live="assertive"`.
- Never convey state by sound or color alone: the carrier light also shows a text label ("CARRIER" / "IDLE").
- Contrast at least 4.5:1 for text (WCAG 2.2 AA); provide a high-contrast mode.
- Text on the tape is resizable to 200% without horizontal scrolling.
- The audible tone toggle defaults to on in the emulator (it is the authentic sound) and is clearly labeled.
- Respect `prefers-reduced-motion`; the printing animation can be turned off.
- Pacing settings (wpm, Braille profile) are plain form controls with labels.
