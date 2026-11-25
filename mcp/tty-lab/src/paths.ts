// Path rules (requirements.md, Requirement 7): inputs must really live inside the
// repo; outputs go only to the output folder, under names this server makes.
import { readFileSync, existsSync } from 'node:fs';
import { realpath, stat, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** A bad request. The message is safe to show: no file contents, repo-relative paths only. */
export class LabError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LabError';
  }
}

export const MAX_INPUT_BYTES = 50 * 1024 * 1024;

/** The folder holding the repo's package.json (name "teletype"), found from this file. */
export function findRepoRoot(from: string = dirname(fileURLToPath(import.meta.url))): string {
  let dir = from;
  for (;;) {
    const pkg = join(dir, 'package.json');
    if (existsSync(pkg)) {
      try {
        if (JSON.parse(readFileSync(pkg, 'utf8')).name === 'teletype') return dir;
      } catch { /* not ours; keep walking */ }
    }
    const up = dirname(dir);
    if (up === dir) throw new Error('tty-lab: could not find the teletype repo root');
    dir = up;
  }
}

const caseless = process.platform === 'win32' || process.platform === 'darwin';
const norm = (p: string) => (caseless ? p.toLowerCase() : p);

function inside(root: string, p: string): boolean {
  const r = norm(root), q = norm(p);
  return q === r || q.startsWith(r.endsWith(sep) ? r : r + sep);
}

/** Repo-relative path with forward slashes. */
export function toRepoPath(root: string, abs: string): string {
  return relative(root, abs).split(sep).join('/');
}

/**
 * Resolve a caller's path against the repo root and check its real location
 * (after symbolic links) is inside the repo. Returns the absolute real path.
 */
export async function resolveInput(root: string, p: string): Promise<string> {
  if (typeof p !== 'string' || p.length === 0) throw new LabError('path is empty');
  const realRoot = await realpath(root);
  const candidate = resolve(realRoot, p);
  if (!inside(realRoot, candidate)) throw new LabError('path is outside the repository');
  let real: string;
  try {
    real = await realpath(candidate);
  } catch {
    throw new LabError(`file not found: ${toRepoPath(realRoot, candidate)}`);
  }
  if (!inside(realRoot, real)) throw new LabError('path is outside the repository');
  const s = await stat(real);
  if (!s.isFile()) throw new LabError(`not a file: ${toRepoPath(realRoot, real)}`);
  if (s.size > MAX_INPUT_BYTES) throw new LabError(`file is larger than 50 MB: ${toRepoPath(realRoot, real)}`);
  return real;
}

/** Write bytes as <tool>-<hash>.wav in outDir and return the repo-relative path. */
export async function writeOutput(root: string, outDir: string, tool: string, bytes: Uint8Array): Promise<string> {
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
  await mkdir(outDir, { recursive: true });
  const abs = join(outDir, `${tool}-${hash}.wav`);
  await writeFile(abs, bytes);
  return toRepoPath(root, abs);
}
