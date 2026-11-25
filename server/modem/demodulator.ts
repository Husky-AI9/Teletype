// Baudot FSK demodulator
// Converts linear PCM audio to a stream of Baudot code events.
//
//
// Algorithm: a UART-style receiver with Goertzel tone detection.
//
//   1. Hunt.  While waiting for a character, slide a Goertzel window (half a
//      bit long) across the audio in small hops (1/8 bit).  Each hop measures
//      mark power, space power and how "tonal" the window is.  Tonal hops drive
//      carrier detection.  A mark window followed by a space window marks the
//      leading edge of a start bit; the edge is placed between the two windows'
//      centres, so its error is at most half a hop (1/16 bit).
//   2. Frame.  From that edge, sample bit k (0 = start, 1–5 = data, 6 = stop) with
//      one window centred at edge + (k + 0.5) × samplesPerBit.  A start bit that
//      is no longer space is a false start; a stop bit that is not mark is a
//      framing error.
//   3. After the stop bit, return to hunting for the next start edge.
//
// Drift tolerance (Req 4.3, ±2%)
// ==============================
// The receiver re-synchronises on every start bit, so clock drift only builds up
// within one frame.  The stop-bit centre is 6.5 bits after the edge; 2% drift
// moves it by 0.13 bit, plus at most 1/16 bit of edge error.  The sampling window
// reaches 0.25 bit either side of its centre, so it stays inside the stop bit
// (0.13 + 0.0625 + 0.25 < 0.5).  No baud-rate estimation is needed.
//
// Chunk invariance (Req 4.6)
// ==========================
// Every decision is made at an absolute sample position in the stream, and a
// step runs only once all samples it needs have arrived.  How the audio is split
// into push() calls therefore cannot change the result.
//
// Carrier detection (Req 4.4)
// ===========================
// A window counts as carrier when it has real energy and most of that energy is
// at the mark or space frequency (tonal fraction).  White noise and silence fail
// the test, so they never produce characters.
//
// Buffer management: samples live in one growable buffer indexed by absolute
// position; samples no longer needed are dropped when the buffer grows, so total
// work is O(n).

import { BAUD_RATE } from './modulator.js';
import { mulawDecode } from './mulaw.js';
import type { DemodulatorOptions, DemodulatorEvent } from './types.js';

export type { DemodulatorOptions, DemodulatorEvent };

const TWO_PI = 2 * Math.PI;

/** Mean-square energy below which a window is treated as silence. */
const ENERGY_FLOOR = 1e-6;
/** Fraction of window energy that must sit at mark + space to count as carrier. */
const TONAL_FRACTION = 0.3;
/** Goertzel hops per bit while hunting for a start edge. */
const HOPS_PER_BIT = 8;
/** Bits sampled per frame: start + 5 data + 1 stop. */
const FRAME_BITS = 7;

// ─── Goertzel ────────────────────────────────────────────────────────────────

function goertzel(buf: Float32Array, offset: number, len: number, coeff: number): number {
  let s1 = 0, s2 = 0;
  for (let i = 0; i < len; i++) {
    const s0 = buf[offset + i] + coeff * s1 - s2;
    s2 = s1; s1 = s0;
  }
  return s1 * s1 + s2 * s2 - s1 * s2 * coeff;
}

// ─── Types ───────────────────────────────────────────────────────────────────

export type EventCallback = (event: DemodulatorEvent) => void;

interface WindowResult {
  /** 1 = mark, 0 = space. */
  bit: number;
  /** Share of mark+space power held by the winning tone, in [0.5, 1]. */
  confidence: number;
  /** True when the window has energy and is dominated by mark/space tones. */
  tonal: boolean;
}

// ─── Demodulator ─────────────────────────────────────────────────────────────

export class Demodulator {
  private readonly onEvent: EventCallback;
  private readonly spb: number;          // samples per bit (float)
  private readonly win: number;          // Goertzel window length (half a bit)
  private readonly hop: number;          // hunt hop length (1/8 bit)
  private readonly markCoeff: number;
  private readonly spaceCoeff: number;
  private readonly carrierOnHops: number;
  private readonly carrierOffHops: number;

  // Sample buffer indexed by absolute stream position.
  private buf: Float32Array;
  private bufStart = 0;                  // absolute position of buf[0]
  private bufLen = 0;                    // valid samples in buf

  // Carrier detection
  private carrierOn = false;
  private tonalRun = 0;
  private quietRun = 0;

  // Receiver state
  private mode: 'hunt' | 'frame' = 'hunt';
  private huntPos = 0;                   // absolute start of the next hunt window
  private lastHuntBit = -1;              // previous hunt window: 1 mark, 0 space, -1 unknown
  private edge = 0;                      // float position of the current start edge
  private bitIndex = 0;                  // next bit to sample in the frame
  private code = 0;
  private confSum = 0;

  constructor(options: DemodulatorOptions = {}, onEvent: EventCallback) {
    const sampleRate = options.sampleRate ?? 8000;
    const markHz     = options.markHz     ?? 1400;
    const spaceHz    = options.spaceHz    ?? 1800;
    this.onEvent     = onEvent;
    this.spb         = sampleRate / BAUD_RATE;
    this.win         = Math.max(16, Math.round(this.spb / 2));
    this.hop         = Math.max(1, Math.round(this.spb / HOPS_PER_BIT));
    this.markCoeff   = 2 * Math.cos(TWO_PI * markHz / sampleRate);
    this.spaceCoeff  = 2 * Math.cos(TWO_PI * spaceHz / sampleRate);
    const hopsPerBit = this.spb / this.hop;
    this.carrierOnHops  = Math.max(1, Math.round((options.carrierOnBits  ?? 2) * hopsPerBit));
    this.carrierOffHops = Math.max(1, Math.round((options.carrierOffBits ?? 5) * hopsPerBit));
    this.buf = new Float32Array(Math.ceil(this.spb * 16));
  }

