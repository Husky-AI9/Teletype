// Settings saved on this device (design.md, Data Models). Pure: storage is injected.

export type Theme = 'auto' | 'dark' | 'light' | 'contrast';
export type PrintStyle = 'classic' | 'clear';
export type Profile = 'standard' | 'braille';

export interface Settings {
  theme: Theme;
  print: PrintStyle;
  large: boolean;
  motion: boolean;
  /** Print speed, 10–45 words per minute (5 characters per word). */
  wpm: number;
  profile: Profile;
  tones: boolean;
  /** The speed to restore when leaving the Braille profile. */
  wpmBeforeBraille: number | null;
}

/** The subset of Web Storage this module uses. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const WPM_MIN = 10;
export const WPM_MAX = 45;
export const BRAILLE_WPM = 15;

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  theme: 'auto', print: 'classic', large: false, motion: true,
  wpm: 25, profile: 'standard', tones: true, wpmBeforeBraille: null,
});

const PREFIX = 'tt.';

function read(storage: KeyValueStorage | undefined, key: string): string | null {
  try {
    return storage?.getItem(PREFIX + key) ?? null;
  } catch {
    return null;
  }
}

function oneOf<T extends string>(value: string | null, options: readonly T[], fallback: T): T {
  return value !== null && (options as readonly string[]).includes(value) ? (value as T) : fallback;
}

function flag(value: string | null, fallback: boolean): boolean {
  if (value === '1') return true;
  if (value === '0') return false;
  return fallback;
}

function wpmValue(value: string | null): number | null {
  if (value === null || !/^\d{1,2}$/.test(value)) return null;
  const n = Number(value);
  return n >= WPM_MIN && n <= WPM_MAX ? n : null;
}

/** Load settings; any missing or invalid value gives that key's default (Req 2.5). */
export function loadSettings(storage: KeyValueStorage | undefined): Settings {
  const d = DEFAULT_SETTINGS;
  return {
    theme: oneOf(read(storage, 'theme'), ['auto', 'dark', 'light', 'contrast'] as const, d.theme),
    print: oneOf(read(storage, 'print'), ['classic', 'clear'] as const, d.print),
    large: flag(read(storage, 'large'), d.large),
    motion: flag(read(storage, 'motion'), d.motion),
    wpm: wpmValue(read(storage, 'wpm')) ?? d.wpm,
    profile: oneOf(read(storage, 'profile'), ['standard', 'braille'] as const, d.profile),
    tones: flag(read(storage, 'tones'), d.tones),
    wpmBeforeBraille: wpmValue(read(storage, 'wpmBeforeBraille')),
  };
}

/** Save settings. Storage errors are ignored: the settings stay in memory. */
export function saveSettings(s: Settings, storage: KeyValueStorage | undefined): void {
  if (!storage) return;
  const write = (key: string, value: string | null) => {
    try {
      if (value === null) storage.removeItem(PREFIX + key);
      else storage.setItem(PREFIX + key, value);
    } catch {
      // storage full or blocked
    }
  };
  write('theme', s.theme);
  write('print', s.print);
  write('large', s.large ? '1' : '0');
  write('motion', s.motion ? '1' : '0');
  write('wpm', String(s.wpm));
  write('profile', s.profile);
  write('tones', s.tones ? '1' : '0');
  write('wpmBeforeBraille', s.wpmBeforeBraille === null ? null : String(s.wpmBeforeBraille));
}

function clampWpm(n: number): number {
  return Math.min(WPM_MAX, Math.max(WPM_MIN, Math.round(n)));
}

/**
 * Apply a change. Choosing Braille sets 15 wpm and remembers the speed before it;
 * choosing Standard restores that speed (Req 8.2).
 */
export function updateSettings(current: Settings, patch: Partial<Omit<Settings, 'wpmBeforeBraille'>>): Settings {
  const next: Settings = { ...current, ...patch };
  if (patch.wpm !== undefined) next.wpm = clampWpm(patch.wpm);

  if (patch.profile === 'braille' && current.profile !== 'braille') {
    next.wpmBeforeBraille = current.wpm;
    next.wpm = BRAILLE_WPM;
  } else if (patch.profile === 'standard' && current.profile === 'braille') {
    next.wpm = current.wpmBeforeBraille ?? current.wpm;
    next.wpmBeforeBraille = null;
  } else if (patch.profile === undefined && current.profile === 'braille' && next.wpm !== BRAILLE_WPM) {
    // Braille means 15 wpm; choosing another speed leaves the Braille profile.
    next.profile = 'standard';
    next.wpmBeforeBraille = null;
  }
  return next;
}
