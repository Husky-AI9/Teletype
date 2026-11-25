// The simulated half-duplex phone line (design.md, Decision 4).
//
// Bursts are scheduled back to back, in the order sent. Each burst's samples go
// to the audio sink and, as the clock reaches them, to one Demodulator and one
// createDecoder for the whole line. Silence between bursts is fed as zeros, so
// the demodulator sees the carrier drop. Nothing is printed that was not decoded.

import { Demodulator, createDecoder, modulate, type DemodulatorEvent } from '../../../server/modem/index.js';
import type { AudioSink, Clock } from './clock';
import { fadeEdges } from './pacing';

export type Speaker = 'YOU' | 'SAM · SMS' | 'PHARMACY · VOICE' | 'RELAY' | 'TELETYPE' | 'HEARD BY MIC';

export interface Burst {
  id: string;
  speaker: Speaker;
  segments: Float32Array[];
}

export type LineEvent =
  | { type: 'burst-start'; id: string; speaker: Speaker }
  | { type: 'burst-end'; id: string; speaker: Speaker }
  | { type: 'char'; id: string; speaker: Speaker; text: string; confidence: number }
  | { type: 'carrier'; on: boolean }
  | { type: 'framing-error'; id: string | null }
  | { type: 'bell'; id: string | null };

export interface LineOptions {
  clock: Clock;
  sink: AudioSink;
  sampleRate: number;
  onEvent: (e: LineEvent) => void;
  /** How often samples are fed to the decoder. Default 20 ms. */
  tickMs?: number;
}

/** Mark lead-in when a burst starts on an idle line. */
export const IDLE_LEAD_IN_MS = 150;

interface Scheduled {
  burst: Burst;
  samples: Float32Array;
  start: number;          // sample index on the line's timeline
  first: boolean;         // first piece of its burst
  last: boolean;          // last piece of its burst
}

export class Line {
  private readonly clock: Clock;
  private readonly sink: AudioSink;
  private readonly sr: number;
  private readonly onEvent: (e: LineEvent) => void;
  private readonly t0: number;
  private readonly demod: Demodulator;
  private readonly decoder;
  private readonly stopTick: () => void;

  private queue: Scheduled[] = [];
  private cursor = 0;            // sample index where the next piece will start
  private fed = 0;               // samples already given to the demodulator
  private current: Burst | null = null;

  constructor(opts: LineOptions) {
    this.clock = opts.clock;
    this.sink = opts.sink;
    this.sr = opts.sampleRate;
    this.onEvent = opts.onEvent;
    this.t0 = this.clock.now();
    this.decoder = createDecoder({ onBell: () => this.onEvent({ type: 'bell', id: this.current?.id ?? null }) });
    this.demod = new Demodulator({ sampleRate: this.sr }, (e) => this.onDemod(e));
    this.stopTick = this.clock.every(opts.tickMs ?? 20, () => this.tick());
  }

  /** Queue a burst. It starts when everything sent before it has finished. */
  send(burst: Burst): void {
    const now = this.nowSample();
    if (this.cursor <= now) {
      // The line is idle: start now, after a mark lead-in so the carrier comes up.
      this.cursor = now;
      const leadIn = fadeEdges(modulate([], { sampleRate: this.sr, leadInMs: IDLE_LEAD_IN_MS }), this.sr);
      this.schedule({ burst, samples: leadIn, start: this.cursor, first: true, last: false });
    }
    burst.segments.forEach((samples, i) => {
      const first = i === 0 && !this.queue.some(q => q.burst === burst);
      this.schedule({ burst, samples, start: this.cursor, first, last: i === burst.segments.length - 1 });
    });
    if (burst.segments.length === 0) {
      this.schedule({ burst, samples: new Float32Array(0), start: this.cursor, first: !this.queue.some(q => q.burst === burst), last: true });
    }
  }

  /** True while anything is still to be played. */
  get busy(): boolean {
    return this.cursor > this.fed;
  }

  /** Speakers still on the line or waiting, in order. */
  pendingSpeakers(): Speaker[] {
    const out: Speaker[] = [];
    if (this.current && this.busy) out.push(this.current.speaker);
    for (const q of this.queue) if (out[out.length - 1] !== q.burst.speaker) out.push(q.burst.speaker);
    return out;
  }

  dispose(): void {
    this.stopTick();
  }

  // ─── internals ─────────────────────────────────────────────────────────────

  private nowSample(): number {
    return Math.floor((this.clock.now() - this.t0) * this.sr);
  }

  private schedule(piece: Scheduled): void {
    this.queue.push(piece);
    if (piece.samples.length > 0) {
      this.sink.play(piece.samples, this.sr, Math.max(0, (piece.start - this.nowSample()) / this.sr));
    }
    this.cursor = piece.start + piece.samples.length;
  }

  private tick(): void {
    const target = this.nowSample();
    while (this.fed < target) {
      const head = this.queue[0];
      if (!head || head.start > this.fed) {
        // Silence until the next piece (or until now).
        const until = Math.min(target, head ? head.start : target);
        this.feedZeros(until - this.fed);
        if (!head || head.start > target) break;
        continue;
      }
      if (head.first && this.fed === head.start) {
        this.current = head.burst;
        this.onEvent({ type: 'burst-start', id: head.burst.id, speaker: head.burst.speaker });
      }
      this.current = head.burst;
      const offset = this.fed - head.start;
      const n = Math.min(head.samples.length - offset, target - this.fed);
      if (n > 0) {
        this.demod.push(head.samples.subarray(offset, offset + n));
        this.fed += n;
      }
      if (this.fed >= head.start + head.samples.length) {
        this.queue.shift();
        if (head.last) this.onEvent({ type: 'burst-end', id: head.burst.id, speaker: head.burst.speaker });
      }
    }
  }

  private feedZeros(n: number): void {
    if (n <= 0) return;
    this.current = null;
    const chunk = 4096;
    while (n > 0) {
      const k = Math.min(n, chunk);
      this.demod.push(new Float32Array(k));
      this.fed += k;
      n -= k;
    }
  }

  private onDemod(e: DemodulatorEvent): void {
    if (e.type === 'carrier-on' || e.type === 'carrier-off') {
      this.onEvent({ type: 'carrier', on: e.type === 'carrier-on' });
    } else if (e.type === 'framing-error') {
      this.onEvent({ type: 'framing-error', id: this.current?.id ?? null });
    } else if (e.type === 'char') {
      const text = this.decoder.push([e.code]);
      if (text.length > 0 && this.current) {
        this.onEvent({ type: 'char', id: this.current.id, speaker: this.current.speaker, text, confidence: e.confidence });
      }
    }
  }
}
