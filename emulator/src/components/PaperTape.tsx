import { useLayoutEffect, useRef } from 'react';
import { decorate, type TapeLine } from '../core/tape';

function lineClass(line: TapeLine): string {
  const side = line.speaker === 'YOU' ? ' tt-tape__line--you' : line.speaker === 'TELETYPE' ? '' : ' tt-tape__line--them';
  return `tt-tape__line${side}${line.large ? ' tape-line--large' : ''}`;
}

function Line({ line, printing }: { line: TapeLine; printing?: boolean }) {
  const parts = decorate(line.text);
  return (
    <span className={lineClass(line)}>
      <span className="tt-tape__who">{line.speaker}</span>
      {parts.map((p, i) => {
        if (p.kind === 'ga') return <span key={i} className="tt-tape__ga">{p.text}</span>;
        if (p.kind === 'ghost') return <span key={i} className="tt-tape__ghost">{p.text}</span>;
        if (p.kind === 'uncertain') return <span key={i} className="tt-tape__uncertain">{p.text}</span>;
        return <span key={i}>{p.text}</span>;
      })}
      {printing ? <span className="tt-tape__cursor" aria-hidden="true" /> : null}
    </span>
  );
}

/**
 * The paper (Kit PaperTape). Finished lines go into a polite log, so screen
 * readers and Braille displays get whole lines. The line still printing is shown
 * but hidden from the log until it is finished (design.md, Decision 5).
 * The window keeps the newest line in view unless the reader has scrolled up.
 */
export function PaperTape({ lines, label, clear, large, id }: {
  lines: readonly TapeLine[];
  label: string;
  clear?: boolean;
  large?: boolean;
  id?: string;
}) {
  const paper = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const done = lines.filter((l) => l.complete);
  // Up to two lines print at once: the loopback line and the microphone (Listen mode).
  const printing = lines.filter((l) => !l.complete);

  useLayoutEffect(() => {
    const el = paper.current;
    if (el && stuck.current) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const cls = ['tt-tape', clear ? 'tt-tape--clear' : '', large ? 'tt-tape--large' : ''].filter(Boolean).join(' ');
  return (
    <div className={cls}>
      <div
        className="tt-tape__paper"
        id={id}
        ref={paper}
        tabIndex={0}
        role="region"
        aria-label={`${label} (scroll)`}
        onScroll={(e) => {
          const el = e.currentTarget;
          stuck.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 8;
        }}
      >
        <div role="log" aria-live="polite" aria-label={label}>
          {done.map((l) => <Line key={l.id} line={l} />)}
        </div>
        {printing.length > 0 ? (
          <div aria-hidden="true">
            {printing.map((l) => <Line key={l.id} line={l} printing />)}
          </div>
        ) : null}
      </div>
    </div>
  );
}
