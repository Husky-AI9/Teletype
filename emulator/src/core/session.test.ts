// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { INSTRUCTION } from '../../../server/guard/index.js';
import { FakeClock, silentSink } from './clock';
import { createSession, HINTS, type SessionDeps } from './session';
import { DEFAULT_SETTINGS, type Settings } from './settings';
import { TELETYPE_TEXT, SAM_REPLIES, PHARMACY_LINES, RELAY_ANNOUNCEMENT } from './script';

const SR = 8000;

function setup(overrides: Partial<Settings> = {}, extra: Partial<SessionDeps> = {}) {
  const clock = new FakeClock();
  const dialed: string[] = [];
  const guardEvents: unknown[] = [];
  let settings: Settings = { ...DEFAULT_SETTINGS, wpm: 45, ...overrides };
  const session = createSession({
    clock, sink: silentSink, sampleRate: SR,
    settings: () => settings,
    now: () => new Date(2026, 10, 6, 14, 2),
    onDial: (to) => dialed.push(to),
    guardLog: (e) => guardEvents.push(e),
    ...extra,
  });
  const typeLine = (s: string) => { for (const ch of s) session.type(ch); };
  // Real time runs microtasks between timer ticks; do the same here.
  const run = async (seconds: number) => {
    for (let ms = 0; ms < seconds * 1000; ms += 50) {
      clock.advance(Math.min(50, seconds * 1000 - ms));
      for (let i = 0; i < 20; i++) await Promise.resolve(); // let pending promise chains settle
    }
  };
  const tapeTexts = () => session.getState().tape.map(l => `${l.speaker}|${l.text}`);
  return { clock, session, dialed, guardEvents, typeLine, run, tapeTexts, setSettings: (s: Partial<Settings>) => { settings = { ...settings, ...s }; } };
}

describe('session: typing and the line', () => {
  it('typed characters print only after they are decoded from the line (Req 5.3)', async () => {
    const { session, typeLine, run } = setup();
    typeLine('HI');
    expect(session.getState().tape).toEqual([]);
    expect(session.getState().turn.lcd).toBe('HI');
    await run(2);
    expect(session.getState().tape.map(l => [l.speaker, l.text, l.complete])).toEqual([['YOU', 'HI', false]]);
  });

  it('the LCD shows the last 20 characters of the turn, uppercase (Req 5.5)', async () => {
    const { session, typeLine } = setup();
    typeLine('abcdefghijklmnopqrstuvwxyz');
    expect(session.getState().turn.lcd).toBe('GHIJKLMNOPQRSTUVWXYZ');
  });

  it('an unknown turn gets the TRY reply over the line, after the decoded turn (Req 6.10, 6.11)', async () => {
    const { session, typeLine, run, tapeTexts } = setup();
    typeLine('HELLO THERE');
    session.endTurn();
    await run(20);
    expect(tapeTexts()).toEqual(['YOU|HELLO THERE GA', `TELETYPE|${TELETYPE_TEXT.unknown}`]);
    expect(session.getState().tape.every(l => l.complete)).toBe(true);
  });

  it('Backspace unsends nothing and explains why (Req 5.10)', async () => {
    const { session, typeLine } = setup();
    typeLine('AB');
    session.backspace();
    expect(session.getState().turn.lcd).toBe('AB');
    expect(session.getState().turn.hint).toBe("A TTY can't unsend. Type XXXX to mark a mistake.");
  });

  it('a character with no TTY form is sent as ? and the hint says so (Req 5.9)', async () => {
    const { session, typeLine } = setup();
    typeLine('A@');
    expect(session.getState().turn.lcd).toBe('A?');
    expect(session.getState().turn.hint).toBe("That key isn't on a TTY. It was sent as ?");
  });

  it('on-screen keys follow the FIGS latch; S in figures (BELL) sends nothing and says so (Req 5.6)', async () => {
    const { session } = setup();
    session.toggleFigs();
    expect(session.getState().turn.figs).toBe(true);
    session.key('Q'); session.key('D'); session.key('J');
    expect(session.getState().turn.lcd).toBe("1$'");
    session.key('S');
    expect(session.getState().turn.lcd).toBe("1$'");
    expect(session.getState().turn.hint).toBe('BELL rings the other machine. It is not sent in this demo.');
    session.toggleFigs();
    session.key('S');
    expect(session.getState().turn.lcd).toBe("1$'S");
  });

  it('Try these types the command as one burst and ends the turn (Req 5.8)', async () => {
    const { session, run, tapeTexts } = setup();
    session.tryThis('MORE GA');
    await run(20);
    expect(tapeTexts()).toEqual(['YOU|MORE GA', `TELETYPE|${TELETYPE_TEXT.more}`]);
  });

  it('the turn lamp says whose turn it is, and typing waits while the other side prints (Req 5.4)', async () => {
    const { session, typeLine, run, tapeTexts } = setup();
    session.samSends('HELLO GRAN');
    await run(0.5);
    expect(session.getState().lamps.turn).toBe('theirs');
    typeLine('OK');
    session.endTurn();
    await run(30);
    expect(tapeTexts()).toEqual(['SAM · SMS|HELLO GRAN GA', 'YOU|OK GA', `TELETYPE|${TELETYPE_TEXT.unknown}`]);
    expect(session.getState().lamps.turn).toBe('yours');
  });
});

