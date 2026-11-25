// Task 10: minimodem oracle cross-check (Req 5.1–5.4).
//
// minimodem is GPL software used here only as an external command — never
// imported, vendored or shipped.  See docs/PRIOR_ART.md.
//
// Skip behaviour (Req 5.3)
// ========================
// We detect minimodem by spawning `minimodem --version`.  ENOENT (not on PATH)
// or a non-zero exit both count as "not installed".  We do NOT use `which`
// because that command is unavailable on Windows.  When missing, every test is
// skipped with a clear installation message and the suite exits 0.
//
// Test structure
// ==============
// Req 5.1 — our encoder → modulator → WAV → minimodem --rx tdd → stdout == text
// Req 5.2 — minimodem --tx tdd (text on stdin) → WAV → our Demodulator → text
//
// Three fixed strings + 20 seeded fast-check strings per direction (numRuns 20).
// Temp WAV files live in os.tmpdir() and are deleted after each test.
//
// minimodem is called at 48000 Hz (its default sample rate) so we get clean
// audio that matches its internal clock exactly.

import { describe, it, expect, beforeAll } from 'vitest';
import { spawnSync }   from 'node:child_process';
import { writeFileSync, readFileSync, unlinkSync, existsSync } from 'node:fs';
import { tmpdir }      from 'node:os';
import { join }        from 'node:path';
import * as fc         from 'fast-check';

import { encodeText }    from '../server/modem/encoder.js';
import { modulate }      from '../server/modem/modulator.js';
import { Demodulator }   from '../server/modem/demodulator.js';
import { createDecoder } from '../server/modem/decoder.js';
import { encodeWav, decodeWav } from '../server/modem/wav.js';
import { TTY_CHARSET }   from '../server/modem/table.js';
import type { DemodulatorEvent } from '../server/modem/types.js';

// ─── Constants ────────────────────────────────────────────────────────────────

const TIMEOUT      = 30_000; // minimodem calls can be slow
const SAMPLE_RATE  = 48000;  // minimodem's default; avoids any resampling

const SKIP_MESSAGE =
  'minimodem not found — install with: ' +
  'apt install minimodem (Linux/WSL) or brew install minimodem (macOS)';

// ─── minimodem availability ───────────────────────────────────────────────────

/**
 * Returns true if `minimodem` is on PATH and responds to --version.
 * Uses spawnSync so we can check synchronously before running any test.
 * Does NOT use `which` — unavailable on Windows.
 */
function minimodemAvailable(): boolean {
  try {
    const result = spawnSync('minimodem', ['--version'], { timeout: 5000 });
    // ENOENT → not installed; any other error or non-zero exit → treat as missing
    if (result.error) return false;
    return result.status === 0;
  } catch {
    return false;
  }
}

const HAVE_MINIMODEM = minimodemAvailable();

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Characters safe to use in oracle tests (printable, letters only to avoid
 *  FIGS-shift edge cases that minimodem may handle differently). */
const TTY_LETTERS = Array.from(TTY_CHARSET).filter(ch =>
  /^[A-Z ]$/.test(ch),
);

const ttyLetterString = fc
  .array(fc.constantFrom(...TTY_LETTERS), { minLength: 4, maxLength: 20 })
  .map(arr => arr.join('').trim())
  .filter(s => s.length >= 3); // ensure at least 3 chars after trim

/** Write samples to a temp WAV file; return the path. */
function writeTempWav(samples: Float32Array, sampleRate: number): string {
  const path = join(tmpdir(), `teletype-mm-${process.pid}-${Date.now()}.wav`);
  writeFileSync(path, encodeWav(samples, sampleRate));
  return path;
}

/** Delete a file if it exists (best-effort cleanup). */
function tryDelete(path: string): void {
  try { if (existsSync(path)) unlinkSync(path); } catch { /* ignore */ }
}

/**
 * Encode text → modulate → write WAV → run `minimodem --rx tdd -f <path>`.
 * Returns minimodem's stdout (trimmed).
 */
function ourAudioToMinimodem(text: string): string {
  const { codes } = encodeText(text);
  const audio     = modulate(codes, { sampleRate: SAMPLE_RATE });
  const wavPath   = writeTempWav(audio, SAMPLE_RATE);
  try {
    const result = spawnSync(
      'minimodem',
      ['--rx', 'tdd', '--quiet', '-f', wavPath, '--samplerate', String(SAMPLE_RATE)],
      { timeout: TIMEOUT, encoding: 'utf8' },
    );
    if (result.error) throw result.error;
    return (result.stdout as string).trim().toUpperCase();
  } finally {
    tryDelete(wavPath);
  }
}

/**
 * Run `minimodem --tx tdd` with text on stdin → write WAV to temp file →
 * read WAV → demodulate with our Demodulator.
 * Returns our decoded text.
 */
