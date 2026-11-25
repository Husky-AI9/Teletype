# Start here

This folder is a ready-to-open Kiro workspace for **Teletype** (Kiroween 2026, Resurrection category). It contains steering, two seeded specs, hooks and docs. It contains **no application code**: Kiro writes all of it.

## 1. Open it in Kiro

1. Unzip the file. On a Mac, `.kiro` is a hidden folder; press **Cmd + Shift + .** in Finder to see it.
2. In Kiro: **File → Open Folder → `teletype`**.
3. Kiro loads the steering files and hooks on its own. In the Kiro panel you should see 12 steering files, 2 specs (`baudot-codec`, `emergency-guard`) and 6 hooks.

## 2. Paste this as your first message in Kiro chat

> Open the spec in `.kiro/specs/baudot-codec/`. Its requirements.md is reviewed and approved. Generate design.md, then tasks.md, following the steering files. Cite the source of the Baudot character table in design.md. Keep each task small (one module or one test file). The first task must add the npm scripts listed in the "Hook script contract" in tech.md. Stop after tasks.md so I can review it.

Then run the tasks from `tasks.md` one at a time and review each diff.

If the spec does not show in the Specs panel, say in chat: *"Create a feature spec named baudot-codec using the existing `.kiro/specs/baudot-codec/requirements.md` as approved requirements."*

## 3. After that

- Second spec: `emergency-guard` (same prompt, other folder).
- Then type **`/next-spec`** in chat. Kiro reads `docs/SPEC_QUEUE.md`, drafts the next spec's requirements and stops for your review.

## Hooks

- **Command hooks are on.** They run `npm run --if-present <script>`, so they do nothing until Kiro adds that script to `package.json`. They spend no credits.
- **The agent hook is off** (`"enabled": false`) because agent hooks spend credits. Turn it on when your 4,000 credits arrive.

## Do today, outside Kiro (free)

- [ ] Twilio: create the account, buy a number, and **start SMS registration now** (A2P 10DLC or toll-free verification can take days).
- [ ] Install minimodem for the test oracle: `brew install minimodem` (Mac) or `sudo apt install minimodem` (Linux). Windows: use WSL.
- [ ] Create the public GitHub repo, pick MIT in About, push this folder as the first commit. Never add `.kiro` to `.gitignore`.
- [ ] Request the 4,000 Kiro credits (deadline Dec 1, 12:00 PM PT).

## Keep as you go

- Add a line to `docs/KIRO_USAGE.md` whenever a spec, hook, steering file or MCP server changes the outcome. The judges score this.
- The disclosure line is already in `README.md`. Keep it.
