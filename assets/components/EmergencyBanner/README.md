# EmergencyBanner

The never-911 instruction, shown the instant emergency language or numbers are typed, before any other output.

**The consumer provides** nothing but placement: the text is fixed, exactly `FOR EMERGENCY HANG UP AND DIAL 911 NOW`, and the same line prints on the tape. The banner is `role="alert"` (assertive), per accessibility steering.

**Rules**
- `alarm` fill, `on-alarm` text, in every theme. No glow, static, ghosting, animation or Halloween styling, ever.
- It sits at the top of the TTY module and stays until the user types again.
- Never dismissible by a timer.
