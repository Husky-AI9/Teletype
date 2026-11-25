// What every page gets from the shell.
import { createContext, useContext } from 'react';
import type { Session } from './core/session';
import type { Settings } from './core/settings';
import type { ToneStatus } from './audio/webAudioSink';
import type { MicSource } from './audio/mic';

export interface AppContextValue {
  session: Session;
  settings: Settings;
  update: (patch: Partial<Omit<Settings, 'wpmBeforeBraille'>>) => void;
  toneStatus: ToneStatus;
  /** The microphone for Listen mode. */
  mic: MicSource;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const v = useContext(AppContext);
  if (!v) throw new Error('useApp must be used inside <App>');
  return v;
}
