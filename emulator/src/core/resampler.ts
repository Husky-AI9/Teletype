// Streaming resampler for microphone audio (fsk-modem-stream design.md, Decision 2).
// A windowed-sinc low-pass at the input rate, then output samples taken at exact
// input positions k × inRate / outRate by linear interpolation. Every output
// depends only on absolute positions, so any split into chunks gives the same
// result.

const TRANSITION_HZ = 1600;
const CUTOFF_HZ = 3200; // keeps 1400/1800 Hz; removes what would alias at 8 kHz

function lowPass(inRate: number): Float64Array {
  // Blackman window; length from the transition width (about 5.5 × fs / Δf).
  let n = Math.ceil((5.5 * inRate) / TRANSITION_HZ);
  if (n % 2 === 0) n++;
  const fc = Math.min(CUTOFF_HZ, 0.45 * inRate) / inRate;
  const h = new Float64Array(n);
  const m = (n - 1) / 2;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const k = i - m;
    const sinc = k === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * k) / (Math.PI * k);
    const w = 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)) + 0.08 * Math.cos((4 * Math.PI * i) / (n - 1));
    h[i] = sinc * w;
    sum += h[i];
  }
  for (let i = 0; i < n; i++) h[i] /= sum; // unity gain at DC
  return h;
}

export class Resampler {
  private readonly ratio: number;
  private readonly h: Float64Array | null;
  /** Recent input: the last h.length + 1 samples are enough for two filtered values. */
  private hist: Float32Array = new Float32Array(0);
  /** Absolute index of hist[0]. */
  private histStart = 0;
  /** Input samples received so far. */
  private received = 0;
  /** Index of the next output sample. */
  private k = 0;

  constructor(private readonly inRate: number, private readonly outRate = 8000) {
    if (!Number.isFinite(inRate) || inRate <= 0 || !Number.isFinite(outRate) || outRate <= 0) {
      throw new Error('Resampler: sample rates must be positive numbers');
    }
    this.ratio = inRate / outRate;
    this.h = inRate === outRate ? null : lowPass(inRate);
  }

  push(x: Float32Array): Float32Array {
    if (!this.h) return new Float32Array(x);
    const h = this.h;
    // Append to history.
    const buf = new Float32Array(this.hist.length + x.length);
    buf.set(this.hist);
    buf.set(x, this.hist.length);
    this.received += x.length;
    const start = this.histStart;
    const at = (abs: number) => (abs < start ? 0 : buf[abs - start]); // before the first sample: 0
    const filtered = (abs: number) => {
      let s = 0;
      for (let j = 0; j < h.length; j++) s += h[j] * at(abs - j);
      return s;
    };

    const out: number[] = [];
    for (;;) {
      const pos = this.k * this.ratio;
      const i = Math.floor(pos);
      if (i + 1 >= this.received) break;
      const f = pos - i;
      const y0 = filtered(i);
      out.push(f === 0 ? y0 : y0 * (1 - f) + filtered(i + 1) * f);
      this.k++;
    }

    // Keep what the next outputs can still need: from (next position - taps) on.
    const keepFrom = Math.max(start, Math.floor(this.k * this.ratio) - h.length);
    this.hist = buf.slice(keepFrom - start);
    this.histStart = keepFrom;
    return Float32Array.from(out);
  }
}
