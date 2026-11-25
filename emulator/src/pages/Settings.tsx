// Settings (Req 2, 8.2, 12): every display and pacing choice, applied at once and
// saved in this browser. The print speed is the same setting as on the TTY page.
import { useApp } from '../context';
import { CONTACTS, RELAY_ANNOUNCEMENT, maskNumber } from '../core/script';
import { Chip } from '../components/Chip';
import { Fader } from '../components/Fader';
import { Module } from '../components/Module';
import { Selector } from '../components/Selector';
import { Toggle } from '../components/Toggle';

const THEMES = [
  { value: 'auto', label: 'Match my device', hint: 'Dark or light' },
  { value: 'dark', label: 'Dark', hint: 'Black plastic' },
  { value: 'light', label: 'Light', hint: 'Beige plastic' },
  { value: 'contrast', label: 'High contrast', hint: 'Strongest text contrast' },
] as const;

const PRINT = [
  { value: 'classic', label: 'Classic', hint: 'Impact printer' },
  { value: 'clear', label: 'Clear', hint: 'Easier to read' },
] as const;

const PROFILES = [
  { value: 'standard', label: 'Standard', hint: 'Steady speed' },
  { value: 'braille', label: 'Braille', hint: '15 wpm, pauses at sentence ends' },
] as const;

export function SettingsPage() {
  const { settings, update } = useApp();
  return (
    <>
      <div className="section__head">
        <h1 className="h2" id="page-h" tabIndex={-1}>Settings</h1>
        <p className="muted">Changes apply right away, on this device.</p>
      </div>
      <div className="set-grid">
        <Module id="set-display" title="Display">
          <div className="tt-stack">
            <Selector legend="Finish" name="theme" options={THEMES} value={settings.theme} onChange={(theme) => update({ theme })} />
            <Selector legend="Print style" name="print" options={PRINT} value={settings.print} onChange={(print) => update({ print })} />
            <div className="tt-row set-toggles">
              <Toggle name="Large print" checked={settings.large} onChange={(large) => update({ large })} />
              <Toggle name="Printing animation" checked={settings.motion} onChange={(motion) => update({ motion })} />
            </div>
          </div>
        </Module>

        <Module id="set-pacing" title="Pacing">
          <div className="tt-stack">
            <Fader
              id="wpm-set"
              label="Print speed"
              min={10}
              max={45}
              value={settings.wpm}
              unit="WPM"
              scale={['10', 'BRAILLE 15', '30', '45']}
              help="How fast text prints on the paper. Nothing is skipped at any speed."
              onChange={(wpm) => update({ wpm })}
            />
            <Selector legend="Reading profile" name="profile" options={PROFILES} value={settings.profile} onChange={(profile) => update({ profile })} />
            <Toggle name="Audible tones" checked={settings.tones} onChange={(tones) => update({ tones })} />
          </div>
        </Module>

        <Module id="set-contacts" title="Trusted contacts" hearing>
          <p className="muted">Only these people can text Grandma, and she can only text them.</p>
          <ul className="set-list">
            {CONTACTS.map((c) => (
              <li key={c.name}>
                <span>
                  <b>{c.name}</b>
                  <span className="set-sub">{c.label} · {maskNumber(c.number)}</span>
                </span>
                <Chip>{c.can === 'texts' ? 'Texts' : 'Calls'}</Chip>
              </li>
            ))}
          </ul>
          <p className="muted set-note">Adding contacts is turned off in this demo.</p>
        </Module>

        <Module id="set-privacy" title="Privacy">
          <ul className="set-notes">
            <li>Call audio is never recorded.</li>
            <li>Waiting messages are encrypted and deleted after 7 days.</li>
            <li>Phone numbers are masked everywhere on this site, including your contact list.</li>
            <li>Every relayed call starts with: "{RELAY_ANNOUNCEMENT}"</li>
          </ul>
          <Chip>Prototype · not FCC certified</Chip>
        </Module>
      </div>
    </>
  );
}