describe('session: commands', () => {
  it('TO SAM sends to the thread and CRT, prints SENT TO SAM GA, then Sam replies (Req 6.2)', async () => {
    const { session, typeLine, run, tapeTexts } = setup();
    typeLine('TO SAM HI ITS GRANDMA');
    session.endTurn();
    await run(40);
    const s = session.getState();
    expect(s.thread.map(m => [m.from, m.text])).toEqual([['gran', 'HI ITS GRANDMA'], ['sam', SAM_REPLIES[0]]]);
    expect(s.crt.map(c => [c.kind, c.meta, c.body])).toEqual([
      ['out', 'SMS to Sam · 14:02', 'HI ITS GRANDMA'],
      ['in', 'SMS from Sam · 14:02', SAM_REPLIES[0]],
    ]);
    expect(tapeTexts()).toEqual([
      'YOU|TO SAM HI ITS GRANDMA GA',
      `TELETYPE|${TELETYPE_TEXT.sentToSam}`,
      `SAM · SMS|${SAM_REPLIES[0].toUpperCase()} GA`,
    ]);
  });

  it('CALL PHARMACY goes through placeCall, announces the relay first, then the pharmacy speaks (Req 6.4)', async () => {
    const { session, typeLine, run, dialed, tapeTexts } = setup();
    typeLine('CALL PHARMACY');
    session.endTurn();
    await run(40);
    const s = session.getState();
    expect(dialed).toEqual(['+1 555 555 0190']);
    expect(s.lamps.call).toBe('voice');
    expect(s.crt.map(c => c.body)).toEqual([
      'Calling Main Street Pharmacy ***-***-0190.',
      `Relay announced: "${RELAY_ANNOUNCEMENT}"`,
      PHARMACY_LINES[0],
    ]);
    expect(tapeTexts()).toEqual([
      'YOU|CALL PHARMACY GA',
      `RELAY|${TELETYPE_TEXT.callingPharmacy}`,
      `PHARMACY · VOICE|${PHARMACY_LINES[0].toUpperCase()} GA`,
    ]);

    typeLine('MY REFILL Q');
    session.endTurn();
    await run(40);
    const t = session.getState();
    expect(t.crt.slice(3).map(c => [c.kind, c.body])).toEqual([
      ['out', 'My refill?'],
      ['in', PHARMACY_LINES[1]],
    ]);
    expect(t.tape.at(-1)?.text).toBe('YOUR REFILL IS READY FOR PICKUP AFTER THREE (?). GA');

    session.sk();
    await run(20);
    expect(session.getState().lamps.call).toBe('none');
    expect(session.getState().crt.at(-1)?.body).toBe('Call ended.');
    expect(tapeTexts().at(-1)).toBe(`TELETYPE|${TELETYPE_TEXT.goodbye}`);
  });

  it('CALL to anyone else places no call and says the demo calls the pharmacy (Req 6.6)', async () => {
    const { session, typeLine, run, dialed, tapeTexts } = setup();
    typeLine('CALL SAM');
    session.endTurn();
    await run(20);
    expect(dialed).toEqual(['+1 555 555 1234']); // reached the demo transport, which only calls the pharmacy
    expect(session.getState().lamps.call).toBe('none');
    expect(tapeTexts().at(-1)).toBe(`TELETYPE|${TELETYPE_TEXT.callOnlyPharmacy}`);
  });
});

