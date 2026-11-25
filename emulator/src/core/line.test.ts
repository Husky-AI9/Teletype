// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { encodeText } from '../../../server/modem/index.js';
import { FakeClock, type AudioSink } from './clock';
import { Line, type LineEvent } from './line';
import { pacedSegments, typedSegment } from './pacing';

const SR = 8000;

function setup() {
  const clock = new FakeClock();
  const events: LineEvent[] = [];
  const played: Array<{ length: number; delay: number }> = [];
  const sink: AudioSink = { play: (s, _sr, delay) => { played.push({ length: s.length, delay }); } };
  const line = new Line({ clock, sink, sampleRate: SR, onEvent: e => events.push(e) });
  const text = (id?: string) => events.filter(e => e.type === 'char' && (!id || e.id === id)).map(e => (e as { text: string }).text).join('');
  return { clock, line, events, played, text };
}

const teletype = (s: string) => pacedSegments(s, { wpm: 45, profile: 'standard', sampleRate: SR, leadInMs: 1 });

describe('Line', () => {
  it('decodes what it carries and tags each character with its burst', () => {
    const { clock, line, text } = setup();
    line.send({ id: 'a', speaker: 'TELETYPE', segments: teletype('HELLO GA\n') });
    clock.advance(6000);
    expect(text('a')).toBe('HELLO GA\r\n');
  });

  it('carries one burst at a time, in the order sent', () => {
    const { clock, line, events } = setup();
    line.send({ id: 'a', speaker: 'TELETYPE', segments: teletype('ONE\n') });
    line.send({ id: 'b', speaker: 'SAM · SMS', segments: teletype('TWO\n') });
    clock.advance(8000);
    const order = events.filter(e => e.type === 'burst-start' || e.type === 'burst-end').map(e => `${e.type}:${(e as { id: string }).id}`);
    expect(order).toEqual(['burst-start:a', 'burst-end:a', 'burst-start:b', 'burst-end:b']);
    const chars = events.filter(e => e.type === 'char') as Array<{ id: string; text: string }>;
    expect(chars.filter(c => c.id === 'a').map(c => c.text).join('')).toBe('ONE\r\n');
    expect(chars.filter(c => c.id === 'b').map(c => c.text).join('')).toBe('TWO\r\n');
  });

  it('adds a 150 ms lead-in only when the line was idle, and schedules audio back to back', () => {
    const { clock, line, played } = setup();
    line.send({ id: 'a', speaker: 'YOU', segments: [typedSegment(encodeText('A').codes, SR, 1)] });
    line.send({ id: 'b', speaker: 'YOU', segments: [typedSegment(new Uint8Array([3]), SR, 1)] });
    expect(played).toHaveLength(3); // lead-in, a, b
    expect(played[0].length).toBeGreaterThanOrEqual(Math.round(0.15 * SR));
    expect(played[0].delay).toBeCloseTo(0, 6);
    expect(played[2].delay).toBeCloseTo((played[0].length + played[1].length) / SR, 6);
    clock.advance(3000);
    line.send({ id: 'c', speaker: 'YOU', segments: [typedSegment(new Uint8Array([3]), SR, 1)] });
    expect(played).toHaveLength(5); // the line went idle, so another lead-in
  });

  it('reports carrier only from the demodulator: on while a burst plays, off after silence', () => {
    const { clock, line, events } = setup();
    expect(events.some(e => e.type === 'carrier')).toBe(false);
    line.send({ id: 'a', speaker: 'TELETYPE', segments: teletype('HI\n') });
    clock.advance(4000);
    const carrier = events.filter(e => e.type === 'carrier').map(e => (e as { on: boolean }).on);
    expect(carrier).toEqual([true, false]);
  });

  it('busy and the speaker on the line follow the schedule', () => {
    const { clock, line } = setup();
    expect(line.busy).toBe(false);
    line.send({ id: 'a', speaker: 'SAM · SMS', segments: teletype('HI\n') });
    expect(line.busy).toBe(true);
    expect(line.pendingSpeakers()).toContain('SAM · SMS');
    clock.advance(5000);
    expect(line.busy).toBe(false);
    expect(line.pendingSpeakers()).toEqual([]);
  });

  it('feeds the decoder exactly the samples it plays', () => {
    const { line, played } = setup();
    const seg = teletype('X\n')[0];
    line.send({ id: 'a', speaker: 'TELETYPE', segments: [seg] });
    expect(played.some(p => p.length === seg.length)).toBe(true);
  });
});
