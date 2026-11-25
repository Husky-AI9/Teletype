# Design Document: baudot-codec

## Overview

The baudot-codec converts text to 5-bit Baudot codes (US TTY variant of ITA2) and
back, and converts those codes to 45.45-baud FSK audio and back. It lives in
`server/modem/`, is pure TypeScript with no runtime dependencies, and works on
buffers and files. Streaming over live calls is the next spec (`fsk-modem-stream`).

### Decisions (open questions resolved)

#### 1. Authoritative character table

**Decision:** minimodem's `tdd` mode source code is the authority for the US TTY figures set.

**Rationale:** The requirements specify minimodem in `tdd` mode as the independent oracle
(Requirement 5). If our table differs from minimodem's table, the cross-check tests
(Requirement 5.1–5.2) will fail. Agreement with the oracle is the tie-breaker.
TIA-825-A is referenced where its framing rules agree with minimodem's behavior;
where they diverge, minimodem wins.

**Source:** Kamal Mostafa, *minimodem* 0.24, `src/baudot.c`, US TTY / TDD character
table. Available at <http://www.whence.com/minimodem>. License: GPLv3+.
The table is used only as a reference for designing our independent TypeScript
implementation; no minimodem code is copied or shipped.

The full 32-entry LTRS/FIGS table used in this implementation matches the
minimodem `tdd` table (which itself matches the US variant of ITA2). A plain-text
copy is embedded in `server/modem/table.ts` as a comment alongside the code, with
the source attributed there.

#### 2. Default stop bits

**Decision:** 2.0 stop bits (mark).

**Source:** minimodem man page, baudmode `tdd`: `45.45 bps --baudot --stopbits 2.0`.
Confirmed at <https://manpages.ubuntu.com/manpages/resolute/man1/minimodem.1.html>.
TIA-825-A also permits 2.0 stop bits; it additionally allows 1.5.
We choose 2.0 to match the oracle. The modulator accepts a `stopBits` option so
callers may override (e.g., 1.5 for RTTY interop).

#### 3. Replacement character for unsupported input

**Decision:** `?` (U+003F). The encoder substitutes `?` and emits a substitution
record `{ index: number; original: string }` for each replaced character so callers
can log or display the loss.

---

## Architecture

```
server/modem/
├── table.ts          # ITA2/USTTY character table (LTRS and FIGS arrays, shift codes)
├── encoder.ts        # encodeText(): string → { codes: Uint8Array, substitutions[] }
├── decoder.ts        # createDecoder(): stateful decoder, returns decodeCodes()
├── modulator.ts      # modulate(): codes + options → Float32Array (linear PCM)
├── demodulator.ts    # Demodulator class: push(Float32Array), emits events
├── mulaw.ts          # mulawEncode() / mulawDecode() (G.711, ITU-T G.711 table)
├── cli.ts            # thin CLI: text→WAV, WAV→text  (no logic, calls above)
└── index.ts          # re-exports public API
```

Data flow: text → `encodeText` → codes → `modulate` → PCM audio → `Demodulator`
→ codes → decoder → text. µ-law helpers convert at the telephone edge (8 kHz).

---

## Components and Interfaces

### Encoder (`encoder.ts`)

```
state = LTRS
emit LTRS (initial shift reset)
for each character c in input:
  upper = c.toUpperCase()
  if upper not in TTY charset:
    substitute '?', record substitution
    upper = '?'
  set = which set(s) contain upper
  if current state not in set:
    emit shift code (LTRS or FIGS)
    update state
  emit code for upper
  if USOS enabled and upper == SP and next character is in FIGS only:
    emit FIGS (re-shift after space)
```

Shift is emitted at most once per character (Req 1.3). USOS re-shift is emitted
after the space code, before the next FIGS character (Req 1.6).

`encodeText` maps `\n` to the two-code sequence `CR, LF` (codes 8 then 2).

### Decoder (`decoder.ts`)

```
state = LTRS (Req 2.5)
for each code in input:
  if code == LTRS: state = LTRS; continue
  if code == FIGS: state = FIGS; continue
  if USOS enabled and table[LTRS][code] == SP: state = LTRS
  char = table[state][code]
  if char == null or char == undefined:
    emit placeholder (·), emit error event; continue
  emit char
```

