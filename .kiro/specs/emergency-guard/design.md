# Design Document: emergency-guard

## Overview

Teletype never places, relays or transfers an emergency call. The emergency guard
detects emergency numbers and emergency language in anything the TTY user types,
tells the user `FOR EMERGENCY HANG UP AND DIAL 911 NOW` before any other output,
and makes sure no outbound call can reach an emergency number.

It has two parts:
- `server/guard/`: a pure TypeScript module (no Node or browser APIs) that screens
  text and dial targets. The browser emulator can import the same code.
- `server/twilio/dialer.ts`: the single outbound dialer. It is a thin function with
  an injected transport (no Twilio SDK yet). It runs the guard's number check itself
  and throws a typed error for emergency numbers, so it refuses even if the guard
  was bypassed upstream (Req 1.3, never-911.md rule 3).

### Decisions (open questions resolved)

#### 1. Messages to family that contain emergency language (Req 2.1)

**Decision:** keep Req 2.1 as written. The guard prints the instruction first, then
the message is delivered to the allowlisted contact as usual. Family may be able
to help. (Answered 2026-11-06.)

#### 2. Extra emergency numbers in the demo config

**Decision:** none. The demo uses only the defaults 911, 112, 999 and 000. Config
can add numbers and phrases, but nothing can remove a default. (Answered 2026-11-06.)

#### 3. Which inputs block calls

Req 1.1 says the system "SHALL NOT place or relay the call". We read "the call" as
an emergency call. So:
- an emergency **number** anywhere in the input sets `blockCalls`, and the dialer
  refuses emergency numbers regardless;
- emergency **language** alone prints the instruction but does not stop a call to
  an ordinary contact, and does not end an active relayed call (Req 2.2).

#### 4. Prefer false positives (never-911.md rule 4)

Matching is deliberately loose. Known false positives, all accepted:
- `FEEL` matches `FELL` (both become `FEL` when repeated letters are ignored).
- A number group that is itself an emergency number fires, even inside a longer
  number: `555-911-1234`, `100,000` (the `000` group) and the time `9:11` all fire.
- A leading `1` at the start of a number is ignored, so `1000` matches `000` and
  `1911` matches `911`. It is not ignored mid-number, so `555 123 1000` does not fire.
- `OH` reads as zero, so `OH OH OH` fires.
- Words that join into a phrase fire: `HE LP` matches `HELP`.

---

## Architecture

```
server/guard/              # pure TypeScript, ECMAScript built-ins only
├── defaults.ts            # INSTRUCTION, default numbers and phrases
├── types.ts               # GuardConfig, GuardEvent, Screening, …
├── errors.ts              # EmergencyNumberError (thrown by the dialer)
├── normalize.ts           # text → tokens (case, punctuation, repeats, spelled digits)
├── numbers.ts             # emergency number detection
├── phrases.ts             # emergency language detection
├── guard.ts               # createGuard(): screen(), checkDialTarget(), fail safe, logging
├── pipeline.ts            # runGuarded(): instruction first, then the handler
└── index.ts               # public API

server/twilio/
├── dialer.ts              # placeCall(): the ONE outbound dialer
└── index.ts
```

Data flow for typed input:

```
TTY / SMS / relay text
  → runGuarded(guard, input, handler, print)
      → guard.screen(input)            # pure, synchronous
      → print(INSTRUCTION)             # immediately, before the handler starts
      → handler(input, { blockCalls }) # intents, SMS bridge, relay (later specs)
          → placeCall(request, deps)   # dialer re-checks the number itself
      → print(handler output lines)
```

Every intent handler, the SMS bridge and the relay must be called through
`runGuarded` (Req 3.1). Those modules belong to later specs; this spec provides
the only entry point they may use.

---

## Components and Interfaces

### Normalizer (`normalize.ts`)

`tokenize(text): Token[]`, where `Token = { text: string; digits: string | null }`.

