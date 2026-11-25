// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type KeyValueStorage, type Settings } from './settings';

function memoryStorage(data: Record<string, string> = {}): KeyValueStorage {
  return {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
    setItem: (k, v) => { data[k] = v; },
    removeItem: (k) => { delete data[k]; },
  };
}

const validSettings: fc.Arbitrary<Settings> = fc.record({
  theme: fc.constantFrom('auto', 'dark', 'light', 'contrast'),
  print: fc.constantFrom('classic', 'clear'),
  large: fc.boolean(),
  motion: fc.boolean(),
  wpm: fc.integer({ min: 10, max: 45 }),
  profile: fc.constantFrom('standard', 'braille'),
  tones: fc.boolean(),
  wpmBeforeBraille: fc.option(fc.integer({ min: 10, max: 45 }), { nil: null }),
});

const KEYS = ['tt.theme', 'tt.print', 'tt.large', 'tt.motion', 'tt.wpm', 'tt.profile', 'tt.tones', 'tt.wpmBeforeBraille'];

describe('settings properties (Property 6, Req 15.6)', () => {
  it('save then load returns the same settings for any valid settings', () => {
    fc.assert(
      fc.property(validSettings, (s) => {
        const storage = memoryStorage();
        saveSettings(s, storage);
        expect(loadSettings(storage)).toEqual(s);
      }),
      { numRuns: 200, seed: 900 },
    );
  });

  it('load returns valid settings for any stored strings, with defaults where values are invalid', () => {
    fc.assert(
      fc.property(fc.dictionary(fc.constantFrom(...KEYS), fc.string({ maxLength: 8 })), (data) => {
        const s = loadSettings(memoryStorage({ ...data }));
        expect(['auto', 'dark', 'light', 'contrast']).toContain(s.theme);
        expect(['classic', 'clear']).toContain(s.print);
        expect(['standard', 'braille']).toContain(s.profile);
        expect(Number.isInteger(s.wpm) && s.wpm >= 10 && s.wpm <= 45).toBe(true);
        expect(typeof s.large === 'boolean' && typeof s.motion === 'boolean' && typeof s.tones === 'boolean').toBe(true);
        if (data['tt.theme'] === undefined || !['auto', 'dark', 'light', 'contrast'].includes(data['tt.theme'])) {
          expect(s.theme).toBe(DEFAULT_SETTINGS.theme);
        }
      }),
      { numRuns: 300, seed: 901 },
    );
  });
});
