// Shared types for server/guard (emergency-guard design.md, Data Models).

/** Where the input came from. `dialer` is used only by the outbound dialer. */
export type GuardChannel = 'tty' | 'sms' | 'relay' | 'dialer';

/** Which rule made the guard fire. */
export type GuardRule = 'emergency-number' | 'emergency-phrase' | 'guard-error';

/**
 * The only configuration the guard reads. Both lists add to the defaults;
 * there is no way to remove a default or to turn the guard off (Req 3.2).
 */
export interface GuardConfig {
  extraNumbers?: readonly string[];
  extraPhrases?: readonly string[];
}

/** Text typed by the user, with the metadata needed for logging. */
export interface GuardInput {
  text: string;
  userId: string;
  channel: 'tty' | 'sms' | 'relay';
}

/** Result of screening one input. */
export interface Screening {
  /** True when any rule matched. */
  fired: boolean;
  /** The rule that matched, or null. */
  rule: GuardRule | null;
  /** Lines to print before any other output: [INSTRUCTION] when fired, else []. */
  printFirst: readonly string[];
  /** True when an emergency number was found; no call may be placed for this input. */
  blockCalls: boolean;
  /** True when the guard failed: the input must be dropped (Req 3.3). */
  drop: boolean;
}

/** Metadata-only log event (Req 4.1). Never contains message text or a number. */
export interface GuardEvent {
  /** ISO 8601 timestamp. */
  time: string;
  userId: string;
  channel: GuardChannel;
  rule: GuardRule;
}

/** Receives guard events. Errors thrown by the logger are ignored. */
export type GuardLog = (event: GuardEvent) => void;
