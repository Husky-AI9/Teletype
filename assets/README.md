Teletype keeps a 1960s text telephone connected in 2026. Its interface is a night desk: modern HUD panels (the new) holding vintage console hardware (the old), lit in Kiroween orange and phosphor green. Every spooky effect on screen reports something real about the line.

Build every surface from the components here and the tokens in `tokens.json`. Load the fonts once per page:

```html
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@700;800&family=Atkinson+Hyperlegible+Next:wght@400;700&family=Atkinson+Hyperlegible+Mono:wght@500;700&family=Courier+Prime:wght@700&family=VT323&display=swap">
```

Wrap the app in `.tt-root` and set `data-theme` on `<html>` to `dark`, `light` or `contrast`. On first visit follow the system (`prefers-color-scheme`); once the person picks in the ThemeSwitch or Settings, remember their choice on that device.

Start with **TeletypePrototype**: the working example site (Home, Try the TTY, Text as Sam, How it works, Settings) built only from this kit, with a live emulator. The other example pages (EmulatorScreen, ThemeCompare, SettingsScreen, EmergencyScreen, LandingPage) show single screens and states, each with a theme switch.

Put `.tt-desk` on the `.tt-root` element of a full page to get the desk ground with its pool of lamp light.

## Who it is for

Deafblind people reading on Braille displays, deaf seniors who never moved to smartphones, rural users, anyone in an outage. Their families and the businesses they call are the hearing world. The screen is also what judges see in a three-minute demo, so it must read at a glance and survive a screen reader.

## Content fundamentals

**Two voices, one per side.**
- The TTY side speaks like a TTY: UPPERCASE, short, with TTY etiquette. `GA` ends every turn, `SK` offers to hang up, `Q` means a question. Example tape line: `YOUR REFILL IS READY FOR PICKUP AFTER THREE (?) GA`.
- The hearing world and the app chrome speak plain sentence case: "How fast text prints on your tape. Nothing is skipped at any speed."

**Rules for all copy**
- Verbatim first. Never reword, summarize or trim what a person said or typed. Uncertain words get a printed `(?)`.
- Name things the way people do: "Print speed", not "Pacing coefficient"; "Hang up", not "Terminate session".
- Plain words in errors: what happened and what to do. "Lost the tones. Typing still works over data; the DATA FALLBACK ACTIVE chip shows while it does."
- Halloween flavor lives in the visuals, the README headline and the demo, never in labels, errors or the emergency instruction.
- No emoji.
- Say what Teletype is: show the chip `Prototype · not FCC certified` wherever a person could mistake it for a certified relay.

## Visual foundations

**Hardware first (the old).** The TTY is a physical machine, built as TtyDevice:
- A molded `plastic` body with grain, corner screws, `radius-body` corners and `shadow-body`.
- An enamel badge and the acoustic coupler cups.
- A printer bay with `paper` behind a serrated tear bar.
- The LCD strip.
- A recessed keyboard well of sculpted `keycap` keys with tall skirts.
- Rocker switches, a console fader and a speaker grille.

The hearing world is a green-screen terminal (CrtScreen). Names are embossed DymoLabel tape. Nothing is a flat card.

**HUD on glass (the new).** Orange corner brackets, LCD readouts and engraved tick rulers appear only on glass and readouts (LCD, CRT, module meta). They read as a modern overlay on old hardware. Never put HUD framing on plastic.

**Hardware never changes colour between modes.** Keycaps, paper, LCD, CRT and LED bodies stay the same in every mode. LEDs glow `lcd-ink` green or `crt-signal` orange when lit and sit dark (`lcd-ghost`) when off. Only the text label beside them takes `live` or `signal`, so labels keep contrast on either plastic.

**Color roles**
- `void` is the desk, with `desk-glow` as the lamp light on it and `desk-rule` for lines drawn on it. The desk is always cooler than the plastic (midnight blue under black plastic, blue-grey under beige), so a machine never blends into the page.
- `chassis` is the panel, `bezel` raised hardware, `groove` recessed wells.
- Warm means the TTY. `signal` (Kiroween orange) marks the TTY side, its labels, the GA key and the cursor. `live` (phosphor green) means the line is live: carrier lamp, lit LEDs.
- Cold means the hearing world. `spectre` (teal) marks everything Sam or the pharmacy sends or says. The orange/teal split tells the two sides apart by lightness and position as well as hue.
- `lcd-glass` and `lcd-ink` are hardware and stay the same in every theme.
- `alarm` is reserved for the emergency instruction.
- `hairline` is decorative only. Every control border uses `edge`, which holds 3:1 everywhere.

