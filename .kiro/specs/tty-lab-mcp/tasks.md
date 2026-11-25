# Implementation Plan

## Overview

Builds the tty-lab MCP server in `mcp/tty-lab/` (see requirements.md and
design.md). Pure helpers come first with their tests, then the tool handlers, the
server and its registration, and finally the lab run through the MCP tools and
the report.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 1, "tasks": ["1"] },
    { "id": 2, "tasks": ["2", "3", "4"] },
    { "id": 3, "tasks": ["5"] },
    { "id": 4, "tasks": ["6"] },
    { "id": 5, "tasks": ["7"] },
    { "id": 6, "tasks": ["8"] },
    { "id": 7, "tasks": ["9"] }
  ],
  "dependencies": {
    "2": ["1"], "3": ["1"], "4": ["1"],
    "5": ["2", "3", "4"],
    "6": ["5"],
    "7": ["6"],
    "8": ["7"],
    "9": ["8"]
  }
}
```

## Tasks

- [x] 1. Scaffold `mcp/tty-lab/`, dependencies and scripts
  - Install `@modelcontextprotocol/sdk` and `zod` (exact versions).
  - Add `mcp/tty-lab/tsconfig.json`; add it to `typecheck`. Add `test:mcp` and `mcp:tty-lab`. Include `mcp/**/*.test.ts` in the Vitest `node` project.
  - Add `mcp/tty-lab/out/` to `.gitignore`.
  - _Requirements: 1.1, 7.5, 8.2_

- [x] 2. Paths (`src/paths.ts`)
  - Write `paths.test.ts` first: repo root found from the file; inputs inside the repo accepted; `..`, outside absolute paths and a symlink out rejected; size limit; output names are content hashes in the output folder; returned paths are repo-relative.
  - _Requirements: 7.1–7.4_

- [x] 3. Signal helpers (`src/signal.ts`)
  - Write `signal.test.ts` first: seeded RNG repeats; measured SNR within 0.5 dB; drift changes length and tone rate by the percent; mix offset, length and normalisation.
  - _Requirements: 4.1, 4.2, 5.1, 5.2, 6.1, 6.2_

- [x] 4. CER (`src/cer.ts`)
  - Write `cer.test.ts` first: Levenshtein known cases, CER of identical, empty and fully wrong text.
  - _Requirements: 9.2_

- [x] 5. Tool handlers (`src/tools.ts`)
  - Write `tools.test.ts` first: each handler's result and errors; byte-identical reruns for noise and drift; decode events with times, per-character text and confidence; collision of two messages; argument limits.
  - Write `tools.prop.test.ts`: Property 1, round trip.
  - _Requirements: 2.1–2.3, 3.1–3.3, 4.1–4.3, 5.1–5.3, 6.1–6.3, 7.2, 8.1, 8.3, 10.1_

- [x] 6. Server and stdio entry (`src/server.ts`, `src/index.ts`)
  - Write `server.test.ts` first: through the SDK's in-memory transport, exactly the five tools are listed with input schemas; a good call returns structured content; a bad call returns `isError`.
  - _Requirements: 1.1, 1.2, 1.4, 8.1_

- [x] 7. Register in Kiro
  - Add `tty-lab` to `.kiro/settings/mcp.json` next to `context7` with `autoApprove` for the five tools. Check it connects and lists the tools in a Kiro chat.
  - _Requirements: 1.5_

- [x] 8. Lab run and report
  - Through the MCP tools in a Kiro chat: encode one 100-character message; noise sweep at 20, 10, 5, 0, -5 dB (fixed seed); drift sweep at -3, -2, -1, +1, +2, +3 %. Decode every file. Compute CER with `cer.ts` on the returned texts.
  - Write `docs/MODEM_LAB.md` with the message, seeds, method and a table of measured results only.
  - _Requirements: 9.1, 9.2_

- [x] 9. Evidence and status
  - Add `docs/KIRO_USAGE.md` rows: the MCP server, and what the sweep found. Leave the Disclosure section unchanged.
  - Run `npm run test` and `npm run typecheck`; set tty-lab-mcp to `built` in `docs/SPEC_QUEUE.md`.
  - _Requirements: 8.2_
