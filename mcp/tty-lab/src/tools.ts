// The five tty-lab tool handlers (requirements.md, Requirements 2–6). Each takes
// validated arguments, checks them again (tests call handlers directly), reads
// inputs only from inside the repo and writes only to the output folder.
import { readFile } from 'node:fs/promises';
import { encodeText, modulate, Demodulator, createDecoder } from '../../../server/modem/index.js';
import type { DemodulatorEvent } from '../../../server/modem/index.js';
import { encodeWav, decodeWav } from '../../../server/modem/wav.js';
import { LabError, resolveInput, writeOutput, toRepoPath } from './paths.js';
import { addNoise, applyDrift, mix } from './signal.js';

export interface LabContext { root: string; outDir: string }

export const LIMITS = {
  textMax: 2000,
  sampleRateMin: 8000,
  sampleRateMax: 48000,
  snrMin: -20,
  snrMax: 60,
  driftMax: 10,
  offsetMaxMs: 60000,
} as const;

const CHUNK_MS = 20;

export type LabEvent =
  | { t: number; type: 'carrier-on' | 'carrier-off' | 'framing-error' }
  | { t: number; type: 'char'; code: number; text: string; confidence: number };

const ms = (samples: number, sr: number) => Math.round((samples / sr) * 100000) / 100;

function check(ok: boolean, message: string): void {
  if (!ok) throw new LabError(message);
}

async function readWav(ctx: LabContext, p: string): Promise<{ samples: Float32Array; sampleRate: number; abs: string }> {
  const abs = await resolveInput(ctx.root, p);
  const bytes = new Uint8Array(await readFile(abs));
  try {
    return { ...decodeWav(bytes), abs };
  } catch (e) {
    throw new LabError(`${toRepoPath(ctx.root, abs)} is not a 16-bit mono PCM WAV: ${(e as Error).message.replace(/^decodeWav: /, '')}`);
  }
}

async function save(ctx: LabContext, tool: string, samples: Float32Array, sampleRate: number): Promise<string> {
  return writeOutput(ctx.root, ctx.outDir, tool, encodeWav(samples, sampleRate));
}

export async function encodeTdd(ctx: LabContext, args: { text: string; sampleRate?: number }) {
  const sampleRate = args.sampleRate ?? 8000;
  check(typeof args.text === 'string' && args.text.length > 0, 'text must not be empty');
  check(args.text.length <= LIMITS.textMax, `text must be at most ${LIMITS.textMax} characters`);
  check(Number.isInteger(sampleRate) && sampleRate >= LIMITS.sampleRateMin && sampleRate <= LIMITS.sampleRateMax,
    `sampleRate must be an integer from ${LIMITS.sampleRateMin} to ${LIMITS.sampleRateMax}`);
  const { codes, substitutions } = encodeText(args.text);
  const audio = modulate(codes, { sampleRate });
  const path = await save(ctx, 'encode_tdd', audio, sampleRate);
  return {
    path,
    sampleRate,
    durationMs: ms(audio.length, sampleRate),
    codes: codes.length,
    substitutions: substitutions.map((s) => ({ index: s.index, original: s.original })),
  };
}

export async function decodeTdd(ctx: LabContext, args: { wavPath: string }) {
  const { samples, sampleRate } = await readWav(ctx, args.wavPath);
  const chunk = Math.max(1, Math.round((CHUNK_MS / 1000) * sampleRate));
  const decoder = createDecoder();
  const events: LabEvent[] = [];
  let text = '';
  let t = 0;
  const demod = new Demodulator({ sampleRate }, (e: DemodulatorEvent) => {
    if (e.type === 'char') {
      const out = decoder.push([e.code]);
      text += out;
      events.push({ t, type: 'char', code: e.code, text: out, confidence: Math.round(e.confidence * 1000) / 1000 });
    } else {
      events.push({ t, type: e.type });
    }
  });
  for (let i = 0; i < samples.length; i += chunk) {
    const end = Math.min(samples.length, i + chunk);
    t = ms(end, sampleRate);
    demod.push(samples.subarray(i, end));
  }
  // Trailing silence so the final character and carrier-off are reported.
  t = ms(samples.length + chunk * 10, sampleRate);
  demod.push(new Float32Array(chunk * 10));

  const chars = events.filter((e): e is Extract<LabEvent, { type: 'char' }> => e.type === 'char');
  const conf = chars.map((c) => c.confidence);
  return {
    text,
    sampleRate,
    durationMs: ms(samples.length, sampleRate),
    chunkMs: CHUNK_MS,
    events,
    summary: {
      chars: chars.length,
      framingErrors: events.filter((e) => e.type === 'framing-error').length,
      carrierOn: events.filter((e) => e.type === 'carrier-on').length,
      meanConfidence: conf.length ? Math.round((conf.reduce((a, b) => a + b, 0) / conf.length) * 1000) / 1000 : null,
      minConfidence: conf.length ? Math.min(...conf) : null,
    },
  };
}

export async function addNoiseTool(ctx: LabContext, args: { wavPath: string; snrDb: number; seed: number }) {
  check(Number.isFinite(args.snrDb) && args.snrDb >= LIMITS.snrMin && args.snrDb <= LIMITS.snrMax,
    `snrDb must be from ${LIMITS.snrMin} to ${LIMITS.snrMax}`);
  check(Number.isInteger(args.seed), 'seed must be an integer');
  const { samples, sampleRate } = await readWav(ctx, args.wavPath);
  const noisy = addNoise(samples, args.snrDb, args.seed);
  const path = await save(ctx, 'add_noise', noisy.samples, sampleRate);
  return { path, snrDb: args.snrDb, seed: args.seed, clipped: noisy.clipped };
}

export async function applyDriftTool(ctx: LabContext, args: { wavPath: string; percent: number }) {
  check(Number.isFinite(args.percent) && Math.abs(args.percent) <= LIMITS.driftMax,
    `percent must be from -${LIMITS.driftMax} to ${LIMITS.driftMax}`);
  const { samples, sampleRate } = await readWav(ctx, args.wavPath);
  const out = applyDrift(samples, args.percent);
  const path = await save(ctx, 'apply_drift', out, sampleRate);
  return { path, percent: args.percent, durationMs: ms(out.length, sampleRate) };
}

export async function simulateCollision(ctx: LabContext, args: { wavA: string; wavB: string; offsetMs: number }) {
  check(Number.isFinite(args.offsetMs) && args.offsetMs >= 0 && args.offsetMs <= LIMITS.offsetMaxMs,
    `offsetMs must be from 0 to ${LIMITS.offsetMaxMs}`);
  const a = await readWav(ctx, args.wavA);
  const b = await readWav(ctx, args.wavB);
  check(a.sampleRate === b.sampleRate, `sample rates differ: ${a.sampleRate} Hz and ${b.sampleRate} Hz`);
  const offset = Math.round((args.offsetMs / 1000) * a.sampleRate);
  const mixed = mix(a.samples, b.samples, offset);
  const path = await save(ctx, 'simulate_collision', mixed.samples, a.sampleRate);
  return { path, offsetMs: args.offsetMs, durationMs: ms(mixed.samples.length, a.sampleRate), normalized: mixed.normalized };
}