function minimodemAudioToOurs(text: string): string {
  const wavPath = join(tmpdir(), `teletype-mm-rx-${process.pid}-${Date.now()}.wav`);
  try {
    const result = spawnSync(
      'minimodem',
      ['--tx', 'tdd', '--quiet', '-f', wavPath, '--samplerate', String(SAMPLE_RATE)],
      {
        input:   text + '\n',
        timeout: TIMEOUT,
        encoding: 'utf8',
      },
    );
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(`minimodem --tx exited ${result.status}: ${result.stderr}`);
    }

    const wavBytes      = new Uint8Array(readFileSync(wavPath));
    const { samples, sampleRate } = decodeWav(wavBytes);

    const codes: number[] = [];
    const demod = new Demodulator({ sampleRate }, (e: DemodulatorEvent) => {
      if (e.type === 'char') codes.push(e.code);
    });
    demod.push(samples);
    return createDecoder().push(codes).trim().toUpperCase();
  } finally {
    tryDelete(wavPath);
  }
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('minimodem oracle cross-check', () => {

  beforeAll(() => {
    if (!HAVE_MINIMODEM) {
      console.log(`\nSkipping minimodem tests: ${SKIP_MESSAGE}\n`);
    }
  });

  // ── Req 5.1: our audio → minimodem ──────────────────────────────────────────

  describe('Req 5.1: our modulator → minimodem --rx tdd', () => {

    it.skipIf(!HAVE_MINIMODEM)(
      'fixed string "HELLO GA"',
      { timeout: TIMEOUT }, () => {
        expect(ourAudioToMinimodem('HELLO GA')).toBe('HELLO GA');
      },
    );

    it.skipIf(!HAVE_MINIMODEM)(
      'fixed string "TEST 123"',
      { timeout: TIMEOUT }, () => {
        expect(ourAudioToMinimodem('TEST 123')).toBe('TEST 123');
      },
    );

    it.skipIf(!HAVE_MINIMODEM)(
      'fixed string "THE QUICK BROWN FOX"',
      { timeout: TIMEOUT }, () => {
        expect(ourAudioToMinimodem('THE QUICK BROWN FOX')).toBe('THE QUICK BROWN FOX');
      },
    );

    it.skipIf(!HAVE_MINIMODEM)(
      "fixed string with figures \"IT'S $5, OK?\" (codes 9 and 11)",
      { timeout: TIMEOUT }, () => {
        expect(ourAudioToMinimodem("IT'S $5, OK?")).toBe("IT'S $5, OK?");
      },
    );

    it.skipIf(!HAVE_MINIMODEM)(
      'property: our audio → minimodem matches for 20 random letter strings (Req 5.1)',
      { timeout: TIMEOUT * 5 }, () => {
        fc.assert(
          fc.property(ttyLetterString, (text) => {
            const decoded = ourAudioToMinimodem(text);
            expect(decoded, `our→mm for "${text}"`).toBe(text.toUpperCase());
          }),
          { numRuns: 20, seed: 600 },
        );
      },
    );

  });

  // ── Req 5.2: minimodem audio → our demodulator ──────────────────────────────

  describe('Req 5.2: minimodem --tx tdd → our Demodulator', () => {

    it.skipIf(!HAVE_MINIMODEM)(
      'fixed string "HELLO GA"',
      { timeout: TIMEOUT }, () => {
        expect(minimodemAudioToOurs('HELLO GA')).toBe('HELLO GA');
      },
    );

    it.skipIf(!HAVE_MINIMODEM)(
      'fixed string "TEST 123"',
      { timeout: TIMEOUT }, () => {
        expect(minimodemAudioToOurs('TEST 123')).toBe('TEST 123');
      },
    );

    it.skipIf(!HAVE_MINIMODEM)(
      'fixed string "THE QUICK BROWN FOX"',
      { timeout: TIMEOUT }, () => {
        expect(minimodemAudioToOurs('THE QUICK BROWN FOX')).toBe('THE QUICK BROWN FOX');
      },
    );

    it.skipIf(!HAVE_MINIMODEM)(
      "fixed string with figures \"IT'S $5, OK?\" (codes 9 and 11)",
      { timeout: TIMEOUT }, () => {
        expect(minimodemAudioToOurs("IT'S $5, OK?")).toBe("IT'S $5, OK?");
      },
    );

    it.skipIf(!HAVE_MINIMODEM)(
      'property: minimodem audio → our demodulator matches for 20 random letter strings (Req 5.2)',
      { timeout: TIMEOUT * 5 }, () => {
        fc.assert(
          fc.property(ttyLetterString, (text) => {
            const decoded = minimodemAudioToOurs(text);
            expect(decoded, `mm→ours for "${text}"`).toBe(text.toUpperCase());
          }),
          { numRuns: 20, seed: 601 },
        );
      },
    );

  });

});
