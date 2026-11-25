# Design Document: tty-lab-mcp

## Overview

A stdio MCP server in `mcp/tty-lab/` with five tools over `server/modem`. Each
tool is a plain async function (a *handler*) that takes validated arguments and a
context (repo root, output folder) and returns a JSON-able result. `server.ts`
registers the handlers with the SDK; `index.ts` connects that server to stdio.
Tests call the handlers directly, and call the registered server through the
SDK's in-memory transport to check the tool list.

SDK facts used here were checked on Context7 (`/modelcontextprotocol/typescript-sdk/v1.x`,
docs/server.md and README.md, 2026-11-07): `McpServer` from
`@modelcontextprotocol/sdk/server/mcp.js`, `StdioServerTransport` from
`@modelcontextprotocol/sdk/server/stdio.js`, `registerTool(name, { title,
description, inputSchema, outputSchema }, handler)` with Zod raw shapes, and
results of `{ content: [{ type: 'text', text }], structuredContent }`. The SDK
needs `zod` (3.25 or later) as a peer dependency.

Kiro facts (kiro.dev/docs/mcp/configuration.md, checked 2026-11-07): workspace
servers start with the workspace root as their working directory, `autoApprove`
takes plain tool names, and saving `mcp.json` reconnects servers between turns.

### Decisions

#### 1. The repo root comes from the file, not the working directory

`paths.ts` walks up from `import.meta.url` to the folder that holds the repo's
`package.json` (name `teletype`). Kiro happens to start servers in the workspace
root, but the guard should not depend on that.

#### 2. Path checks use real paths

`resolveInput(p)` resolves `p` against the repo root, then `fs.realpath`s it, and
checks that the result equals the root or starts with `root + path.sep`
(case-insensitive on Windows). This rejects `..`, absolute paths elsewhere and
symbolic links that point out. Only regular files up to 50 MB are accepted.

#### 3. Output names are generated

Outputs are `<tool>-<12 hex chars of SHA-256 of the WAV bytes>.wav` in the output
folder. Content-addressed names make reruns idempotent (the same seeded input gives
the same file) and need no caller-supplied paths. The folder is created on demand.

#### 4. Seeded noise

A 32-bit LCG (the same constants as `tests/noise-1000.slow.test.ts`) feeds a
Box-Muller transform. Noise RMS = signal RMS / 10^(snrDb/20), signal RMS taken
over the whole input. Values are clamped to [-1, 1] when written (16-bit WAV), and
the result reports how many samples clipped.

#### 5. Drift by linear-interpolation resampling

For `percent = p`, `r = 1 + p/100`, output length `floor((n - 1) / r) + 1`, and
`out[k] = lerp(in, k * r)`. A sender clock that runs fast by p% plays everything
p% fast: bit times shrink and tones rise. That is what a TTY with a fast clock
sends. Deterministic, no randomness.

#### 6. Collision mix

`out[i] = a[i] + b[i - offset]`, where `offset = round(offsetMs × sampleRate / 1000)`,
over `max(len(a), offset + len(b))` samples. If the peak exceeds 1.0, every sample
is divided by the peak, and `normalized: true` is returned.

#### 7. decode_tdd events

`Demodulator` events carry no times, so the handler pushes samples in 160-sample
chunks (20 ms at 8 kHz) and stamps each event with the end time of the chunk it
came from. It also notes the chunk size used, so times are honest to ±1 chunk. Each
`char` event also carries the text that `createDecoder().push([code])` produced for
that code (empty for LTRS/FIGS), using one stateful decoder. After the file, the
handler pushes 200 ms of silence so the last character and `carrier-off` are
reported; those events carry a time past the end of the file.

#### 8. CER for the lab report

Levenshtein distance on characters between the sent text and the decoded text,
divided by the sent length, computed by `cer.ts` (exported so the report uses the
tested function). The lab run itself happens in the Kiro chat through the MCP
tools; `cer.ts` is only arithmetic on the texts the tools returned.

## Architecture

