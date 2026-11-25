// Test helpers for the emulator UI: an App on a fake clock with silent audio.
import { act, render } from '@testing-library/react';
import { App } from '../App';
import { FakeClock, silentSink } from '../core/clock';
import { createSession } from '../core/session';
import { DEFAULT_SETTINGS, loadSettings, type KeyValueStorage, type Settings } from '../core/settings';
import type { ThemeEnv } from '../core/theme';
import type { MicHandle } from '../audio/mic';

export function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = v; },
    removeItem: (k) => { delete data[k]; },
  };
}

export function fakeThemeEnv(systemDark = true): ThemeEnv & { setSystemDark(v: boolean): void } {
  let dark = systemDark;
  const fns = new Set<() => void>();
  return {
    root: document.documentElement,
    prefersDark: () => dark,
    onSystemChange: (fn) => { fns.add(fn); return () => fns.delete(fn); },
    setSystemDark(v) { dark = v; fns.forEach((f) => f()); },
  };
}

/** Render the whole site on a fake clock. `run(seconds)` advances the line. */
/** A fake microphone: records starts and stops, and lets a test send audio or fail the start. */
export function fakeMic(opts: { sampleRate?: number; fail?: unknown } = {}) {
  let onChunk: ((x: Float32Array) => void) | null = null;
  const mic = {
    starts: 0,
    stops: 0,
    running: false,
    async start(cb: (x: Float32Array) => void): Promise<MicHandle> {
      mic.starts++;
      if (opts.fail) throw opts.fail;
      onChunk = cb;
      mic.running = true;
      return { sampleRate: opts.sampleRate ?? 8000, stop: () => { mic.stops++; mic.running = false; onChunk = null; } };
    },
    send(x: Float32Array, block = 128) {
      for (let i = 0; i < x.length; i += block) onChunk?.(x.subarray(i, i + block));
    },
  };
  return mic;
}

export function renderApp(opts: { hash?: string; storage?: Record<string, string>; settings?: Partial<Settings>; dial?: string[]; mic?: ReturnType<typeof fakeMic> } = {}) {
  location.hash = opts.hash ?? '';
  const storage = memoryStorage(opts.storage);
  const clock = new FakeClock();
  let settings: Settings = { ...loadSettings(storage), ...(opts.settings ?? {}) };
  const session = createSession({
    clock, sink: silentSink, sampleRate: 8000,
    settings: () => settings,
    now: () => new Date(2026, 10, 6, 14, 2),
    onDial: (to) => opts.dial?.push(to),
  });
  const themeEnv = fakeThemeEnv(true);
  const mic = opts.mic ?? fakeMic();
  const utils = render(<App session={session} storage={storage} themeEnv={themeEnv} mic={mic} />);
  const run = async (seconds: number) => {
    for (let ms = 0; ms < seconds * 1000; ms += 100) {
      await act(async () => {
        clock.advance(Math.min(100, seconds * 1000 - ms));
        for (let i = 0; i < 20; i++) await Promise.resolve();
      });
    }
  };
  return {
    ...utils, session, storage, themeEnv, clock, run, mic,
    setSessionSettings(s: Partial<Settings>) { settings = { ...settings, ...s }; },
    defaults: DEFAULT_SETTINGS,
  };
}

export async function goTo(hash: string) {
  await act(async () => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}
