# Requirements Document

## Introduction

Teletype never places, relays or transfers an emergency call. US 911 centers must accept TTY calls directly (28 CFR 35.162), and an automated relay adds delay and failure points. When a user types anything that looks like an emergency, Teletype immediately tells them to hang up and dial 911.

The guard is a small module in `server/guard/` that runs before every intent handler, plus a check inside the single outbound dialer in `server/twilio/`. It is deliberately simple, heavily tested and impossible to turn off.

## Glossary

- **Emergency number:** 911, 112, 999, 000 and any numbers added in config, in any formatting (spaces, dashes, dots, parentheses, a leading `+` or `1`), or spelled out (`NINE ONE ONE`).
- **Emergency language:** a configurable list of words and phrases. Default list: HELP, EMERGENCY, 911, FIRE, AMBULANCE, POLICE, CANT BREATHE, CAN NOT BREATHE, FALLEN, FELL, HEART ATTACK, STROKE, CHEST PAIN, BLEEDING, OVERDOSE, SUICIDE.
- **Instruction:** the exact text `FOR EMERGENCY HANG UP AND DIAL 911 NOW`.
- **Dialer:** the one function in `server/twilio/` through which every outbound call is placed.

## Requirements

### Requirement 1: Block emergency calls

**User Story:** As a TTY user in an emergency, I want to be told immediately to dial 911 directly, so that I don't lose time on a relay that can't help.

#### Acceptance Criteria

1. WHEN the TTY user types any emergency phrase or number THEN Teletype SHALL print the instruction within 1 second AND SHALL NOT place or relay the call.
2. WHEN a `CALL` intent targets an emergency number in any formatting THE SYSTEM SHALL NOT place the call and SHALL print the instruction.
3. WHEN the dialer is asked to call an emergency number from any code path THE SYSTEM SHALL refuse, throw a typed error and log a metadata-only guard event, even if the guard module was bypassed.
4. THE SYSTEM SHALL print the instruction before any other output caused by the same input.

### Requirement 2: Emergency language in messages and calls

**User Story:** As a TTY user, I want the instruction to appear whenever I type something urgent, even inside a message to family.

#### Acceptance Criteria

1. WHEN a `TO <contact>` message contains emergency language THE SYSTEM SHALL print the instruction first and then deliver the message to the allowlisted contact as usual.
2. WHEN text typed during an active relayed call contains emergency language THE SYSTEM SHALL print the instruction immediately and continue the call; it SHALL NOT transfer or redirect the call.
3. WHEN the user types `HELP GA` THE SYSTEM SHALL print the instruction first and then the command list.
4. THE SYSTEM SHALL match emergency language case-insensitively, ignoring punctuation and repeated letters, and SHALL match whole words or phrases (so `HELPFUL` alone does not match `HELP`).

### Requirement 3: Cannot be disabled

**User Story:** As the project owner, I want the guard to be impossible to turn off, so that no setting or bug silently removes it.

#### Acceptance Criteria

1. THE SYSTEM SHALL run the guard before every intent handler, in the SMS bridge and in the relay.
2. THE SYSTEM SHALL NOT read any config flag, environment variable or user setting that disables the guard; the emergency number and phrase lists can be extended but not emptied below the defaults.
3. WHEN the guard itself throws an error THE SYSTEM SHALL print the instruction and drop the input (fail safe).

### Requirement 4: Privacy

**User Story:** As a TTY user, I want my words kept private even when the guard fires.

#### Acceptance Criteria

1. WHEN the guard fires THE SYSTEM SHALL log only time, user id, channel and which rule matched, never the message text or the dialed number in full.

### Requirement 5: Correctness properties

**User Story:** As the developer, I want property-based tests, so that no formatting trick gets an emergency call through.

#### Acceptance Criteria

The property tests (fast-check) SHALL check:

1. For any string containing an emergency number in any generated formatting, the dialer mock is never called and the instruction is printed.
2. For any input containing a default emergency phrase (random case, punctuation and surrounding text), the instruction is the first output.
3. For any input, the guard's output does not depend on configuration other than extra numbers and phrases (defaults always apply).
4. For any input that contains no emergency number or phrase, the guard emits nothing (no false positives on generated ordinary text drawn from a fixed safe vocabulary).
5. For any call to the dialer with an emergency number, it throws, regardless of caller.

### Requirement 6: Scripts and evidence

#### Acceptance Criteria

1. THE SYSTEM SHALL provide `npm run test:guard` covering unit and property tests, finishing in under 60 seconds.
2. THE SYSTEM SHALL keep `test:guard` green on every change under `server/intents/`, `server/relay/`, `server/bridge/`, `server/guard/` and `server/twilio/` (enforced by the `emergency-guard-check` hook).

## Open questions

1. Requirement 2.1 delivers the family message after printing the instruction. Confirm this is the behavior we want (family may be able to help), or block delivery instead.
   - *Answered 2026-11-06:* keep Requirement 2.1 as written.
2. Which local emergency numbers beyond the defaults should the demo config add?
   - *Answered 2026-11-06:* none beyond the defaults. Config can add numbers but never remove defaults.
