/**
 * The LED ladder meter (Kit LedLadder), showing measured values only (Req 9.3).
 * server/modem measures decode confidence; mark, space and SNR are not measured
 * yet, so they show "--" with words and never light.
 */
const CELLS = 10;

function Cells({ level }: { level: number }) {
  // Cells fill from the bottom; the top two light "hot".
  return (
    <span className="tt-ladder__cells" aria-hidden="true">
      {Array.from({ length: CELLS }, (_, i) => {
        const index = CELLS - 1 - i; // 9 at the top
        const on = index < level;
        const cls = on ? (index >= 8 ? 'tt-ladder__cell tt-ladder__cell--hot' : 'tt-ladder__cell tt-ladder__cell--on') : 'tt-ladder__cell';
        return <span key={i} className={cls} />;
      })}
    </span>
  );
}

function Unmeasured({ label }: { label: string }) {
  return (
    <span className="tt-ladder__col">
      <Cells level={0} />
      <span className="tt-ladder__label">{label}</span>
      <span className="tt-ladder__value">--</span>
      <span className="ladder-note">Not measured yet</span>
    </span>
  );
}

export function LedLadder({ confidence }: { confidence: number | null }) {
  const level = confidence === null ? 0 : Math.round(confidence * CELLS);
  const readout = confidence === null ? '--' : confidence.toFixed(2).replace(/^0/, '');
  return (
    <div className="tt-ladder" role="group" aria-label="Line levels">
      <Unmeasured label="MARK" />
      <Unmeasured label="SPACE" />
      <Unmeasured label="SNR" />
      {confidence === null ? (
        <span className="tt-ladder__col">
          <Cells level={0} />
          <span className="tt-ladder__label">CONF</span>
          <span className="tt-ladder__value">--</span>
          <span className="ladder-note">No signal</span>
        </span>
      ) : (
        <span
          className="tt-ladder__col"
          role="meter"
          aria-label="Decode confidence"
          aria-valuemin={0}
          aria-valuemax={1}
          aria-valuenow={Math.round(confidence * 100) / 100}
        >
          <Cells level={level} />
          <span className="tt-ladder__label">CONF</span>
          <span className="tt-ladder__value">{readout}</span>
        </span>
      )}
    </div>
  );
}
