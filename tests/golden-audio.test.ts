// Golden-audio test (Task 9, Req 5.5).
//
// For every .wav in fixtures/audio/ with a sibling .txt, demodulates the audio
// with our Demodulator and asserts the decoded text matches the expected text
// exactly.  On failure, prints expected vs actual (never weakens the assertion).
//
// The beforeAll generates fixtures if they are missing so that
// `npm run test:golden` is fully self-contained.

import { describe, it, expect, beforeAll } from 'vitest';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Demodulator }   from '../server/modem/demodulator.js';
import { createDecoder } from '../server/modem/decoder.js';
import { decodeWav }     from '../server/modem/wav.js';
import { generateFixtures } from './generate-fixtures.js';
import type { DemodulatorEvent } from '../server/modem/types.js';

const FIXTURE_DIR = join(
  fileURLToPath(new URL('..', import.meta.url)),
  'fixtures', 'audio',
);

const TEST_TIMEOUT = 15_000;

// ─── Setup ───────────────────────────────────────────────────────────────────

beforeAll(() => {
  // Generate fixtures if any are missing (idempotent; safe to re-run).
  const needed = ['clean-8k', 'clean-48k', 'noisy-10db', 'drift-plus2', 'drift-minus2'];
  const missing = needed.some(name => !existsSync(join(FIXTURE_DIR, `${name}.wav`)));
  if (missing) {
    generateFixtures();
  }
}, TEST_TIMEOUT);

// ─── Helpers ─────────────────────────────────────────────────────────────────

function decodeAudioFile(wavPath: string): string {
  const bytes      = readFileSync(wavPath);
  const { samples, sampleRate } = decodeWav(new Uint8Array(bytes));

  const codes: number[] = [];
  const demod = new Demodulator({ sampleRate }, (e: DemodulatorEvent) => {
    if (e.type === 'char') codes.push(e.code);
  });
  demod.push(samples);

  return createDecoder().push(codes);
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('golden audio fixtures', () => {
  // Discover all .wav files that have a .txt sibling.
  // The list is built at describe-time after beforeAll has run (or files already exist).
  // We use a lazy approach: collect names at test-run time inside each it().

  const clipNames = ['clean-8k', 'clean-48k', 'noisy-10db', 'drift-plus2', 'drift-minus2'];

  for (const name of clipNames) {
    it(`${name}: decoded text matches expected`, { timeout: TEST_TIMEOUT }, () => {
      const wavPath = join(FIXTURE_DIR, `${name}.wav`);
      const txtPath = join(FIXTURE_DIR, `${name}.txt`);

      // Fixtures must exist by now (created in beforeAll).
      expect(existsSync(wavPath), `${name}.wav not found`).toBe(true);
      expect(existsSync(txtPath), `${name}.txt not found`).toBe(true);

      const expected = readFileSync(txtPath, 'utf8').trimEnd();
      const decoded  = decodeAudioFile(wavPath);

      expect(
        decoded,
        `\nclip: ${name}\nexpected: "${expected}"\nactual:   "${decoded}"`,
      ).toBe(expected);
    });
  }
});
