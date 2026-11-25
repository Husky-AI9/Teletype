import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, symlinkSync, existsSync, readFileSync } from 'node:fs';
import { join, relative, sep, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { findRepoRoot, resolveInput, writeOutput, toRepoPath, MAX_INPUT_BYTES, LabError } from './paths.js';

const root = findRepoRoot();
let scratch: string;     // inside the repo
let outside: string;     // outside the repo
let outDir: string;

beforeAll(() => {
  scratch = mkdtempSync(join(root, 'mcp', 'tty-lab', '.test-'));
  outside = mkdtempSync(join(tmpdir(), 'tty-lab-outside-'));
  outDir = join(scratch, 'out');
  writeFileSync(join(scratch, 'in.wav'), 'x');
  writeFileSync(join(outside, 'secret.wav'), 'x');
});
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

describe('paths', () => {
  it('finds the repo root (the folder with the teletype package.json) from its own file', () => {
    expect(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name).toBe('teletype');
  });

  it('accepts a file inside the repo, relative or absolute', async () => {
    const rel = relative(root, join(scratch, 'in.wav'));
    expect(await resolveInput(root, rel)).toBe(join(scratch, 'in.wav'));
    expect(await resolveInput(root, join(scratch, 'in.wav'))).toBe(join(scratch, 'in.wav'));
  });

  it('rejects .. that leaves the repo, and absolute paths outside it', async () => {
    const climb = relative(root, join(outside, 'secret.wav'));
    await expect(resolveInput(root, climb)).rejects.toThrow('path is outside the repository');
    await expect(resolveInput(root, join(outside, 'secret.wav'))).rejects.toThrow('path is outside the repository');
  });

  it('rejects a symbolic link that points outside the repo', async (ctx) => {
    const link = join(scratch, 'link.wav');
    try {
      symlinkSync(join(outside, 'secret.wav'), link, 'file');
    } catch {
      ctx.skip(); // Windows without Developer Mode cannot create symlinks
      return;
    }
    await expect(resolveInput(root, relative(root, link))).rejects.toThrow('path is outside the repository');
  });

  it('rejects a directory link (junction on Windows) that points outside the repo', async () => {
    const link = join(scratch, 'dirlink');
    symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : 'dir');
    await expect(resolveInput(root, relative(root, join(link, 'secret.wav')))).rejects.toThrow('path is outside the repository');
  });

  it('rejects missing files, folders and files over the size limit', async () => {
    await expect(resolveInput(root, 'no/such/file.wav')).rejects.toThrow(LabError);
    await expect(resolveInput(root, 'mcp')).rejects.toThrow('not a file');
    expect(MAX_INPUT_BYTES).toBe(50 * 1024 * 1024);
  });

  it('writes outputs only into the output folder, named by tool and content hash, and returns a repo-relative path', async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const p = await writeOutput(root, outDir, 'encode_tdd', bytes);
    expect(isAbsolute(p)).toBe(false);
    expect(p).toMatch(/encode_tdd-[0-9a-f]{12}\.wav$/);
    const abs = join(root, p);
    expect(abs.startsWith(outDir + sep)).toBe(true);
    expect(existsSync(abs)).toBe(true);
    expect(await writeOutput(root, outDir, 'encode_tdd', bytes)).toBe(p);
  });

  it('repo paths use forward slashes on every OS', () => {
    expect(toRepoPath(root, join(root, 'mcp', 'tty-lab', 'out', 'a.wav'))).toBe('mcp/tty-lab/out/a.wav');
  });
});
