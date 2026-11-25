// Text as Sam (Req 10): the family's side. Sam's texts go onto Grandma's line
// verbatim and are not screened; the guard screens only what the TTY user sends.
import { useState } from 'react';
import { useApp } from '../context';
import { useSessionState } from '../hooks';
import { Chip } from '../components/Chip';
import { DymoLabel } from '../components/DymoLabel';
import { PaperTape } from '../components/PaperTape';

export function Sam() {
  const { session, settings } = useApp();
  const s = useSessionState(session);
  const [draft, setDraft] = useState("See you Sunday! I'll bring the pie.");

  return (
    <>
      <div className="emu__intro">
        <div>
          <h1 className="h2" id="page-h" tabIndex={-1}>You are Sam. Text your grandmother.</h1>
          <p>Family members use their normal phone. Teletype delivers to the TTY, and only from people on Grandma's contact list.</p>
        </div>
        <Chip tone="hearing">Sam · on Grandma's list</Chip>
      </div>
      <div className="sam">
        <section className="phone" aria-label="Sam's phone">
          <div className="phone__screen">
            <div className="phone__top">
              <b>Grandma (TTY)</b>
              <span>via Teletype · texts print on her paper</span>
            </div>
            <div className="thread" role="log" aria-live="polite" aria-label="Messages with Grandma" tabIndex={0}>
              {s.thread.map((m, i) => (
                <div key={i} className={`bub ${m.from === 'sam' ? 'bub--out' : 'bub--in'}`}>
                  <span>{m.text}</span>
                  <small>{m.from === 'sam' ? 'You' : 'Grandma'} · {m.at}</small>
                </div>
              ))}
            </div>
            <form
              className="compose"
              onSubmit={(e) => {
                e.preventDefault();
                if (!draft.trim()) return;
                session.samSends(draft);
                setDraft('');
              }}
            >
              <label className="tt-sr" htmlFor="sam-msg">Message to Grandma</label>
              <input id="sam-msg" placeholder="Text message" autoComplete="off" value={draft} onChange={(e) => setDraft(e.currentTarget.value)} />
              <button type="submit">Send</button>
            </form>
          </div>
        </section>
        <section className="mirror" aria-labelledby="mirror-h">
          <DymoLabel as="h2" id="mirror-h">What Grandma's TTY prints</DymoLabel>
          <PaperTape lines={s.tape} label="Grandma's paper" clear={settings.print === 'clear'} large={settings.large} id="mirror-paper" />
          <p className="muted">
            Your words print exactly as you wrote them, in capitals, at the speed she reads. Emoji and symbols her TTY
            can't print are replaced with <b className="cmd">?</b>. <a href="#tty">Switch to Grandma's TTY</a> to reply as her.
          </p>
        </section>
      </div>
    </>
  );
}
