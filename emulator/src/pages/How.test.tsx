import { describe, it, expect } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderApp } from '../test/helpers';

describe('How it works page (Req 11)', () => {
  it('shows the signal path as six ordered steps with the real tone and baud figures', () => {
    renderApp({ hash: '#how' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('How it works');
    const path = screen.getByRole('list', { name: 'Signal path' });
    expect(path.tagName).toBe('OL');
    const steps = within(path).getAllByRole('listitem');
    expect(steps.map((li) => li.querySelector('h3')?.textContent)).toEqual([
      'Grandma types', 'Baudot code', 'FSK tones', 'Phone line', 'Decode and guard', 'Text or voice',
    ]);
    const tones = steps[2].textContent ?? '';
    expect(tones).toContain('1400 Hz');
    expect(tones).toContain('1800 Hz');
    expect(tones).toContain('45.45 baud');
    expect(steps[5].textContent).toMatch(/replies come back/i);
  });

  it('shows three promises, each with a "Simulated here" note', () => {
    renderApp({ hash: '#how' });
    const promises = screen.getByRole('region', { name: 'Three promises' });
    const plates = within(promises).getAllByRole('article');
    expect(plates.map((p) => p.querySelector('h3')?.textContent)).toEqual(['Never 911', 'Word for word', 'Private']);
    for (const p of plates) {
      expect(p.querySelector('.simulated')?.textContent).toMatch(/^Simulated here:/);
    }
  });

  it('explains Listen mode in one short paragraph, saying audio stays on the device', () => {
    renderApp({ hash: '#how' });
    const listen = screen.getByRole('region', { name: 'Listen mode' });
    const paras = listen.querySelectorAll('p');
    expect(paras).toHaveLength(1);
    expect(paras[0].textContent).toContain('microphone');
    expect(paras[0].textContent).toContain('stays on the device');
    expect(paras[0].textContent!.split(/\s+/).length).toBeLessThan(80);
  });

  it('states that Teletype is a prototype and that this site simulates the line', () => {
    renderApp({ hash: '#how' });
    const status = screen.getByRole('region', { name: 'Prototype status' });
    expect(status.textContent).toContain('not an FCC-certified relay service');
    expect(status.textContent).toContain('This site simulates the line');
    expect(status.querySelector('.safe__mark')?.textContent).toBe('PROTOTYPE');
    expect(status.textContent).not.toMatch(/[^\x20-\x7e·]/);
  });
});
