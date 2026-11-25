// Pure signal helpers for the lab: seeded noise, clock drift, collision mix
// (design.md, Decisions 4–6). No I/O, no Math.random.

/** Seeded 32-bit LCG returning floats in [0, 1); same constants as tests/noise-1000.slow.test.ts. */
export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export function rms(x: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += x[i] * x[i];
  return x.length === 0 ? 0 : Math.sqrt(sum / x.length);
}

/** White Gaussian noise (Box-Muller from the seeded RNG) at snrDb relative to the input's RMS. */
export function addNoise(x: Float32Array, snrDb: number, seed: number): { samples: Float32Array; clipped: number } {
  const sigma = rms(x) / Math.pow(10, snrDb / 20);
  const rng = makeRng(seed);
  const out = new Float32Array(x.length);
  let clipped = 0;
  for (let i = 0; i < x.length; i += 2) {
    const u1 = Math.max(rng(), 1e-12), u2 = rng();
    const r = Math.sqrt(-2 * Math.log(u1));
    const n0 = r * Math.cos(2 * Math.PI * u2), n1 = r * Math.sin(2 * Math.PI * u2);
    out[i] = x[i] + sigma * n0;
    if (Math.abs(out[i]) > 1) clipped++;
    if (i + 1 < x.length) {
      out[i + 1] = x[i + 1] + sigma * n1;
      if (Math.abs(out[i + 1]) > 1) clipped++;
    }
  }
  return { samples: out, clipped };
}

/**
 * A sender clock running `percent` fast (negative: slow). Everything plays
 * faster by r = 1 + percent/100: shorter bits and higher tones. Linear
 * interpolation; the sample rate is unchanged.
 */
export function applyDrift(x: Float32Array, percent: number): Float32Array {
  if (percent === 0 || x.length < 2) return new Float32Array(x);
  const r = 1 + percent / 100;
  const n = Math.floor((x.length - 1) / r) + 1;
  const out = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const pos = k * r;
    const i = Math.floor(pos);
    const f = pos - i;
    out[k] = i + 1 < x.length ? x[i] * (1 - f) + x[i + 1] * f : x[x.length - 1];
  }
  return out;
}

/** a + b delayed by `offset` samples, to the end of the later one; scaled to peak 1 if it would clip. */
export function mix(a: Float32Array, b: Float32Array, offset: number): { samples: Float32Array; normalized: boolean } {
  const out = new Float32Array(Math.max(a.length, offset + b.length));
  out.set(a);
  for (let i = 0; i < b.length; i++) out[offset + i] += b[i];
  let peak = 0;
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak <= 1) return { samples: out, normalized: false };
  for (let i = 0; i < out.length; i++) out[i] /= peak;
  return { samples: out, normalized: true };
}
