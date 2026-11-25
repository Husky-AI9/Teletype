# Implementation Plan

## Overview

Builds the emergency guard in `server/guard/` (pure TypeScript) and the single
outbound dialer in `server/twilio/` (see requirements.md and design.md). Each pure
module gets its unit and property tests first. The plan ends with an end-to-end
property test through the runner and the dialer, then evidence and status updates.

## Task Dependency Graph

Tasks in the same wave do not depend on each other and can run in parallel.

```json
{
  "waves": [
    { "id": 1, "tasks": ["1"] },
    { "id": 2, "tasks": ["2"] },
    { "id": 3, "tasks": ["3"] },
    { "id": 4, "tasks": ["4", "5"] },
    { "id": 5, "tasks": ["6"] },
    { "id": 6, "tasks": ["7"] },
    { "id": 7, "tasks": ["8"] },
    { "id": 8, "tasks": ["9"] },
    { "id": 9, "tasks": ["10"] },
    { "id": 10, "tasks": ["11"] }
  ],
  "dependencies": {
    "2": ["1"],
    "3": ["2"],
    "4": ["3"],
    "5": ["3"],
    "6": ["4", "5"],
    "7": ["6"],
    "8": ["7"],
    "9": ["8"],
    "10": ["9"],
    "11": ["10"]
  }
}
```

## Tasks

- [x] 1. Scripts and type-check configs
  - Add `"test:guard": "vitest run --passWithNoTests server/guard server/twilio tests/guard"` to `package.json` (the name the `emergency-guard-check` hook calls).
  - Add `tsconfig.guard.json`: strict, `lib: ["ES2022"]`, `types: []`, including `server/guard/**/*.ts` except tests, so Node and DOM APIs fail to compile.
  - Change `typecheck` to `tsc --noEmit && tsc --noEmit -p tsconfig.guard.json`.
  - Done when: `npm run test:guard` and `npm run typecheck` exit 0.
  - Outcome: `typecheck` failed with TS18003 ("No inputs were found") until Task 2 added the first guard source file; it has passed since.
  - _Requirements: 6.1_

- [x] 2. Defaults, types and error (`defaults.ts`, `types.ts`, `errors.ts`)
  - Write `defaults.test.ts` first: the instruction text is exact; the number and phrase lists match the glossary; all three are frozen; `EmergencyNumberError` has `code`, `instruction` and a message without digits.
  - Done when: `npm run test:guard` passes.
  - _Requirements: 1.1, 1.3, 3.2_

- [x] 3. Normalizer (`normalize.ts`)
  - Write `normalize.test.ts` first: case, punctuation, apostrophes, letter/digit splitting, NFKC (full-width digits), repeated-letter collapse in words only, spelled digits (ZERO, OH, ONE â€¦ NINE, NINER, ELEVEN).
  - Done when: `npm run test:guard` passes.
  - _Requirements: 2.4_

- [x] 4. Emergency numbers (`numbers.ts`)
  - Write `numbers.test.ts` first: every default in plain, dashed, dotted, spaced, bracketed, `+1`/`1`-prefixed and spelled forms; a group inside a longer number; extras added from config; malformed extras ignored; ordinary numbers do not match.
  - `numbers.prop.test.ts`: any generated formatting of any default number is detected.
  - Done when: `npm run test:guard` passes.
  - _Requirements: 1.2, 1.3, 5.1_

- [x] 5. Emergency language (`phrases.ts`)
  - Write `phrases.test.ts` first: every default phrase; case, punctuation, repeated letters; `HELPFUL` alone does not match; `CAN'T`, `CANNOT`, `HEART ATTACK` forms; extras from config.
  - `phrases.prop.test.ts`: any default phrase with random case, punctuation, repeats and surrounding safe text is detected.
  - Done when: `npm run test:guard` passes.
  - _Requirements: 2.4, 5.2_

- [x] 6. Guard core (`guard.ts`)
  - Write `guard.test.ts` first: `screen` results for numbers, phrases and clean text; rule priority; one metadata-only log event per firing; fail safe on a throwing input and a throwing logger; `checkDialTarget`; a 10,000-character input screens well under 1 second; junk config keys are ignored.
  - `guard.prop.test.ts`: Property 3 (config only adds) and Property 4 (no false positives on safe text).
  - Done when: `npm run test:guard` passes.
  - _Requirements: 1.1, 3.2, 3.3, 4.1, 5.3, 5.4_

- [x] 7. Guarded runner (`pipeline.ts`)
  - Write `pipeline.test.ts` first: instruction printed before the handler starts; `TO` message delivered after it (Req 2.1); relay text continues (Req 2.2); `HELP GA` prints the instruction then the command list (Req 2.3); `drop` skips the handler; `EmergencyNumberError` from the handler prints the instruction once and drops the handler's lines; other errors propagate.
  - Add Property 2 (`pipeline.prop.test.ts`): the first printed line is the instruction for any input with a default phrase.
  - Done when: `npm run test:guard` passes.
  - _Requirements: 1.4, 2.1, 2.2, 2.3, 3.1, 3.3, 5.2_

- [x] 8. Public API and purity (`index.ts`, `index.test.ts`, `purity.test.ts`)
  - `index.ts` exports the defaults, `createGuard`, `runGuarded`, `EmergencyNumberError` and the types.
  - `index.test.ts` checks the exact runtime exports. `purity.test.ts` scans `server/guard/*.ts` for Node/browser globals and non-relative imports.
  - Done when: `npm run test:guard` and `npm run typecheck` pass.
  - _Requirements: 3.2_

- [x] 9. Dialer (`server/twilio/dialer.ts`, `server/twilio/index.ts`)
  - Write `dialer.test.ts` first: emergency numbers throw `EmergencyNumberError` synchronously and never touch the transport; ordinary numbers reach the transport; one metadata-only event with channel `dialer`; config extras are refused too; the error and the event contain no digits.
  - `dialer.prop.test.ts`: Property 5.
  - Done when: `npm run test:guard` passes.
  - _Requirements: 1.3, 4.1, 5.5_

- [x] 10. End-to-end property (`tests/guard-integration.prop.test.ts`)
  - Property 1: `CALL <any formatted emergency number>` through `runGuarded` with a handler that dials through `placeCall` and a mock transport: the instruction is printed first and the transport is never called.
  - Done when: `npm run test:guard` passes.
  - _Requirements: 5.1, 1.1, 1.2_

- [x] 11. Evidence and status
  - Add evidence rows to `docs/KIRO_USAGE.md` where a spec line, hook or steering rule changed what was built.
  - Run `npm run test` and `npm run typecheck`; set emergency-guard to `built` in `docs/SPEC_QUEUE.md`.
  - _Requirements: 6.2_

## Notes

- Open questions answered 2026-11-06: Req 2.1 stays as written (instruction first, then deliver); the demo config adds no numbers beyond the defaults.
- `server/intents/`, `server/bridge/` and `server/relay/` do not exist yet. Req 3.1 ("runs before every intent handler, in the SMS bridge and in the relay") is met here by making `runGuarded` the only entry point; the later specs must route through it, and their tests should prove it.
- Known false positives are listed in design.md, Decision 4. They are accepted per never-911.md rule 4.