  push(samples: Float32Array): void {
    if (samples.length === 0) return;
    this.append(samples);
    this.run();
  }

  pushMulaw(mulawBytes: Uint8Array): void {
    const pcm = new Float32Array(mulawBytes.length);
    for (let i = 0; i < mulawBytes.length; i++) {
      pcm[i] = mulawDecode(mulawBytes[i]) / 32768;
    }
    this.push(pcm);
  }

  // ─── Receiver loop ────────────────────────────────────────────────────────

  private run(): void {
    const end = this.bufStart + this.bufLen;
    while (true) {
      if (this.mode === 'hunt') {
        if (this.huntPos + this.win > end) return;
        this.huntStep();
      } else {
        const start = this.bitWindowStart(this.bitIndex);
        if (start + this.win > end) return;
        this.frameStep(start);
      }
    }
  }

  private huntStep(): void {
    const w = this.measure(this.huntPos);
    this.updateCarrier(w.tonal);

    if (this.carrierOn && w.tonal) {
      if (w.bit === 0 && this.lastHuntBit === 1) {
        // Mark → space transition: the start edge lies between the centres of
        // the previous window and this one.
        this.edge     = this.huntPos + this.win / 2 - this.hop / 2;
        this.mode     = 'frame';
        this.bitIndex = 0;
        this.code     = 0;
        this.confSum  = 0;
      }
      this.lastHuntBit = w.bit;
    }
    this.huntPos += this.hop;
  }

  private frameStep(start: number): void {
    const w = this.measure(start);
    const k = this.bitIndex;
    this.confSum += w.confidence;

    if (k === 0) {
      if (w.bit !== 0) {
        // False start: the space did not last; keep hunting after it.
        this.resumeHunt(start, 1);
        return;
      }
    } else if (k <= 5) {
      this.code |= (w.bit & 1) << (k - 1);
    } else {
      if (w.bit === 1) {
        const confidence = Math.min(1, this.confSum / FRAME_BITS);
        this.onEvent({ type: 'char', code: this.code, confidence });
        this.resumeHunt(start, 1);
      } else {
        this.onEvent({ type: 'framing-error' });
        this.resumeHunt(start, 0); // line is in space: wait for mark before a new start
      }
      return;
    }
    this.bitIndex++;
  }

  private resumeHunt(fromPos: number, lastBit: number): void {
    this.mode        = 'hunt';
    this.huntPos     = Math.max(this.huntPos, fromPos);
    this.lastHuntBit = lastBit;
  }

  private bitWindowStart(k: number): number {
    return Math.round(this.edge + (k + 0.5) * this.spb - this.win / 2);
  }

  // ─── Carrier detection ────────────────────────────────────────────────────

  private updateCarrier(tonal: boolean): void {
    if (tonal) {
      this.quietRun = 0;
      this.tonalRun++;
      if (!this.carrierOn && this.tonalRun >= this.carrierOnHops) {
        this.carrierOn = true;
        this.onEvent({ type: 'carrier-on' });
      }
    } else {
      this.tonalRun = 0;
      if (this.carrierOn && ++this.quietRun >= this.carrierOffHops) {
        this.carrierOn   = false;
        this.quietRun    = 0;
        this.lastHuntBit = -1;
        this.onEvent({ type: 'carrier-off' });
      }
    }
  }

  // ─── Tone measurement ─────────────────────────────────────────────────────

  private measure(absStart: number): WindowResult {
    const off = absStart - this.bufStart;
    const n   = this.win;
    const markPow  = goertzel(this.buf, off, n, this.markCoeff);
    const spacePow = goertzel(this.buf, off, n, this.spaceCoeff);

    let energy = 0;
    for (let i = 0; i < n; i++) { const x = this.buf[off + i]; energy += x * x; }

    const tonePow = markPow + spacePow;
    // A pure tone of energy E over n samples gives Goertzel power ≈ n·E/2.
    const tonal = energy / n > ENERGY_FLOOR && tonePow >= TONAL_FRACTION * (n / 2) * energy;
    const bit = markPow >= spacePow ? 1 : 0;
    const confidence = tonePow > 0 ? Math.max(markPow, spacePow) / tonePow : 0.5;
    return { bit, confidence, tonal };
  }

  // ─── Buffer helpers ──────────────────────────────────────────────────────

  /** Earliest absolute sample position any future step can still read. */
  private keepFrom(): number {
    if (this.mode === 'hunt') return this.huntPos;
    return Math.min(this.huntPos, this.bitWindowStart(this.bitIndex));
  }

  private append(samples: Float32Array): void {
    if (this.bufLen + samples.length > this.buf.length) {
      // Drop samples no future step will read; grow only if still too small.
      const drop = Math.max(0, Math.min(this.bufLen, this.keepFrom() - this.bufStart));
      const kept = this.bufLen - drop;
      let cap = this.buf.length;
      while (kept + samples.length > cap) cap *= 2;
      const next = cap === this.buf.length ? this.buf : new Float32Array(cap);
      next.set(this.buf.subarray(drop, this.bufLen), 0);
      this.buf       = next;
      this.bufStart += drop;
      this.bufLen    = kept;
    }
    this.buf.set(samples, this.bufLen);
    this.bufLen += samples.length;
  }
}
