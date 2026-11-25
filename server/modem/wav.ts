// WAV file encode / decode helpers — no runtime dependencies.
// Supports 16-bit PCM mono only (the only format needed for TTY audio).
//
// WAV format reference: "Multimedia Programming Interface and Data Specifications 1.0"
// (Microsoft / IBM, August 1991).  The RIFF/WAV layout used here is the canonical
// minimal mono PCM form:
//
//   RIFF chunk (12 bytes)
//   fmt  sub-chunk (24 bytes, PCM format)
//   data sub-chunk (8 bytes header + n × 2 bytes samples)
//
// Total header = 44 bytes.

/** WAV header size in bytes for 16-bit PCM mono. */
const HEADER_BYTES = 44;

/**
 * Encode a Float32Array of linear PCM samples into a 16-bit mono WAV file.
 *
 * Samples are expected in the [-1, 1] range; values outside that range are
 * clamped before conversion to avoid wrap-around clipping.
 *
 * @param samples     Float32Array of linear PCM, values in [-1, 1].
 * @param sampleRate  Sample rate in Hz (e.g. 8000 or 48000).
 * @returns           Uint8Array containing the complete WAV file.
 */
export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const numSamples  = samples.length;
  const byteRate    = sampleRate * 2;          // 1 channel × 2 bytes/sample
  const blockAlign  = 2;                        // 1 channel × 2 bytes/sample
  const dataBytes   = numSamples * blockAlign;
  const totalBytes  = HEADER_BYTES + dataBytes;

  const buf  = new ArrayBuffer(totalBytes);
  const view = new DataView(buf);
  const enc  = new TextEncoder();

  function writeStr(offset: number, s: string): void {
    const bytes = enc.encode(s);
    for (let i = 0; i < bytes.length; i++) view.setUint8(offset + i, bytes[i]);
  }

  // RIFF chunk
  writeStr(0,  'RIFF');
  view.setUint32(4,  totalBytes - 8,   true);  // ChunkSize
  writeStr(8,  'WAVE');

  // fmt sub-chunk
  writeStr(12, 'fmt ');
  view.setUint32(16, 16,           true);       // Subchunk1Size (PCM = 16)
  view.setUint16(20, 1,            true);       // AudioFormat: PCM = 1
  view.setUint16(22, 1,            true);       // NumChannels: mono = 1
  view.setUint32(24, sampleRate,   true);       // SampleRate
  view.setUint32(28, byteRate,     true);       // ByteRate
  view.setUint16(32, blockAlign,   true);       // BlockAlign
  view.setUint16(34, 16,           true);       // BitsPerSample

  // data sub-chunk
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);          // Subchunk2Size

  // Sample data: Float32 → Int16 (clamp + scale)
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    // Scale to [-32768, 32767]; avoid -32768 for the exact value -1 for symmetry
    const s16 = clamped < 0
      ? Math.round(clamped * 32768)
      : Math.round(clamped * 32767);
    view.setInt16(HEADER_BYTES + i * 2, s16, true);
  }

  return new Uint8Array(buf);
}

/**
 * Decode a 16-bit mono PCM WAV file into a Float32Array of linear PCM samples.
 *
 * Throws if the file is not a valid 16-bit mono PCM WAV.
 *
 * @param bytes  Uint8Array containing the WAV file.
 * @returns      { samples: Float32Array, sampleRate: number }
 */
export function decodeWav(bytes: Uint8Array): { samples: Float32Array; sampleRate: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  function readStr(offset: number, len: number): string {
    return String.fromCharCode(...bytes.slice(offset, offset + len));
  }

  if (readStr(0, 4) !== 'RIFF') throw new Error('decodeWav: not a RIFF file');
  if (readStr(8, 4) !== 'WAVE') throw new Error('decodeWav: RIFF type is not WAVE');

  // Locate fmt and data sub-chunks by scanning (handles optional extra chunks)
  let fmtOffset  = -1;
  let dataOffset = -1;
  let dataSize   = 0;
  let pos = 12;
  while (pos + 8 <= bytes.length) {
    const id   = readStr(pos, 4);
    const size = view.getUint32(pos + 4, true);
    if (id === 'fmt ')  fmtOffset  = pos + 8;
    if (id === 'data') { dataOffset = pos + 8; dataSize = size; }
    pos += 8 + size + (size & 1); // align to 2-byte boundary
  }

  if (fmtOffset < 0)  throw new Error('decodeWav: no fmt chunk');
  if (dataOffset < 0) throw new Error('decodeWav: no data chunk');

  const audioFormat  = view.getUint16(fmtOffset,      true);
  const numChannels  = view.getUint16(fmtOffset + 2,  true);
  const sampleRate   = view.getUint32(fmtOffset + 4,  true);
  const bitsPerSample= view.getUint16(fmtOffset + 14, true);

  if (audioFormat !== 1)   throw new Error(`decodeWav: audio format ${audioFormat} is not PCM (1)`);
  if (numChannels !== 1)   throw new Error(`decodeWav: ${numChannels} channels; only mono (1) supported`);
  if (bitsPerSample !== 16) throw new Error(`decodeWav: ${bitsPerSample}-bit audio; only 16-bit supported`);

  const numSamples = Math.floor(dataSize / 2);
  const samples    = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    const s16 = view.getInt16(dataOffset + i * 2, true);
    samples[i] = s16 / (s16 < 0 ? 32768 : 32767);
  }

  return { samples, sampleRate };
}
