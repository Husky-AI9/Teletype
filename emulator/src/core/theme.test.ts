// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { createThemeController, type ThemeEnv } from './theme';

function fakeEnv(systemDark: boolean) {
  let dark = systemDark;
  const listeners = new Set<() => void>();
  const attrs = new Map<string, string>();
  const env: ThemeEnv = {
    root: {
      setAttribute: (k, v) => { attrs.set(k, v); },
      removeAttribute: (k) => { attrs.delete(k); },
    },
    prefersDark: () => dark,
    onSystemChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  };
  return {
    env,
    attr: () => attrs.get('data-theme') ?? null,
    setSystemDark(v: boolean) { dark = v; listeners.forEach(fn => fn()); },
  };
}

describe('theme controller', () => {
  it('auto leaves data-theme unset and follows the system: dark when it prefers dark, else light (Req 2.1)', () => {
    const f = fakeEnv(true);
    const c = createThemeController(f.env, 'auto');
    expect(f.attr()).toBeNull();
    expect(c.effective()).toBe('dark');
    const g = fakeEnv(false);
    expect(createThemeController(g.env, 'auto').effective()).toBe('light');
  });

  it('a pick sets data-theme on <html> at once (Req 2.2)', () => {
    const f = fakeEnv(true);
    const c = createThemeController(f.env, 'auto');
    c.set('light');
    expect(f.attr()).toBe('light');
    expect(c.effective()).toBe('light');
    c.set('contrast');
    expect(f.attr()).toBe('contrast');
    expect(c.effective()).toBe('contrast');
  });

  it('follows system changes only while in auto (Req 2.3)', () => {
    const f = fakeEnv(true);
    const seen: string[] = [];
    const c = createThemeController(f.env, 'auto', (eff) => seen.push(eff));
    f.setSystemDark(false);
    expect(c.effective()).toBe('light');
    c.set('dark');
    f.setSystemDark(true);
    f.setSystemDark(false);
    expect(c.effective()).toBe('dark');
    expect(f.attr()).toBe('dark');
    expect(seen).toEqual(['light', 'dark']);
  });

  it('never chooses high contrast automatically', () => {
    for (const dark of [true, false]) {
      const f = fakeEnv(dark);
      const c = createThemeController(f.env, 'auto');
      expect(c.effective()).not.toBe('contrast');
      f.setSystemDark(!dark);
      expect(c.effective()).not.toBe('contrast');
    }
  });

  it('going back to auto removes data-theme', () => {
    const f = fakeEnv(false);
    const c = createThemeController(f.env, 'dark');
    expect(f.attr()).toBe('dark');
    c.set('auto');
    expect(f.attr()).toBeNull();
    expect(c.effective()).toBe('light');
  });

  it('works without matchMedia (treated as light, still never contrast)', () => {
    const attrs = new Map<string, string>();
    const c = createThemeController({
      root: { setAttribute: (k, v) => { attrs.set(k, v); }, removeAttribute: (k) => { attrs.delete(k); } },
      prefersDark: () => false,
      onSystemChange: () => () => {},
    }, 'auto');
    expect(c.effective()).toBe('light');
  });
});
