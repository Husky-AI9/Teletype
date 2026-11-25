// Clocks and the audio sink interface (design.md, Core interfaces). The core runs
// on an injected clock so tests can drive the whole line deterministically.

export interface Clock {
  /** Current time in seconds. */
  now(): number;
  /** Call fn every `ms` milliseconds; returns a cancel function. */
  every(ms: number, fn: () => void): () => void;
  /** Call fn once after `ms` milliseconds; returns a cancel function. */
  after(ms: number, fn: () => void): () => void;
}

/** Plays samples. Timing is owned by the line, never by the sink (design.md, Decision 8). */
export interface AudioSink {
  /** Play `samples` (at `sampleRate`) starting `delaySeconds` from now. */
  play(samples: Float32Array, sampleRate: number, delaySeconds: number): void;
}

/** Keeps no sound: used for tones off, no audio, and tests. */
export const silentSink: AudioSink = { play() {} };

interface Timer { at: number; interval: number | null; fn: () => void; id: number }

/** A clock that only moves when told to. Timers fire in time order. */
export class FakeClock implements Clock {
  private t = 0;
  private timers: Timer[] = [];
  private nextId = 1;

  now(): number {
    return this.t;
  }

  every(ms: number, fn: () => void): () => void {
    return this.add(ms / 1000, ms / 1000, fn);
  }

  after(ms: number, fn: () => void): () => void {
    return this.add(ms / 1000, null, fn);
  }

  /** Advance time by `ms` milliseconds, firing every timer that falls due. */
  advance(ms: number): void {
    const target = this.t + ms / 1000;
    for (;;) {
      let next: Timer | null = null;
      for (const tm of this.timers) if (tm.at <= target + 1e-12 && (!next || tm.at < next.at || (tm.at === next.at && tm.id < next.id))) next = tm;
      if (!next) break;
      this.t = Math.max(this.t, next.at);
      if (next.interval === null) this.timers = this.timers.filter(x => x !== next);
      else next.at += next.interval;
      next.fn();
    }
    this.t = target;
  }

  private add(delay: number, interval: number | null, fn: () => void): () => void {
    const tm: Timer = { at: this.t + delay, interval, fn, id: this.nextId++ };
    this.timers.push(tm);
    return () => { this.timers = this.timers.filter(x => x !== tm); };
  }
}
