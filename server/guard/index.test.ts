import { describe, it, expect } from 'vitest';
import * as guardApi from './index.js';

describe('server/guard public API', () => {
  it('exports exactly the runtime symbols listed in design.md', () => {
    expect(Object.keys(guardApi).sort()).toEqual([
      'DEFAULT_EMERGENCY_NUMBERS',
      'DEFAULT_EMERGENCY_PHRASES',
      'EmergencyNumberError',
      'INSTRUCTION',
      'createGuard',
      'runGuarded',
    ]);
  });

  it('exposes no switch that could turn the guard off (Req 3.2)', () => {
    const guard = guardApi.createGuard({ log: () => {} });
    expect(Object.keys(guard).sort()).toEqual(['checkDialTarget', 'screen']);
  });
});
