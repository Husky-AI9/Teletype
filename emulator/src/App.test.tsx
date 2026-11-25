import { describe, it, expect } from 'vitest';
import { StrictMode } from 'react';
import { screen, within, act, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp, goTo, fakeThemeEnv, memoryStorage } from './test/helpers';
import { App } from './App';

describe('App shell and router (Req 1)', () => {
  it('shows Home for an empty or unknown hash', () => {
    renderApp({ hash: '#nowhere' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Back from the dead: the text telephone.');
    expect(document.title).toBe('Home · Teletype');
  });

  it('has five pages with one main and one h1 each', async () => {
    renderApp();
    for (const [hash, title] of [['#home', 'Home'], ['#tty', 'Try the TTY'], ['#sam', 'Text as Sam'], ['#how', 'How it works'], ['#settings', 'Settings']]) {
      await goTo(hash);
      expect(screen.getAllByRole('main')).toHaveLength(1);
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      expect(document.title).toBe(`${title} · Teletype`);
    }
  });

  it('the header has the wordmark, the Main nav, the ThemeSwitch and the prototype chip; the footer says it is a prototype', () => {
    renderApp();
    const banner = screen.getByRole('banner');
    expect(within(banner).getByRole('link', { name: 'TELETYPE' })).toBeTruthy();
    const nav = within(banner).getByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link').map(a => a.textContent)).toEqual(['Home', 'Try the TTY', 'Text as Sam', 'How it works', 'Settings']);
    expect(within(banner).getByRole('group', { name: 'Theme' })).toBeTruthy();
    expect(within(banner).getByText('Prototype · not FCC certified')).toBeTruthy();
    const footer = screen.getByRole('contentinfo');
    expect(footer.textContent).toContain('prototype, not an FCC-certified relay service');
    expect(footer.textContent).toContain('dial 911 from your TTY');
  });

  it('marks the current page with aria-current and moves focus to its h1 on navigation (Req 1.3)', async () => {
    renderApp();
    await goTo('#how');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'How it works' }).getAttribute('aria-current')).toBe('page');
    expect(within(nav).getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });

  it('the skip link is the first focusable element and moves focus to main without changing page (Req 1.4)', async () => {
    renderApp({ hash: '#how' });
    await userEvent.tab();
    const skip = screen.getByRole('link', { name: 'Skip to content' });
    expect(document.activeElement).toBe(skip);
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByRole('main'));
    expect(location.hash).toBe('#how');
  });

  it('the session survives navigation (Req 1.5)', async () => {
    const { session, run } = renderApp({ hash: '#tty' });
    act(() => session.samSends('HELLO'));
    await goTo('#how');
    await goTo('#tty');
    await run(6);
    expect(session.getState().tape.map(l => l.text)).toEqual(['HELLO GA']);
  });

  it('picking a theme in the header applies and saves it (Req 2.2)', async () => {
    const { storage } = renderApp();
    await userEvent.click(screen.getByRole('button', { name: 'High contrast' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('contrast');
    expect(storage.data['tt.theme']).toBe('contrast');
    expect(screen.getByRole('button', { name: 'High contrast' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('follows the system on first visit and never picks high contrast by itself (Req 2.1)', async () => {
    const { themeEnv } = renderApp();
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(screen.getByRole('button', { name: 'Dark' }).getAttribute('aria-pressed')).toBe('true');
    await act(async () => themeEnv.setSystemDark(false));
    expect(screen.getByRole('button', { name: 'Light' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('a saved theme is restored', () => {
    renderApp({ storage: { 'tt.theme': 'light' } });
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('under StrictMode, first load leaves focus alone and Match my device still follows the system', async () => {
    location.hash = '#home';
    const themeEnv = fakeThemeEnv(true);
    render(<StrictMode><App storage={memoryStorage()} themeEnv={themeEnv} /></StrictMode>);
    expect(document.activeElement).toBe(document.body);
    await act(async () => themeEnv.setSystemDark(false));
    expect(screen.getByRole('button', { name: 'Light' }).getAttribute('aria-pressed')).toBe('true');
    await goTo('#how');
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });

  it('printing animation off sets data-motion="off" on the Kit root (Req 8.4)', () => {
    const { container } = renderApp({ storage: { 'tt.motion': '0' } });
    expect(container.querySelector('.tt-root')?.getAttribute('data-motion')).toBe('off');
  });
});
