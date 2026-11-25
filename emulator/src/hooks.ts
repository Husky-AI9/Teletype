// React glue: the session store, the hash router and the browser session.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Session, SessionState } from './core/session';

export type Route = 'home' | 'tty' | 'sam' | 'how' | 'settings';
export const ROUTES: readonly Route[] = ['home', 'tty', 'sam', 'how', 'settings'];
export const PAGE_NAMES: Record<Route, string> = {
  home: 'Home', tty: 'Try the TTY', sam: 'Text as Sam', how: 'How it works', settings: 'Settings',
};

/** The route for a location hash; anything unknown is Home (Req 1.1). */
export function routeFor(hash: string): Route {
  const r = hash.replace(/^#/, '') as Route;
  return ROUTES.includes(r) ? r : 'home';
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => routeFor(location.hash));
  useEffect(() => {
    const on = () => setRoute(routeFor(location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function useSessionState(session: Session): SessionState {
  return useSyncExternalStore(session.subscribe, session.getState, session.getState);
}
