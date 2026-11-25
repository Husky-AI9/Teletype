// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { Tape, decorate } from './tape';

describe('Tape', () => {
  it('collects decoded characters into one line per group and completes it on LF', () => {
    const tape = new Tape();
    for (const ch of 'HI GA\r\n') tape.appendChar('t1', 'YOU', ch);
    expect(tape.lines).toEqual([
      { id: 1, group: 't1', speaker: 'YOU', text: 'HI GA', complete: true, large: false },
    ]);
  });

  it('starts a new line when another speaker begins, completing the open one', () => {
    const tape = new Tape();
    for (const ch of 'HELL') tape.appendChar('a', 'SAM · SMS', ch);
    for (const ch of 'OK') tape.appendChar('b', 'TELETYPE', ch);
    expect(tape.lines.map(l => [l.speaker, l.text, l.complete])).toEqual([
      ['SAM · SMS', 'HELL', true],
      ['TELETYPE', 'OK', false],
    ]);
  });

  it('a long message with its own line breaks becomes several lines, in order', () => {
    const tape = new Tape();
    for (const ch of 'ONE\r\nTWO\r\n') tape.appendChar('a', 'SAM · SMS', ch);
    expect(tape.lines.map(l => l.text)).toEqual(['ONE', 'TWO']);
  });

  it('heard text (microphone) has its own open line, so it never splits the line printing from the loopback', () => {
    const tape = new Tape();
    const a = 'HELLO GA', b = 'HEARD IT';
    for (let i = 0; i < a.length; i++) {
      tape.appendChar('t1', 'YOU', a[i]);
      tape.appendChar('heard-0', 'HEARD BY MIC', b[i]);
    }
    tape.appendChar('t1', 'YOU', '\n');
    tape.completeGroup('heard-0');
    expect(tape.lines.map((l) => [l.speaker, l.text, l.complete])).toEqual([
      ['YOU', 'HELLO GA', true],
      ['HEARD BY MIC', 'HEARD IT', true],
    ]);
  });

  it('a line break on the loopback does not end the open heard line', () => {
    const tape = new Tape();
    tape.appendChar('h', 'HEARD BY MIC', 'A');
    for (const ch of 'X\r\n') tape.appendChar('t', 'YOU', ch);
    tape.appendChar('h', 'HEARD BY MIC', 'B');
    expect(tape.lines.find((l) => l.speaker === 'HEARD BY MIC')).toMatchObject({ text: 'AB', complete: false });
  });

  it('completeGroup closes a line that never got its LF', () => {
    const tape = new Tape();
    for (const ch of 'CUT OF') tape.appendChar('a', 'RELAY', ch);
    tape.completeGroup('a');
    expect(tape.lines[0].complete).toBe(true);
    tape.completeGroup('zzz'); // unknown group: nothing happens
    expect(tape.lines).toHaveLength(1);
  });

  it('printDirect adds a finished large line at once, ahead of anything still printing (Req 7.2)', () => {
    const tape = new Tape();
    for (const ch of 'HI GR') tape.appendChar('sam', 'SAM · SMS', ch);
    tape.printDirect('FOR EMERGENCY HANG UP AND DIAL 911 NOW', { large: true });
    for (const ch of 'AN GA\r\n') tape.appendChar('sam', 'SAM · SMS', ch);
    expect(tape.lines.map(l => [l.speaker, l.text, l.complete, l.large])).toEqual([
      ['SAM · SMS', 'HI GR', true, false],
      ['TELETYPE', 'FOR EMERGENCY HANG UP AND DIAL 911 NOW', true, true],
      ['SAM · SMS', 'AN GA', true, false],
    ]);
  });

  it('never drops or reorders characters', () => {
    const tape = new Tape();
    const input = 'ABC\r\nDEF\r\nGHI';
    for (const ch of input) tape.appendChar('g', 'TELETYPE', ch);
    expect(tape.lines.map(l => l.text).join('\n')).toBe('ABC\nDEF\nGHI');
  });

  it('each change gives a new lines array (so the UI can re-render)', () => {
    const tape = new Tape();
    const before = tape.lines;
    tape.appendChar('g', 'YOU', 'A');
    expect(tape.lines).not.toBe(before);
  });
});

describe('decorate', () => {
  it('boxes a trailing GA', () => {
    expect(decorate('SEE YOU SUNDAY GA')).toEqual([
      { kind: 'text', text: 'SEE YOU SUNDAY ' },
      { kind: 'ga', text: 'GA' },
    ]);
  });

  it('does not box GA inside a word or in the middle of a line', () => {
    expect(decorate('YOGA')).toEqual([{ kind: 'text', text: 'YOGA' }]);
    expect(decorate('GA OR SK SK')).toEqual([{ kind: 'text', text: 'GA OR SK SK' }]);
  });

  it('ghosts the word before (?) and boxes the (?) as real text (Req 8.5)', () => {
    expect(decorate('YOUR REFILL IS READY AFTER THREE (?). GA')).toEqual([
      { kind: 'text', text: 'YOUR REFILL IS READY AFTER ' },
      { kind: 'ghost', text: 'THREE' },
      { kind: 'text', text: ' ' },
      { kind: 'uncertain', text: '(?)' },
      { kind: 'text', text: '. ' },
      { kind: 'ga', text: 'GA' },
    ]);
  });

  it('keeps every character of the line, in order', () => {
    for (const s of ['A (?) B (?) GA', 'GA', '', 'X (?)']) {
      expect(decorate(s).map(p => p.text).join('')).toBe(s);
    }
  });
});
