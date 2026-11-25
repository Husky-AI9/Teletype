// Home (Req 3): what Teletype is, who it is for, and how to try it.
// Every tape, meter and screen here is a static example and is captioned so.
// No numbers that were not measured.
import type { ReactNode } from 'react';
import { INSTRUCTION } from '../../../server/guard/index.js';
import { Chip } from '../components/Chip';
import { DymoLabel } from '../components/DymoLabel';
import { KeyLink } from '../components/KeyCap';

function Example({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <figure className="example">
      <figcaption className="example-label muted">{caption}</figcaption>
      {children}
    </figure>
  );
}

function TapeLine({ who, you, text }: { who: string; you?: boolean; text: string }) {
  return (
    <span className={`tt-tape__line ${you ? 'tt-tape__line--you' : 'tt-tape__line--them'}`}>
      <span className="tt-tape__who">{who}</span>{text} <span className="tt-tape__ga">GA</span>
    </span>
  );
}

function LadderColumn({ lit, label }: { lit: number; label: string }) {
  return (
    <div className="tt-ladder__col">
      <div className="tt-ladder__cells">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className={`tt-ladder__cell${i >= 6 - lit ? ' tt-ladder__cell--on' : ''}`} />
        ))}
      </div>
      <span className="tt-ladder__label">{label}</span>
    </div>
  );
}

export function Home() {
  return (
    <>
      <section className="hero">
        <div>
          <DymoLabel className="eyebrow">Kiroween 2026 · Resurrection</DymoLabel>
          <h1 className="h1" id="page-h" tabIndex={-1}>Back from the dead: the text telephone.</h1>
          <p className="lede">
            Teletype keeps a 1960s TTY connected in 2026. Type <b>TO SAM HI GA</b> and Sam gets a text.
            Type <b>CALL PHARMACY GA</b> and an AI relay places the voice call. No smartphone, no human operator.
          </p>
          <div className="cta">
            <KeyLink variant="ga" href="#tty" legend="Works in this browser">Try the TTY</KeyLink>
            <KeyLink variant="wide" href="#sam" legend="The family's side">Text Grandma as Sam</KeyLink>
          </div>
        </div>
        <Example caption="Example: a TTY printing a text from Sam">
          <div className="tt-device" aria-hidden="true">
            <div className="tt-device__head">
              <span className="tt-badge">Teletype <small>TT-45</small></span>
              <div className="tt-coupler">
                <span className="tt-coupler__cup" /><span className="tt-coupler__cup" />
                <span className="tt-coupler__label">Acoustic coupler</span>
              </div>
            </div>
            <div className="tt-tape example-tape">
              <div className="tt-tape__paper">
                <TapeLine who="YOU" you text="TO SAM HI ITS GRANDMA" />
                <TapeLine who="SAM · SMS" text="HI GRAN! COMING SUNDAY?" />
              </div>
            </div>
            <div className="tt-lcd">
              <span className="tt-lcd__ghost">88888888888888888</span>
              <span className="tt-lcd__text">SEE YOU THEN GA</span>
            </div>
            <div className="tt-grille" />
          </div>
        </Example>
      </section>

      <section className="section" aria-labelledby="steps-h">
        <div className="section__head">
          <h2 className="h2" id="steps-h">How a conversation goes</h2>
          <p className="muted">Nobody installs anything. The TTY stays a TTY, and family keeps using their phones.</p>
        </div>
        <ol className="steps">
          <li className="step">
            <span className="step__n" aria-hidden="true">01</span>
            <h3>Grandma types on her TTY</h3>
            <p>Real tones go down a real phone line, the same way they have since the 1960s.</p>
            <Example caption="Example tape">
              <div className="tt-tape example-tape">
                <div className="tt-tape__paper"><TapeLine who="YOU" you text="TO SAM HI" /></div>
              </div>
            </Example>
          </li>
          <li className="step">
            <span className="step__n" aria-hidden="true">02</span>
            <h3>Teletype listens and bridges</h3>
            <p>It decodes the Baudot tones, checks for emergencies first, then sends a text or places a voice call.</p>
            <Example caption="Example meter, not a measurement">
              <div className="tt-ladder" aria-hidden="true">
                <LadderColumn lit={4} label="1400 HZ" />
                <LadderColumn lit={2} label="1800 HZ" />
              </div>
            </Example>
          </li>
          <li className="step">
            <span className="step__n" aria-hidden="true">03</span>
            <h3>Sam replies from any phone</h3>
            <p>His reply prints on Grandma's paper, word for word, at her reading speed.</p>
            <Example caption="Example screen">
              <div className="tt-crt">
                <div className="tt-crt__screen">
                  <div className="tt-transcript">
                    <div className="tt-line tt-line--in">
                      <span className="tt-line__meta">SMS from Sam</span>
                      <span className="tt-line__body">Hi Gran! Coming Sunday?</span>
                    </div>
                  </div>
                </div>
              </div>
            </Example>
          </li>
        </ol>
      </section>

      <section className="section" aria-labelledby="who-h">
        <div className="section__head">
          <h2 className="h2" id="who-h">Who it's for</h2>
          <p className="muted">The people who never switched, and the people they call.</p>
        </div>
        <ul className="who">
          <li><b>DEAFBLIND READERS</b>Output paced for Braille TTYs, as slow as 10 words a minute, with pauses at sentence ends.</li>
          <li><b>DEAF SENIORS</b>Keep the machine they know. No app, no smartphone, no new habits.</li>
          <li><b>RURAL USERS</b>Works over an ordinary phone line, with no internet at home.</li>
          <li><b>ANYONE IN AN OUTAGE</b>A battery-backed TTY may be the only phone that still works.</li>
        </ul>
      </section>

      <section className="section safe" aria-label="Safety">
        <span className="safe__mark" aria-hidden="true">911</span>
        <div>
          <p>
            <b>Teletype never places or relays emergency calls.</b> If you type anything urgent it prints
            "{INSTRUCTION}" right away. 911 centers answer TTY calls directly.{' '}
            <a href="#how">How Teletype stays safe</a>
          </p>
          <Chip>Prototype · not FCC certified</Chip>
        </div>
      </section>
    </>
  );
}
