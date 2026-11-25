# Lamp

An LED with its state written next to it. Accessibility steering requires the carrier light to carry a text label, so the label is part of the component, never optional.

**The consumer provides** the state word (`Carrier` / `Idle`, `Tones on` / `Tones off`) and `role="status"` when it changes during a call.

**States**
- default: unlit `live-dim`, muted label.
- `.tt-lamp--on`: lit `live` with glow; label in `live`.
- `.tt-lamp--warn`: `signal`, slow pulse (off under reduced motion). For collisions and fallback, never for emergencies.

**Don't** show a lamp without its word, and don't use a lamp for the emergency instruction (that is EmergencyBanner).
