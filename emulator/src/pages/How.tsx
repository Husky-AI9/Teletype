// How it works (Req 11): the signal path and the three promises, each with a
// plain note on what this site only simulates.
import { DymoLabel } from '../components/DymoLabel';
import { Module } from '../components/Module';

const PATH = [
  { tag: 'TTY', title: 'Grandma types', text: 'She presses keys on her TTY, just as she always has.' },
  { tag: 'Code', title: 'Baudot code', text: 'Each key becomes a 5-bit Baudot code. LTRS and FIGS codes switch between letters and figures.' },
  { tag: 'Tones', title: 'FSK tones', text: 'Each bit is a tone: 1400 Hz for mark, 1800 Hz for space, at 45.45 baud.' },
  { tag: 'Line', title: 'Phone line', text: 'Plain G.711 audio, kept uncompressed so the tones survive.' },
  { tag: 'Teletype', title: 'Decode and guard', text: 'Tones become text. The emergency guard runs before anything else.' },
  { tag: 'Bridge', hearing: true, title: 'Text or voice', text: 'An SMS to a trusted contact, or an AI relay call that speaks her words. Replies come back and print word for word, at her pace.' },
] as const;

export function How() {
  return (
    <>
      <div className="section__head">
        <h1 className="h2" id="page-h" tabIndex={-1}>How it works</h1>
        <p className="muted">A TTY talks in 45.45-baud Baudot tones. Teletype is the bridge that understands them.</p>
      </div>

      <h2 className="tt-sr" id="path-h">Signal path</h2>
      <ol className="path" aria-labelledby="path-h">
        {PATH.map((n) => (
          <li className="node" key={n.title}>
            <DymoLabel hearing={'hearing' in n}>{n.tag}</DymoLabel>
            <h3>{n.title}</h3>
            <p>{n.text}</p>
          </li>
        ))}
      </ol>

      <section className="section" aria-labelledby="listen-how-h">
        <div className="section__head">
          <h2 className="h2" id="listen-how-h">Listen mode</h2>
          <p className="muted">
            A real TTY talks through an acoustic coupler: tones out of one speaker, into another microphone. On Try the
            TTY, press Listen and this device's microphone hears tones from another TTY, or from a second device
            running this page, and prints them as HEARD BY MIC. Voice processing is turned off so the tones survive,
            and the audio stays on the device. It is never recorded or sent.
          </p>
        </div>
      </section>

      <section className="section" aria-labelledby="rules-h">
        <div className="section__head"><h2 className="h2" id="rules-h">Three promises</h2></div>
        <div className="rules">
          <Module id="rule-911" title="Never 911" level={3} as="article">
            <p>Teletype never places, relays or transfers an emergency call. Emergency words print the instruction to hang up and dial 911 within a second.</p>
            <p className="muted">911 centers must accept TTY calls directly.</p>
            <p className="muted simulated">Simulated here: the guard is Teletype's real code, running in this browser. No real call can be placed from this site.</p>
          </Module>
          <Module id="rule-verbatim" title="Word for word" level={3} as="article">
            <p>What people say and write prints exactly. Words the speech recognizer is unsure of are marked <b className="cmd">(?)</b>, never guessed.</p>
            <p className="muted">Summaries are off unless you turn them on, and are always labelled.</p>
            <p className="muted simulated">Simulated here: the pharmacy's words are a script, including the marked word. No speech recognizer runs.</p>
          </Module>
          <Module id="rule-private" title="Private" level={3} hearing as="article">
            <p>Calls are never recorded. Only trusted contacts can reach you. Waiting messages are encrypted and deleted after 7 days.</p>
            <p className="muted">Logs keep times and events, never words.</p>
            <p className="muted simulated">Simulated here: nothing leaves this browser. Only your settings are saved, in this browser's storage.</p>
          </Module>
        </div>
      </section>

      <section className="section safe" aria-label="Prototype status">
        <span className="safe__mark" aria-hidden="true">PROTOTYPE</span>
        <p><b>Teletype is a prototype</b>, not an FCC-certified relay service. This site simulates the line; nothing you type here is sent.</p>
      </section>
    </>
  );
}
