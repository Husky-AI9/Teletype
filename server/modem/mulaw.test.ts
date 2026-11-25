import { describe, it, expect } from 'vitest';
import { mulawEncode, mulawDecode } from './mulaw.js';

// Exact expected values from the G.711 µ-law expansion at 16-bit scale.
// Source: ITU-T Recommendation G.711 (11/1988), µ-law tables, as implemented in
// the public-domain reference g711.c (Sun Microsystems), ulaw2linear(). These are
// the same values as the common 256-entry µ-law decompression table.
const G711_DECODE: Array<[byte: number, linear: number]> = [
  [0x00, -32124], // loudest negative
  [0x01, -31100],
  [0x0f, -16764],
  [0x40,  -1884],
  [0x7e,     -8], // quietest non-zero negative
  [0x7f,      0], // negative zero
  [0x80,  32124], // loudest positive
  [0x81,  31100],
  [0xc0,   1884],
  [0xf0,    120],
  [0xfe,      8], // quietest non-zero positive
  [0xff,      0], // positive zero
];

describe('mulawDecode matches G.711 exactly (16-bit scale)', () => {
  for (const [byte, linear] of G711_DECODE) {
    it(`0x${byte.toString(16).padStart(2, '0')} decodes to ${linear}`, () => {
      expect(mulawDecode(byte)).toBe(linear);
    });
  }

  it('the full output range is −32124..32124 (Req 3.6, 4.7)', () => {
    let min = Infinity, max = -Infinity;
    for (let b = 0; b <= 255; b++) {
      min = Math.min(min, mulawDecode(b));
      max = Math.max(max, mulawDecode(b));
    }
    expect(min).toBe(-32124);
    expect(max).toBe(32124);
  });

  it('bytes that differ only in the sign bit decode to exact opposites', () => {
    for (let b = 0; b < 0x80; b++) {
      // Sum to 0 rather than comparing to the negation: Object.is(0, -0) is false.
      expect(mulawDecode(b) + mulawDecode(b | 0x80), `0x${b.toString(16)}`).toBe(0);
    }
  });
});

describe('mulawEncode matches G.711', () => {
  it('encodes 0 (silence) to 0xff, the positive zero code', () => {
    expect(mulawEncode(0)).toBe(0xff);
  });

  it('encodes the loudest values to 0x80 and 0x00', () => {
    expect(mulawEncode(32767)).toBe(0x80);
    expect(mulawEncode(-32768)).toBe(0x00);
  });

  it('encodes each G.711 table value back to its byte (except negative zero)', () => {
    for (const [byte, linear] of G711_DECODE) {
      if (byte === 0x7f) continue; // see Req 6.7: 0 encodes as 0xff
      expect(mulawEncode(linear), `${linear}`).toBe(byte);
    }
  });

  it('returns a value in 0–255 for any 16-bit input', () => {
    for (const v of [-32768, -1000, 0, 1000, 32767]) {
      const encoded = mulawEncode(v);
      expect(encoded).toBeGreaterThanOrEqual(0);
      expect(encoded).toBeLessThanOrEqual(255);
    }
  });
});

describe('µ-law round trip (Req 6.7, amended 2026-11-06)', () => {
  it('decode then encode returns the same byte for every byte except 0x7F', () => {
    for (let b = 0; b <= 255; b++) {
      if (b === 0x7f) continue;
      expect(mulawEncode(mulawDecode(b)), `byte 0x${b.toString(16)}`).toBe(b);
    }
  });

  it('0x7F (negative zero) re-encodes as 0xFF (positive zero)', () => {
    expect(mulawDecode(0x7f)).toBe(0);
    expect(mulawEncode(mulawDecode(0x7f))).toBe(0xff);
  });

  it('decoding the re-encoded byte gives the same sample for all 256 bytes', () => {
    for (let b = 0; b <= 255; b++) {
      const pcm = mulawDecode(b);
      expect(mulawDecode(mulawEncode(pcm)), `byte 0x${b.toString(16)}`).toBe(pcm);
    }
  });
});