State carries across `push()` calls (Req 2.4).

### Modulator (`modulator.ts`)

`modulate(codes, options)` returns a `Float32Array` of linear PCM samples.

```
options = {
  sampleRate: 8000 | 48000 | number,   // default 8000
  markHz: 1400,                         // default
  spaceHz: 1800,                        // default
  stopBits: 2.0,                        // default
  leadInMs: 150,                        // default
}
```

**Schedule.** The modulator first builds a list of `(frequency, durationInBits)`
segments:
- lead-in: mark for `ceil(leadInMs × sampleRate / 1000 / samplesPerBit)` bits, so
  the lead-in is rounded up to whole bits and lasts at least `leadInMs`;
- per code: start bit (space, 1 bit), 5 data bits LSB first (mark for 1, space for
  0), then the stop bits (mark, `stopBits` long, which may be fractional, e.g. 1.5).

Frame for one code at the default 2.0 stop bits: `[0, b0, b1, b2, b3, b4, 1, 1]`.

**One phase accumulator (Req 3.4).** A single `phaseRad` (radians) runs through
the whole output and is never reset:
```
phaseRad = 0
floatPos = 0                       // write position, in samples (float)
for each (freq, durationBits) in schedule:
  start = round(floatPos)
  end   = round(floatPos + durationBits × samplesPerBit)
  step  = 2π × freq / sampleRate
  for i in start..end-1:
    output[i] = sin(phaseRad)
    phaseRad += step               // only the step size changes at a bit boundary
  floatPos += durationBits × samplesPerBit
```
At a bit boundary only the per-sample step changes, never the phase itself, so
consecutive samples differ by at most `2·sin(π·f/sampleRate)` for the active
frequency. A formula like `sin(2π·f·n/sampleRate)` with a plain sample counter `n`
would jump at every frequency change; the accumulator avoids that.

**Timing (Req 3.2).** `samplesPerBit = sampleRate / 45.45` is kept as a float.
Segment boundaries are rounded to the nearest sample, but `floatPos` advances by
the exact float amount, so rounding error never builds up: each boundary is within
half a sample of its ideal position, and the total length is
`round(totalBits × samplesPerBit)`.

### Demodulator (`demodulator.ts`)

`Demodulator` is a UART-style receiver: it resynchronises on the leading edge of
every start bit and samples each bit at its centre. It never estimates the baud
rate. `samplesPerBit` is fixed at `sampleRate / 45.45`.

**Tone measurement.** Every decision uses one Goertzel window half a bit long
(`max(16, round(samplesPerBit / 2))`, 88 samples at 8 kHz). Each window yields the
mark power, the space power, a bit (`mark ≥ space` → 1, else 0), and a confidence:
the winning tone's share of mark + space power, in [0.5, 1].

**Carrier detection (tonal fraction).** A window counts as carrier ("tonal") when
both hold:
- its mean-square energy is above 1e-6 (not silence), and
- mark + space power is at least 30% of what a pure tone of the same energy would
  give (`≥ 0.3 × (n / 2) × energy`), so most of the energy sits at the two FSK tones.

White noise and silence fail this test. `carrier-on` fires after `carrierOnBits`
(default 2) bit-lengths of consecutive tonal windows; `carrier-off` fires after
`carrierOffBits` (default 5) bit-lengths of non-tonal windows (Req 4.4, 4.5).

**Hunting for a start edge.** While idle, the window slides forward in hops of
1/8 bit (`round(samplesPerBit / 8)`). With carrier on, a mark window followed by
a space window marks a start edge, placed between the two window centres. The
edge error is at most half a hop, 1/16 bit.

**Framing.** From the edge, bit k (0 = start, 1–5 = data LSB first, 6 = stop) is
sampled by one window centred at `edge + (k + 0.5) × samplesPerBit`, using a float
position. Only one stop bit is read; then the receiver returns to hunting.
- Start bit (k = 0) no longer space → false start; keep hunting.
- Stop bit (k = 6) is mark → emit `char` with the code and a confidence equal to
  the mean confidence of the 7 sampled windows.
- Stop bit is space → emit `framing-error` and wait for mark before the next start.

