import type { Ref } from 'react';

/**
 * The single-line LCD (Kit LcdDisplay): the last 20 characters typed. The static
 * overlay is driven only by measured signal quality (0 clean, 1 at the limit).
 *
 * With `inputRef`, a transparent text field covers the glass so mobile keyboards,
 * paste and assistive tools have somewhere to type. The field never keeps a
 * value; the page reads its input events and the LCD shows what was sent.
 */
export function LcdDisplay({ text, staticLevel, cursor = true, inputRef, inputLabel, describedBy }: {
  text: string;
  staticLevel: number;
  cursor?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  inputLabel?: string;
  describedBy?: string;
}) {
  const shown = text.slice(-20);
  return (
    <div className="tt-lcd" role="status" aria-label="Display">
      <span className="tt-lcd__ghost" aria-hidden="true">{'8'.repeat(20)}</span>
      <span className="tt-lcd__text">
        {shown}
        {cursor ? <span className="tt-lcd__cursor" aria-hidden="true" /> : null}
      </span>
      <span
        className="tt-lcd__static"
        aria-hidden="true"
        style={{ ['--tt-static' as string]: String(Math.round(staticLevel * 100) / 100) }}
      />
      {inputRef ? (
        <input
          ref={inputRef}
          id="lcd"
          className="lcd-input"
          type="text"
          aria-label={inputLabel}
          aria-describedby={describedBy}
          data-tty-input=""
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
        />
      ) : null}
    </div>
  );
}
