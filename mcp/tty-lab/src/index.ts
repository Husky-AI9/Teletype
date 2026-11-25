// tty-lab MCP server over stdio. Started by Kiro from .kiro/settings/mcp.json, or
// by hand with `npm run mcp:tty-lab`. stdout carries only MCP messages.
import { join } from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { findRepoRoot } from './paths.js';
import { createServer } from './server.js';

const root = findRepoRoot();
const server = createServer({ root, outDir: join(root, 'mcp', 'tty-lab', 'out') });

server.connect(new StdioServerTransport()).then(
  () => process.stderr.write('tty-lab MCP server ready on stdio\n'),
  (e: unknown) => {
    process.stderr.write(`tty-lab: failed to start: ${(e as Error).message}\n`);
    process.exit(1);
  },
);
