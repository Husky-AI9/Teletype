// The only way intent handlers, the SMS bridge and the relay may process user
// input (Req 3.1). It screens first and prints the instruction before the
// handler starts, so nothing the handler does can come before it (Req 1.4).

import { INSTRUCTION } from './defaults.js';
import type { Guard } from './guard.js';
import type { GuardInput } from './types.js';

/** What the handler is told about the screened input. */
export interface GuardContext {
  /** An emergency number was typed: the handler must not place any call. */
  blockCalls: boolean;
}

/** Processes one input after screening and returns the lines to print. */
export type GuardedHandler = (
  input: GuardInput,
  ctx: GuardContext,
) => readonly string[] | Promise<readonly string[]>;

/** True for the dialer's refusal, even if it comes from another copy of this module. */
function isEmergencyRefusal(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 'EMERGENCY_NUMBER';
}

/**
 * Screen `input`, print the instruction at once if the guard fired, then run the
 * handler and print its lines. The handler is skipped when the guard failed
 * (Req 3.3). If the handler's call is refused by the dialer, the instruction is
 * printed (once) and the handler's output is dropped.
 */
export async function runGuarded(
  guard: Guard,
  input: GuardInput,
  handler: GuardedHandler,
  print: (line: string) => void,
): Promise<void> {
  const screening = guard.screen(input);
  for (const line of screening.printFirst) print(line);
  const instructionPrinted = screening.printFirst.includes(INSTRUCTION);

  if (screening.drop) return;

  let lines: readonly string[];
  try {
    lines = await handler(input, { blockCalls: screening.blockCalls });
  } catch (err) {
    if (isEmergencyRefusal(err)) {
      if (!instructionPrinted) print(INSTRUCTION);
      return;
    }
    throw err;
  }
  for (const line of lines) print(line);
}