**Drift tolerance (Req 4.3, ±2%).** Because the receiver resyncs on every start
bit, clock drift only builds up within one frame. The stop-bit centre is 6.5 bits
after the edge; 2% drift moves it by 0.13 bit, plus at most 1/16 bit of edge
error. The half-bit window reaches 0.25 bit either side of its centre, so it stays
inside the stop bit (0.13 + 0.0625 + 0.25 < 0.5).

**Chunk invariance (Req 4.6).** Every decision is made at an absolute sample
position in the stream, and a step runs only once all the samples it needs have
arrived. How the audio is split into `push()` calls cannot change the result. The
hunt position, frame state and carrier counters live on the object between calls.

**Buffer.** Samples live in one growable buffer indexed by absolute position.
When it fills, samples no future step will read are dropped, so total work is O(n).

**µ-law input (Req 4.7).** `pushMulaw(bytes)` decodes each byte with
`mulawDecode`, divides by 32768 to get [-1, 1] linear PCM, and calls `push()`.

### µ-law helpers (`mulaw.ts`)

`mulawEncode(linear: number): number` — converts a 16-bit linear PCM sample
(−32768..32767) to an 8-bit µ-law byte (G.711 ITU-T standard table).

`mulawDecode(mulaw: number): number` — inverse, returning exact G.711 values at
16-bit scale (−32124..32124). Round-trip property (Req 6.7, amended 2026-11-06):
for every byte `b` except 0x7F, `mulawEncode(mulawDecode(b)) === b`; 0x7F
(negative zero) re-encodes as 0xFF.

Reference: ITU-T G.711 (11/1988), µ-law tables, as implemented in the
public-domain reference g711.c (Sun Microsystems).

### Public API (`server/modem/index.ts`)

```typescript
// Text ↔ codes
export { encodeText } from './encoder.js';
export { createDecoder, decodeCodes } from './decoder.js';

// Codes ↔ audio
export { modulate } from './modulator.js';
export { Demodulator } from './demodulator.js';

// G.711 µ-law
export { mulawEncode, mulawDecode } from './mulaw.js';

// Types
export type { EncodeResult, Substitution, DecoderState, ModulateOptions, DemodulatorOptions, DemodulatorEvent } from './types.js';
```

No runtime dependencies. All imports are relative or from Node built-ins.

### CLI (`cli.ts`)

Thin wrapper for manual checks: text → WAV and WAV → text, calling the components
above. It contains no codec logic (Req 7.4).

---

## Data Models

### Signal parameters

| Parameter | Value | Source |
|---|---|---|
| Baud rate | 45.45 baud (22.002 ms/bit) | TIA-825-A §4, minimodem `tdd` |
| Mark frequency | 1400 Hz | TIA-825-A §5, minimodem `tdd` default |
| Space frequency | 1800 Hz | TIA-825-A §5, minimodem `tdd` default |
| Start bits | 1 (space) | TIA-825-A §4, minimodem `tdd` |
| Stop bits | **2.0** (mark) | **minimodem `tdd` --stopbits 2.0** |
| Bit order | LSB first | TIA-825-A §4 |
| Idle state | Mark (1400 Hz) | TIA-825-A §4 |
| Mark lead-in (default) | 150 ms | minimodem `--tx-carrier` behavior; configurable |
| Samples per bit @8 kHz | ≈ 176.0 | 8000 / 45.45 |
| Samples per bit @48 kHz | ≈ 1056.0 | 48000 / 45.45 |

The bit duration is `1 / 45.45` seconds. The modulator tracks bit positions as
floats, so every bit boundary lands within half a sample of its ideal position and
rounding error does not accumulate (see the Modulator component).

### ITA2 / US TTY character table

The 32-entry table is stored in `server/modem/table.ts` as two parallel arrays
`LTRS` and `FIGS` indexed by 5-bit code value (0–31). Special codes:

| Code | Value | Meaning |
|---|---|---|
| `NUL` | 0 | Null (ignored) |
| `LTRS` | 31 (0x1F) | Shift to letters set |
| `FIGS` | 27 (0x1B) | Shift to figures set |
| `SP` | 4 | Space (in both sets) |
| `CR` | 8 | Carriage return (in both sets) |
| `LF` | 2 | Line feed (in both sets) |
| `DEL` | 0 (all ones in older variants) | Not used in US TTY |
| `BELL` | 5 in FIGS | Non-printing. The decoder calls `onBell` and prints nothing; the encoder cannot send it as text |

