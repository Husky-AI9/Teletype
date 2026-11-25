// Public API contract test (Task 12, Req 7.1).
// Imports only from index.ts so a rename or dropped export fails here.

import { describe, it, expect } from 'vitest';
import * as modem from './index.js';
import type {
  EncodeResult,
  Substitution,
  DecoderState,
  ModulateOptions,
  DemodulatorOptions,
  DemodulatorEvent,
} from './index.js';

describe('server/modem public API', () => {
  it('exports exactly the runtime symbols listed in design.md', () => {
    expect(Object.keys(modem).sort()).toEqual([
      'Demodulator',
      'createDecoder',
      'decodeCodes',
      'encodeText',
      'modulate',
      'mulawDecode',
      'mulawEncode',
    ]);
  });

  it('every runtime export is a function or class', () => {
    expect(typeof modem.encodeText).toBe('function');
    expect(typeof modem.createDecoder).toBe('function');
    expect(typeof modem.decodeCodes).toBe('function');
    expect(typeof modem.modulate).toBe('function');
    expect(typeof modem.Demodulator).toBe('function');
    expect(typeof modem.mulawEncode).toBe('function');
    expect(typeof modem.mulawDecode).toBe('function');
  });

  it('the exported pieces work together: text → audio → text', () => {
    const result: EncodeResult = modem.encodeText('HELLO GA');
    const opts: ModulateOptions = { sampleRate: 8000 };
    const audio = modem.modulate(result.codes, opts);

    const codes: number[] = [];
    const demodOpts: DemodulatorOptions = { sampleRate: 8000 };
    const demod = new modem.Demodulator(demodOpts, (e: DemodulatorEvent) => {
      if (e.type === 'char') codes.push(e.code);
    });
    demod.push(audio);

    const decoder = modem.createDecoder();
    expect(decoder.push(codes)).toBe('HELLO GA');

    const state: DecoderState = decoder.state;
    expect(state.shift).toBe('LTRS');

    const subs: Substitution[] = result.substitutions;
    expect(subs).toHaveLength(0);
  });

  it('decodeCodes gives the same text as createDecoder().push for the same codes', () => {
    const { codes } = modem.encodeText('CALL 555-1234');
    expect(modem.decodeCodes(codes)).toBe('CALL 555-1234');
    expect(modem.decodeCodes(codes)).toBe(modem.createDecoder().push(codes));
  });
});
