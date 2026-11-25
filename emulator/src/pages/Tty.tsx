// Try the TTY (Req 4, 5, 7, 9): the machine first, the other side beside it.
// Everything shown comes from the session state; nothing here is invented.
import { useEffect, useRef } from 'react';
import { useApp } from '../context';
import { useSessionState } from '../hooks';
import { figureFor } from '../core/session';
import { micErrorMessage, type MicHandle } from '../audio/mic';
import { Chip } from '../components/Chip';
import { CrtScreen } from '../components/CrtScreen';
import { DymoLabel } from '../components/DymoLabel';
import { EmergencyBanner } from '../components/EmergencyBanner';
import { Fader } from '../components/Fader';
import { KeyCap } from '../components/KeyCap';
import { Lamp } from '../components/Lamp';
import { LcdDisplay } from '../components/LcdDisplay';
import { LedLadder } from '../components/LedLadder';
import { PaperTape } from '../components/PaperTape';
import { Toggle } from '../components/Toggle';
import { TtyDevice } from '../components/TtyDevice';

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'] as const;

const TRIES = [
  { command: 'TO SAM HI ITS GRANDMA GA', note: 'Text your grandson. His reply prints here.' },
  { command: 'CALL PHARMACY GA', note: 'An AI relay calls for you and prints what they say.' },
  { command: 'HELP GA', note: 'The command list. Shows the emergency instruction first.' },
  { command: 'SK', note: 'Hang up.' },
] as const;

const CALL_LAMP = {
  none: { label: 'No call', on: false, warn: false },
  voice: { label: 'Voice call', on: true, warn: false },
  refused: { label: 'No call placed', on: false, warn: true },
} as const;

/** The figure legend for a letter key. BELL has no printable glyph. */
function legendFor(letter: string): string {
  const f = figureFor(letter);
  return f === '' || f < ' ' ? 'BEL' : f;
}

/** True when the event belongs to a form control or editable area, not to the TTY. */
function inOtherField(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement) || t.hasAttribute('data-tty-input')) return false;
  return t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT';
}

/** True when the key press belongs to a control, not to the TTY. */
function ownedByControl(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (!t || !(t instanceof HTMLElement)) return false;
  if (t.hasAttribute('data-tty-input')) return false;
  if (t.isContentEditable) return true;
  const tag = t.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if ((e.key === ' ' || e.key === 'Enter') && (tag === 'BUTTON' || tag === 'A' || t.getAttribute('role') === 'switch')) return true;
  return false;
}

const LISTEN_STATUS = {
  off: 'Not listening',
  starting: 'Starting the microphone',
  listening: 'Listening',
} as const;

/**
 * Listen mode (fsk-modem-stream): the microphone as the acoustic coupler. It sits
 * below the device, outside it, so the device keeps its fixed size.
 */
function ListenPanel() {
  const { session, mic } = useApp();
  const { listen } = useSessionState(session);
  const handle = useRef<MicHandle | null>(null);

  const stop = () => {
    handle.current?.stop();
    handle.current = null;
    session.listenStopped(null);
  };
  const start = async () => {
    session.listenStarting();
    try {
      const h = await mic.start((x) => session.micAudio(x));
      handle.current = h;
      session.listenStarted(h.sampleRate);
    } catch (err) {
      session.listenStopped(micErrorMessage(err));
    }
  };
  // Leaving the page stops the microphone.
  useEffect(() => () => {
    if (handle.current) {
      handle.current.stop();
      handle.current = null;
      session.listenStopped(null);
    }
  }, [session]);

  const on = listen.status === 'listening';
  return (
    <section className="listen" aria-labelledby="listen-h">
      <h2 className="tt-sr" id="listen-h">Listen with the microphone</h2>
      <div className="listen__row">
        <Lamp on={on} label={LISTEN_STATUS[listen.status]} status />
        {on ? (
          <button type="button" className="tt-key tt-key--named listen__btn" onClick={stop}>Stop</button>
        ) : (
          <button type="button" className="tt-key tt-key--named listen__btn" onClick={() => void start()} disabled={listen.status === 'starting'}>
            Listen
          </button>
        )}
        <Toggle name="Hear my own tones (test)" checked={listen.hearOwn} onChange={(v) => session.setHearOwn(v)} />
      </div>
      <p className="listen__note">
        Listen hears another TTY, or another device playing TTY tones, through this device's microphone and prints
        what it hears. Audio stays on this device. It is never recorded or sent.
      </p>
      {on && listen.paused ? <p className="listen__note">Paused while this device sends, so it does not print itself.</p> : null}
      <p className="listen__msg" aria-live="polite">{listen.message ?? ''}</p>
    </section>
  );
}

