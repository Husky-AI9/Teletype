// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { MicDecoder, type MicEvent } from './micDecoder';
import { loadFixtures, upsample, decodeInChunks } from '../test/audioFixtures';

const fixtures = loadFixtures();

describe('MicDecoder', () => {
  it('has fixtures to test with', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(5);
  });

  for (const f of fixtures) {
    it(`decodes ${f.name} at its own rate (${f.sampleRate} Hz)`, () => {
      expect(decodeInChunks(f.samples, f.sampleRate).text).toBe(f.text);
    });
    if (f.sampleRate === 8000) {
      it(`decodes ${f.name} upsampled to 48 kHz`, () => {
        expect(decodeInChunks(upsample(f.samples, 6), 48000).text).toBe(f.text);
      });
    }
  }

  it('reports carrier on, then characters with confidence, then carrier off', () => {
    const f = fixtures.find((x) => x.name === 'clean-8k.wav')!;
    const { events } = decodeInChunks(f.samples, 8000);
    expect(events[0]).toEqual({ type: 'carrier', on: true });
    expect(events.at(-1)).toEqual({ type: 'carrier', on: false });
    const chars = events.filter((e): e is Extract<MicEvent, { type: 'char' }> => e.type === 'char');
    expect(chars.length).toBeGreaterThan(0);
    for (const c of chars) expect(c.confidence).toBeGreaterThan(0.5);
  });

  it('reset() drops a character cut in half and reports carrier off', () => {
    const f = fixtures.find((x) => x.name === 'clean-8k.wav')!;
    const events: MicEvent[] = [];
    const d = new MicDecoder({ inputRate: 8000, onEvent: (e) => events.push(e) });
    d.push(f.samples.subarray(0, Math.floor(f.samples.length / 2)));
    const before = events.filter((e) => e.type === 'char').length;
    d.reset();
    expect(events.at(-1)).toEqual({ type: 'carrier', on: false });
    d.push(new Float32Array(4000));
    expect(events.filter((e) => e.type === 'char').length).toBe(before);
  });

  it('reset() when idle reports nothing', () => {
    const events: MicEvent[] = [];
    const d = new MicDecoder({ inputRate: 48000, onEvent: (e) => events.push(e) });
    d.push(new Float32Array(4800));
    d.reset();
    expect(events).toEqual([]);
  });
});
