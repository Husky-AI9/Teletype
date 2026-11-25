# ThemeSwitch

A three-way switch for the app's theme: Dark, Light, High contrast. The chosen option sits raised with a lit LED; the others stay recessed.

**The consumer provides** one `<button data-set-theme>` per theme with `aria-pressed`, and a handler that sets `data-theme` on `<html>` and updates `aria-pressed`.

**Behaviour**
- On first visit follow the system: `dark` when `prefers-color-scheme: dark`, otherwise `light`.
- Once the person picks, remember it on this device and stop following the system.
- High contrast is never chosen automatically; offer it here and in Settings.

**Place it** at the top right of every screen header, and as a Selector in Settings.