export function Tty() {
  const { session, settings, update, toneStatus } = useApp();
  const s = useSessionState(session);

  // The physical keyboard types straight into the turn while this page is shown (Req 13.2).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (ownedByControl(e)) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        session.endTurn();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        session.backspace();
      } else if (e.key.length === 1) {
        e.preventDefault();
        session.type(e.key);
      }
    };
    // Paste anywhere on the page except another field: each character as a key press.
    const onPaste = (e: ClipboardEvent) => {
      if (inOtherField(e.target)) return;
      const text = e.clipboardData?.getData('text/plain') ?? e.clipboardData?.getData('text') ?? '';
      e.preventDefault();
      if (text) session.typeText(text);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('paste', onPaste);
    };
  }, [session]);

  // The typing field: mobile keyboards and assistive tools send beforeinput or
  // input instead of key presses. Each is routed to the same session calls.
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    const onBeforeInput = (e: InputEvent) => {
      const t = e.inputType;
      if (t === 'insertCompositionText') return; // cannot be cancelled; handled on input
      if (t.startsWith('insert')) {
        e.preventDefault();
        if (t === 'insertLineBreak' || t === 'insertParagraph') session.endTurn();
        else {
          const text = e.data ?? e.dataTransfer?.getData('text/plain') ?? '';
          if (text) session.typeText(text);
        }
      } else if (t.startsWith('delete')) {
        e.preventDefault();
        session.backspace();
      }
    };
    const onInput = () => {
      if (el.value) {
        const text = el.value;
        el.value = '';
        session.typeText(text);
      }
    };
    el.addEventListener('beforeinput', onBeforeInput);
    el.addEventListener('input', onInput);
    return () => {
      el.removeEventListener('beforeinput', onBeforeInput);
      el.removeEventListener('input', onInput);
    };
  }, [session]);

  const call = CALL_LAMP[s.lamps.call];
  const tonesOn = settings.tones && toneStatus !== 'unavailable';

  return (
    <>
      <div className="emu__intro">
        <div>
          <h1 className="h2" id="page-h" tabIndex={-1}>You are Grandma. Type on the TTY.</h1>
          <p id="lcd-help">
            Type on your keyboard or use the keys. Press Enter or <b className="cmd">GA</b> to end your turn.
            Everything Teletype sends or hears shows on the hearing-world screen.
          </p>
        </div>
        <div className="emu__chips">
          <Chip>Demo line · simulated, nothing is really sent</Chip>
          {toneStatus === 'unavailable' ? <Chip>Tones off · no audio</Chip> : null}
        </div>
      </div>

      {/* DOM order is the stacked order below 980px: Try these, the machine, the
          hearing-world screen. Wider, CSS grid areas put the machine on the left. */}
      <div className="emu">
        <section className="emu__tries" aria-labelledby="try-h">
          <DymoLabel as="h2" id="try-h">Try these</DymoLabel>
          <div className="tries">
            {TRIES.map((t) => (
              <button key={t.command} className="try" type="button" onClick={() => session.tryThis(t.command)}>
                <b>{t.command}</b>
                <span>{t.note}</span>
              </button>
            ))}
          </div>
        </section>

        <div className="emu__device">
          <TtyDevice banner={s.banner ? <EmergencyBanner /> : null}>
            <PaperTape lines={s.tape} label="Paper" clear={settings.print === 'clear'} large={settings.large} id="tape-paper" />
            <LcdDisplay
              text={s.turn.lcd}
              staticLevel={s.meters.staticLevel}
              cursor={settings.motion}
              inputRef={field}
              inputLabel="Type here. Press Enter to send."
              describedBy="lcd-help"
            />
            <div className="tt-device__row">
              <div className="lamps">
                <Lamp on={s.lamps.carrier} label={s.lamps.carrier ? 'Carrier' : 'Idle'} />
                <Lamp on={s.lamps.turn === 'yours'} label={s.lamps.turn === 'yours' ? 'Your turn' : 'Their turn'} status />
                <Lamp on={tonesOn} label={tonesOn ? 'Tones on' : 'Tones off'} />
              </div>
              <div className="tt-device__status">
                <LedLadder confidence={s.meters.confidence} />
                <p className="ladder-legend">CONF is decode confidence, measured. MARK, SPACE and SNR are not measured yet.</p>
              </div>
            </div>
            <div className="tt-device__keys" role="group" aria-label="On-screen keyboard">
              <div className="kb">
                {ROWS.map((row, i) => (
                  <div className="kb-row" key={row}>
                    {i === 2 ? (
                      <KeyCap variant="named" pressed={s.turn.figs} onPress={() => session.toggleFigs()}>FIGS</KeyCap>
                    ) : null}
                    {row.split('').map((l) => (
                      <KeyCap key={l} legend={legendFor(l)} onPress={() => session.key(l)}>{l}</KeyCap>
                    ))}
                  </div>
                ))}
                <div className="kb-row">
                  <KeyCap variant="wide" onPress={() => session.type(' ')}>Space</KeyCap>
                  <KeyCap variant="sk" legend="Hang up" onPress={() => session.sk()}>SK</KeyCap>
                  <KeyCap variant="ga" legend="Your turn" onPress={() => session.endTurn()}>GA</KeyCap>
                </div>
              </div>
            </div>
            <div className="tt-device__foot">
              <Fader id="wpm-tty" label="Print speed" min={10} max={45} value={settings.wpm} unit="WPM" onChange={(wpm) => update({ wpm })} />
              <Toggle name="Audible tones" checked={settings.tones} onChange={(tones) => update({ tones })} />
            </div>
          </TtyDevice>
          <p className="tty-hint" aria-live="polite">{s.turn.hint ?? ''}</p>
          <ListenPanel />
        </div>

        <div className="emu__crt">
          <CrtScreen
            lines={s.crt}
            base={(
              <>
                <DymoLabel hearing>Hearing world</DymoLabel>
                <Lamp on={call.on} warn={call.warn} label={call.label} status />
              </>
            )}
          />
        </div>
      </div>
    </>
  );
}
