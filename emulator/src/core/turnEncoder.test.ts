// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { encodeText, decodeCodes } from '../../../server/modem/index.js';
import { TurnEncoder } from './turnEncoder';

const concat = (parts: Uint8Array[]) => {
  const out: number[] = [];
  for (const p of parts) out.push(...p);
  return out;
};

describe('TurnEncoder', () => {
  it('sends only the new codes for each keystroke', () => {
    const t = new TurnEncoder();
    const a = t.append('H').codes;
    const b = t.append('I').codes;
    expect([...a]).toEqual([...encodeText('H').codes]);
    expect(concat([a, b])).toEqual([...encodeText('HI').codes]);
    expect(b.length).toBe(1);
  });

  it('holds a trailing space until the next character, because USOS looks ahead', () => {
    const t = new TurnEncoder();
    t.append('2');
    expect(t.append(' ').codes.length).toBe(0);
    const next = t.append('3').codes;
    expect(decodeCodes(encodeText('2 3').codes)).toBe('2 3');
    expect(next.length).toBeGreaterThan(1); // the space, a FIGS re-shift and the 3
  });

  it('end() adds " GA" and CR LF, then starts a new turn', () => {
    const t = new TurnEncoder();
    const sent = [t.append('TO SAM HI').codes, t.end()];
    expect(decodeCodes(concat(sent))).toBe('TO SAM HI GA\r\n');
    expect(t.typed).toBe('');
    expect(decodeCodes(concat([t.append('X').codes]))).toBe('X');
  });

  it('end() adds no GA when the turn already ends in GA or SK', () => {
    for (const turn of ['HELP GA', 'SK', 'SK SK', 'GA OR SK SK', 'hi ga']) {
      const t = new TurnEncoder();
      const sent = [t.append(turn).codes, t.end()];
      expect(decodeCodes(concat(sent)), turn).toBe(turn.toUpperCase() + '\r\n');
    }
  });

  it('a word that merely ends in GA still gets " GA" (YOGA)', () => {
    const t = new TurnEncoder();
    const sent = [t.append('YOGA').codes, t.end()];
    expect(decodeCodes(concat(sent))).toBe('YOGA GA\r\n');
  });

  it('reports characters with no TTY representation as substitutions, once each', () => {
    const t = new TurnEncoder();
    expect(t.append('A').substitutions).toEqual([]);
    expect(t.append('@').substitutions).toEqual([{ index: 1, original: '@' }]);
    expect(t.append('B').substitutions).toEqual([]);
  });

  it('figures and the corrected codes 9 and 11 go out as typed', () => {
    const t = new TurnEncoder();
    const sent = [t.append("IT'S $5").codes, t.end()];
    expect(decodeCodes(concat(sent))).toBe("IT'S $5 GA\r\n");
  });

  it('flush() sends held spaces without ending the turn', () => {
    const t = new TurnEncoder();
    const sent = [t.append('A  ').codes, t.flush()];
    expect(concat(sent)).toEqual([...encodeText('A  ').codes]);
    expect(t.typed).toBe('A  ');
  });
});
