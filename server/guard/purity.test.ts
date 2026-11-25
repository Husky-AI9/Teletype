// server/guard must run in the browser emulator unchanged, so its sources may
// use ECMAScript built-ins only. tsconfig.guard.json enforces this at compile
// time; this test is a second check that also catches `any`-typed escapes.

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('.', import.meta.url));
const SOURCES = readdirSync(DIR).filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts'));

/** Remove comments so words like "process" in prose do not count. */
function code(file: string): string {
  return readFileSync(join(DIR, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

const FORBIDDEN: Array<[string, RegExp]> = [
  ['process', /\bprocess\b/],
  ['require', /\brequire\s*\(/],
  ['window', /\bwindow\b/],
  ['document', /\bdocument\b/],
  ['globalThis', /\bglobalThis\b/],
  ['Buffer', /\bBuffer\b/],
  ['console', /\bconsole\b/],
  ['fetch', /\bfetch\s*\(/],
  ['timers', /\b(setTimeout|setInterval|setImmediate|queueMicrotask)\b/],
  ['dynamic import', /\bimport\s*\(/],
];

describe('server/guard purity', () => {
  it('has source files to check', () => {
    expect(SOURCES).toEqual(expect.arrayContaining([
      'defaults.ts', 'errors.ts', 'guard.ts', 'index.ts', 'normalize.ts', 'numbers.ts',
      'phrases.ts', 'pipeline.ts', 'types.ts',
    ]));
  });

  for (const file of SOURCES) {
    it(`${file} uses no Node or browser APIs`, () => {
      const src = code(file);
      for (const [name, re] of FORBIDDEN) {
        expect(re.test(src), `${file} uses ${name}`).toBe(false);
      }
    });

    it(`${file} imports only from inside server/guard`, () => {
      const specifiers = [...code(file).matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map(m => m[1]);
      for (const s of specifiers) {
        expect(s.startsWith('./') && !s.includes('/', 2), `${file} imports ${s}`).toBe(true);
      }
    });
  }
});
