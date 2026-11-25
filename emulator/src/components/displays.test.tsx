import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { INSTRUCTION } from '../../../server/guard/index.js';
import { LcdDisplay } from './LcdDisplay';
import { LedLadder } from './LedLadder';
import { PaperTape } from './PaperTape';
import { Transcript } from './Transcript';
import { CrtScreen } from './CrtScreen';
import { EmergencyBanner } from './EmergencyBanner';
import { TtyDevice } from './TtyDevice';
import type { TapeLine } from '../core/tape';

const line = (id: number, speaker: TapeLine['speaker'], text: string, complete = true, large = false): TapeLine =>
  ({ id, group: `g${id}`, speaker, text, complete, large });

describe('LcdDisplay', () => {
  it('shows at most the last 20 characters over 20 ghost cells, as a labelled status', () => {
    render(<LcdDisplay text="ABCDEFGHIJKLMNOPQRSTUVWXYZ" staticLevel={0} />);
    const lcd = screen.getByRole('status', { name: 'Display' });
    expect(lcd.querySelector('.tt-lcd__text')?.textContent).toBe('GHIJKLMNOPQRSTUVWXYZ');
    expect(lcd.querySelector('.tt-lcd__ghost')?.textContent).toBe('8'.repeat(20));
  });

  it('drives the static overlay only from the value it is given (Req 9.4)', () => {
    const { container, rerender } = render(<LcdDisplay text="" staticLevel={0} />);
    const overlay = () => container.querySelector('.tt-lcd__static') as HTMLElement;
    expect(overlay().style.getPropertyValue('--tt-static')).toBe('0');
    rerender(<LcdDisplay text="" staticLevel={0.4} />);
    expect(overlay().style.getPropertyValue('--tt-static')).toBe('0.4');
  });
});

describe('LedLadder', () => {
  it('shows CONF as a meter with its readout, and the unmeasured columns as "--" with words (Req 9.3)', () => {
    const { container } = render(<LedLadder confidence={0.94} />);
    const meters = screen.getAllByRole('meter');
    expect(meters).toHaveLength(1);
    expect(meters[0].getAttribute('aria-label')).toBe('Decode confidence');
    expect(meters[0].getAttribute('aria-valuenow')).toBe('0.94');
    expect(within(meters[0]).getByText('.94')).toBeTruthy();
    const cols = container.querySelectorAll('.tt-ladder__col');
    expect([...cols].map(c => c.querySelector('.tt-ladder__label')?.textContent)).toEqual(['MARK', 'SPACE', 'SNR', 'CONF']);
    for (const c of [...cols].slice(0, 3)) {
      expect(c.querySelector('.tt-ladder__value')?.textContent).toBe('--');
      expect(c.querySelectorAll('.tt-ladder__cell--on')).toHaveLength(0);
      expect(c.textContent).toContain('Not measured yet');
    }
    // 0.94 lights 9 of 10 cells: the lower ones "on", the top lit one "hot".
    expect(cols[3].querySelectorAll('.tt-ladder__cell--on, .tt-ladder__cell--hot').length).toBe(9);
  });

  it('shows "--" and lights nothing when there is no measurement', () => {
    const { container } = render(<LedLadder confidence={null} />);
    expect(screen.queryAllByRole('meter')).toHaveLength(0);
    expect(container.querySelectorAll('.tt-ladder__cell--on')).toHaveLength(0);
    expect([...container.querySelectorAll('.tt-ladder__value')].map(v => v.textContent)).toEqual(['--', '--', '--', '--']);
  });
});

