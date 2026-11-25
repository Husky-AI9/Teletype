// Decodes microphone audio (fsk-modem-stream design.md, Decision 3): resample to
// 8 kHz, then one Demodulator and one stateful decoder from server/modem, used
// through its public API and not changed. Independent of the loopback line.
import { Demodulator, createDecoder } from '../../../server/modem/index.js';
import type { DemodulatorEvent } from '../../../server/modem/index.js';
import { Resampler } from './resampler';

export const MIC_DECODE_RATE = 8000;

export type MicEvent =
  | { type: 'carrier'; on: boolean }
  | { type: 'char'; text: string; confidence: number }
  | { type: 'framing-error' };

export class MicDecoder {
  private resampler!: Resampler;
  private demod!: Demodulator;
  private decoder!: ReturnType<typeof createDecoder>;
  private carrier = false;
  private readonly inputRate: number;
  private readonly onEvent: (e: MicEvent) => void;

  constructor(opts: { inputRate: number; onEvent: (e: MicEvent) => void }) {
    this.inputRate = opts.inputRate;
    this.onEvent = opts.onEvent;
    this.fresh();
  }

  private fresh(): void {
    this.resampler = new Resampler(this.inputRate, MIC_DECODE_RATE);
    // BELL is not printed (as on the loopback line); the decoder's onBell is not used here.
    this.decoder = createDecoder();
    this.demod = new Demodulator({ sampleRate: MIC_DECODE_RATE }, (e: DemodulatorEvent) => this.handle(e));
  }

  private handle(e: DemodulatorEvent): void {
    if (e.type === 'carrier-on' || e.type === 'carrier-off') {
      this.carrier = e.type === 'carrier-on';
      this.onEvent({ type: 'carrier', on: this.carrier });
    } else if (e.type === 'framing-error') {
      this.onEvent({ type: 'framing-error' });
    } else {
      const text = this.decoder.push([e.code]);
      if (text.length > 0) this.onEvent({ type: 'char', text, confidence: e.confidence });
    }
  }

  push(samples: Float32Array): void {
    if (samples.length === 0) return;
    const y = this.resampler.push(samples);
    if (y.length > 0) this.demod.push(y);
  }

  /** Start over: anything half-heard is dropped. Reports carrier-off if the carrier was on. */
  reset(): void {
    const was = this.carrier;
    this.carrier = false;
    this.fresh();
    if (was) this.onEvent({ type: 'carrier', on: false });
  }
}