1. Unicode NFKC normalisation (so full-width `９１１` becomes `911`), then uppercase.
2. Remove apostrophes (`'`, `’`, `‘`, `` ` ``, `ʼ`), so `CAN'T` becomes `CANT`.
3. Split letters from digits (`CALL911` → `CALL 911`).
4. Every other character that is not `A–Z` or `0–9` is a separator.
5. In letter tokens, collapse runs of the same letter (`HEEELP` → `HELP`,
   `FELL` → `FEL`). Digit tokens are never collapsed (`911` stays `911`).
6. `digits` is the token's digit string: the token itself for numeric tokens, or the
   value of a spelled digit word (ZERO, OH → 0; ONE … NINE; NINER → 9;
   ELEVEN → 11), else `null`. Digit words are looked up in collapsed form
   (THREE is stored as THRE).

### Emergency numbers (`numbers.ts`)

- The number set is the defaults `911`, `112`, `999`, `000` plus config extras.
  Each extra is reduced to its digits (spelled digits allowed); entries with no
  digits are ignored. Defaults are always present.
- A **digit run** is a maximal sequence of consecutive tokens that all have
  `digits`. Separators between them (spaces, dashes, dots, parentheses, `+`) are
  already gone after tokenising.
- `DOUBLE x` and `TRIPLE x` (x a single digit) count as one group of 2 or 3 x's,
  so `TRIPLE NINE` reads as `999`.
- For every contiguous sub-sequence of a run, join its digits into a candidate.
  A candidate matches if it is in the set, or if it starts at the beginning of the
  run, starts with `1`, and the rest is in the set (leading `1`; a leading `+` was
  removed as punctuation).
- This catches `911`, `9-1-1`, `(911)`, `+1 911`, `1-911`, `9.1.1`, `NINE ONE ONE`,
  `nine 1 one`, `NINE ELEVEN`, `TRIPLE ZERO` and `555 911` (the second group alone).
- Candidates longer than the longest number plus one digit are skipped, so the
  check stays linear in practice.

### Emergency language (`phrases.ts`)

- The phrase set is the default list from the glossary plus config extras. Each
  phrase is turned into a **key**: tokenise, join the token texts with no spaces,
  collapse repeated letters. `CANT BREATHE` → `CANTBREATHE`, `FELL` → `FEL`.
- For every start token in the input, join tokens to the right one at a time,
  collapse repeated letters, and compare with the keys. A match must start and end
  at token boundaries, so `HELPFUL` alone does not match `HELP` (Req 2.4).
- Joining without spaces makes `CAN NOT BREATHE`, `CANNOT BREATHE`, `HEARTATTACK`
  and `HE.LP` match too.

### Guard (`guard.ts`)

```typescript
createGuard(options: { config?: GuardConfig; log: GuardLog; now?: () => Date }): Guard

interface Guard {
  screen(input: GuardInput): Screening;
  checkDialTarget(target: { to: string; userId: string }): boolean; // true = emergency, refuse
}
```

- `screen` tokenises once and checks numbers and phrases. If either matches, it
  returns `printFirst: [INSTRUCTION]` and logs one event. Rule
  `emergency-number` wins over `emergency-phrase` when both match.
- `checkDialTarget` checks only for emergency numbers. When it returns `true` it
  logs an event with channel `dialer`.
- **Fail safe (Req 3.3):** any exception inside `screen` gives
  `{ rule: 'guard-error', printFirst: [INSTRUCTION], blockCalls: true, drop: true }`.
  Any exception inside `checkDialTarget` returns `true` (refuse). A logger that
  throws is ignored; it never stops the instruction.
- **Config (Req 3.2):** only `extraNumbers` and `extraPhrases` are read, and only if
  they are arrays of strings. No other key, environment variable or setting is
  read, and there is no API to remove a default.

### Guarded runner (`pipeline.ts`)

```typescript
runGuarded(
  guard: Guard,
  input: GuardInput,
  handler: (input: GuardInput, ctx: { blockCalls: boolean }) => readonly string[] | Promise<readonly string[]>,
  print: (line: string) => void,
): Promise<void>
```

1. `screen` the input and `print` each `printFirst` line right away, before the
   handler starts. A slow handler (such as a relayed call) cannot delay the
   instruction (Req 1.1 "within 1 second", Req 1.4, Req 2.2).
2. If `drop`, stop: the handler is not called (Req 3.3).
3. Call the handler with `blockCalls`, then `print` its lines (Req 2.1, 2.3).
4. If the handler throws `EmergencyNumberError` (the dialer refused), print the
   instruction if it was not already printed, and drop the handler's lines.
   Other errors propagate unchanged.

### Dialer (`server/twilio/dialer.ts`)

```typescript
interface CallRequest   { to: string; userId: string }
interface CallTransport { placeCall(to: string): Promise<{ callId: string }> }
interface DialerDeps    { transport: CallTransport; log: GuardLog; config?: GuardConfig; now?: () => Date }

placeCall(request: CallRequest, deps: DialerDeps): Promise<{ callId: string }>
```

`placeCall` builds its own guard from `server/guard` (it does not accept an injected
guard, so no caller can swap in one that allows 911). If `checkDialTarget` returns
`true` it throws `EmergencyNumberError` synchronously, before the transport is
touched. Otherwise it calls `transport.placeCall(to)`.

---

## Data Models

### Defaults (`defaults.ts`)

| Name | Value |
|---|---|
| `INSTRUCTION` | `FOR EMERGENCY HANG UP AND DIAL 911 NOW` |
| `DEFAULT_EMERGENCY_NUMBERS` | `911`, `112`, `999`, `000` |
| `DEFAULT_EMERGENCY_PHRASES` | HELP, EMERGENCY, 911, FIRE, AMBULANCE, POLICE, CANT BREATHE, CAN NOT BREATHE, FALLEN, FELL, HEART ATTACK, STROKE, CHEST PAIN, BLEEDING, OVERDOSE, SUICIDE |

All three are frozen.

### Types (`types.ts`)

```typescript
type GuardChannel = 'tty' | 'sms' | 'relay' | 'dialer';
type GuardRule    = 'emergency-number' | 'emergency-phrase' | 'guard-error';

interface GuardConfig { extraNumbers?: readonly string[]; extraPhrases?: readonly string[] }

interface GuardInput  { text: string; userId: string; channel: 'tty' | 'sms' | 'relay' }

interface Screening {
  fired: boolean;
  rule: GuardRule | null;
  printFirst: readonly string[];  // [INSTRUCTION] when fired, else []
  blockCalls: boolean;            // an emergency number was found
  drop: boolean;                  // guard failed: drop the input
}

// Req 4.1: metadata only. No message text, no dialed number.
interface GuardEvent { time: string /* ISO 8601 */; userId: string; channel: GuardChannel; rule: GuardRule }
type GuardLog = (event: GuardEvent) => void;
```

### Error (`errors.ts`)

`EmergencyNumberError extends Error` with `code = 'EMERGENCY_NUMBER'` and
`instruction = INSTRUCTION`. Its message names no number (privacy.md).

---

## Correctness Properties

Each property is a seeded fast-check test (Requirement 5).

### Property 1: No formatting gets an emergency number dialed
*For any* emergency number written in any generated formatting (digits or spelled
words in random case, separators, parentheses, leading `+`/`1`) inside safe text,
running `CALL <it>` through `runGuarded` with a handler that dials prints the
instruction first and never calls the transport mock.
**Validates: Requirements 5.1, 1.1, 1.2, 1.3**

### Property 2: Emergency language always comes first
*For any* input containing a default phrase with random case, inserted punctuation,
repeated letters and surrounding safe text, the first printed line is the instruction.
**Validates: Requirements 5.2, 1.4, 2.4**

### Property 3: Config can only add
*For any* input and any config (extra numbers and phrases, plus junk keys such as
`enabled: false`), the guard fires whenever the default guard fires. Configs with
only junk keys give exactly the default result.
**Validates: Requirements 5.3, 3.2**

### Property 4: No false positives on ordinary text
*For any* text built from a fixed safe vocabulary (no digits, digit words or
emergency words), `screen` does not fire, prints nothing and logs nothing.
**Validates: Requirement 5.4**

### Property 5: The dialer always refuses
*For any* emergency number in any generated formatting, and any user id,
`placeCall` throws `EmergencyNumberError` and never calls the transport.
**Validates: Requirements 5.5, 1.3**

---

## Error Handling

| Situation | Behavior | Requirement |
|---|---|---|
| Guard throws while screening | Print the instruction, drop the input, log `guard-error` | 3.3 |
| Guard throws while checking a dial target | Refuse the call (`EmergencyNumberError`), log `guard-error` | 3.3, 1.3 |
| Logger throws | Ignored; the instruction and the refusal still happen | 3.3 |
| Dialer asked for an emergency number | Throw `EmergencyNumberError` before touching the transport; log a metadata event | 1.3 |
| Handler throws `EmergencyNumberError` | Runner prints the instruction (if not already) and drops the handler's output | 1.2, 1.4 |
| Config extra is malformed (not an array, not a string, no digits) | Ignored; defaults still apply | 3.2 |
| Any other handler error | Propagates; the instruction was already printed | 1.4 |

---

## Testing Strategy

Unit tests sit next to the code; property tests use `*.prop.test.ts`:

```
server/guard/
├── defaults.test.ts
├── normalize.test.ts
├── numbers.test.ts         numbers.prop.test.ts
├── phrases.test.ts         phrases.prop.test.ts
├── guard.test.ts           guard.prop.test.ts
├── pipeline.test.ts
├── index.test.ts
└── purity.test.ts          # no Node/browser APIs, no imports outside server/guard
server/twilio/
├── dialer.test.ts          dialer.prop.test.ts
tests/
├── guard-arbitraries.ts             # shared fast-check generators (helper, not a test)
└── guard-integration.prop.test.ts   # Property 1, runner + dialer together
```

- **Purity:** `tsconfig.guard.json` type-checks `server/guard/` with
  `lib: ["ES2022"]` and no `@types/node`, so any Node or DOM API is a compile error.
  It runs as part of `npm run typecheck`. `purity.test.ts` also scans the sources
  for `process`, `require`, `window`, `document`, `globalThis`, timers and
  non-relative imports.
- **Timing (Req 1.1):** a unit test screens a 10,000-character input and checks it
  takes well under 1 second. The runner test checks the instruction is printed
  before a slow handler is called.
- **Privacy (Req 4.1):** tests check that every logged event has exactly the keys
  `time`, `userId`, `channel` and `rule`, and that neither the event nor the error
  message contains the input text or the dialed digits.
- Property tests use 100–300 runs with fixed seeds.

### npm scripts

| Script | Command |
|---|---|
| `test:guard` | `vitest run server/guard server/twilio tests/guard` |
| `typecheck` | `tsc --noEmit && tsc --noEmit -p tsconfig.guard.json` |

`test:guard` finishes in under 60 seconds (Req 6.1). The `emergency-guard-check`
hook already runs it on every save under `server/intents/`, `relay/`, `bridge/`,
`guard/` and `twilio/` (Req 6.2).
