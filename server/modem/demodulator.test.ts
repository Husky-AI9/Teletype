import { describe, it, expect } from 'vitest';
import { Demodulator } from './demodulator.js';
import { modulate } from './modulator.js';
import { encodeText } from './encoder.js';
import { decodeCodes } from './decoder.js';
import { mulawEncode } from './mulaw.js';
import type { DemodulatorEvent } from './types.js';

/** Collect all events from a single push of audio. */
function collectEvents(audio: Float32Array, sampleRate = 8000): DemodulatorEvent[] {
  const events: DemodulatorEvent[] = [];
  const demod = new Demodulator({ sampleRate }, e => events.push(e));
  demod.push(audio);
  return events;
}

/** Extract only the char codes from an event list. */
function charCodes(events: DemodulatorEvent[]): number[] {
  return events.filter(e => e.type === 'char').map(e => (e as Extract<DemodulatorEvent, { type: 'char' }>).code);
}

/** Full pipeline: text → encode → modulate → demodulate → decode → text */
function roundTrip(text: string, sampleRate = 8000): string {
  const { codes } = encodeText(text);
  const audio = modulate(codes, { sampleRate });
  const events = collectEvents(audio, sampleRate);
  const recoveredCodes = charCodes(events);
  return decodeCodes(recoveredCodes);
}

const TEST_TIMEOUT = 10_000; // 10 s — fail fast instead of hanging

describe('Demodulator', () => {
  it('clean audio from our modulator is decoded exactly (Req 4.1)', { timeout: TEST_TIMEOUT }, () => {
    expect(roundTrip('HELLO GA')).toBe('HELLO GA');
  });

  it('round-trip recovers digits and punctuation', { timeout: TEST_TIMEOUT }, () => {
    const text = 'TEST 123';
    expect(roundTrip(text)).toBe(text);
  });

  it('emits carrier-on when carrier is present (Req 4.5)', { timeout: TEST_TIMEOUT }, () => {
    const { codes } = encodeText('A');
    const audio = modulate(codes, { sampleRate: 8000 });
    const events = collectEvents(audio);
    expect(events.some(e => e.type === 'carrier-on')).toBe(true);
  });

  it('emits carrier-off after carrier ends (Req 4.5)', { timeout: TEST_TIMEOUT }, () => {
    const { codes } = encodeText('A');
    const audio = modulate(codes, { sampleRate: 8000 });
    // Pad with silence after the signal
    const padded = new Float32Array(audio.length + 4000); // 500 ms silence
    padded.set(audio);
    const events = collectEvents(padded);
    expect(events.some(e => e.type === 'carrier-on')).toBe(true);
    expect(events.some(e => e.type === 'carrier-off')).toBe(true);
  });

  it('char events carry a confidence value in (0, 1] (Req 4.5)', { timeout: TEST_TIMEOUT }, () => {
    const { codes } = encodeText('HI');
    const audio = modulate(codes, { sampleRate: 8000 });
    const events = collectEvents(audio);
    const charEvts = events.filter(e => e.type === 'char') as Extract<DemodulatorEvent, { type: 'char' }>[];
    expect(charEvts.length).toBeGreaterThan(0);
    for (const e of charEvts) {
      expect(e.confidence).toBeGreaterThan(0);
      expect(e.confidence).toBeLessThanOrEqual(1);
    }
  });

  it('silence emits no characters (Req 4.4)', { timeout: TEST_TIMEOUT }, () => {
    const silence = new Float32Array(8000); // 1 second silence
    const events = collectEvents(silence);
    const chars = charCodes(events);
    expect(chars).toHaveLength(0);
  });

  it('white noise emits no characters (Req 4.4)', { timeout: TEST_TIMEOUT }, () => {
    // Deterministic noise using a simple LCG so the test is reproducible
    const noise = new Float32Array(8000);
    let seed = 12345;
    for (let i = 0; i < noise.length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      noise[i] = ((seed / 0xffffffff) - 0.5) * 0.1; // low amplitude noise
    }
    const events = collectEvents(noise);
    const chars = charCodes(events);
    expect(chars).toHaveLength(0);
  });

  it('chunk invariance: 64-sample chunks give same events as all at once (Req 4.6)', { timeout: TEST_TIMEOUT }, () => {
    const { codes } = encodeText('HELLO');
    const audio = modulate(codes, { sampleRate: 8000 });

    const eventsAll = collectEvents(audio);
    const codesAll  = charCodes(eventsAll);

    // Chunked version
    const eventsChunked: DemodulatorEvent[] = [];
    const demod = new Demodulator({ sampleRate: 8000 }, e => eventsChunked.push(e));
    const CHUNK = 64;
    for (let i = 0; i < audio.length; i += CHUNK) {
      demod.push(audio.slice(i, i + CHUNK));
    }
    const codesChunked = charCodes(eventsChunked);

    expect(codesChunked).toEqual(codesAll);
  });

  it('accepts 8 kHz µ-law input via pushMulaw (Req 4.7)', { timeout: TEST_TIMEOUT }, () => {
    const { codes } = encodeText('OK');
    const audio = modulate(codes, { sampleRate: 8000 });

    // Encode to µ-law
    const mulaw = new Uint8Array(audio.length);
    for (let i = 0; i < audio.length; i++) {
      mulaw[i] = mulawEncode(Math.round(audio[i] * 32767));
    }

    const events: DemodulatorEvent[] = [];
    const demod = new Demodulator({ sampleRate: 8000 }, e => events.push(e));
    demod.pushMulaw(mulaw);

    const recovered = decodeCodes(charCodes(events));
    expect(recovered).toBe('OK');
  });

  it('framing-error is emitted for a bad stop bit', { timeout: TEST_TIMEOUT }, () => {
    // Build a frame with all-space stop bit (bit=0) manually
    // Frame: start=space, 5 data bits for code 1 (E), stop=SPACE (bad)
    // At 8 kHz, 1 bit ≈ 176 samples
    const SR = 8000;
    const MARK = 1400;
    const SPACE = 1800;
    const samplesPerBit = SR / 45.45;

    function sineWave(hz: number, nSamples: number, startPhase = 0): Float32Array {
      const out = new Float32Array(nSamples);
      for (let i = 0; i < nSamples; i++) out[i] = Math.sin(2 * Math.PI * hz * (i + startPhase) / SR);
      return out;
    }

    const bitsForCode1 = [0, 1, 0, 0, 0, 0]; // start + code=1 (E, LSB first: 10000)
    let phase = 0;
    const parts: Float32Array[] = [];
    // Lead-in mark
    const leadIn = Math.round(0.15 * SR);
    parts.push(sineWave(MARK, leadIn, phase)); phase += leadIn;
    // Frame bits
    for (const bit of bitsForCode1) {
      const n = Math.round(samplesPerBit);
      parts.push(sineWave(bit ? MARK : SPACE, n, phase)); phase += n;
    }
    // BAD stop bit: space instead of mark
    parts.push(sineWave(SPACE, Math.round(samplesPerBit * 2), phase));

    const total = parts.reduce((s, p) => s + p.length, 0);
    const audio = new Float32Array(total);
    let offset = 0;
    for (const p of parts) { audio.set(p, offset); offset += p.length; }

    const events: DemodulatorEvent[] = [];
    const demod = new Demodulator({ sampleRate: SR }, e => events.push(e));
    demod.push(audio);

    expect(events.some(e => e.type === 'framing-error')).toBe(true);
  });
});
