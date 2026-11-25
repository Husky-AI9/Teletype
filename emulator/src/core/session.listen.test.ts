// @vitest-environment node
// Listen mode in the session (fsk-modem-stream Requirements 2–4).
import { describe, it, expect } from 'vitest';
import { INSTRUCTION } from '../../../server/guard/index.js';
import { encodeText, modulate } from '../../../server/modem/index.js';
import { FakeClock, silentSink } from './clock';
import { createSession, LISTEN_MESSAGES } from './session';
import { DEFAULT_SETTINGS } from './settings';

const MIC_RATE = 48000;

/** What another TTY would play: tones for `text` at the microphone's rate, then a short silence. */
function heard(text: string): Float32Array {
  const tones = modulate(encodeText(text).codes, { sampleRate: MIC_RATE, leadInMs: 200 });
  const out = new Float32Array(tones.length + MIC_RATE / 2);
  out.set(tones);
  return out;
}

function setup() {
  const clock = new FakeClock();
  const dialed: string[] = [];
  const session = createSession({
    clock, sink: silentSink, sampleRate: 8000,
    settings: () => ({ ...DEFAULT_SETTINGS, wpm: 45 }),
    now: () => new Date(2026, 10, 7, 9, 30),
    onDial: (to) => dialed.push(to),
  });
  const run = async (seconds: number) => {
    for (let ms = 0; ms < seconds * 1000; ms += 50) {
      clock.advance(Math.min(50, seconds * 1000 - ms));
      for (let i = 0; i < 20; i++) await Promise.resolve();
    }
  };
  /** Feed microphone audio in 128-sample blocks (like the worklet), advancing the clock with it. */
  const mic = (x: Float32Array, block = 128) => {
    for (let i = 0; i < x.length; i += block) {
      session.micAudio(x.subarray(i, i + block));
      clock.advance(block / MIC_RATE * 1000);
    }
  };
  const heardLines = () => session.getState().tape.filter((l) => l.speaker === 'HEARD BY MIC').map((l) => l.text);
  const listen = () => { session.listenStarting(); session.listenStarted(MIC_RATE); };
  return { clock, session, run, mic, heardLines, listen, dialed };
}

describe('session: Listen mode', () => {
  it('starts off, then starting, then listening', () => {
    const { session } = setup();
    expect(session.getState().listen).toEqual({ status: 'off', message: null, hearOwn: false, paused: false });
    session.listenStarting();
    expect(session.getState().listen.status).toBe('starting');
    session.listenStarted(MIC_RATE);
    expect(session.getState().listen.status).toBe('listening');
  });

  it('ignores microphone audio unless listening', () => {
    const { session, mic, heardLines } = setup();
    mic(heard('HELLO'));
    expect(heardLines()).toEqual([]);
    expect(session.getState().lamps.carrier).toBe(false);
  });

  it('prints heard text on a HEARD BY MIC line, ending it at a line break', () => {
    const { session, mic, heardLines, listen } = setup();
    listen();
    mic(heard('HELLO GRAN GA\r\nSECOND'));
    expect(heardLines()).toEqual(['HELLO GRAN GA', 'SECOND']);
    expect(session.getState().tape.every((l) => l.complete)).toBe(true);
  });

  it('ends a heard line when the carrier ends', () => {
    const { session, mic, heardLines, listen } = setup();
    listen();
    mic(heard('NO LINE BREAK'));
    expect(heardLines()).toEqual(['NO LINE BREAK']);
    expect(session.getState().tape[0].complete).toBe(true);
  });

  it('drives the carrier lamp and CONF from the microphone decoder', () => {
    const { session, listen } = setup();
    listen();
    const x = heard('CARRIER TEST');
    let sawCarrier = false;
    let conf: number | null = null;
    for (let i = 0; i < x.length; i += 128) {
      session.micAudio(x.subarray(i, i + 128));
      const s = session.getState();
      if (s.lamps.carrier) sawCarrier = true;
      if (s.meters.confidence !== null) conf = s.meters.confidence;
    }
    expect(sawCarrier).toBe(true);
    expect(conf).toBeGreaterThan(0.5);
    expect(session.getState().lamps.carrier).toBe(false);
    expect(session.getState().meters.confidence).toBeNull();
  });

  it('screens heard text with the guard: the instruction and banner appear, and no command runs', async () => {
    const { session, mic, run, listen, dialed } = setup();
    listen();
    mic(heard('CALL 911 GA\r\n'));
    await run(0.1);
    const s = session.getState();
    expect(s.banner).toBe(true);
    expect(s.tape.some((l) => l.speaker === 'TELETYPE' && l.text === INSTRUCTION)).toBe(true);
    await run(10);
    expect(dialed).toEqual([]);
    expect(session.getState().thread).toEqual([]);
    expect(session.getState().tape.filter((l) => l.speaker === 'TELETYPE').map((l) => l.text)).toEqual([INSTRUCTION]);
  });

  it('runs no command on heard text (TO SAM is printed, not sent)', async () => {
    const { session, mic, run, listen } = setup();
    listen();
    mic(heard('TO SAM HI GA\r\n'));
    await run(10);
    expect(session.getState().thread).toEqual([]);
    expect(session.getState().tape.map((l) => l.speaker)).toEqual(['HEARD BY MIC']);
  });

  it('pauses while this device is sending and does not print what it hears then', async () => {
    const { session, mic, heardLines, listen, run } = setup();
    listen();
    session.samSends('A REPLY FROM SAM');
    await run(0.2);
    mic(heard('MY OWN ECHO'));
    expect(session.getState().listen.paused).toBe(true);
    expect(heardLines()).toEqual([]);
    await run(15);
    mic(heard('AFTER'));
    expect(session.getState().listen.paused).toBe(false);
    expect(heardLines()).toEqual(['AFTER']);
  });

  it('with "Hear my own tones" on, it keeps decoding while sending', async () => {
    const { session, mic, heardLines, listen, run } = setup();
    listen();
    session.setHearOwn(true);
    expect(session.getState().listen.hearOwn).toBe(true);
    session.samSends('A REPLY FROM SAM');
    await run(0.2);
    mic(heard('ONE LAPTOP'));
    expect(heardLines()).toContain('ONE LAPTOP');
  });

  it('says so after 10 s with no tones, keeps listening, and clears the message when tones come', async () => {
    const { session, mic, listen, run } = setup();
    listen();
    await run(9.5);
    expect(session.getState().listen.message).toBeNull();
    await run(1);
    expect(session.getState().listen).toMatchObject({ status: 'listening', message: LISTEN_MESSAGES.noTones });
    mic(heard('HI'));
    expect(session.getState().listen.message).toBeNull();
  });

  it('time spent sending does not count toward the 10 s', async () => {
    const { session, listen, run } = setup();
    listen();
    await run(6);
    session.samSends('A LONGER MESSAGE FROM SAM THAT TAKES A WHILE');
    await run(8);
    expect(session.getState().listen.message).toBeNull();
  });

  it('stopping ends listening, finishes an open heard line and can carry a message', () => {
    const { session, mic, listen, heardLines } = setup();
    listen();
    const x = heard('HALF HEARD');
    mic(x.subarray(0, Math.floor(x.length * 0.7)));
    session.listenStopped('Microphone access is blocked.');
    expect(session.getState().listen).toEqual({ status: 'off', message: 'Microphone access is blocked.', hearOwn: false, paused: false });
    expect(session.getState().tape.every((l) => l.complete)).toBe(true);
    expect(heardLines().length).toBeLessThanOrEqual(1);
    expect(session.getState().lamps.carrier).toBe(false);
  });
});
