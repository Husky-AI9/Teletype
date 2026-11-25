import type { CrtLine } from '../core/session';

/** Hearing-world lines, verbatim (Kit Transcript). */
export function Transcript({ lines }: { lines: readonly CrtLine[] }) {
  return (
    <div className="tt-transcript">
      {lines.map((l, i) => (
        <div key={i} className={`tt-line tt-line--${l.kind}`}>
          {l.meta ? <span className="tt-line__meta">{l.meta}</span> : null}
          <span className="tt-line__body">{l.body}</span>
        </div>
      ))}
    </div>
  );
}
