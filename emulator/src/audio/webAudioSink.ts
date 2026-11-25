// Plays the line's audio through Web Audio. Timing belongs to the line
// (design.md, Decision 8): each segment is scheduled at currentTime + delay. If
// audio is missing or blocked, decoding and printing carry on silently.

import type { AudioSink } from '../core/clock';

/** The parts of AudioContext this sink uses (so tests can pass a mock). */
export interface AudioContextLike {
  readonly state: string;
  readonly currentTime: number;
  readonly destination: unknown;
  resume(): Promise<void>;
  createBuffer(channels: number, length: number, sampleRate: number): {
    copyToChannel(data: Float32Array, channel: number): void;
  };
  createBufferSource(): {
    buffer: unknown;
    connect(node: unknown): void;
    start(when: number): void;
  };
  createGain(): { gain: { value: number }; connect(node: unknown): void };
}

/** waiting: no user gesture yet; on: playing; off: tones turned off; unavailable: no audio. */
export type ToneStatus = 'waiting' | 'on' | 'off' | 'unavailable';

/** Output level. The samples are full scale (±1); this keeps the tones gentle. */
const LEVEL = 0.08;

export class WebAudioSink implements AudioSink {
  private ctx: AudioContextLike | null = null;
  private gain: ReturnType<AudioContextLike['createGain']> | null = null;
  private failed = false;
  private tones = true;
  private readonly onStatus?: (s: ToneStatus) => void;

  constructor(private readonly factory: () => AudioContextLike | null, onStatus?: (s: ToneStatus) => void) {
    this.onStatus = onStatus;
  }

  get status(): ToneStatus {
    if (this.failed) return 'unavailable';
    if (!this.tones) return 'off';
    return this.ctx ? 'on' : 'waiting';
  }

  /** Call from a user gesture (key press, click). Creates or resumes the context. */
  enable(): void {
    if (this.failed) return;
    if (!this.ctx) {
      try {
        const ctx = this.factory();
        if (!ctx) throw new Error('Web Audio is not available');
        this.ctx = ctx;
        this.gain = ctx.createGain();
        this.gain.gain.value = LEVEL;
        this.gain.connect(ctx.destination);
      } catch {
        this.failed = true;
      }
      this.onStatus?.(this.status);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setTones(on: boolean): void {
    this.tones = on;
    this.onStatus?.(this.status);
  }

  play(samples: Float32Array, sampleRate: number, delaySeconds: number): void {
    if (!this.tones || !this.ctx || !this.gain || samples.length === 0) return;
    try {
      const buffer = this.ctx.createBuffer(1, samples.length, sampleRate);
      buffer.copyToChannel(samples, 0);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.gain);
      src.start(this.ctx.currentTime + Math.max(0, delaySeconds));
    } catch {
      // A failed buffer never stops the line; decoding does not depend on audio.
    }
  }
}

/** The browser factory: one AudioContext, or null where Web Audio is missing. */
export function browserAudioContext(): AudioContextLike | null {
  const Ctor = (globalThis as { AudioContext?: new () => AudioContextLike }).AudioContext;
  return Ctor ? new Ctor() : null;
}
