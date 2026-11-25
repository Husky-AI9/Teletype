import { describe, it, expect } from 'vitest';
import { screen, within, fireEvent, act } from '@testing-library/react';
import { renderApp, goTo } from '../test/helpers';

function thread() {
  return screen.getByRole('log', { name: 'Messages with Grandma' });
}
function mirror() {
  return screen.getByRole('log', { name: "Grandma's paper" });
}
function send(text: string) {
  const field = screen.getByRole('textbox', { name: 'Message to Grandma' });
  fireEvent.change(field, { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
}

describe('Text as Sam page (Req 10)', () => {
  it('shows the heading, the phone thread log and a labelled message field with Send', () => {
    renderApp({ hash: '#sam' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('You are Sam. Text your grandmother.');
    expect(thread()).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Message to Grandma' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy();
  });

  it("a sent message joins the thread, clears the field and prints verbatim on Grandma's paper", async () => {
    const app = renderApp({ hash: '#sam', settings: { wpm: 45 } });
    send("See you Sunday! I'll bring the pie.");
    expect(thread().textContent).toContain("See you Sunday! I'll bring the pie.");
    expect((screen.getByRole('textbox', { name: 'Message to Grandma' }) as HTMLInputElement).value).toBe('');
    await app.run(13);
    expect(mirror().textContent).toContain("SAM · SMSSEE YOU SUNDAY! I'LL BRING THE PIE. GA");
    await goTo('#tty');
    expect(screen.getByRole('log', { name: 'Paper' }).textContent).toContain("SEE YOU SUNDAY! I'LL BRING THE PIE. GA");
  });

  it('does not send an empty message', () => {
    renderApp({ hash: '#sam' });
    send('   ');
    expect(within(thread()).queryAllByText(/./)).toHaveLength(0);
  });

  it("Sam's messages are not screened by the emergency guard (Req 10.2)", async () => {
    const app = renderApp({ hash: '#sam', settings: { wpm: 45 } });
    send('call 911');
    await app.run(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('the mirror uses the same print style and large print as the TTY', () => {
    // Display settings are the App's; the helper's `settings` only reach the session.
    renderApp({ hash: '#sam', storage: { 'tt.print': 'clear', 'tt.large': '1' } });
    const tape = mirror().closest('.tt-tape')!;
    expect(tape.classList.contains('tt-tape--clear')).toBe(true);
    expect(tape.classList.contains('tt-tape--large')).toBe(true);
  });

  it("shows Grandma's messages from the TTY in the thread (Req 10.4)", async () => {
    const app = renderApp({ hash: '#tty' });
    act(() => { app.session.tryThis('TO SAM HI ITS GRANDMA GA'); });
    await app.run(6);
    await goTo('#sam');
    const msg = within(thread()).getByText('HI ITS GRANDMA');
    expect(msg.closest('.bub')?.classList.contains('bub--in')).toBe(true);
  });

  it('explains that words print exactly, in capitals, at her speed, with ? for what a TTY cannot print', () => {
    renderApp({ hash: '#sam' });
    const text = screen.getByRole('main').textContent ?? '';
    expect(text).toContain('exactly as you wrote them');
    expect(text).toContain('in capitals');
    expect(text).toContain('at the speed she reads');
    expect(text).toMatch(/can't print are replaced with \?/);
  });
});
