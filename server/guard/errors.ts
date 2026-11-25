import { INSTRUCTION } from './defaults.js';

/**
 * Thrown by the dialer when asked to call an emergency number (Req 1.3).
 * The message names no number, so it is safe to log (privacy.md).
 */
export class EmergencyNumberError extends Error {
  readonly code = 'EMERGENCY_NUMBER' as const;
  readonly instruction: string = INSTRUCTION;

  constructor() {
    super('Refused to place a call to an emergency number. The user must dial emergency services directly.');
    this.name = 'EmergencyNumberError';
  }
}
