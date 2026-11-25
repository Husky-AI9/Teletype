// The paper tape (design.md, Tape). Lines hold only decoded text, word for word.
// CR is dropped and LF ends a line; nothing else is changed, dropped or reordered.
//
// Two inputs can print at once: the loopback line and the microphone (Listen
// mode). Each has its own open line, so one never splits the other's line.

import type { Speaker } from './line';

export interface TapeLine {
  id: number;
  /** The burst group (a typed turn, or one inbound message) the line belongs to. */
  group: string;
  speaker: Speaker;
  text: string;
  /** True once the line is finished; only finished lines go into the live log. */
  complete: boolean;
  /** Printed in large print (the emergency instruction). */
  large: boolean;
}

type Input = 'line' | 'mic';
const inputOf = (speaker: Speaker): Input => (speaker === 'HEARD BY MIC' ? 'mic' : 'line');

export class Tape {
  private _lines: TapeLine[] = [];
  private open: Record<Input, number> = { line: -1, mic: -1 };
  private nextId = 1;

  get lines(): readonly TapeLine[] {
    return this._lines;
  }

  /** Add one decoded character for `group`. */
  appendChar(group: string, speaker: Speaker, ch: string): void {
    if (ch === '\r') return;
    const input = inputOf(speaker);
    const at = this.open[input];
    const open = at >= 0 ? this._lines[at] : null;
    if (ch === '\n') {
      if (open) this.close(input);
      return;
    }
    if (open && open.group === group) {
      this.replace(at, { ...open, text: open.text + ch });
      return;
    }
    if (open) this.close(input);
    this.push({ group, speaker, text: ch, complete: false, large: false });
    this.open[input] = this._lines.length - 1;
  }

  /** Finish the open line for `group`, if any (a burst ended without LF). */
  completeGroup(group: string): void {
    for (const input of ['line', 'mic'] as const) {
      const at = this.open[input];
      if (at >= 0 && this._lines[at].group === group) this.close(input);
    }
  }

  /**
   * Add a finished line at once, ahead of anything still printing. Used only for
   * the emergency instruction (Req 7.2). Open lines are split: they are finished
   * now, and their remaining characters start new lines after this one.
   */
  printDirect(text: string, opts: { large: boolean }): void {
    for (const input of ['line', 'mic'] as const) if (this.open[input] >= 0) this.close(input);
    this.push({ group: `direct-${this.nextId}`, speaker: 'TELETYPE', text, complete: true, large: opts.large });
  }

  private close(input: Input): void {
    const at = this.open[input];
    this.replace(at, { ...this._lines[at], complete: true });
    this.open[input] = -1;
  }

  private push(line: Omit<TapeLine, 'id'>): void {
    this._lines = [...this._lines, { id: this.nextId++, ...line }];
  }

  private replace(index: number, line: TapeLine): void {
    const next = this._lines.slice();
    next[index] = line;
    this._lines = next;
  }
}

export type TapePart =
  | { kind: 'text'; text: string }
  | { kind: 'ga'; text: string }
  | { kind: 'ghost'; text: string }
  | { kind: 'uncertain'; text: string };

/**
 * Split a tape line for display: a trailing GA is boxed, and a word followed by
 * " (?)" is ghosted with the (?) boxed (Req 8.5, 8.6). Joining the parts' text
 * always gives back the line exactly.
 */
export function decorate(line: string): TapePart[] {
  const parts: TapePart[] = [];
  let body = line;
  let ga: string | null = null;
  if (/(^|\s)GA$/.test(line)) {
    body = line.slice(0, line.length - 2);
    ga = 'GA';
  }
  const re = /([A-Z0-9'$&#]+) (\(\?\))/g;
  let last = 0;
  for (let hit = re.exec(body); hit; hit = re.exec(body)) {
    if (hit.index > last) parts.push({ kind: 'text', text: body.slice(last, hit.index) });
    parts.push({ kind: 'ghost', text: hit[1] });
    parts.push({ kind: 'text', text: ' ' });
    parts.push({ kind: 'uncertain', text: hit[2] });
    last = hit.index + hit[0].length;
  }
  if (last < body.length) parts.push({ kind: 'text', text: body.slice(last) });
  if (ga) parts.push({ kind: 'ga', text: ga });
  return parts;
}
