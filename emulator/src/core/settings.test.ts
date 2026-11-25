// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, updateSettings, type KeyValueStorage } from './settings';

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = v; },
    removeItem: (k) => { delete data[k]; },
  };
}

describe('settings', () => {
  it('defaults match requirements.md 2.4', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      theme: 'auto', print: 'classic', large: false, motion: true,
      wpm: 25, profile: 'standard', tones: true, wpmBeforeBraille: null,
    });
    expect(loadSettings(memoryStorage())).toEqual(DEFAULT_SETTINGS);
  });

  it('saves every key under the tt. prefix and loads it back', () => {
    const storage = memoryStorage();
    const s = { ...DEFAULT_SETTINGS, theme: 'contrast' as const, print: 'clear' as const, large: true, motion: false, wpm: 40, tones: false };
    saveSettings(s, storage);
    expect(storage.data).toMatchObject({ 'tt.theme': 'contrast', 'tt.print': 'clear', 'tt.large': '1', 'tt.motion': '0', 'tt.wpm': '40', 'tt.tones': '0', 'tt.profile': 'standard' });
    expect(loadSettings(storage)).toEqual(s);
  });

  it('falls back to the default for each invalid value (Req 2.5)', () => {
    const storage = memoryStorage({
      'tt.theme': 'purple', 'tt.print': 'gothic', 'tt.large': 'yes', 'tt.motion': '',
      'tt.wpm': '9', 'tt.profile': 'fast', 'tt.tones': 'true', 'tt.wpmBeforeBraille': '99',
    });
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(memoryStorage({ 'tt.wpm': '46' })).wpm).toBe(25);
    expect(loadSettings(memoryStorage({ 'tt.wpm': '12.5' })).wpm).toBe(25);
    expect(loadSettings(memoryStorage({ 'tt.wpm': '10' })).wpm).toBe(10);
    expect(loadSettings(memoryStorage({ 'tt.wpm': '45' })).wpm).toBe(45);
  });

  it('keeps working when storage throws', () => {
    const broken: KeyValueStorage = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('blocked'); },
    };
    expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings({ ...DEFAULT_SETTINGS, wpm: 30 }, broken)).not.toThrow();
    expect(loadSettings(undefined)).toEqual(DEFAULT_SETTINGS);
  });

  it('choosing Braille sets 15 wpm and remembers the previous speed; Standard restores it (Req 8.2)', () => {
    const braille = updateSettings({ ...DEFAULT_SETTINGS, wpm: 32 }, { profile: 'braille' });
    expect(braille).toMatchObject({ profile: 'braille', wpm: 15, wpmBeforeBraille: 32 });
    const back = updateSettings(braille, { profile: 'standard' });
    expect(back).toMatchObject({ profile: 'standard', wpm: 32, wpmBeforeBraille: null });
  });

  it('moving the print speed while in Braille switches the profile to Standard at the new speed', () => {
    const braille = updateSettings({ ...DEFAULT_SETTINGS, wpm: 32 }, { profile: 'braille' });
    expect(updateSettings(braille, { wpm: 20 })).toMatchObject({ profile: 'standard', wpm: 20, wpmBeforeBraille: null });
  });

  it('setting 15 wpm while in Braille keeps Braille', () => {
    const braille = updateSettings({ ...DEFAULT_SETTINGS, wpm: 32 }, { profile: 'braille' });
    expect(updateSettings(braille, { wpm: 15 })).toMatchObject({ profile: 'braille', wpm: 15, wpmBeforeBraille: 32 });
  });

  it('choosing Braille twice does not overwrite the remembered speed', () => {
    const once = updateSettings({ ...DEFAULT_SETTINGS, wpm: 32 }, { profile: 'braille' });
    expect(updateSettings(once, { profile: 'braille' }).wpmBeforeBraille).toBe(32);
  });

  it('clamps and rounds a wpm update into 10 to 45', () => {
    expect(updateSettings(DEFAULT_SETTINGS, { wpm: 3 }).wpm).toBe(10);
    expect(updateSettings(DEFAULT_SETTINGS, { wpm: 99 }).wpm).toBe(45);
    expect(updateSettings(DEFAULT_SETTINGS, { wpm: 20.6 }).wpm).toBe(21);
  });
});