```
mcp/tty-lab/
├── src/
│   ├── index.ts        # stdio entry: createServer() + StdioServerTransport
│   ├── server.ts       # createServer(ctx): registers the five tools
│   ├── tools.ts        # the five handlers (pure apart from file I/O)
│   ├── signal.ts       # makeRng, addNoise, applyDrift, mix (pure)
│   ├── paths.ts        # findRepoRoot, resolveInput, writeOutput
│   ├── cer.ts          # levenshtein, cer
│   └── *.test.ts       # unit tests; tools.prop.test.ts for the round trip
├── tsconfig.json       # typecheck for this package
└── out/                # generated WAVs (gitignored)
```

`mcp/tty-lab/` imports `../../server/modem/index.js` and
`../../server/modem/wav.js`. Nothing in `server/` imports `mcp/`.

## Components and Interfaces

```typescript
interface LabContext { root: string; outDir: string }

encodeTdd(ctx, { text, sampleRate? }): Promise<{ path; sampleRate; durationMs; codes; substitutions }>
decodeTdd(ctx, { wavPath }): Promise<{ text; sampleRate; durationMs; chunkMs; events; summary }>
addNoiseTool(ctx, { wavPath, snrDb, seed }): Promise<{ path; snrDb; seed; clipped }>
applyDriftTool(ctx, { wavPath, percent }): Promise<{ path; percent; durationMs }>
simulateCollision(ctx, { wavA, wavB, offsetMs }): Promise<{ path; offsetMs; durationMs; normalized }>
```

Handlers throw `LabError` (a plain message, no stack) for bad input. `server.ts`
turns a `LabError` into `{ isError: true, content: [{ type: 'text', text }] }`.
Zod schemas in `server.ts` repeat the numeric limits from Requirements 2–6, and the
handlers check them too (handlers are called directly by tests).

## Data Models

Event: `{ t: number /* ms */, type: 'carrier-on' | 'carrier-off' | 'framing-error' }`
or `{ t, type: 'char', code: number, text: string, confidence: number }`.

Summary: `{ chars, framingErrors, carrierOn, meanConfidence: number | null, minConfidence: number | null }`.

## Correctness Properties

### Property 1: Round trip
*For any* TTY-printable string of 1 to 40 characters, `encodeTdd` then `decodeTdd`
returns the same text. 50 runs (each writes and reads a WAV), seeded.
**Validates: Requirements 10.1, 2.1, 3.1**

## Error Handling

| Situation | Behaviour |
|---|---|
| Path outside the repo (including via symlink) | `LabError("path is outside the repository")` |
| File missing, not a file, over 50 MB | `LabError` naming which |
| Not 16-bit mono PCM WAV | `LabError` with `decodeWav`'s reason |
| Argument out of range | `LabError` naming the argument and range |
| Sample rates differ in a collision | `LabError` with both rates |

Errors never include file contents. Paths in errors are relative to the repo root.

## Testing Strategy

- `paths.test.ts`: root found; `..`, absolute paths outside, and a symlink out
  (skipped with a message when the OS refuses to create one) are rejected; output
  names are content hashes inside the output folder.
- `signal.test.ts`: the RNG repeats for a seed; measured SNR of `addNoise` is
  within 0.5 dB of the request on a long signal; `applyDrift(+2%)` shortens a tone
  by 2% and raises its zero-crossing rate by 2%; `mix` offset, length and
  normalisation.
- `tools.test.ts`: each handler's result and errors, files land in a temp output
  folder, byte-identical reruns for noise and drift.
- `server.test.ts`: through the SDK's `InMemoryTransport` and `Client`, the server
  lists exactly the five tools, and a bad call returns `isError`.
- `tools.prop.test.ts`: Property 1.
- `cer.test.ts`: Levenshtein known cases.
- Scripts: `test:mcp` = `vitest run mcp`; `mcp:tty-lab` = `tsx mcp/tty-lab/src/index.ts`.
  The Vitest `node` project includes `mcp/**/*.test.ts`. `typecheck` adds
  `tsc --noEmit -p mcp/tty-lab/tsconfig.json`.

### New dependencies

| Package | Kind | Licence | Why |
|---|---|---|---|
| `@modelcontextprotocol/sdk` 1.32.2 | runtime (dev tool) | MIT | the MCP server (named in the request) |
| `zod` 4 | runtime (dev tool) | MIT | required peer dependency of the SDK for tool schemas |

Both are used only by `mcp/tty-lab/`, which is never shipped; the modem stays
dependency-free.
