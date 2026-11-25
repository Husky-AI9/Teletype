import type { ReactNode } from 'react';

/** A molded console plate with screws and a dymo-tape name (Kit Module). */
export function Module({ id, title, hearing, meta, level = 2, as: Tag = 'section', children }: {
  id: string;
  title: string;
  hearing?: boolean;
  meta?: string;
  level?: 2 | 3;
  as?: 'section' | 'article';
  children: ReactNode;
}) {
  const H = level === 2 ? 'h2' : 'h3';
  const headingId = `${id}-h`;
  return (
    <Tag className={hearing ? 'tt-module tt-module--hearing' : 'tt-module'} aria-labelledby={headingId}>
      <H className="tt-module__tab" id={headingId}>{title}</H>
      {meta ? <span className="tt-module__meta">{meta}</span> : null}
      {children}
    </Tag>
  );
}
