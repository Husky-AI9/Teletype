import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createGuard } from './guard.js';
import { runGuarded } from './pipeline.js';
import { INSTRUCTION, DEFAULT_EMERGENCY_PHRASES } from './defaults.js';
import { randomCase, repeatALetter, safeText } from '../../tests/guard-arbitraries.js';

const guard = createGuard({ log: () => {} });
const PUNCT = ['.', ',', '!', '?', '-', ';', ':'];

const phraseInput = fc.constantFrom(...DEFAULT_EMERGENCY_PHRASES)
  .chain(p => fc.tuple(
    safeText(5),
    fc.constant(p).chain(randomCase).chain(repeatALetter),
    fc.constantFrom('', ...PUNCT),
    safeText(5),
  ))
  .map(([before, phrase, punct, after]) => `${before} ${phrase}${punct} ${after}`);

describe('guarded runner properties', () => {
  it('for any input with a default phrase, the first printed line is the instruction (Req 5.2, 1.4)', async () => {
    await fc.assert(
      fc.asyncProperty(phraseInput, fc.array(fc.string({ maxLength: 20 }), { maxLength: 3 }), async (text, handlerLines) => {
        const out: string[] = [];
        await runGuarded(guard, { text, userId: 'u-1', channel: 'tty' }, () => handlerLines, l => out.push(l));
        expect(out[0], JSON.stringify(text)).toBe(INSTRUCTION);
        expect(out.slice(1)).toEqual(handlerLines);
      }),
      { numRuns: 300, seed: 830 },
    );
  });
});
