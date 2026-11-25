// Registers the five tty-lab tools on an McpServer (design.md, Components).
// SDK usage checked on Context7: /modelcontextprotocol/typescript-sdk/v1.x, docs/server.md.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { LabError } from './paths.js';
import {
  encodeTdd, decodeTdd, addNoiseTool, applyDriftTool, simulateCollision, LIMITS, type LabContext,
} from './tools.js';

export const TOOL_NAMES = ['encode_tdd', 'decode_tdd', 'add_noise', 'apply_drift', 'simulate_collision'] as const;

const wavPath = (what: string) => z.string().min(1).describe(`${what}: a 16-bit mono PCM WAV inside the repo (repo-relative or absolute)`);

/** Run a handler; a LabError becomes a tool error, anything else is rethrown. */
async function run<T extends object>(fn: () => Promise<T>) {
  try {
    const out = await fn();
    return { content: [{ type: 'text' as const, text: JSON.stringify(out) }], structuredContent: out as Record<string, unknown> };
  } catch (e) {
    if (e instanceof LabError) return { isError: true, content: [{ type: 'text' as const, text: e.message }] };
    throw e;
  }
}

export function createServer(ctx: LabContext): McpServer {
  const server = new McpServer({ name: 'tty-lab', version: '0.1.0' });

  server.registerTool('encode_tdd', {
    title: 'Encode TTY text to audio',
    description: 'Encode text as US TTY (Baudot, 45.45 baud, 1400/1800 Hz FSK) with server/modem and write a WAV to mcp/tty-lab/out/. Returns the path, duration, code count and any characters replaced with ?.',
    inputSchema: {
      text: z.string().min(1).max(LIMITS.textMax).describe('Text to send'),
      sampleRate: z.number().int().min(LIMITS.sampleRateMin).max(LIMITS.sampleRateMax).optional().describe('Sample rate in Hz (default 8000)'),
    },
  }, async (args) => run(() => encodeTdd(ctx, args)));

  server.registerTool('decode_tdd', {
    title: 'Decode TTY audio',
    description: 'Decode a TTY WAV with server/modem. Returns the text and every event in order with its time (carrier-on, carrier-off, char with code, text and confidence, framing-error), plus a summary.',
    inputSchema: { wavPath: wavPath('File to decode') },
  }, async (args) => run(() => decodeTdd(ctx, args)));

  server.registerTool('add_noise', {
    title: 'Add seeded white noise',
    description: 'Add white Gaussian noise at snrDb relative to the signal RMS. The same seed always gives the same file. Writes a new WAV.',
    inputSchema: {
      wavPath: wavPath('Input file'),
      snrDb: z.number().min(LIMITS.snrMin).max(LIMITS.snrMax).describe('Signal-to-noise ratio in dB'),
      seed: z.number().int().describe('Noise seed (integer)'),
    },
  }, async (args) => run(() => addNoiseTool(ctx, args)));

  server.registerTool('apply_drift', {
    title: 'Apply sender clock drift',
    description: 'Simulate a sender clock running percent fast (negative: slow): bits get shorter and tones higher by the same factor. Deterministic. Writes a new WAV.',
    inputSchema: {
      wavPath: wavPath('Input file'),
      percent: z.number().min(-LIMITS.driftMax).max(LIMITS.driftMax).describe('Clock error in percent, e.g. 2 or -1.5'),
    },
  }, async (args) => run(() => applyDriftTool(ctx, args)));

  server.registerTool('simulate_collision', {
    title: 'Simulate a half-duplex collision',
    description: 'Mix signal B into signal A starting offsetMs after A, as when both ends transmit at once. Scales down to avoid clipping and says so. Writes a new WAV.',
    inputSchema: {
      wavA: wavPath('First signal'),
      wavB: wavPath('Second signal (same sample rate)'),
      offsetMs: z.number().min(0).max(LIMITS.offsetMaxMs).describe('Delay of B after the start of A, in ms'),
    },
  }, async (args) => run(() => simulateCollision(ctx, args)));

  return server;
}
