import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { findRepoRoot } from './paths.js';
import { createServer, TOOL_NAMES } from './server.js';

const root = findRepoRoot();
let scratch: string;
let client: Client;

beforeAll(async () => {
  scratch = mkdtempSync(join(root, 'mcp', 'tty-lab', '.test-'));
  const server = createServer({ root, outDir: join(scratch, 'out') });
  const [a, b] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: 'tty-lab-test', version: '0.0.0' });
  await Promise.all([server.connect(a), client.connect(b)]);
});
afterAll(async () => {
  await client.close();
  rmSync(scratch, { recursive: true, force: true });
});

describe('tty-lab MCP server', () => {
  it('lists exactly the five tools, each with a description and an input schema', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...TOOL_NAMES].sort());
    expect(TOOL_NAMES).toEqual(['encode_tdd', 'decode_tdd', 'add_noise', 'apply_drift', 'simulate_collision']);
    for (const t of tools) {
      expect(t.description, t.name).toBeTruthy();
      expect(t.inputSchema.type).toBe('object');
    }
    const encode = tools.find((t) => t.name === 'encode_tdd')!;
    expect(Object.keys(encode.inputSchema.properties ?? {}).sort()).toEqual(['sampleRate', 'text']);
    expect(encode.inputSchema.required).toEqual(['text']);
  });

  it('a good call returns structured content and the same JSON as text', async () => {
    const r = await client.callTool({ name: 'encode_tdd', arguments: { text: 'GA' } });
    expect(r.isError).toBeFalsy();
    const sc = r.structuredContent as { path: string; sampleRate: number };
    expect(sc.sampleRate).toBe(8000);
    expect(sc.path).toMatch(/encode_tdd-[0-9a-f]{12}\.wav$/);
    const text = (r.content as Array<{ type: string; text: string }>)[0].text;
    expect(JSON.parse(text)).toEqual(sc);
    const d = await client.callTool({ name: 'decode_tdd', arguments: { wavPath: sc.path } });
    expect((d.structuredContent as { text: string }).text).toBe('GA');
  });

  it('a call that breaks a rule returns isError with a plain message', async () => {
    const r = await client.callTool({ name: 'decode_tdd', arguments: { wavPath: '../../outside.wav' } });
    expect(r.isError).toBe(true);
    expect((r.content as Array<{ text: string }>)[0].text).toContain('outside the repository');
  });

  it('arguments out of range are rejected before the handler runs', async () => {
    const r = await client.callTool({ name: 'add_noise', arguments: { wavPath: 'x.wav', snrDb: 99, seed: 1 } });
    expect(r.isError).toBe(true);
  });
});
