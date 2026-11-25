import type { ReactNode } from 'react';

type Variant = 'ga' | 'sk' | 'wide' | 'named';

function classes(variant?: Variant, extra?: string) {
  return ['tt-key', variant ? `tt-key--${variant}` : '', extra ?? ''].filter(Boolean).join(' ');
}

/**
 * A raised hardware key (Kit KeyCap). A button, so Tab, Enter and Space work.
 * Latching keys pass `pressed`, which sets aria-pressed (state is never colour alone).
 */
export function KeyCap({ variant, legend, pressed, onPress, label, className, children }: {
  variant?: Variant;
  legend?: string;
  pressed?: boolean;
  onPress: () => void;
  /** Accessible name when the visible text is a symbol. */
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={classes(variant, className)}
      aria-pressed={pressed === undefined ? undefined : pressed}
      aria-label={label}
      onClick={onPress}
    >
      {children}
      {legend ? <>{' '}<span className="tt-key__legend">{legend}</span></> : null}
    </button>
  );
}

/** A link styled as a key, for calls to action that change page. */
export function KeyLink({ variant, legend, href, className, children }: {
  variant?: Variant;
  legend?: string;
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a className={classes(variant, className)} href={href}>
      {children}
      {legend ? <>{' '}<span className="tt-key__legend">{legend}</span></> : null}
    </a>
  );
}
