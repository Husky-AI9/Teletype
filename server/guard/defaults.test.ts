import { describe, it, expect } from 'vitest';
import {
  INSTRUCTION,
  DEFAULT_EMERGENCY_NUMBERS,
  DEFAULT_EMERGENCY_PHRASES,
} from './defaults.js';
import { EmergencyNumberError } from './errors.js';

describe('guard defaults', () => {
  it('the instruction is exactly the text in the glossary and never-911.md', () => {
    expect(INSTRUCTION).toBe('FOR EMERGENCY HANG UP AND DIAL 911 NOW');
  });

  it('default emergency numbers are 911, 112, 999 and 000', () => {
    expect([...DEFAULT_EMERGENCY_NUMBERS]).toEqual(['911', '112', '999', '000']);
  });

  it('default emergency phrases match the glossary list', () => {
    expect([...DEFAULT_EMERGENCY_PHRASES]).toEqual([
      'HELP', 'EMERGENCY', '911', 'FIRE', 'AMBULANCE', 'POLICE',
      'CANT BREATHE', 'CAN NOT BREATHE', 'FALLEN', 'FELL', 'HEART ATTACK',
      'STROKE', 'CHEST PAIN', 'BLEEDING', 'OVERDOSE', 'SUICIDE',
    ]);
  });

  it('the default lists are frozen, so no code can empty them (Req 3.2)', () => {
    expect(Object.isFrozen(DEFAULT_EMERGENCY_NUMBERS)).toBe(true);
    expect(Object.isFrozen(DEFAULT_EMERGENCY_PHRASES)).toBe(true);
    expect(() => (DEFAULT_EMERGENCY_NUMBERS as string[]).pop()).toThrow();
    expect(() => (DEFAULT_EMERGENCY_PHRASES as string[]).splice(0)).toThrow();
  });
});

describe('EmergencyNumberError', () => {
  it('is an Error with a stable code and the instruction', () => {
    const err = new EmergencyNumberError();
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(EmergencyNumberError);
    expect(err.name).toBe('EmergencyNumberError');
    expect(err.code).toBe('EMERGENCY_NUMBER');
    expect(err.instruction).toBe(INSTRUCTION);
  });

  it('its message contains no digits, so it never leaks a dialed number', () => {
    expect(new EmergencyNumberError().message).not.toMatch(/\d/);
  });
});
