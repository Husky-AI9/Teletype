import type { ReactNode } from 'react';

/** A short uppercase status tag (Kit Chip). */
export function Chip({ tone, children, className }: {
  tone?: 'live' | 'signal' | 'hearing' | 'solid';
  children: ReactNode;
  className?: string;
}) {
  const cls = ['tt-chip', tone ? `tt-chip--${tone}` : '', className ?? ''].filter(Boolean).join(' ');
  return <span className={cls}>{children}</span>;
}
