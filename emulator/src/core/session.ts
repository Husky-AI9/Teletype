// The emulator session (design.md, Session): the one store the UI reads.
//
// Typed characters go onto the line as they are typed. Enter or GA ends the
// turn: runGuarded screens the typed turn at once (so the instruction prints
// within 1 second), and its handler acts only on the turn as decoded from the
// line, screening it again first. Teletype, Sam and the pharmacy all speak over
// the same half-duplex line, paced at the reader's speed.

import {
  createGuard, runGuarded, INSTRUCTION, EmergencyNumberError, type GuardLog,
} from '../../../server/guard/index.js';
import { placeCall, type CallTransport } from '../../../server/twilio/index.js';
import type { AudioSink, Clock } from './clock';
import { Line, type LineEvent, type Speaker } from './line';
import { TurnEncoder } from './turnEncoder';
import { pacedSegments, typedSegment } from './pacing';
import { Tape, type TapeLine } from './tape';
import { handleTurn, type Effect } from './commands';
import { graphemes, toTtyText } from './graphemes';
import { MicDecoder, type MicEvent } from './micDecoder';
import {
  CONTACTS, findContact, maskNumber, PHARMACY_LINES, RELAY_ANNOUNCEMENT, SAM_REPLIES, TELETYPE_TEXT,
} from './script';
import type { Settings } from './settings';

export interface CrtLine { kind: 'in' | 'out' | 'system'; meta: string; body: string }
export interface ThreadMessage { from: 'sam' | 'gran'; text: string; at: string }

export interface SessionState {
  turn: { typed: string; lcd: string; figs: boolean; hint: string | null };
  tape: readonly TapeLine[];
  crt: readonly CrtLine[];
  thread: readonly ThreadMessage[];
  lamps: { carrier: boolean; turn: 'yours' | 'theirs'; call: 'none' | 'voice' | 'refused' };
  /** Measured decode confidence (mean of the last 8 characters), or null without carrier. */
  meters: { confidence: number | null; staticLevel: number };
  banner: boolean;
  callActive: boolean;
  /** Listen mode: the microphone as a second input (fsk-modem-stream). */
  listen: ListenState;
}

export interface ListenState {
  status: 'off' | 'starting' | 'listening';
  /** A plain-words problem or hint, or null. */
  message: string | null;
  /** Test toggle: keep decoding while this device is sending. Not saved. */
  hearOwn: boolean;
  /** True while decoding is paused because this device is sending. */
  paused: boolean;
}

export const LISTEN_MESSAGES = {
  noTones: "No TTY tones heard. Turn up the other device's volume and hold it closer.",
} as const;

/** After this device stops sending, keep ignoring the microphone this long (speaker latency, echo). */
const LISTEN_TAIL_MS = 300;
const NO_TONES_MS = 10_000;

export interface SessionDeps {
  clock: Clock;
  sink: AudioSink;
  sampleRate: number;
  settings: () => Settings;
  /** Wall clock for message timestamps. */
  now?: () => Date;
  /** Metadata-only guard events. */
  guardLog?: GuardLog;
  /** Called whenever the demo transport is asked to dial (tests use it as a spy). */
  onDial?: (to: string) => void;
}

export interface Session {
  getState(): SessionState;
  subscribe(fn: () => void): () => void;
  /** One character (one grapheme) typed on the physical keyboard. */
  type(ch: string): void;
  /** Text from paste or an input event: each grapheme as a key press; a line break ends the turn. */
  typeText(text: string): void;
  /** An on-screen letter key; types its figure while FIGS is latched. */
  key(letter: string): void;
  toggleFigs(): void;
  backspace(): void;
  /** Enter or the GA key. */
  endTurn(): void;
  /** The SK key: type SK and end the turn. */
  sk(): void;
  /** A "Try these" entry: type the command as one burst and end the turn. */
  tryThis(command: string): void;
  /** Sam sends a text from his phone. */
  samSends(text: string): void;
  /** Listen mode: the microphone is being started. */
  listenStarting(): void;
  /** Listen mode: the microphone is running at `sampleRate`. */
  listenStarted(sampleRate: number): void;
  /** Listen mode: a block of captured audio, in order. */
  micAudio(samples: Float32Array): void;
  /** Listen mode ended, with an optional plain-words message. */
  listenStopped(message?: string | null): void;
  /** The "Hear my own tones" test toggle. */
  setHearOwn(on: boolean): void;
  dispose(): void;
}

