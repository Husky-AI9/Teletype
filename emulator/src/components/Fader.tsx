/** A console fader on a native range input (Kit Fader). */
export function Fader({ id, label, min, max, step = 1, value, unit, help, scale, onChange }: {
  id: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  unit: string;
  help?: string;
  /** Scale marks shown under the track (decorative; the readout carries the value). */
  scale?: readonly string[];
  onChange: (next: number) => void;
}) {
  const helpId = help ? `${id}-help` : undefined;
  return (
    <div className="tt-fader">
      <div className="tt-fader__head">
        <label className="tt-fader__label" htmlFor={id}>{label}</label>
        <output className="tt-fader__readout" htmlFor={id}>{`${value} ${unit}`}</output>
      </div>
      <input
        type="range"
        id={id}
        min={min}
        max={max}
        step={step}
        value={value}
        aria-describedby={helpId}
        aria-valuetext={`${value} ${unit}`}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
      />
      {scale ? (
        <div className="tt-fader__scale" aria-hidden="true">
          {scale.map((s) => <span key={s}>{s}</span>)}
        </div>
      ) : null}
      {help ? <p className="tt-fader__help" id={helpId}>{help}</p> : null}
    </div>
  );
}
