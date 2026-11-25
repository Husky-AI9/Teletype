# ThemeCompare

Example page: the same TTY and CRT in Dark and Light side by side.

**What changes.** The plastic: black in Dark, beige in Light, the two finishes real TTYs shipped in. The room and plate text change with it. Orange, green and teal text darken in Light so they still hold 4.5:1.

**What never changes.** The hardware: dark keycaps, cream thermal paper with dark ink (dimmed a little in Dark to cut glare), the green LCD, the teal CRT and bright LEDs. A person who switches mode finds every part in the same place and colour.

**How it works.** Each half sets `data-theme` on its own wrapper; tokens follow the nearest `data-theme`.
