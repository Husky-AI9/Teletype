// Emergency guard defaults (emergency-guard requirements.md, Glossary).
// These lists are frozen. Config can add to them but nothing can remove a
// default (Req 3.2, never-911.md rule 2).

/** Printed to the TTY before any other output when the guard fires. */
export const INSTRUCTION = 'FOR EMERGENCY HANG UP AND DIAL 911 NOW';

/** Emergency numbers that are always refused. */
export const DEFAULT_EMERGENCY_NUMBERS: readonly string[] = Object.freeze([
  '911', '112', '999', '000',
]);

/** Emergency words and phrases that always trigger the instruction. */
export const DEFAULT_EMERGENCY_PHRASES: readonly string[] = Object.freeze([
  'HELP',
  'EMERGENCY',
  '911',
  'FIRE',
  'AMBULANCE',
  'POLICE',
  'CANT BREATHE',
  'CAN NOT BREATHE',
  'FALLEN',
  'FELL',
  'HEART ATTACK',
  'STROKE',
  'CHEST PAIN',
  'BLEEDING',
  'OVERDOSE',
  'SUICIDE',
]);
