// Baudot codec CLI — manual smoke-test tool for the modem.
// Not shipped; no runtime dependencies beyond Node built-ins.
//
// Usage:
//   npx tsx server/modem/cli.ts encode "HELLO GA" output.wav -r 48000
//   npx tsx server/modem/cli.ts decode output.wav
//
// The sample rate flag also accepts --rate 48000 and --rate=48000.
// `npm run modem -- …` works for the default 8000 Hz, but in PowerShell npm
// swallows rate flags (it sees them as its own options), so call npx tsx
// directly when you need another rate.

import { readFileSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';

import { encodeText }    from './encoder.js';
import { modulate }      from './modulator.js';
import { Demodulator }   from './demodulator.js';
import { createDecoder } from './decoder.js';
import { encodeWav, decodeWav } from './wav.js';
import type { DemodulatorEvent } from './types.js';

// ─── Argument parsing ─────────────────────────────────────────────────────────

function usage(): never {
  process.stderr.write(
    'Usage:\n' +
    '  modem encode <text> <output.wav> [--rate 8000|48000 | --rate=N | -r N]\n' +
    '  modem decode <input.wav>\n',
  );
  process.exit(1);
}

function fatal(msg: string): never {
  process.stderr.write(`error: ${msg}\n`);
  process.exit(1);
}

const args = process.argv.slice(2);
if (args.length < 2) usage();

const subcommand = args[0];

// ─── encode ──────────────────────────────────────────────────────────────────

if (subcommand === 'encode') {
  // encode <text> <output.wav> [--rate N | --rate=N | -r N]
  // Flags may appear anywhere after the subcommand; the rest are positionals.
  const positionals: string[] = [];
  let rateArg: string | undefined;
  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    if (a === '--rate' || a === '-r') {
      if (i + 1 >= args.length) fatal(`${a} needs a value, e.g. ${a} 48000`);
      rateArg = args[++i];
    } else if (a.startsWith('--rate=')) {
      rateArg = a.slice('--rate='.length);
    } else if (a.startsWith('-') && a.length > 1) {
      fatal(`unknown option "${a}"`);
    } else {
      positionals.push(a);
    }
  }
  if (positionals.length !== 2) usage();
  const [text, outPath] = positionals;

  let sampleRate = 8000;
  if (rateArg !== undefined) {
    const n = Number(rateArg);
    if (!Number.isInteger(n) || n <= 0) {
      fatal(`sample rate must be a positive integer, got "${rateArg}"`);
    }
    sampleRate = n;
  }

  const t0 = performance.now();

  const { codes, substitutions } = encodeText(text);
  const audio = modulate(codes, { sampleRate });
  const wav   = encodeWav(audio, sampleRate);

  try {
    writeFileSync(outPath, wav);
  } catch (e: unknown) {
    fatal(`could not write ${outPath}: ${(e as NodeJS.ErrnoException).message}`);
  }

  const ms = (performance.now() - t0).toFixed(1);
  const dur = (audio.length / sampleRate * 1000).toFixed(0);

  process.stdout.write(
    `encoded ${text.length} char(s), ${codes.length} codes, ${audio.length} samples` +
    ` (${dur} ms audio) at ${sampleRate} Hz in ${ms} ms -> ${outPath}\n`,
  );

  if (substitutions.length > 0) {
    for (const s of substitutions) {
      process.stderr.write(
        `substitution: position ${s.index} "${s.original}" -> "?"\n`,
      );
    }
  }

  process.exit(0);
}

// ─── decode ──────────────────────────────────────────────────────────────────

if (subcommand === 'decode') {
  // decode <input.wav>
  if (args.length < 2) usage();
  const inPath = args[1];

  let wavBytes: Uint8Array;
  try {
    wavBytes = new Uint8Array(readFileSync(inPath));
  } catch (e: unknown) {
    fatal(`could not read ${inPath}: ${(e as NodeJS.ErrnoException).message}`);
  }

  let samples: Float32Array;
  let sampleRate: number;
  try {
    ({ samples, sampleRate } = decodeWav(wavBytes));
  } catch (e: unknown) {
    fatal(`${inPath} is not a valid 16-bit mono PCM WAV: ${(e as Error).message}`);
  }

  let carrierEvents  = 0;
  let framingErrors  = 0;
  const charCodes: number[] = [];

  const demod = new Demodulator({ sampleRate }, (e: DemodulatorEvent) => {
    if (e.type === 'char')          charCodes.push(e.code);
    if (e.type === 'carrier-on')    carrierEvents++;
    if (e.type === 'framing-error') framingErrors++;
  });
  demod.push(samples);

  const text = createDecoder().push(charCodes);

  // Decoded text → stdout
  process.stdout.write(text + '\n');

  // Diagnostics → stderr so they don't pollute piped output
  process.stderr.write(
    `decoded ${charCodes.length} code(s)` +
    `, carrier-on events: ${carrierEvents}` +
    `, framing errors: ${framingErrors}\n`,
  );

  process.exit(0);
}

// ─── unknown subcommand ───────────────────────────────────────────────────────

fatal(`unknown subcommand "${subcommand}", expected encode or decode`);
