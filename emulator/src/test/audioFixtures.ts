/// <reference types="node" />
// Test-only helpers: load the fixtures/audio clips (Node file access) and feed
// them through MicDecoder. Never imported by site code.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeWav } from '../../../server/modem/wav.js';
import { MicDecoder, type MicEvent } from '../core/micDecoder';

export const FIXTURES = fileURLToPath(new URL('../../../fixtures/audio/', import.meta.url));

export interface AudioFixture { name: string; samples: Float32Array; sampleRate: number; text: string }

export function loadFixtures(): AudioFixture[] {
  return readdirSync(FIXTURES).filter((f) => f.endsWith('.wav')).map((f) => {
    const { samples, sampleRate } = decodeWav(new Uint8Array(readFileSync(join(FIXTURES, f))));
    const text = readFileSync(join(FIXTURES, f.replace(/\.wav$/, '.txt')), 'utf8');
    return { name: f, samples, sampleRate, text };
  });
}

/** Linear-interpolation upsampling, for feeding 8 kHz clips in at 48 kHz. */
export function upsample(x: Float32Array, factor: number): Float32Array {
  const out = new Float32Array((x.length - 1) * factor + 1);
  for (let i = 0; i < x.length - 1; i++) {
    for (let j = 0; j < factor; j++) out[i * factor + j] = x[i] + ((x[i + 1] - x[i]) * j) / factor;
  }
  out[out.length - 1] = x[x.length - 1];
  return out;
}

/** Decode a signal in chunks of the given sizes (cycled), then half a second of silence. */
export function decodeInChunks(samples: Float32Array, rate: number, sizes: number[] = [4096]): { events: MicEvent[]; text: string } {
  const events: MicEvent[] = [];
  const d = new MicDecoder({ inputRate: rate, onEvent: (e) => events.push(e) });
  let i = 0, s = 0;
  while (i < samples.length) {
    const n = sizes[s++ % sizes.length];
    d.push(samples.subarray(i, i + n));
    i += n;
  }
  d.push(new Float32Array(Math.round(rate / 2)));
  const text = events.filter((e) => e.type === 'char').map((e) => (e as { text: string }).text).join('');
  return { events, text };
}
