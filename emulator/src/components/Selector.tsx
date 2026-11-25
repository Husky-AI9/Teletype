export interface SelectorOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

/** The rotary option selector, as a native radio group (Kit Selector). */
export function Selector<T extends string>({ legend, name, options, value, onChange }: {
  legend: string;
  name: string;
  options: readonly SelectorOption<T>[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <fieldset className="tt-selector">
      <legend>{legend}</legend>
      {options.map((o) => (
        <label key={o.value} className="tt-selector__opt">
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
          />
          <span className="tt-selector__led" aria-hidden="true" />
          <span className="tt-selector__name">{o.label}</span>
          {o.hint ? <span className="tt-selector__hint">{o.hint}</span> : null}
        </label>
      ))}
    </fieldset>
  );
}