**Light and dark mode**
- `dark`: black plastic on a midnight-blue desk, LEDs and phosphor glowing.
- `light`: beige plastic on a blue-grey desk under a lamp, the other finish real TTYs shipped in. Putty-coloured machine, the same dark keys. Orange, green and teal text darkens so it still holds 4.5:1.
- `contrast`: high contrast, with every text pair at 7:1 or better (WCAG AAA), solid white borders and no shadows. Offered in ThemeSwitch and Settings, never chosen automatically.
- These never change between modes: the LCD glass stays dark with green characters (it is hardware), the warm-TTY / cold-hearing-world split, and every component's shape and position. A person who switches mode finds everything where it was.
- Write every color through a token. Never hard-code a color that only works in one mode.

**Type**
- `hud-xl`, `hud-lg`, `hud-label` (Big Shoulders Display, condensed): titles and labels only, always uppercase for labels.
- `body`, `body-sm`, `caption` (Atkinson Hyperlegible Next): chrome, settings, the hearing-world pane. The face was designed for low-vision readers.
- `print`, `print-lg` (Courier Prime bold): classic print, the default text on the paper, inked like an impact printer.
- `tape`, `tape-lg` (Atkinson Hyperlegible Mono): clear print, chosen in Settings → Print style. Paper text never goes below 20px in either style.
- `lcd`, `lcd-sm` (VT323): single-line readouts only, never running text.

**Spacing and layout.** 4px base: `space-1` to `space-12`. Plates pad `space-6` (`space-4` on phones). One job per page; on the TTY page the machine is the biggest thing, with help and the hearing-world screen beside it, stacking below 980px. The machine keeps a fixed size: paper and screens scroll inside fixed windows and the emergency banner overlays it. Text must reflow at 200% zoom with no horizontal scroll.

**Radii.** `radius-0` for every HUD surface. `radius-key` for hardware, `radius-chip` for chips, `radius-lamp` for LEDs only.

**Light and depth.** Two shadows (`shadow-key` up, `shadow-well` down) and two glows (`glow-live`, `glow-signal`) for lit things. Nothing else casts light.

**Motion**
- Allowed: the tape prints character by character (`tt-print`), cursors blink at about 1 Hz, and a warning lamp pulses slowly.
- Never flash anything faster than three times a second, and no jump scares.
- `prefers-reduced-motion` and the Printing animation Toggle (`data-motion="off"` on `.tt-root`) stop all of it.

**Kiroween rules: spooky must mean something**

| Effect | What it reports | Where |
|---|---|---|
| LCD static (`--tt-static`) | Measured signal quality, from 0 (clean) to 1 (at the decode limit) | LcdDisplay |
| Ghosted words (`.tt-tape__ghost`) | Low ASR confidence, always followed by a printed `(?)` | PaperTape |
| Pulsing orange lamp | A collision or fallback in progress, with its word | Lamp |
| Lit LED ladder | Real mark, space, SNR and confidence levels | LedLadder |

Never decorate with fake noise, flicker or glitches. Never apply any effect to EmergencyBanner.

**Focus.** Every focusable element shows a 2px solid `focus` ring with 2px offset (3:1 or better on every surface in every theme).

## Accessibility (from the accessibility and audio-path steering)

- Every control works by keyboard alone; the physical keyboard types straight onto the tape.
- New tape text goes through the PaperTape `role="log"` / `aria-live="polite"` region. The emergency instruction uses EmergencyBanner's `role="alert"`.
- No state by color or sound alone: lamps carry words, meters carry numbers, the latched key sits pressed.
- The audible tones Toggle defaults to on and says so.
- Data fallback is always labeled with a `signal` Chip while active.

## Iconography

There is no icon set. Meaning comes from words, LEDs, the square chip marker, module brackets and the 8×8 tab square. Use type and these shapes before reaching for an icon. If a later screen truly needs icons, use a single-weight outline set at 1.5px stroke in `ink-muted`, and add it here.