Full table (US TTY figures, as in TIA-825 and minimodem 0.24 `src/baudot.c`,
column "U.S. figs"). It is pinned entry by entry in `table.test.ts`.

| Code | LTRS | FIGS | | Code | LTRS | FIGS |
|---|---|---|---|---|---|---|
| 0 | NUL | NUL | | 16 | T | 5 |
| 1 | E | 3 | | 17 | Z | `"` |
| 2 | LF | LF | | 18 | L | `)` |
| 3 | A | `-` | | 19 | W | 2 |
| 4 | SP | SP | | 20 | H | `#` |
| 5 | S | BELL | | 21 | Y | 6 |
| 6 | I | 8 | | 22 | P | 0 |
| 7 | U | 7 | | 23 | Q | 1 |
| 8 | CR | CR | | 24 | O | 9 |
| 9 | D | `$` | | 25 | B | `?` |
| 10 | R | 4 | | 26 | G | `&` |
| 11 | J | `'` | | 27 | FIGS | FIGS |
| 12 | N | `,` | | 28 | M | `.` |
| 13 | F | `!` | | 29 | X | `/` |
| 14 | C | `:` | | 30 | V | `;` |
| 15 | K | `(` | | 31 | LTRS | LTRS |

*Corrected 2026-11-06:* codes 5, 9 and 11 were wrong (`'`, none, none) until
this date, although this document said the table matched minimodem's.

### Shared types (`types.ts`)

| Type | Shape |
|---|---|
| `Substitution` | `{ index: number; original: string }` |
| `EncodeResult` | `{ codes: Uint8Array; substitutions: Substitution[] }` |
| `DecoderState` | `{ shift: 'LTRS' \| 'FIGS'; usos: boolean }` |
| `ModulateOptions` | `{ sampleRate?, markHz?, spaceHz?, stopBits?, leadInMs? }` |
| `DemodulatorOptions` | `{ sampleRate?, markHz?, spaceHz?, carrierOnBits?, carrierOffBits? }` |
| `DemodulatorEvent` | `carrier-on` \| `carrier-off` \| `char` (`code`, `confidence`) \| `framing-error` |

---

## Correctness Properties

Each property is checked by a seeded fast-check test (Requirement 6).

### Property 1: Text round trip
*For any* string over the TTY character set, `decodeCodes(encodeText(s).codes)`
equals `s` in uppercase.
**Validates: Requirements 6.1, 1.1, 1.4**

### Property 2: Minimal shifts
*For any* string, the number of shift codes emitted equals the number of set
changes the string requires, plus the initial LTRS, plus USOS re-shifts when enabled.
**Validates: Requirements 6.2, 1.2, 1.3, 1.6**

### Property 3: Chunk invariance (codes)
*For any* code sequence and any chunking, decoding gives the same text.
**Validates: Requirements 6.3, 2.4**

### Property 4: Audio round trip
*For any* string over the TTY character set, demodulating our modulated audio
returns the same codes, at both 8000 Hz and 48000 Hz.
**Validates: Requirements 6.4, 3.1, 4.1**

### Property 5: Chunk invariance (audio)
*For any* audio buffer and any chunking, the demodulator emits the same events.
**Validates: Requirements 6.5, 4.6**

### Property 6: Drift tolerance
*For any* drift in [−2%, +2%], the audio round trip still holds.
**Validates: Requirements 6.6, 4.3**

### Property 7: µ-law round trip
*For any* byte except 0x7F, decoding then encoding returns the same byte; 0x7F
re-encodes as 0xFF (amended 2026-11-06).
**Validates: Requirements 6.7, 3.6**

---

## Error Handling

| Situation | Behavior | Requirement |
|---|---|---|
| Input character outside the TTY character set | Replaced with `?`; a substitution record (position, original character) is returned to the caller | 1.5 |
| Code with no character in the current shift set | Decoder outputs the placeholder `·`, emits an error event, and keeps decoding | 2.3 |
| Start bit is not space when sampled at its centre | Treated as a false start; no event; demodulator keeps hunting | 4.4 |
| Stop bit is not mark | Demodulator emits `framing-error`, waits for mark, then hunts for the next start bit | 4.5 |
| No TTY carrier (silence, noise, speech) | No characters are emitted; `carrier-off` marks the loss of carrier | 4.4, 4.5 |
| minimodem not installed | Oracle tests skip with an installation message and exit with success | 5.3 |

