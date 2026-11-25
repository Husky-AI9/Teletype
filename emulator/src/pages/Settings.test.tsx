import { describe, it, expect } from 'vitest';
import { screen, within, fireEvent } from '@testing-library/react';
import { renderApp, goTo } from '../test/helpers';

function plate(name: string) {
  return screen.getByRole('region', { name });
}

describe('Settings page (Req 2, 8.2, 12)', () => {
  it('has the Display, Pacing, Trusted contacts and Privacy plates', () => {
    renderApp({ hash: '#settings' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Settings');
    for (const name of ['Display', 'Pacing', 'Trusted contacts', 'Privacy']) expect(plate(name)).toBeTruthy();
  });

  it('theme options apply at once and are saved', () => {
    const app = renderApp({ hash: '#settings' });
    const theme = within(plate('Display')).getByRole('group', { name: 'Finish' });
    const names = within(theme).getAllByRole('radio').map((r) => r.closest('label')?.querySelector('.tt-selector__name')?.textContent);
    expect(names).toEqual(['Match my device', 'Dark', 'Light', 'High contrast']);
    expect(theme.textContent).not.toContain('7:1');
    fireEvent.click(within(theme).getByRole('radio', { name: /^Light/ }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(app.storage.data['tt.theme']).toBe('light');
  });

  it('print style, large print and printing animation apply at once and are saved', () => {
    const app = renderApp({ hash: '#settings' });
    const d = plate('Display');
    fireEvent.click(within(d).getByRole('radio', { name: /^Clear/ }));
    expect(app.storage.data['tt.print']).toBe('clear');
    const large = within(d).getByRole('switch', { name: /Large print/ });
    fireEvent.click(large);
    expect(large.getAttribute('aria-checked')).toBe('true');
    expect(app.storage.data['tt.large']).toBe('1');
    const motion = within(d).getByRole('switch', { name: /Printing animation/ });
    fireEvent.click(motion);
    expect(document.querySelector('.tt-root')?.getAttribute('data-motion')).toBe('off');
    expect(app.storage.data['tt.motion']).toBe('0');
  });

  it('the print speed fader has its help text and stays in sync with the TTY page', async () => {
    renderApp({ hash: '#settings' });
    const slider = within(plate('Pacing')).getByRole('slider', { name: 'Print speed' });
    const help = document.getElementById(slider.getAttribute('aria-describedby')!);
    expect(help?.textContent).toContain('Nothing is skipped');
    fireEvent.change(slider, { target: { value: '33' } });
    await goTo('#tty');
    expect(screen.getByRole('slider', { name: 'Print speed' }).getAttribute('aria-valuetext')).toBe('33 WPM');
  });

  it('Braille sets 15, Standard restores the previous speed, and moving the fader leaves Braille', () => {
    renderApp({ hash: '#settings', storage: { 'tt.wpm': '32' } });
    const p = plate('Pacing');
    const slider = within(p).getByRole('slider', { name: 'Print speed' });
    fireEvent.click(within(p).getByRole('radio', { name: /^Braille/ }));
    expect(slider.getAttribute('aria-valuetext')).toBe('15 WPM');
    fireEvent.click(within(p).getByRole('radio', { name: /^Standard/ }));
    expect(slider.getAttribute('aria-valuetext')).toBe('32 WPM');
    fireEvent.click(within(p).getByRole('radio', { name: /^Braille/ }));
    fireEvent.change(slider, { target: { value: '20' } });
    expect((within(p).getByRole('radio', { name: /^Standard/ }) as HTMLInputElement).checked).toBe(true);
    expect(slider.getAttribute('aria-valuetext')).toBe('20 WPM');
  });

  it('audible tones toggle is saved', () => {
    const app = renderApp({ hash: '#settings' });
    fireEvent.click(within(plate('Pacing')).getByRole('switch', { name: /Audible tones/ }));
    expect(app.storage.data['tt.tones']).toBe('0');
  });

  it('shows masked contacts, what each can do, and that adding is turned off', () => {
    renderApp({ hash: '#settings' });
    const c = plate('Trusted contacts');
    const items = within(c).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('SAM');
    expect(items[0].textContent).toContain('***-***-1234');
    expect(within(items[0]).getByText('Texts')).toBeTruthy();
    expect(items[1].textContent).toContain('Main Street Pharmacy');
    expect(items[1].textContent).toContain('***-***-0190');
    expect(within(items[1]).getByText('Calls')).toBeTruthy();
    expect(c.textContent).not.toMatch(/555/);
    expect(c.textContent).toContain('Adding contacts is turned off in this demo.');
  });

  it('shows the privacy notice and the prototype chip', () => {
    renderApp({ hash: '#settings' });
    const p = plate('Privacy');
    expect(p.textContent).toContain('never recorded');
    // The contact list masks numbers too, so the notice must not claim otherwise.
    expect(p.textContent).toContain('Phone numbers are masked everywhere on this site, including your contact list.');
    expect(p.textContent).not.toContain('except');
    expect(p.textContent).toContain('This is an automated text relay call for a deaf caller.');
    expect(within(p).getByText('Prototype · not FCC certified')).toBeTruthy();
  });
});
