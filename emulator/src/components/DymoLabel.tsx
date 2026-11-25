import type { ReactNode } from 'react';

/** Embossed label-maker tape: names hardware in two or three words (Kit DymoLabel). */
export function DymoLabel({ hearing, as: Tag = 'span', id, className, children }: {
  hearing?: boolean;
  as?: 'span' | 'h2' | 'h3';
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  const cls = ['tt-dymo', hearing ? 'tt-dymo--hearing' : '', className ?? ''].filter(Boolean).join(' ');
  return <Tag id={id} className={cls}>{children}</Tag>;
}
