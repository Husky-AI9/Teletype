import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { CrtLine } from '../core/session';
import { Transcript } from './Transcript';

/** The hearing world's terminal (Kit CrtScreen). The screen is a fixed-height log. */
export function CrtScreen({ lines, base }: { lines: readonly CrtLine[]; base: ReactNode }) {
  const screen = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = screen.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);
  return (
    <section className="tt-crt" aria-label="Hearing world">
      <div className="tt-crt__screen" ref={screen} role="log" aria-live="polite" aria-label="Hearing world screen" tabIndex={0}>
        <Transcript lines={lines} />
      </div>
      <div className="tt-crt__base">{base}</div>
    </section>
  );
}
