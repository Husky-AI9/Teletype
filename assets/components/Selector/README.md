# Selector

The rotary option selector from vintage consoles, rebuilt as a native radio group: each option is a row with an LED that lights when chosen.

**The consumer provides** a `<fieldset>` with a `<legend>`, and one `<label class="tt-selector__opt">` per option holding a radio input, the LED span, a name and an optional hint.

**Uses** line mode (Loopback / Live call / Data fallback), Braille profile, catch-up mode on or off.

**Do** keep 2–6 options; arrow keys move between them because they are real radios.
**Don't** hide that Data fallback is active elsewhere: pair it with a `signal` Chip in the TTY module (audio-path steering).
