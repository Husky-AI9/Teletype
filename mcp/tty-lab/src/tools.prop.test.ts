import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fc from 'fast-check';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { TTY_CHARSET } from '../../../server/modem/table.js';
import { findRepoRoot } from './paths.js';
import { encodeTdd, decodeTdd, type LabContext } from './tools.js';

const root = findRepoRoot();
let ctx: LabContext;
let scratch: string;
beforeAll(() => {
  scratch = mkdtempSync(join(root, 'mcp', 'tty-lab', '.test-'));
  ctx = { root, outDir: join(scratch, 'out') };
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** TTY-printable: the modem's charset without CR, LF and NUL. */
const PRINTABLE = Array.from(TTY_CHARSET).filter((c) => c !== '\r' && c !== '\n' && c !== '\0').sort();

describe('tty-lab round trip (Property 1)', () => {
  it('encode_tdd then decode_tdd returns the same text for any TTY-printable string', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ unit: fc.constantFrom(...PRINTABLE), minLength: 1, maxLength: 40 }), async (text) => {
        const { path } = await encodeTdd(ctx, { text });
        const out = await decodeTdd(ctx, { wavPath: path });
        expect(out.text, JSON.stringify(text)).toBe(text);
      }),
      { seed: 5150, numRuns: 50 },
    );
  }, 60_000);
});
