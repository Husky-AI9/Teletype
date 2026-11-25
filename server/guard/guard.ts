// Emergency guard core (design.md, Guard). Pure: ECMAScript built-ins only.
//
// There is no option, flag or setting that turns the guard off (Req 3.2,
// never-911.md rule 2). Config can only add numbers and phrases. Every failure
// path prints the instruction (Req 3.3).

import { INSTRUCTION } from './defaults.js';
import { tokenize } from './normalize.js';
import { emergencyNumberSet, containsEmergencyNumber } from './numbers.js';
import { phraseKeys, containsEmergencyPhrase } from './phrases.js';
import type {
  GuardChannel, GuardConfig, GuardEvent, GuardInput, GuardLog, GuardRule, Screening,
} from './types.js';

export interface GuardOptions {
  /** Extra numbers and phrases. Anything else in this object is ignored. */
  config?: GuardConfig;
  /** Receives metadata-only events. Errors it throws are ignored. */
  log: GuardLog;
  /** Clock for event timestamps (tests inject a fixed time). */
  now?: () => Date;
}

export interface Guard {
  /** Screen text the user typed. Never throws. */
  screen(input: GuardInput): Screening;
  /** True when `to` is an emergency number and the call must be refused. Never throws. */
  checkDialTarget(target: { to: string; userId: string }): boolean;
}

const QUIET: Screening = Object.freeze({
  fired: false, rule: null, printFirst: Object.freeze([]), blockCalls: false, drop: false,
});

/** Read one extras list from config: only an array of strings counts. */
function readList(config: GuardConfig | undefined, key: 'extraNumbers' | 'extraPhrases'): string[] {
  try {
    const value: unknown = config?.[key];
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return []; // a config that cannot be read adds nothing; defaults still apply
  }
}

function safeString(read: () => unknown, fallback: string): string {
  try {
    const v = read();
    return typeof v === 'string' ? v : fallback;
  } catch {
    return fallback;
  }
}

export function createGuard(options: GuardOptions): Guard {
  const numbers = emergencyNumberSet(readList(options.config, 'extraNumbers'));
  const phrases = phraseKeys(readList(options.config, 'extraPhrases'));
  const log = options.log;
  const now = options.now ?? (() => new Date());

  function emit(userId: string, channel: GuardChannel, rule: GuardRule): void {
    try {
      let time: string;
      try { time = now().toISOString(); } catch { time = new Date(0).toISOString(); }
      const event: GuardEvent = { time, userId, channel, rule };
      log(event);
    } catch {
      // Logging must never stop the instruction or a refusal.
    }
  }

  function fired(rule: GuardRule, blockCalls: boolean, drop: boolean): Screening {
    return { fired: true, rule, printFirst: [INSTRUCTION], blockCalls, drop };
  }

  return {
    screen(input: GuardInput): Screening {
      const userId  = safeString(() => input.userId, 'unknown');
      const channel = safeString(() => input.channel, 'tty') as GuardChannel;
      try {
        const text = input.text;
        if (typeof text !== 'string') throw new TypeError('guard input text must be a string');
        const tokens = tokenize(text);
        if (containsEmergencyNumber(tokens, numbers)) {
          emit(userId, channel, 'emergency-number');
          return fired('emergency-number', true, false);
        }
        if (containsEmergencyPhrase(tokens, phrases)) {
          emit(userId, channel, 'emergency-phrase');
          return fired('emergency-phrase', false, false);
        }
        return QUIET;
      } catch {
        emit(userId, channel, 'guard-error');
        return fired('guard-error', true, true);
      }
    },

    checkDialTarget(target: { to: string; userId: string }): boolean {
      const userId = safeString(() => target.userId, 'unknown');
      try {
        const to = target.to;
        if (typeof to !== 'string') throw new TypeError('dial target must be a string');
        if (containsEmergencyNumber(tokenize(to), numbers)) {
          emit(userId, 'dialer', 'emergency-number');
          return true;
        }
        return false;
      } catch {
        emit(userId, 'dialer', 'guard-error');
        return true; // cannot check it, so refuse it
      }
    },
  };
}
