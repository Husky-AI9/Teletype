import { describe, it, expect } from 'vitest';
import { screen, within, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp, fakeMic, goTo } from '../test/helpers';
import { HINTS } from '../core/session';
import { MIC_MESSAGES } from '../audio/mic';
import { encodeText, modulate } from '../../../server/modem/index.js';

const INSTRUCTION = 'FOR EMERGENCY HANG UP AND DIAL 911 NOW';

function lcd() {
  return screen.getByRole('status', { name: 'Display' });
}
function device() {
  return screen.getByRole('region', { name: 'TTY' });
}
function paperLog() {
  return within(device()).getByRole('log', { name: 'Paper' });
}
/** An on-screen key by its cap; the accessible name also carries the legend ("Q 1"). */
function key(name: string | RegExp) {
  const n = typeof name === 'string' ? new RegExp(`^${name}( |$)`) : name;
  return within(screen.getByRole('group', { name: 'On-screen keyboard' })).getByRole('button', { name: n });
}
function press(k: string, target: Element = document.body) {
  act(() => { fireEvent.keyDown(target, { key: k }); });
}

describe('Try the TTY page (Req 4, 5, 7, 9)', () => {
  it('shows the heading, the help text and the demo chip', () => {
    renderApp({ hash: '#tty' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('You are Grandma. Type on the TTY.');
    expect(screen.getByText('Demo line · simulated, nothing is really sent').classList.contains('tt-chip')).toBe(true);
  });

  it('builds the device in Kit order: tape, LCD, status row, keys, foot', () => {
    renderApp({ hash: '#tty' });
    const d = device();
    const order = ['.tt-device__head', '.tt-tape', '.tt-lcd', '.tt-device__row', '.tt-device__keys', '.tt-device__foot', '.tt-grille']
      .map((sel) => d.querySelector(sel));
    order.forEach((el) => expect(el).not.toBeNull());
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('types physical keys straight into the turn, uppercase (Req 13.2)', () => {
    renderApp({ hash: '#tty' });
    press('h'); press('i');
    expect(lcd().textContent).toContain('HI');
  });

  it('has a labelled typing field over the display that stays empty', () => {
    renderApp({ hash: '#tty' });
    const field = screen.getByRole('textbox', { name: 'Type here. Press Enter to send.' }) as HTMLInputElement;
    expect(field.getAttribute('aria-describedby')).toBe('lcd-help');
    press('h', field);
    expect(lcd().textContent).toContain('H');
    expect(field.value).toBe('');
  });

  it('pasted text is typed one character at a time, and a line break ends the turn', async () => {
    const app = renderApp({ hash: '#tty' });
    act(() => { fireEvent.paste(document.body, { clipboardData: { getData: () => 'hi ❤️\nok' } }); });
    expect(lcd().textContent).toContain('OK');
    await app.run(3);
    expect(paperLog().textContent).toContain('YOUHI ? GA');
  });

  it('beforeinput insertText (mobile keyboards, assistive tools) reaches the turn; line break ends it; delete shows the hint', async () => {
    const app = renderApp({ hash: '#tty' });
    const field = screen.getByRole('textbox', { name: 'Type here. Press Enter to send.' }) as HTMLInputElement;
    const input = (inputType: string, data: string | null = null) => {
      const ev = new InputEvent('beforeinput', { inputType, data, bubbles: true, cancelable: true });
      act(() => { field.dispatchEvent(ev); });
      return ev;
    };
    expect(input('insertText', 'go').defaultPrevented).toBe(true);
    input('insertText', '❤️');
    expect(lcd().textContent).toContain('GO?');
    expect(screen.getByText(HINTS.replaced)).toBeTruthy();
    input('deleteContentBackward');
    expect(screen.getByText(HINTS.unsend)).toBeTruthy();
    input('insertLineBreak');
    await app.run(3);
    expect(paperLog().textContent).toContain('YOUGO? GA');
    expect(field.value).toBe('');
  });

  it('text that lands in the field some other way (IME, autofill) is typed and the field cleared', () => {
    renderApp({ hash: '#tty' });
    const field = screen.getByRole('textbox', { name: 'Type here. Press Enter to send.' }) as HTMLInputElement;
    act(() => { fireEvent.input(field, { target: { value: 'yes' } }); });
    expect(lcd().textContent).toContain('YES');
    expect(field.value).toBe('');
  });

  describe('Listen mode', () => {
    const listenRegion = () => screen.getByRole('region', { name: 'Listen with the microphone' });
    const status = () => within(listenRegion()).getByRole('status');
    const tones = (text: string, rate = 8000) => {
      const t = modulate(encodeText(text).codes, { sampleRate: rate, leadInMs: 200 });
      const out = new Float32Array(t.length + rate / 2);
      out.set(t);
      return out;
    };

    it('does not touch the microphone until Listen is pressed, and says audio stays on this device', () => {
      const app = renderApp({ hash: '#tty' });
      expect(app.mic.starts).toBe(0);
      expect(status().textContent).toBe('Not listening');
      expect(listenRegion().textContent).toContain('Audio stays on this device. It is never recorded or sent.');
      expect(within(listenRegion()).getByRole('button', { name: 'Listen' })).toBeTruthy();
    });

    it('Listen starts the microphone, says Listening, and offers Stop; Stop ends it', async () => {
      const app = renderApp({ hash: '#tty' });
      await act(async () => { fireEvent.click(within(listenRegion()).getByRole('button', { name: 'Listen' })); });
      expect(app.mic.starts).toBe(1);
      expect(status().textContent).toBe('Listening');
      await act(async () => { fireEvent.click(within(listenRegion()).getByRole('button', { name: 'Stop' })); });
      expect(app.mic.running).toBe(false);
      expect(status().textContent).toBe('Not listening');
    });

    it('prints what the microphone hears on the paper as HEARD BY MIC', async () => {
      const app = renderApp({ hash: '#tty' });
      await act(async () => { fireEvent.click(within(listenRegion()).getByRole('button', { name: 'Listen' })); });
      act(() => { app.mic.send(tones('HELLO FROM THE OTHER TTY GA\r\n')); });
      expect(paperLog().textContent).toContain('HEARD BY MICHELLO FROM THE OTHER TTY GA');
    });

    it('a blocked microphone says so in plain words and returns to Listen', async () => {
      const mic = fakeMic({ fail: Object.assign(new Error('denied'), { name: 'NotAllowedError' }) });
      renderApp({ hash: '#tty', mic });
      await act(async () => { fireEvent.click(within(listenRegion()).getByRole('button', { name: 'Listen' })); });
      expect(listenRegion().textContent).toContain(MIC_MESSAGES.blocked);
      expect(status().textContent).toContain('Not listening');
      expect(within(listenRegion()).getByRole('button', { name: 'Listen' })).toBeTruthy();
    });

    it('leaving the TTY page stops the microphone', async () => {
      const app = renderApp({ hash: '#tty' });
      await act(async () => { fireEvent.click(within(listenRegion()).getByRole('button', { name: 'Listen' })); });
      await goTo('#how');
      expect(app.mic.running).toBe(false);
      expect(app.session.getState().listen.status).toBe('off');
    });

    it('the "Hear my own tones" test toggle is off by default and labelled as a test', () => {
      const app = renderApp({ hash: '#tty' });
      const toggle = within(listenRegion()).getByRole('switch', { name: /Hear my own tones \(test\)/ });
      expect(toggle.getAttribute('aria-checked')).toBe('false');
      fireEvent.click(toggle);
      expect(app.session.getState().listen.hearOwn).toBe(true);
    });

    it('works by keyboard: Listen is a real button that Enter activates', async () => {
      const app = renderApp({ hash: '#tty' });
      const btn = within(listenRegion()).getByRole('button', { name: 'Listen' });
      expect(btn.tagName).toBe('BUTTON');
      btn.focus();
      await userEvent.keyboard('{Enter}');
      await act(async () => {});
      expect(app.mic.starts).toBe(1);
      expect(app.session.getState().turn.typed).toBe(''); // Enter did not also end a turn or type
    });
  });

  it('ignores keys typed into form controls, Space on buttons and keys with modifiers', () => {
    renderApp({ hash: '#tty' });
    press('a', screen.getByRole('slider', { name: 'Print speed' }));
    press(' ', key('Q'));
    act(() => { fireEvent.keyDown(document.body, { key: 'c', ctrlKey: true }); });
    expect(lcd().textContent).not.toMatch(/[AC]/);
  });

  it('has three letter rows with figure legends read from the modem table, BEL on S', () => {
    renderApp({ hash: '#tty' });
    const kb = screen.getByRole('group', { name: 'On-screen keyboard' });
    expect(kb.querySelectorAll('.kb-row')).toHaveLength(4);
    expect(key('Q').querySelector('.tt-key__legend')?.textContent).toBe('1');
    expect(key('S').querySelector('.tt-key__legend')?.textContent).toBe('BEL');
    expect(key('D').querySelector('.tt-key__legend')?.textContent).toBe('$');
    expect(key('J').querySelector('.tt-key__legend')?.textContent).toBe("'");
  });

  it('on-screen keys type; FIGS latches with aria-pressed; S in figures sends nothing and says so', () => {
    renderApp({ hash: '#tty' });
    fireEvent.click(key('Q'));
    expect(lcd().textContent).toContain('Q');
    const figs = key('FIGS');
    expect(figs.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(figs);
    expect(figs.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(key('W'));
    expect(lcd().textContent).toContain('Q2');
    fireEvent.click(key('S'));
    expect(lcd().textContent).toContain('Q2');
    expect(screen.getByText(HINTS.bell)).toBeTruthy();
  });

  it('Backspace shows the hint and unsends nothing (Req 5.10)', () => {
    renderApp({ hash: '#tty' });
    press('h'); press('Backspace');
    expect(lcd().textContent).toContain('H');
    expect(screen.getByText(HINTS.unsend)).toBeTruthy();
  });

  it('Enter ends the turn: the decoded line prints with GA (Req 5.7)', async () => {
    const app = renderApp({ hash: '#tty' });
    press('h'); press('i'); press('Enter');
    await app.run(2);
    expect(paperLog().textContent).toContain('YOUHI GA');
  });

  it('the GA key ends the turn', async () => {
    const app = renderApp({ hash: '#tty' });
    press('o'); press('k');
    fireEvent.click(key('GA'));
    await app.run(2);
    expect(paperLog().textContent).toContain('YOUOK GA');
  });

  it('the SK key types SK and ends the turn', async () => {
    const app = renderApp({ hash: '#tty' });
    fireEvent.click(key('SK'));
    await app.run(2);
    expect(paperLog().textContent).toContain('YOUSK');
  });

  it('lists the four "Try these" commands, and one sends its turn to Sam', async () => {
    const app = renderApp({ hash: '#tty' });
    const tries = screen.getByRole('region', { name: 'Try these' });
    const names = within(tries).getAllByRole('button').map((b) => b.querySelector('b')?.textContent);
    expect(names).toEqual(['TO SAM HI ITS GRANDMA GA', 'CALL PHARMACY GA', 'HELP GA', 'SK']);
    fireEvent.click(within(tries).getByRole('button', { name: /^TO SAM HI ITS GRANDMA GA/ }));
    await app.run(6);
    expect(paperLog().textContent).toContain('TO SAM HI ITS GRANDMA GA');
    const crt = screen.getByRole('log', { name: 'Hearing world screen' });
    expect(crt.textContent).toContain('HI ITS GRANDMA');
  });

  it('an emergency turn shows the banner inside the device within 1 second, prints the instruction first and sets the call lamp (Req 7)', async () => {
    const app = renderApp({ hash: '#tty' });
    fireEvent.click(screen.getByRole('button', { name: /^HELP GA/ }));
    await app.run(1);
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain(INSTRUCTION);
    expect(device().querySelector('.banner-slot')!.contains(alert)).toBe(true);
    expect(paperLog().querySelector('.tt-tape__line')?.textContent).toBe(`TELETYPE${INSTRUCTION}`);
    const hearing = screen.getByRole('region', { name: 'Hearing world' });
    expect(within(hearing).getByRole('status').textContent).toBe('No call placed');
    expect(hearing.textContent).toContain('Message text is not logged');
  });

  it('lamps and the ladder follow session state (Req 9)', async () => {
    const app = renderApp({ hash: '#tty' });
    const row = device().querySelector('.tt-device__row') as HTMLElement;
    expect(within(row).getByText('Idle')).toBeTruthy();
    expect(within(row).getByRole('status').textContent).toBe('Your turn');
    expect(within(row).getAllByText('Not measured yet')).toHaveLength(3);
    expect(within(row).queryByRole('meter')).toBeNull();
    expect(within(row).getByText(/CONF is decode confidence/)).toBeTruthy();
    act(() => { app.session.tryThis('TO SAM HI ITS GRANDMA GA'); });
    await app.run(1);
    expect(within(row).getByText('Carrier')).toBeTruthy();
    expect(within(row).getByRole('meter', { name: 'Decode confidence' })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Hearing world' })).getByRole('status').textContent).toBe('No call');
  });

  it('the print speed fader and the tones toggle change the settings', () => {
    const app = renderApp({ hash: '#tty' });
    const slider = screen.getByRole('slider', { name: 'Print speed' });
    fireEvent.change(slider, { target: { value: '30' } });
    expect(slider.getAttribute('aria-valuetext')).toBe('30 WPM');
    const tones = screen.getByRole('switch', { name: /Audible tones/ });
    expect(tones.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(tones);
    expect(tones.getAttribute('aria-checked')).toBe('false');
    expect(Object.values(app.storage.data).join(' ')).toContain('30');
  });

  it('says "Tones off · no audio" when the browser has no audio', () => {
    renderApp({ hash: '#tty' });
    press('h');
    expect(screen.getByText('Tones off · no audio')).toBeTruthy();
  });
});
