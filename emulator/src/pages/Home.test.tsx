import { describe, it, expect } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderApp } from '../test/helpers';

function main() {
  return screen.getByRole('main');
}

describe('Home page (Req 3)', () => {
  it('has the hero: category label, headline, lede with both commands and two calls to action', () => {
    renderApp({ hash: '#home' });
    const m = main();
    expect(m.querySelector('.tt-dymo')?.textContent).toBe('Kiroween 2026 · Resurrection');
    expect(within(m).getByRole('heading', { level: 1 }).textContent).toBe('Back from the dead: the text telephone.');
    const lede = m.querySelector('.lede')!;
    expect(lede.textContent).toContain('TO SAM HI GA');
    expect(lede.textContent).toContain('CALL PHARMACY GA');
    const tryIt = within(m).getByRole('link', { name: /^Try the TTY/ });
    expect(tryIt.getAttribute('href')).toBe('#tty');
    expect(tryIt.classList.contains('tt-key--ga')).toBe(true);
    expect(within(m).getByRole('link', { name: /^Text Grandma as Sam/ }).getAttribute('href')).toBe('#sam');
  });

  it('shows three steps and four groups', () => {
    renderApp({ hash: '#home' });
    const steps = screen.getByRole('region', { name: 'How a conversation goes' });
    expect(within(steps).getAllByRole('heading', { level: 3 })).toHaveLength(3);
    const who = screen.getByRole('region', { name: "Who it's for" });
    const items = within(who).getAllByRole('listitem').map((li) => li.querySelector('b')?.textContent);
    expect(items).toEqual(['DEAFBLIND READERS', 'DEAF SENIORS', 'RURAL USERS', 'ANYONE IN AN OUTAGE']);
  });

  it('shows the never-911 promise with the prototype chip', () => {
    renderApp({ hash: '#home' });
    const safe = screen.getByRole('region', { name: 'Safety' });
    expect(safe.textContent).toContain('never places or relays emergency calls');
    expect(safe.textContent).toContain('FOR EMERGENCY HANG UP AND DIAL 911 NOW');
    expect(within(safe).getByText('Prototype · not FCC certified').classList.contains('tt-chip')).toBe(true);
  });

  it('labels every example tape, meter and screen as an example (Req 3.3)', () => {
    renderApp({ hash: '#home' });
    const parts = main().querySelectorAll('.tt-tape, .tt-ladder, .tt-crt, .tt-lcd');
    expect(parts.length).toBeGreaterThanOrEqual(4);
    for (const el of parts) {
      const caption = el.closest('figure')?.querySelector('figcaption');
      expect(caption?.textContent).toMatch(/^Example/);
    }
  });

  it('shows no measured-looking numbers and keeps Halloween wording to the headline and its label (Req 3.3, 13.8)', () => {
    renderApp({ hash: '#home' });
    const text = main().textContent ?? '';
    expect(text).not.toMatch(/\d+(\.\d+)?\s*(%|ms\b|seconds?\b|users?\b|calls? a\b|accuracy)/i);
    const clone = main().cloneNode(true) as HTMLElement;
    clone.querySelector('.tt-dymo')?.remove();
    clone.querySelector('h1')?.remove();
    expect(clone.textContent).not.toMatch(/kiroween|halloween|spooky|haunt|dead\b|undead|zombie/i);
  });
});
