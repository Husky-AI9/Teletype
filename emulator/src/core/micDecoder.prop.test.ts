// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { loadFixtures, upsample, decodeInChunks } from '../test/audioFixtures';

const fixtures = loadFixtures().map((f) => ({
  ...f,
  up: f.sampleRate === 8000 ? upsample(f.samples, 6) : null,
}));

describe('MicDecoder properties', () => {
  it('Property 3 (and 1): every fixture clip decodes to its text in any chunking, at its own rate and upsampled to 48 kHz', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...fixtures),
        fc.boolean(),
        fc.array(fc.integer({ min: 1, max: 6000 }), { minLength: 1, maxLength: 8 }),
        (f, useUp, sizes) => {
          const [x, rate] = useUp && f.up ? [f.up, 48000] : [f.samples, f.sampleRate];
          expect(decodeInChunks(x, rate, sizes).text, `${f.name} at ${rate}`).toBe(f.text);
        },
      ),
      { seed: 4545, numRuns: 25 },
    );
  }, 60_000);
});
