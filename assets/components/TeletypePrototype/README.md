# TeletypePrototype

The working example site, built only from this kit: five pages behind one top bar, each with one job. Use the nav to move between them; everything works inside this preview.

| Page | For | What it holds |
|---|---|---|
| Home | Judges and families deciding whether to care | Headline, the two real commands, two buttons (Try the TTY, Text Grandma as Sam), how a conversation goes, who it's for, the never-911 promise |
| Try the TTY | You, as Grandma | The TtyDevice at a fixed size, with "Try these" shortcuts and the hearing-world CrtScreen beside it |
| Text as Sam | The family's side | An ordinary phone texting Grandma, beside a live mirror of what her paper prints |
| How it works | Anyone asking how | The signal path in five steps and three promises: never 911, word for word, private |
| Settings | The user or a helper | Finish, print style, large print, animation, print speed, reading profile, contacts, privacy |

**What the emulator does.** Typing plays real Baudot tones (45.45 baud, 1400/1800 Hz). `TO SAM … GA` texts Sam and his reply prints at the chosen speed. `CALL PHARMACY GA` runs a relayed call with a word marked `(?)`. Emergency words or numbers print the 911 instruction at once, ahead of anything still printing, and no call is placed. `HELP GA` shows the instruction, then the commands. `SK` hangs up. Nothing is really sent: the chip says so.

**Layout rules it demonstrates**
- The page ground is the desk (`.tt-desk`): cooler than the plastic, with a pool of lamp light, so the machine never blends into the page.
- The TTY never changes size. Paper and screens are fixed-height windows that scroll inside; the emergency banner overlays the machine instead of pushing it down; lamp labels have fixed widths.
- The machine is the biggest thing on its page. Help sits beside it, never inside it.
- Below 980px everything stacks, TTY first; at phone width the keyboard squeezes to fit with no sideways scroll.

**Note.** In this preview, "Match my device" follows the theme chosen for the preview. In a real page it follows the device setting (`prefers-color-scheme`).
