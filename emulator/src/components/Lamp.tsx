/**
 * An LED with its state written next to it (Kit Lamp). The word is never
 * optional. Pass `status` for lamps whose changes a person needs to hear.
 */
export function Lamp({ on, warn, label, status, id }: {
  on?: boolean;
  warn?: boolean;
  label: string;
  status?: boolean;
  id?: string;
}) {
  const cls = ['tt-lamp', on ? 'tt-lamp--on' : '', warn ? 'tt-lamp--warn' : ''].filter(Boolean).join(' ');
  return (
    <span className={cls} id={id}>
      <span className="tt-lamp__led" aria-hidden="true" />
      {status ? <span role="status">{label}</span> : <span>{label}</span>}
    </span>
  );
}
