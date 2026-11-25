// Theme controller (Req 2.1–2.3). Pure: the document root and matchMedia are
// injected, so it can be tested without a browser.

import type { Theme } from './settings';

export type EffectiveTheme = 'dark' | 'light' | 'contrast';

export interface ThemeEnv {
  root: { setAttribute(name: string, value: string): void; removeAttribute(name: string): void };
  /** True when the system prefers a dark colour scheme. */
  prefersDark(): boolean;
  /** Subscribe to system colour-scheme changes; returns an unsubscribe function. */
  onSystemChange(fn: () => void): () => void;
}

export interface ThemeController {
  set(theme: Theme): void;
  /** The theme in use: the pick, or the system's dark/light in auto. Never auto-contrast. */
  effective(): EffectiveTheme;
  dispose(): void;
}

export function createThemeController(
  env: ThemeEnv,
  initial: Theme,
  onChange?: (effective: EffectiveTheme) => void,
): ThemeController {
  let theme: Theme = initial;

  const effective = (): EffectiveTheme =>
    theme === 'auto' ? (env.prefersDark() ? 'dark' : 'light') : theme;

  const apply = () => {
    // auto: no attribute, so tokens.css follows prefers-color-scheme itself.
    if (theme === 'auto') env.root.removeAttribute('data-theme');
    else env.root.setAttribute('data-theme', theme);
  };

  apply();
  const unsubscribe = env.onSystemChange(() => {
    if (theme === 'auto') onChange?.(effective());
  });

  return {
    set(next: Theme) {
      theme = next;
      apply();
      onChange?.(effective());
    },
    effective,
    dispose: unsubscribe,
  };
}

/** The real browser environment. Falls back to light when matchMedia is missing. */
export function browserThemeEnv(): ThemeEnv {
  const mq = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;
  return {
    root: document.documentElement,
    prefersDark: () => mq?.matches ?? false,
    onSystemChange: (fn) => {
      if (!mq) return () => {};
      mq.addEventListener('change', fn);
      return () => mq.removeEventListener('change', fn);
    },
  };
}