export const USER_ID = 'demo-grandma';
export const HINTS = {
  unsend: "A TTY can't unsend. Type XXXX to mark a mistake.",
  replaced: "That key isn't on a TTY. It was sent as ?",
  bell: 'BELL rings the other machine. It is not sent in this demo.',
} as const;

const SAM_REPLY_DELAY_MS = 1800;
const PHARMACY_REPLY_DELAY_MS = 1500;

/** Thrown by the demo transport for any number but the pharmacy's. */
class DemoOnlyError extends Error {}

/** Each on-screen letter's figure, read from server/modem's own table through its public API. */
export function figureFor(letter: string): string {
  return FIGURES.get(letter.toUpperCase()) ?? '';
}
import { encodeText, decodeCodes } from '../../../server/modem/index.js';
const FIGURES: ReadonlyMap<string, string> = new Map(
  'QWERTYUIOPASDFGHJKLZXCVBNM'.split('').map((l) => {
    const code = encodeText(l).codes[1];
    return [l, decodeCodes([27, code])] as [string, string]; // 27 = FIGS
  }),
);

export function createSession(deps: SessionDeps): Session {
  const { clock, sampleRate } = deps;
  const now = deps.now ?? (() => new Date());
  const guardLog: GuardLog = deps.guardLog ?? (() => {});
  const guard = createGuard({ log: guardLog });
  const listeners = new Set<() => void>();

  const tape = new Tape();
  const encoder = new TurnEncoder();
  let state: SessionState = {
    turn: { typed: '', lcd: '', figs: false, hint: null },
    tape: tape.lines,
    crt: [],
    thread: [],
    lamps: { carrier: false, turn: 'yours', call: 'none' },
    meters: { confidence: null, staticLevel: 0 },
    banner: false,
    callActive: false,
    listen: { status: 'off', message: null, hearOwn: false, paused: false },
  };

  // Burst bookkeeping
  let burstSeq = 0;
  let turnSeq = 0;
  let turnGroup = `turn-${turnSeq}`;
  const groupOf = new Map<string, string>();         // burst id → group
  const lastBurstOf = new Map<string, string>();     // group → last burst id
  const onBurstEnd = new Map<string, () => void>();  // burst id → callback
  const decodedTurns = new Map<string, string>();    // YOU group → decoded text
  const turnWaiters = new Map<string, (text: string) => void>();
  const held: Array<() => void> = [];                // other-side bursts waiting for the user's GA
  const recentConfidence: number[] = [];
  let samTurn = 0;
  let pharmacyStep = 0;

  const set = (patch: Partial<SessionState>) => {
    state = { ...state, ...patch };
    listeners.forEach((fn) => fn());
  };
  const stamp = () => {
    const d = now();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  const addCrt = (line: CrtLine) => set({ crt: [...state.crt, line] });

  const line = new Line({ clock, sink: deps.sink, sampleRate, onEvent: onLineEvent });

  function turnLamp(): 'yours' | 'theirs' {
    return line.pendingSpeakers().some((s) => s !== 'YOU') ? 'theirs' : 'yours';
  }

  function onLineEvent(e: LineEvent): void {
    if (e.type === 'char') {
      const group = groupOf.get(e.id) ?? e.id;
      tape.appendChar(group, e.speaker, e.text);
      const meters = noteConfidence(e.confidence);
      if (e.speaker === 'YOU') {
        const text = (decodedTurns.get(group) ?? '') + e.text;
        decodedTurns.set(group, text);
        if (e.text === '\n') resolveTurn(group);
      }
      set({ tape: tape.lines, ...meters, lamps: { ...state.lamps, turn: turnLamp() } });
    } else if (e.type === 'carrier') {
      lineCarrier = e.on;
      carrierChanged();
    } else if (e.type === 'burst-end') {
      lastSendingAt = clock.now();
      const group = groupOf.get(e.id) ?? e.id;
      if (lastBurstOf.get(group) === e.id) {
        tape.completeGroup(group);
        resolveTurn(group);
      }
      const cb = onBurstEnd.get(e.id);
      onBurstEnd.delete(e.id);
      set({ tape: tape.lines, lamps: { ...state.lamps, turn: turnLamp() } });
      cb?.();
    } else if (e.type === 'burst-start') {
      set({ lamps: { ...state.lamps, turn: turnLamp() } });
    }
  }

  // ─── carrier: the loopback line or the microphone ───────────────────────────

  let lineCarrier = false;
  let micCarrier = false;

  function carrierChanged(): void {
    const on = lineCarrier || micCarrier;
    if (!on) recentConfidence.length = 0;
    set({
      lamps: { ...state.lamps, carrier: on, turn: turnLamp() },
      meters: on ? state.meters : { confidence: null, staticLevel: 0 },
    });
  }

  function noteConfidence(confidence: number): Pick<SessionState, 'meters'> {
    recentConfidence.push(confidence);
    if (recentConfidence.length > 8) recentConfidence.shift();
    const conf = recentConfidence.reduce((a, b) => a + b, 0) / recentConfidence.length;
    const staticLevel = Math.min(1, Math.max(0, 1 - (conf - 0.5) / 0.5));
    return { meters: { confidence: conf, staticLevel } };
  }

  // ─── Listen mode (fsk-modem-stream design.md) ──────────────────────────────

  let mic: MicDecoder | null = null;
  let lastSendingAt = Number.NEGATIVE_INFINITY;
  let lastToneAt = 0;
  let stopNoToneTimer: (() => void) | null = null;
  let heardSeq = 0;
  let heardGroup = 'heard-0';
  let heardText = '';

  const setListen = (patch: Partial<ListenState>) => set({ listen: { ...state.listen, ...patch } });

  /** This device's line is playing, or stopped less than LISTEN_TAIL_MS ago. */
  function sending(): boolean {
    const t = clock.now();
    if (line.busy) {
      lastSendingAt = t;
      return true;
    }
    return (t - lastSendingAt) * 1000 < LISTEN_TAIL_MS;
  }

  function onMicEvent(e: MicEvent): void {
    if (e.type === 'carrier') {
      micCarrier = e.on;
      if (e.on) {
        lastToneAt = clock.now();
        if (state.listen.message === LISTEN_MESSAGES.noTones) setListen({ message: null });
      } else {
        endHeardTurn();
      }
      carrierChanged();
    } else if (e.type === 'char') {
      lastToneAt = clock.now();
      for (const ch of e.text) {
        if (ch === '\n') {
          endHeardTurn();
        } else {
          tape.appendChar(heardGroup, 'HEARD BY MIC', ch);
          if (ch !== '\r') heardText += ch;
        }
      }
      set({ tape: tape.lines, ...noteConfidence(e.confidence) });
    }
  }

  /** A heard turn ended: finish its line and screen it. Heard text runs no command (design.md, Decision 5). */
  function endHeardTurn(): void {
    tape.completeGroup(heardGroup);
    const text = heardText.trim();
    heardText = '';
    heardSeq++;
    heardGroup = `heard-${heardSeq}`;
    set({ tape: tape.lines });
    if (text.length === 0) return;
    void runGuarded(guard, { text, userId: USER_ID, channel: 'tty' }, async () => [], print).catch(() => {});
  }

  function stopListening(message: string | null): void {
    stopNoToneTimer?.();
    stopNoToneTimer = null;
    if (mic) {
      mic.reset();
      mic = null;
    }
    if (heardText.length > 0) endHeardTurn();
    tape.completeGroup(heardGroup);
    micCarrier = false;
    carrierChanged();
    set({ tape: tape.lines, listen: { ...state.listen, status: 'off', message, paused: false } });
  }

  function resolveTurn(group: string): void {
    const w = turnWaiters.get(group);
    if (w) {
      turnWaiters.delete(group);
      w(decodedTurns.get(group) ?? '');
    }
  }

  function sendYou(codes: Uint8Array, last: boolean): void {
    if (codes.length === 0 && !last) return;
    const id = `b${burstSeq++}`;
    groupOf.set(id, turnGroup);
    if (last) lastBurstOf.set(turnGroup, id);
    line.send({ id, speaker: 'YOU', segments: codes.length > 0 ? [typedSegment(codes, sampleRate, 1)] : [] });
  }

  /** Send text from the other side (or Teletype), paced; held while the user is mid-turn. */
  function sendOther(speaker: Speaker, text: string, after?: () => void): void {
    const go = () => {
      const s = deps.settings();
      const id = `b${burstSeq++}`;
      const group = `g-${id}`;
      groupOf.set(id, group);
      lastBurstOf.set(group, id);
      if (after) onBurstEnd.set(id, after);
      line.send({ id, speaker, segments: pacedSegments(text + '\n', { wpm: s.wpm, profile: s.profile, sampleRate, leadInMs: 1 }) });
      set({ lamps: { ...state.lamps, turn: turnLamp() } });
    };
    if (encoder.typed.length > 0) held.push(go);
    else go();
  }

  function releaseHeld(): void {
    while (held.length > 0) held.shift()!();
  }

  function emergency(): void {
    tape.printDirect(INSTRUCTION, { large: true });
    set({
      tape: tape.lines,
      banner: true,
      lamps: { ...state.lamps, call: state.callActive ? 'voice' : 'refused' },
    });
    addCrt({ kind: 'system', meta: '', body: `Guard fired ${stamp()}. No call placed. Message text is not logged.` });
  }

  function print(lineText: string): void {
    if (lineText === INSTRUCTION) emergency();
    else sendOther('TELETYPE', lineText);
  }

  // ─── the pharmacy call (scripted) ─────────────────────────────────────────

  const pharmacy = CONTACTS.find((c) => c.name === 'PHARMACY')!;
  const demoTransport: CallTransport = {
    async placeCall(to: string) {
      deps.onDial?.(to);
      if (to !== pharmacy.number) throw new DemoOnlyError();
      startCall();
      return { callId: 'demo-pharmacy' };
    },
  };

  function startCall(): void {
    pharmacyStep = 0;
    set({ callActive: true, lamps: { ...state.lamps, call: 'voice' } });
    addCrt({ kind: 'system', meta: '', body: `Calling ${pharmacy.label} ${maskNumber(pharmacy.number)}.` });
    sendOther('RELAY', TELETYPE_TEXT.callingPharmacy, () => {
      addCrt({ kind: 'system', meta: '', body: `Relay announced: "${RELAY_ANNOUNCEMENT}"` });
      pharmacySays();
    });
  }

  function pharmacySays(): void {
    if (!state.callActive) return;
    const said = PHARMACY_LINES[Math.min(pharmacyStep++, PHARMACY_LINES.length - 1)];
    addCrt({ kind: 'in', meta: `Heard · Pharmacy · ${stamp()}`, body: said });
    sendOther('PHARMACY · VOICE', `${said} GA`);
  }

  function endCall(): void {
    set({ callActive: false, lamps: { ...state.lamps, call: 'none' } });
    addCrt({ kind: 'system', meta: '', body: 'Call ended.' });
  }

  // ─── turn handling ─────────────────────────────────────────────────────────

  async function runEffects(effects: Effect[], blockCalls: boolean, guardFired: boolean): Promise<void> {
    for (const fx of effects) {
      if (fx.type === 'sms-to-sam') {
        set({ thread: [...state.thread, { from: 'gran', text: fx.text, at: stamp() }] });
        addCrt({ kind: 'out', meta: `SMS to Sam · ${stamp()}`, body: fx.text });
        // "SENT TO SAM GA" itself comes from the command result; Sam replies after it prints.
      } else if (fx.type === 'call') {
        // Emergency language in a CALL turn: place no call at all (Req 15.3,
        // never-911.md rule 4). An emergency number still goes to placeCall,
        // which refuses it itself (Req 7.4, never-911.md rule 3).
        if (guardFired && !blockCalls) continue;
        const contact = findContact(fx.target);
        const to = contact ? contact.number : fx.target;
        try {
          await placeCall({ to, userId: USER_ID }, { transport: demoTransport, log: guardLog });
        } catch (err) {
          if (err instanceof DemoOnlyError) sendOther('TELETYPE', TELETYPE_TEXT.callOnlyPharmacy);
          else throw err;
        }
      } else if (fx.type === 'end-call') {
        endCall();
      } else if (fx.type === 'speak') {
        addCrt({ kind: 'out', meta: `Spoken for Grandma · ${stamp()}`, body: fx.text });
        clock.after(PHARMACY_REPLY_DELAY_MS, pharmacySays);
      }
    }
  }

  function endTurn(): void {
    const typed = state.turn.typed;
    if (typed.trim().length === 0) return;
    const group = turnGroup;
    sendYou(encoder.end(), true);
    turnSeq++;
    turnGroup = `turn-${turnSeq}`;
    set({ turn: { ...state.turn, typed: '', lcd: '', hint: null } });
    releaseHeld();

    let firstFired = false;
    const decoded = new Promise<string>((resolve) => turnWaiters.set(group, resolve));
    void runGuarded(
      guard,
      { text: typed, userId: USER_ID, channel: 'tty' },
      async (_input, ctx) => {
        firstFired = state.banner;
        const text = await decoded;
        // Act on what the line actually carried; screen it again first.
        const again = guard.screen({ text, userId: USER_ID, channel: 'tty' });
        if (again.fired && !firstFired) emergency();
        const result = handleTurn(text, { callActive: state.callActive, guardFired: firstFired || again.fired });
        const texting = result.effects.some((fx) => fx.type === 'sms-to-sam');
        await runEffects(result.effects, ctx.blockCalls || again.blockCalls, firstFired || again.fired);
        for (const p of result.print) {
          if (texting && p === TELETYPE_TEXT.sentToSam) {
            sendOther('TELETYPE', p, () => {
              clock.after(SAM_REPLY_DELAY_MS, () => samSends(SAM_REPLIES[samTurn++ % SAM_REPLIES.length]));
            });
          } else {
            print(p);
          }
        }
        return [];
      },
      print,
    ).catch((err) => {
      if (err instanceof EmergencyNumberError) return;
      set({ turn: { ...state.turn, hint: 'Something went wrong with that line. Please try again.' } });
    });
  }

  function append(raw: string): void {
    const patch: Partial<SessionState> = {};
    if (state.banner) patch.banner = false;
    if (state.lamps.call === 'refused') patch.lamps = { ...state.lamps, call: state.callActive ? 'voice' : 'none' };
    // One ? per grapheme a TTY cannot print, so the modem never substitutes.
    const { text, replaced } = toTtyText(raw);
    const { codes } = encoder.append(text);
    const typed = state.turn.typed + text.toUpperCase();
    set({
      ...patch,
      turn: { ...state.turn, typed, lcd: typed.slice(-20), hint: replaced > 0 ? HINTS.replaced : null },
    });
    sendYou(codes, false);
  }

  function samSends(text: string): void {
    const clean = text.trim();
    if (!clean) return;
    set({ thread: [...state.thread, { from: 'sam', text: clean, at: stamp() }] });
    addCrt({ kind: 'in', meta: `SMS from Sam · ${stamp()}`, body: clean });
    sendOther('SAM · SMS', `${clean} GA`); // verbatim; never screened (Req 10.2)
  }

  /** Typed text from paste or input events: each grapheme goes through type(); a line break ends the turn. */
  function typeText(text: string): void {
    for (const g of graphemes(text.replace(/\r\n?/g, '\n'))) {
      if (g === '\n') endTurn();
      else typeOne(g);
    }
  }

  function typeOne(g: string): void {
    if (graphemes(g).length !== 1 || /[\u0000-\u001f\u007f]/.test(g)) return;
    append(g);
  }

  return {
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    type: typeOne,
    typeText,
    key(letter) {
      const l = letter.toUpperCase();
      if (!state.turn.figs) return append(l);
      const fig = figureFor(l);
      if (!fig) return set({ turn: { ...state.turn, hint: HINTS.bell } });
      append(fig);
    },
    toggleFigs() {
      set({ turn: { ...state.turn, figs: !state.turn.figs } });
    },
    backspace() {
      set({ turn: { ...state.turn, hint: HINTS.unsend } });
    },
    endTurn,
    sk() {
      append(state.turn.typed.trim().length === 0 ? 'SK' : ' SK');
      endTurn();
    },
    tryThis(command) {
      append(command);
      endTurn();
    },
    samSends,
    listenStarting() {
      setListen({ status: 'starting', message: null });
    },
    listenStarted(sampleRate) {
      mic = new MicDecoder({ inputRate: sampleRate, onEvent: onMicEvent });
      lastToneAt = clock.now();
      stopNoToneTimer?.();
      stopNoToneTimer = clock.every(500, () => {
        const t = clock.now();
        if (!state.listen.hearOwn && sending()) lastToneAt = t; // time spent sending does not count
        if (!micCarrier && (t - lastToneAt) * 1000 >= NO_TONES_MS && state.listen.message !== LISTEN_MESSAGES.noTones) {
          setListen({ message: LISTEN_MESSAGES.noTones });
        }
      });
      setListen({ status: 'listening', message: null, paused: false });
    },
    micAudio(samples) {
      if (!mic || state.listen.status !== 'listening') return;
      const pause = !state.listen.hearOwn && sending();
      if (pause !== state.listen.paused) {
        // Either way, start the decoder over: a character cut by the switch is dropped.
        mic.reset();
        setListen({ paused: pause });
      }
      if (pause) {
        lastToneAt = clock.now();
        return;
      }
      mic.push(samples);
    },
    listenStopped(message = null) {
      stopListening(message);
    },
    setHearOwn(on) {
      setListen({ hearOwn: on });
    },
    dispose() {
      stopNoToneTimer?.();
      line.dispose();
      listeners.clear();
    },
  };
}
