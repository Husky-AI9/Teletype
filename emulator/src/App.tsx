// The site shell (Req 1): skip link, header (wordmark, nav, ThemeSwitch,
// prototype chip), one <main> per page, footer. The session is created once and
// survives page changes (Req 1.5).

import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { AppContext } from './context';
import { PAGE_NAMES, ROUTES, useRoute, type Route } from './hooks';
import { createSession, type Session } from './core/session';
import { loadSettings, saveSettings, updateSettings, type KeyValueStorage, type Settings } from './core/settings';
import { browserThemeEnv, createThemeController, type EffectiveTheme, type ThemeController, type ThemeEnv } from './core/theme';
import { WebAudioSink, browserAudioContext, type ToneStatus } from './audio/webAudioSink';
import { performanceClock } from './audio/clocks';
import { createBrowserMic, type MicSource } from './audio/mic';
import { Chip } from './components/Chip';
import { ThemeSwitch } from './components/ThemeSwitch';
import { Home } from './pages/Home';
import { Tty } from './pages/Tty';
import { Sam } from './pages/Sam';
import { How } from './pages/How';
import { SettingsPage } from './pages/Settings';

/** The line's sample rate in the browser (design.md, Decision 8). */
export const BROWSER_SAMPLE_RATE = 48000;

export interface AppProps {
  /** Tests inject a session on a fake clock. */
  session?: Session;
  storage?: KeyValueStorage;
  themeEnv?: ThemeEnv;
  /** Tests inject a fake microphone. */
  mic?: MicSource;
}

function defaultStorage(): KeyValueStorage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

const PAGES: Record<Route, () => ReactElement> = {
  home: Home, tty: Tty, sam: Sam, how: How, settings: SettingsPage,
};

export function App(props: AppProps) {
  const storage = useMemo(() => props.storage ?? defaultStorage(), [props.storage]);
  const [settings, setSettings] = useState<Settings>(() => loadSettings(storage));
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Audio and session. The session owns a running clock, so it is created and
  // disposed in an effect: StrictMode's mount, unmount, mount then ends with a
  // live session instead of a disposed one.
  const [toneStatus, setToneStatus] = useState<ToneStatus>('waiting');
  const sink = useMemo(() => new WebAudioSink(browserAudioContext, setToneStatus), []);
  const [ownSession, setOwnSession] = useState<Session | null>(null);
  useEffect(() => {
    if (props.session) return;
    const s = createSession({
      clock: performanceClock,
      sink,
      sampleRate: BROWSER_SAMPLE_RATE,
      settings: () => settingsRef.current,
    });
    setOwnSession(s);
    return () => s.dispose();
  }, [props.session, sink]);
  const session = props.session ?? ownSession;

  useEffect(() => { sink.setTones(settings.tones); }, [sink, settings.tones]);
  useEffect(() => {
    // Browsers allow audio only after a user gesture.
    const enable = () => sink.enable();
    window.addEventListener('keydown', enable);
    window.addEventListener('pointerdown', enable);
    return () => {
      window.removeEventListener('keydown', enable);
      window.removeEventListener('pointerdown', enable);
    };
  }, [sink]);

  // Theme. The controller subscribes to system changes, so it also lives in an
  // effect; it starts from the theme current at that moment.
  const [effective, setEffective] = useState<EffectiveTheme>('dark');
  const themeRef = useRef<ThemeController | null>(null);
  useEffect(() => {
    const t = createThemeController(props.themeEnv ?? browserThemeEnv(), settingsRef.current.theme, setEffective);
    themeRef.current = t;
    setEffective(t.effective());
    return () => {
      t.dispose();
      if (themeRef.current === t) themeRef.current = null;
    };
  }, [props.themeEnv]);

  const update = useCallback((patch: Partial<Omit<Settings, 'wpmBeforeBraille'>>) => {
    setSettings((prev) => {
      const next = updateSettings(prev, patch);
      saveSettings(next, storage);
      return next;
    });
    if (patch.theme !== undefined) themeRef.current?.set(patch.theme);
  }, [storage]);

  // Routing: title, aria-current, focus on navigation only (Req 1.3). Comparing
  // with the last route, not a first-render flag, keeps StrictMode's second
  // effect run from counting as a navigation.
  const route = useRoute();
  const lastRoute = useRef<Route | null>(null);
  useEffect(() => {
    document.title = `${PAGE_NAMES[route]} · Teletype`;
    const navigated = lastRoute.current !== null && lastRoute.current !== route;
    lastRoute.current = route;
    if (!navigated) return;
    window.scrollTo?.(0, 0);
    document.getElementById('page-h')?.focus();
  }, [route]);

  const Page = PAGES[route];
  // The microphone is only touched when the person presses Listen.
  const mic = useMemo(() => props.mic ?? createBrowserMic(), [props.mic]);
  const ctx = useMemo(
    () => (session ? { session, settings, update, toneStatus, mic } : null),
    [session, settings, update, toneStatus, mic],
  );
  if (!ctx) return null;

  return (
    <AppContext.Provider value={ctx}>
      <div className="tt-root tt-desk app" data-motion={settings.motion ? 'on' : 'off'}>
        <a
          className="skip-link"
          href="#main"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById('main')?.focus();
          }}
        >
          Skip to content
        </a>
        <header className="bar">
          <div className="bar__in">
            <a className="brand" href="#home"><b>TELE</b>TYPE</a>
            <nav className="nav" aria-label="Main">
              {ROUTES.map((r) => (
                <a key={r} href={`#${r}`} aria-current={r === route ? 'page' : undefined}>
                  {PAGE_NAMES[r]}
                </a>
              ))}
            </nav>
            <div className="bar__end">
              <ThemeSwitch value={effective} onChange={(t) => update({ theme: t })} />
              <Chip>Prototype · not FCC certified</Chip>
            </div>
          </div>
        </header>
        <main id="main" className="view wrap" tabIndex={-1} aria-labelledby="page-h">
          <Page />
        </main>
        <footer className="foot">
          <span>Teletype is a prototype, not an FCC-certified relay service.</span>
          <span>For emergencies, hang up and dial 911 from your TTY.</span>
        </footer>
      </div>
    </AppContext.Provider>
  );
}