describe('session: emergency (Req 7)', () => {
  it('CALL 911: instruction at once in large print, banner, No call placed, nothing dialed', async () => {
    const { session, typeLine, run, dialed, guardEvents } = setup();
    typeLine('CALL 911');
    session.endTurn();
    const s = session.getState();
    expect(s.banner).toBe(true);
    expect(s.tape.find(l => l.text === INSTRUCTION)).toMatchObject({ speaker: 'TELETYPE', large: true, complete: true });
    expect(s.lamps.call).toBe('refused');
    expect(s.crt.at(-1)?.body).toBe('Guard fired 14:02. No call placed. Message text is not logged.');
    await run(20);
    expect(dialed).toEqual([]);
    expect(session.getState().tape.filter(l => l.text === INSTRUCTION)).toHaveLength(1);
    expect(JSON.stringify(guardEvents)).not.toMatch(/911|CALL/);
  });

  it('the instruction prints ahead of text still being printed', async () => {
    const { session, typeLine, run } = setup({ wpm: 10 });
    session.samSends('A LONG MESSAGE FROM SAM');
    await run(3);
    typeLine('I FELL');
    session.endTurn();
    const texts = session.getState().tape.map(l => l.text);
    expect(texts.at(-1)).toBe(INSTRUCTION);
    await run(60);
    const done = session.getState().tape.map(l => `${l.speaker}|${l.text}`);
    expect(done[0].startsWith('SAM · SMS|A')).toBe(true);
    expect(done[1]).toBe(`TELETYPE|${INSTRUCTION}`);
    expect(done.join('\n')).toContain('YOU|I FELL GA');
  });

  it('HELP GA prints the instruction first, then the command list (Req 6.7)', async () => {
    const { session, typeLine, run, tapeTexts } = setup();
    typeLine('HELP');
    session.endTurn();
    await run(30);
    const t = tapeTexts();
    expect(t.indexOf(`TELETYPE|${INSTRUCTION}`)).toBeLessThan(t.indexOf(`TELETYPE|${TELETYPE_TEXT.help}`));
  });

  it('a TO SAM message with emergency language prints the instruction and still sends (Req 7.6)', async () => {
    const { session, typeLine, run } = setup();
    typeLine('TO SAM I FELL');
    session.endTurn();
    expect(session.getState().banner).toBe(true);
    await run(10);
    expect(session.getState().thread.map(m => m.text)).toContain('I FELL');
  });

  it('the banner stays until the person types again, never on a timer (Req 7.5)', async () => {
    const { session, typeLine, run } = setup();
    typeLine('HELP');
    session.endTurn();
    await run(120);
    expect(session.getState().banner).toBe(true);
    session.type('A');
    expect(session.getState().banner).toBe(false);
  });

  it("Sam's texts are not screened by the guard (Req 10.2)", async () => {
    const { session, run, guardEvents } = setup();
    session.samSends('Call me if you need help');
    await run(20);
    expect(session.getState().banner).toBe(false);
    expect(guardEvents).toEqual([]);
    expect(session.getState().tape[0].text).toBe('CALL ME IF YOU NEED HELP GA');
  });

  it("an emoji in Sam's text prints as one ?, and the thread keeps the original (Req 8.3)", async () => {
    const { session, run } = setup({ wpm: 45 });
    session.samSends('Love you ❤️ 👍🏽');
    await run(10);
    expect(session.getState().tape[0].text).toBe('LOVE YOU ? ? GA');
    expect(session.getState().thread[0].text).toBe('Love you ❤️ 👍🏽');
  });
});

describe('session: typed text that is not one key press', () => {
  it('a typed emoji is one ? on the LCD and the tape, with the hint (Req 5.9)', async () => {
    const { session, run } = setup();
    session.type('❤️');
    expect(session.getState().turn.lcd).toBe('?');
    expect(session.getState().turn.hint).toBe(HINTS.replaced);
    session.type('a');
    session.endTurn();
    await run(3);
    expect(session.getState().tape[0].text).toBe('?A GA');
  });

  it('typeText sends each grapheme exactly as single key presses would', async () => {
    const a = setup();
    const b = setup();
    a.session.typeText('Hi ❤️ there');
    for (const g of ['H', 'i', ' ', '❤️', ' ', 't', 'h', 'e', 'r', 'e']) b.session.type(g);
    expect(a.session.getState().turn).toEqual(b.session.getState().turn);
    a.session.endTurn(); b.session.endTurn();
    await a.run(4); await b.run(4);
    expect(a.tapeTexts()).toEqual(b.tapeTexts());
  });

  it('typeText ends the turn at a line break, like Enter', async () => {
    const { session, run, tapeTexts } = setup();
    session.typeText('OK\n');
    await run(3);
    expect(tapeTexts()[0]).toBe('YOU|OK GA');
  });
});

describe('session: lamps, meters and settings', () => {
  it('carrier lamp follows the demodulator; CONF is measured, and absent without carrier (Req 9)', async () => {
    const { session, run } = setup();
    expect(session.getState().lamps.carrier).toBe(false);
    expect(session.getState().meters.confidence).toBeNull();
    session.samSends('HELLO');
    await run(1);
    const s = session.getState();
    expect(s.lamps.carrier).toBe(true);
    expect(s.meters.confidence).toBeGreaterThan(0.5);
    expect(s.meters.confidence).toBeLessThanOrEqual(1);
    expect(s.meters.staticLevel).toBeGreaterThanOrEqual(0);
    expect(s.meters.staticLevel).toBeLessThan(0.5);
    await run(20);
    expect(session.getState().lamps.carrier).toBe(false);
    expect(session.getState().meters.confidence).toBeNull();
    expect(session.getState().meters.staticLevel).toBe(0);
  });

  it('incoming text is paced at the current print speed (Req 8.1)', async () => {
    const { session, run, setSettings } = setup();
    setSettings({ wpm: 10 });
    session.samSends('ABCDE');
    await run(4);
    // At 10 wpm a character takes 1.2 s: after 4 s (including lead-in) only a few have printed.
    expect(session.getState().tape[0].text.length).toBeLessThan(4);
  });

  it('subscribers hear about changes', async () => {
    const { session } = setup();
    let calls = 0;
    const off = session.subscribe(() => { calls++; });
    session.type('A');
    off();
    session.type('B');
    expect(calls).toBe(1);
  });
});