describe('PaperTape', () => {
  it('puts only completed lines in the polite log; the line still printing is hidden from it (Req 13.3)', () => {
    render(<PaperTape label="Paper" lines={[line(1, 'YOU', 'HI GA'), line(2, 'SAM · SMS', 'HI GR', false)]} />);
    const log = screen.getByRole('log', { name: 'Paper' });
    expect(log.getAttribute('aria-live')).toBe('polite');
    expect(log.textContent).toContain('HI GA');
    expect(log.textContent).not.toContain('HI GR');
    expect(screen.getByText('HI GR').closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('labels who each line is from, boxes a trailing GA and ghosts a word marked (?) (Req 8.5, 8.6)', () => {
    const { container } = render(<PaperTape label="Paper" lines={[
      line(1, 'PHARMACY · VOICE', 'READY AFTER THREE (?). GA'),
      line(2, 'YOU', 'OK GA'),
      line(3, 'TELETYPE', 'SENT TO SAM GA'),
    ]} />);
    const rows = container.querySelectorAll('.tt-tape__line');
    expect(rows[0].className).toBe('tt-tape__line tt-tape__line--them');
    expect(rows[1].className).toBe('tt-tape__line tt-tape__line--you');
    expect(rows[2].className).toBe('tt-tape__line');
    expect(rows[0].querySelector('.tt-tape__who')?.textContent).toBe('PHARMACY · VOICE');
    expect(rows[0].querySelector('.tt-tape__ghost')?.textContent).toBe('THREE');
    expect(rows[0].querySelector('.tt-tape__uncertain')?.textContent).toBe('(?)');
    expect(rows[0].querySelector('.tt-tape__ga')?.textContent).toBe('GA');
  });

  it('applies the print style and large print, and prints a large line large', () => {
    const { container } = render(<PaperTape label="Paper" clear large lines={[line(1, 'TELETYPE', INSTRUCTION, true, true)]} />);
    expect(container.querySelector('.tt-tape')?.className).toBe('tt-tape tt-tape--clear tt-tape--large');
    expect(container.querySelector('.tt-tape__line')?.classList.contains('tape-line--large')).toBe(true);
  });

  it('the paper is a focusable scroll window', () => {
    const { container } = render(<PaperTape label="Paper" lines={[]} />);
    expect((container.querySelector('.tt-tape__paper') as HTMLElement).tabIndex).toBe(0);
  });
});

describe('Transcript and CrtScreen', () => {
  it('renders in, out and system lines with their meta, verbatim', () => {
    const { container } = render(<Transcript lines={[
      { kind: 'in', meta: 'SMS from Sam · 14:02', body: 'Hi Gran!' },
      { kind: 'out', meta: 'SMS to Sam · 14:03', body: 'HELLO' },
      { kind: 'system', meta: '', body: 'Call ended.' },
    ]} />);
    const rows = container.querySelectorAll('.tt-line');
    expect([...rows].map(r => r.className)).toEqual(['tt-line tt-line--in', 'tt-line tt-line--out', 'tt-line tt-line--system']);
    expect(rows[0].querySelector('.tt-line__body')?.textContent).toBe('Hi Gran!');
    expect(rows[2].querySelector('.tt-line__meta')).toBeNull();
  });

  it('the CRT screen is a log inside the hearing-world terminal', () => {
    render(<CrtScreen lines={[{ kind: 'system', meta: '', body: 'Line open.' }]} base={<span>base</span>} />);
    expect(screen.getByRole('log', { name: 'Hearing world screen' }).textContent).toContain('Line open.');
    expect(screen.getByRole('region', { name: 'Hearing world' }).className).toBe('tt-crt');
  });
});

describe('EmergencyBanner', () => {
  it('is an assertive alert with the exact instruction and no motion or effect classes (Req 7.5)', () => {
    const { container } = render(<EmergencyBanner />);
    const alert = screen.getByRole('alert');
    expect(alert.className).toBe('tt-emergency');
    expect(alert.querySelector('.tt-emergency__text')?.textContent).toBe(INSTRUCTION);
    expect(container.innerHTML).not.toMatch(/tt-lcd__static|tt-tape__ghost|tt-lamp--warn|tt-tape__new/);
  });
});

describe('TtyDevice', () => {
  it('is a labelled device with the banner slot first and the parts in Kit order', () => {
    const { container } = render(
      <TtyDevice banner={<EmergencyBanner />}>
        <div data-part="tape" />
        <div data-part="lcd" />
      </TtyDevice>,
    );
    const device = screen.getByRole('region', { name: 'TTY' });
    expect(device.className).toBe('tt-device tt-device--fixed');
    const kids = [...device.children].map(c => c.getAttribute('data-part') ?? c.className);
    expect(kids).toEqual(['tt-sr', 'banner-slot', 'tt-device__head', 'tape', 'lcd', 'tt-grille']);
    expect(container.querySelector('.tt-coupler')?.getAttribute('aria-hidden')).toBe('true');
  });
});