---

## Testing Strategy

Unit tests live next to the code; property tests use the `*.prop.test.ts` suffix:
```
server/modem/
├── table.test.ts
├── encoder.test.ts          encoder.prop.test.ts
├── decoder.test.ts          decoder.prop.test.ts
├── modulator.test.ts        modulator.prop.test.ts
├── demodulator.test.ts      demodulator.prop.test.ts
├── mulaw.test.ts            mulaw.prop.test.ts
├── wav.test.ts
└── index.test.ts            # public API contract
```

Cross-module and oracle tests:
```
tests/
├── codec-integration.test.ts   # text → modulate → demodulate → text round-trip
├── minimodem.test.ts           # oracle cross-check (skips if minimodem absent)
├── golden-audio.test.ts        # decodes every clip in fixtures/audio/
└── generate-fixtures.ts        # builds the clips (helper, not a test)
```

Where the demodulator requirements are tested:

| Requirement | Test |
|---|---|
| 4.1 clean audio decodes exactly | `demodulator.test.ts`, `codec-integration.test.ts` |
| 4.2 10 dB SNR, ≤1% character error rate | `tests/noise-1000.slow.test.ts` (1,000 random characters, slow script); `codec-integration.test.ts` (119 fixed characters, main suite) |
| 4.3 ±2% drift | `demodulator.prop.test.ts` (random drift in [−2%, +2%]), `codec-integration.test.ts` (±2% fixed) |
| 4.4 no characters without carrier | `demodulator.test.ts` (silence, white noise) |
| 4.5 events and confidence | `demodulator.test.ts` |
| 4.6 chunk invariance | `demodulator.test.ts` (64-sample chunks), `demodulator.prop.test.ts` (random chunk sizes) |
| 4.7 µ-law input | `demodulator.test.ts` (`pushMulaw`) |
| 6.4 audio round trip, 8 and 48 kHz | `demodulator.prop.test.ts` |

**Req 4.2 noise test.** `tests/noise-1000.slow.test.ts` sends 1,000 seeded random
TTY characters (1,459 codes) at 8000 Hz with seeded white Gaussian noise at 10 dB
SNR, measured against the RMS of the whole clean signal. CER is the edit distance
between the sent and received code sequences divided by the number of sent codes,
so a lost shift code counts as an error. The limit is 1%; the measured CER is 0.00%
(2026-11-06). It runs under `npm run test:codec:slow` and is excluded from
`npm run test`.

### Fixtures (`fixtures/audio/`)

Each generated clip has three siblings:

| File | Content |
|---|---|
| `<name>.wav` | PCM audio clip (generated by our modulator or minimodem) |
| `<name>.txt` | Expected decoded text (UTF-8, LF line endings) |
| `<name>.json` | Generation metadata: `{ generator, sampleRate, snrDb, driftPct, seed, date }` |

Clips to generate:

| Name | Description | SNR | Drift |
|---|---|---|---|
| `clean-8k` | 20 random TTY chars, 8 kHz | ∞ | 0% |
| `clean-48k` | 20 random TTY chars, 48 kHz | ∞ | 0% |
| `noisy-10db` | 20 random TTY chars, 8 kHz | 10 dB | 0% |
| `drift-plus2` | 20 random TTY chars, 8 kHz | ∞ | +2% |
| `drift-minus2` | 20 random TTY chars, 8 kHz | ∞ | −2% |

All clips are generated by our modulator in `tests/generate-fixtures.ts`; none come
from recordings (no consent needed). The `.json` metadata records this.

### npm scripts

Per the hook script contract in `tech.md`:

| Script | Command |
|---|---|
| `test:codec` | `vitest run server/modem` |
| `test:minimodem` | `vitest run tests/minimodem.test.ts` |
| `test:golden` | `vitest run tests/golden-audio.test.ts` |
| `test` | `vitest run --exclude "**/*.slow.test.ts"` (all fast suites combined) |
| `test:codec:slow` | `vitest run tests/noise-1000.slow.test.ts` (Req 4.2, 1,000 characters) |

Each exits non-zero on failure and finishes under 60 seconds.
