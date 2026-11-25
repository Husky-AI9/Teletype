// G.711 µ-law (mu-law) encode and decode helpers, 16-bit linear PCM scale.
//
// Source: ITU-T Recommendation G.711 (11/1988), "Pulse code modulation (PCM)
// of voice frequencies", µ-law tables. The bit-level algorithm follows the
// widely used public-domain reference implementation g711.c (Sun Microsystems),
// functions ulaw2linear and linear2ulaw. Decoded values run from −32124 to
// +32124, the level Twilio Media Streams audio is processed at (Req 3.6, 4.7).
//
// Byte round trip (Req 6.7, amended 2026-11-06)
// =============================================
// For every byte except 0x7F, mulawEncode(mulawDecode(b)) === b. G.711 has two
// zero codes: 0x7F (negative zero) and 0xFF (positive zero). Both decode to 0,
// and the encoder can only return one byte for 0, so 0x7F re-encodes as 0xFF.

/** Bias added before segment search (0x84 = 132 in the 16-bit domain). */
const BIAS = 0x84;
/** Largest magnitude the encoder accepts in the 14-bit domain (g711.c CLIP). */
const CLIP = 8159;
/** Upper end of each of the 8 segments in the 14-bit domain (g711.c seg_uend). */
const SEG_END = [0x3f, 0x7f, 0xff, 0x1ff, 0x3ff, 0x7ff, 0xfff, 0x1fff];

/** µ-law byte → 16-bit linear PCM, built once from the G.711 expansion. */
const DECODE_TABLE: Int16Array = (() => {
  const table = new Int16Array(256);
  for (let i = 0; i < 256; i++) {
    const u = ~i & 0xff;                       // G.711 transmits µ-law bits inverted
    let t = ((u & 0x0f) << 3) + BIAS;          // quantisation step, plus bias
    t <<= (u & 0x70) >> 4;                     // shift by segment number
    table[i] = (u & 0x80) ? BIAS - t : t - BIAS;
  }
  return table;
})();

/**
 * Decode an 8-bit µ-law byte to a 16-bit linear PCM sample (−32124..32124).
 *
 * @param mulaw  µ-law byte 0–255 (as delivered by Twilio Media Streams).
 */
export function mulawDecode(mulaw: number): number {
  return DECODE_TABLE[mulaw & 0xff];
}

/**
 * Encode a 16-bit linear PCM sample to an 8-bit µ-law byte.
 *
 * Input is rounded and clamped to −32768..32767. For every byte b except 0x7F,
 * mulawEncode(mulawDecode(b)) === b; 0 always encodes as 0xFF.
 *
 * @param sample  Linear PCM sample, 16-bit scale.
 * @returns       µ-law byte 0–255.
 */
export function mulawEncode(sample: number): number {
  let pcm = Math.round(Math.max(-32768, Math.min(32767, sample))) >> 2; // to 14 bits

  let mask: number;
  if (pcm < 0) {
    pcm = -pcm;
    mask = 0x7f;   // negative: sign bit 0 after inversion
  } else {
    mask = 0xff;   // positive or zero: sign bit 1 after inversion
  }
  if (pcm > CLIP) pcm = CLIP;
  pcm += BIAS >> 2;

  let seg = 0;
  while (seg < 8 && pcm > SEG_END[seg]) seg++;
  if (seg >= 8) return 0x7f ^ mask;            // out of range: loudest code

  const uval = (seg << 4) | ((pcm >> (seg + 1)) & 0x0f);
  return uval ^ mask;
}
