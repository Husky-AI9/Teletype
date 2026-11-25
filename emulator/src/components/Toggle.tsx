/** A two-position switch with its state written beside it (Kit Toggle). */
export function Toggle({ name, checked, onChange }: {
  name: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button type="button" className="tt-toggle" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
      <span className="tt-toggle__body" aria-hidden="true" />
      <span className="tt-toggle__text">
        <span className="tt-toggle__name">{name}</span>
        <span className="tt-toggle__state">{checked ? 'ON' : 'OFF'}</span>
      </span>
    </button>
  );
}
