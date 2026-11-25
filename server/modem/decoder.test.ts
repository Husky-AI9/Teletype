import { describe, it, expect } from 'vitest';
import { createDecoder, decodeCodes, DECODE_PLACEHOLDER } from './decoder.js';
import { encodeText } from './encoder.js';
import { CODE_LTRS, CODE_FIGS, CODE_SP, CODE_CR, CODE_LF } from './table.js';

describe('createDecoder / decodeCodes', () => {
  it('starts in LTRS (Req 2.5)', () => {
    const dec = createDecoder();
    expect(dec.state.shift).toBe('LTRS');
  });

  it('LTRS code switches to LTRS and emits nothing (Req 2.1)', () => {
    const dec = createDecoder();
    // Force to FIGS first
    dec.push([CODE_FIGS]);
    expect(dec.state.shift).toBe('FIGS');
    const out = dec.push([CODE_LTRS]);
    expect(dec.state.shift).toBe('LTRS');
    expect(out).toBe('');
  });

  it('FIGS code switches to FIGS and emits nothing (Req 2.1)', () => {
    const dec = createDecoder();
    const out = dec.push([CODE_FIGS]);
    expect(dec.state.shift).toBe('FIGS');
    expect(out).toBe('');
  });

  it('decodes "HELLO" correctly', () => {
    const { codes } = encodeText('HELLO');
    const text = decodeCodes(codes);
    expect(text).toBe('HELLO');
  });

  it('decodes mixed letters and figures', () => {
    const { codes } = encodeText('HELLO 123');
    expect(decodeCodes(codes)).toBe('HELLO 123');
  });

  it('USOS: space switches to LTRS when enabled (Req 2.2)', () => {
    const dec = createDecoder({ usos: true });
    // Force FIGS, then send space
    dec.push([CODE_FIGS]);
    expect(dec.state.shift).toBe('FIGS');
    dec.push([CODE_SP]);
    expect(dec.state.shift).toBe('LTRS');
  });

  it('USOS disabled: space does not change shift state (Req 2.2)', () => {
    const dec = createDecoder({ usos: false });
    dec.push([CODE_FIGS]);
    dec.push([CODE_SP]);
    expect(dec.state.shift).toBe('FIGS');
  });

  it('BELL (FIGS code 5) fires onBell and prints nothing', () => {
    let bells = 0;
    const errors: number[] = [];
    const dec = createDecoder({ onBell: () => { bells++; }, onError: (c) => errors.push(c) });
    expect(dec.push([CODE_FIGS, 5, 5])).toBe('');
    expect(bells).toBe(2);
    expect(errors).toEqual([]);
    expect(dec.state.shift).toBe('FIGS');
  });

  it('decodes $ (code 9) and an apostrophe (code 11) in FIGS', () => {
    expect(decodeCodes([CODE_FIGS, 9, 11])).toBe("$'");
    expect(decodeCodes(encodeText("IT'S $5").codes)).toBe("IT'S $5");
  });

  it('code with no character emits placeholder and fires onError (Req 2.3)', () => {
    const errors: number[] = [];
    const dec = createDecoder({ onError: (code) => errors.push(code) });
    // Code 0 (NUL) has no printable character
    const out = dec.push([0]);
    expect(out).toBe(DECODE_PLACEHOLDER);
    expect(errors).toHaveLength(1);
  });

  it('chunk invariance: any chunking produces the same output (Req 2.4)', () => {
    const { codes } = encodeText('THE QUICK BROWN FOX');
    const allAtOnce = decodeCodes(codes);

    // Split at every possible position and concatenate results
    for (let split = 1; split < codes.length; split++) {
      const dec = createDecoder();
      const part1 = dec.push(codes.slice(0, split));
      const part2 = dec.push(codes.slice(split));
      expect(part1 + part2, `split at ${split}`).toBe(allAtOnce);
    }
  });

  it('CR and LF decode to \\r and \\n', () => {
    // encodeText turns \n into CR,LF; decoding should give \r\n
    const { codes } = encodeText('\n');
    const text = decodeCodes(codes);
    expect(text).toBe('\r\n');
  });

  it('decoder state persists across push() calls', () => {
    const dec = createDecoder();
    dec.push([CODE_FIGS]); // shift to FIGS
    // '1' in FIGS is code 23 (Q in LTRS, 1 in FIGS)
    const out = dec.push([23]); // should decode as '1'
    expect(out).toBe('1');
    expect(dec.state.shift).toBe('FIGS');
  });

  it('reset() returns decoder to LTRS state', () => {
    const dec = createDecoder();
    dec.push([CODE_FIGS]);
    dec.reset();
    expect(dec.state.shift).toBe('LTRS');
  });
});
