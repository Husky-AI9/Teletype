import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encodeWav } from '../../../server/modem/wav.js';
import { findRepoRoot } from './paths.js';
import { encodeTdd, decodeTdd, addNoiseTool, applyDriftTool, simulateCollision, type LabContext } from './tools.js';

const root = findRepoRoot();
let ctx: LabContext;
let scratch: string;

beforeAll(() => {
  scratch = mkdtempSync(join(root, 'mcp', 'tty-lab', '.test-'));
  ctx = { root, outDir: join(scratch, 'out') };
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const bytes = (p: string) => readFileSync(join(root, p));

describe('encode_tdd', () => {
  it('writes a WAV in the output folder and reports rate, duration, codes and substitutions', async () => {
    const r = await encodeTdd(ctx, { text: 'HELLO GA' });
    expect(r.path).toMatch(/^mcp\/tty-lab\/\.test-[^/]+\/out\/encode_tdd-[0-9a-f]{12}\.wav$/);
    expect(r.sampleRate).toBe(8000);
    expect(r.codes).toBeGreaterThan(8);
    expect(r.durationMs).toBeGreaterThan(1000);
    expect(r.substitutions).toEqual([]);
    expect(bytes(r.path).subarray(0, 4).toString()).toBe('RIFF');
  });

  it('reports substitutions and honours the sample rate', async () => {
    const r = await encodeTdd(ctx, { text: 'CAFÉ', sampleRate: 48000 });
    expect(r.sampleRate).toBe(48000);
    expect(r.substitutions).toEqual([{ index: 3, original: 'É' }]);
  });

  it('rejects empty or too-long text and a bad sample rate', async () => {
    await expect(encodeTdd(ctx, { text: '' })).rejects.toThrow('text');
    await expect(encodeTdd(ctx, { text: 'A'.repeat(2001) })).rejects.toThrow('2000');
    await expect(encodeTdd(ctx, { text: 'A', sampleRate: 4000 })).rejects.toThrow('sampleRate');
    await expect(encodeTdd(ctx, { text: 'A', sampleRate: 8000.5 })).rejects.toThrow('sampleRate');
  });
});

describe('decode_tdd', () => {
  it('decodes text and returns timed events with per-character text and confidence', async () => {
    const { path } = await encodeTdd(ctx, { text: 'HI 5' });
    const r = await decodeTdd(ctx, { wavPath: path });
    expect(r.text).toBe('HI 5');
    expect(r.chunkMs).toBe(20);
    expect(r.events[0].type).toBe('carrier-on');
    expect(r.events.at(-1)!.type).toBe('carrier-off');
    const chars = r.events.filter((e) => e.type === 'char');
    expect(chars.map((e) => e.text).join('')).toBe('HI 5');
    for (const e of chars) expect(e.confidence).toBeGreaterThan(0.5);
    for (let i = 1; i < r.events.length; i++) expect(r.events[i].t).toBeGreaterThanOrEqual(r.events[i - 1].t);
    expect(r.summary.chars).toBe(chars.length);
    expect(r.summary.framingErrors).toBe(0);
    expect(r.summary.carrierOn).toBe(1);
    expect(r.summary.minConfidence).toBeLessThanOrEqual(r.summary.meanConfidence!);
  });

  it('reports null confidence for silence', async () => {
    const p = join(scratch, 'silence.wav');
    writeFileSync(p, encodeWav(new Float32Array(8000), 8000));
    const r = await decodeTdd(ctx, { wavPath: p });
    expect(r.text).toBe('');
    expect(r.summary).toEqual({ chars: 0, framingErrors: 0, carrierOn: 0, meanConfidence: null, minConfidence: null });
  });

  it('rejects a file that is not a 16-bit mono WAV, and paths outside the repo', async () => {
    const p = join(scratch, 'bad.wav');
    writeFileSync(p, 'not a wav at all');
    await expect(decodeTdd(ctx, { wavPath: p })).rejects.toThrow('not a 16-bit mono PCM WAV');
    await expect(decodeTdd(ctx, { wavPath: '../outside.wav' })).rejects.toThrow('outside the repository');
  });
});

describe('add_noise', () => {
  it('is byte-identical for the same seed and different for another', async () => {
    const { path } = await encodeTdd(ctx, { text: 'NOISE TEST' });
    const a = await addNoiseTool(ctx, { wavPath: path, snrDb: 5, seed: 1 });
    const b = await addNoiseTool(ctx, { wavPath: path, snrDb: 5, seed: 1 });
    const c = await addNoiseTool(ctx, { wavPath: path, snrDb: 5, seed: 2 });
    expect(a.path).toBe(b.path);
    expect(bytes(a.path).equals(bytes(b.path))).toBe(true);
    expect(c.path).not.toBe(a.path);
    expect(a).toMatchObject({ snrDb: 5, seed: 1 });
  });

  it('at 20 dB the text still decodes', async () => {
    const { path } = await encodeTdd(ctx, { text: 'CLEAR LINE' });
    const n = await addNoiseTool(ctx, { wavPath: path, snrDb: 20, seed: 9 });
    expect((await decodeTdd(ctx, { wavPath: n.path })).text).toBe('CLEAR LINE');
  });

  it('rejects an SNR out of range and a non-integer seed', async () => {
    const { path } = await encodeTdd(ctx, { text: 'A' });
    await expect(addNoiseTool(ctx, { wavPath: path, snrDb: 61, seed: 1 })).rejects.toThrow('snrDb');
    await expect(addNoiseTool(ctx, { wavPath: path, snrDb: -21, seed: 1 })).rejects.toThrow('snrDb');
    await expect(addNoiseTool(ctx, { wavPath: path, snrDb: 5, seed: 1.5 })).rejects.toThrow('seed');
  });
});

describe('apply_drift', () => {
  it('changes the duration by the percent and is deterministic', async () => {
    const enc = await encodeTdd(ctx, { text: 'DRIFT' });
    const a = await applyDriftTool(ctx, { wavPath: enc.path, percent: 2 });
    const b = await applyDriftTool(ctx, { wavPath: enc.path, percent: 2 });
    expect(bytes(a.path).equals(bytes(b.path))).toBe(true);
    expect(a.durationMs / enc.durationMs).toBeCloseTo(1 / 1.02, 2);
    const slow = await applyDriftTool(ctx, { wavPath: enc.path, percent: -2 });
    expect(slow.durationMs).toBeGreaterThan(enc.durationMs);
  });

  it('rejects drift beyond 10%', async () => {
    const { path } = await encodeTdd(ctx, { text: 'A' });
    await expect(applyDriftTool(ctx, { wavPath: path, percent: 10.5 })).rejects.toThrow('percent');
  });
});

describe('simulate_collision', () => {
  it('mixes B into A at the offset and runs to the end of the later signal', async () => {
    const a = await encodeTdd(ctx, { text: 'AAAA' });
    const b = await encodeTdd(ctx, { text: 'BBBB' });
    const r = await simulateCollision(ctx, { wavA: a.path, wavB: b.path, offsetMs: 500 });
    expect(r.durationMs).toBeCloseTo(Math.max(a.durationMs, 500 + b.durationMs), -1);
    expect(r.offsetMs).toBe(500);
    expect(typeof r.normalized).toBe('boolean');
  });

  it('two signals sent on top of each other do not decode to either one', async () => {
    const a = await encodeTdd(ctx, { text: 'HELLO GRAN' });
    const b = await encodeTdd(ctx, { text: 'CALL ME NOW' });
    const r = await simulateCollision(ctx, { wavA: a.path, wavB: b.path, offsetMs: 0 });
    const text = (await decodeTdd(ctx, { wavPath: r.path })).text;
    expect(text).not.toBe('HELLO GRAN');
    expect(text).not.toBe('CALL ME NOW');
  });

  it('rejects different sample rates and offsets out of range', async () => {
    const a = await encodeTdd(ctx, { text: 'A' });
    const b = await encodeTdd(ctx, { text: 'B', sampleRate: 16000 });
    await expect(simulateCollision(ctx, { wavA: a.path, wavB: b.path, offsetMs: 0 })).rejects.toThrow('8000');
    await expect(simulateCollision(ctx, { wavA: a.path, wavB: a.path, offsetMs: -1 })).rejects.toThrow('offsetMs');
    await expect(simulateCollision(ctx, { wavA: a.path, wavB: a.path, offsetMs: 60001 })).rejects.toThrow('offsetMs');
  });
});
