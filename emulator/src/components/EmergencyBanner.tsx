import { INSTRUCTION } from '../../../server/guard/index.js';

/**
 * The never-911 instruction (Kit EmergencyBanner). Fixed text, role="alert",
 * alarm colours in every theme, and no effects of any kind.
 */
export function EmergencyBanner() {
  return (
    <div className="tt-emergency" role="alert">
      <span className="tt-emergency__mark" aria-hidden="true">911</span>
      <div>
        <div className="tt-emergency__text">{INSTRUCTION}</div>
        <div className="tt-emergency__sub">
          Teletype never places or relays emergency calls. 911 centers answer TTY calls directly.
        </div>
      </div>
    </div>
  );
}
