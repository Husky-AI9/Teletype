// Public API of server/guard. Pure TypeScript: the browser emulator imports this
// same module, so it must use ECMAScript built-ins only (checked by
// tsconfig.guard.json and purity.test.ts).

export { INSTRUCTION, DEFAULT_EMERGENCY_NUMBERS, DEFAULT_EMERGENCY_PHRASES } from './defaults.js';
export { createGuard } from './guard.js';
export { runGuarded } from './pipeline.js';
export { EmergencyNumberError } from './errors.js';

export type { Guard, GuardOptions } from './guard.js';
export type { GuardContext, GuardedHandler } from './pipeline.js';
export type {
  GuardChannel, GuardConfig, GuardEvent, GuardInput, GuardLog, GuardRule, Screening,
} from './types.js';
