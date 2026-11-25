import type { EffectiveTheme } from '../core/theme';

const OPTIONS: ReadonlyArray<{ value: EffectiveTheme; label: string }> = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'contrast', label: 'High contrast' },
];

/** Three latching keys for the theme (Kit ThemeSwitch). `value` is the theme in use. */
export function ThemeSwitch({ value, onChange }: { value: EffectiveTheme; onChange: (t: EffectiveTheme) => void }) {
  return (
    <div className="tt-themes" role="group" aria-label="Theme">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          className="tt-themes__btn"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
