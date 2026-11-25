import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Chip } from './Chip';
import { DymoLabel } from './DymoLabel';
import { Module } from './Module';
import { KeyCap } from './KeyCap';
import { Toggle } from './Toggle';
import { Selector } from './Selector';
import { Fader } from './Fader';
import { ThemeSwitch } from './ThemeSwitch';
import { Lamp } from './Lamp';

describe('Kit controls', () => {
  it('Chip renders the Kit classes and its words', () => {
    render(<Chip tone="signal">Data fallback active</Chip>);
    const chip = screen.getByText('Data fallback active');
    expect(chip.className).toBe('tt-chip tt-chip--signal');
  });

  it('DymoLabel can be the hearing-world teal tape', () => {
    render(<DymoLabel hearing>Hearing world</DymoLabel>);
    expect(screen.getByText('Hearing world').className).toBe('tt-dymo tt-dymo--hearing');
  });

  it('Module is a plate labelled by its dymo tab', () => {
    render(<Module id="m1" title="Display"><p>inside</p></Module>);
    const region = screen.getByRole('region', { name: 'Display' });
    expect(region.className).toBe('tt-module');
    expect(screen.getByRole('heading', { name: 'Display' }).className).toBe('tt-module__tab');
  });

  it('KeyCap is a button with a legend; latching keys use aria-pressed (Req 13.4)', async () => {
    const onPress = vi.fn();
    render(<KeyCap variant="ga" legend="Your turn" onPress={onPress}>GA</KeyCap>);
    const key = screen.getByRole('button', { name: 'GA Your turn' });
    expect(key.className).toBe('tt-key tt-key--ga');
    await userEvent.click(key);
    key.focus();
    await userEvent.keyboard('{Enter}');
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('a latching KeyCap shows its state with aria-pressed', () => {
    render(<KeyCap pressed onPress={() => {}} legend="Figures">FIGS</KeyCap>);
    expect(screen.getByRole('button', { name: /FIGS/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('Toggle is a switch with aria-checked and a written ON/OFF state (Req 13.7)', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<Toggle name="Audible tones" checked onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: /Audible tones/ });
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(sw.textContent).toContain('ON');
    await userEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(false);
    rerender(<Toggle name="Audible tones" checked={false} onChange={onChange} />);
    expect(screen.getByRole('switch').textContent).toContain('OFF');
  });

  it('Selector is a native radio group with a legend; arrow keys move the choice', async () => {
    const onChange = vi.fn();
    render(
      <Selector legend="Print style" name="print" value="classic" onChange={onChange}
        options={[{ value: 'classic', label: 'Classic', hint: 'Impact printer' }, { value: 'clear', label: 'Clear', hint: 'Easier to read' }]} />,
    );
    expect(screen.getByRole('group', { name: 'Print style' })).toBeTruthy();
    const classic = screen.getByRole('radio', { name: /Classic/ }) as HTMLInputElement;
    expect(classic.checked).toBe(true);
    classic.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(onChange).toHaveBeenCalledWith('clear');
  });

  it('Fader is a labelled native range with an LCD readout and linked help', () => {
    const onChange = vi.fn();
    render(<Fader id="wpm" label="Print speed" min={10} max={45} value={25} unit="WPM" help="Nothing is skipped." onChange={onChange} />);
    const range = screen.getByRole('slider', { name: 'Print speed' }) as HTMLInputElement;
    expect(range.min).toBe('10');
    expect(range.max).toBe('45');
    expect(screen.getByText('25 WPM').tagName).toBe('OUTPUT');
    expect(range.getAttribute('aria-describedby')).toBe('wpm-help');
    expect(document.getElementById('wpm-help')?.textContent).toBe('Nothing is skipped.');
  });

  it('ThemeSwitch has three latching buttons; the current one is pressed (Req 2.2)', async () => {
    const onChange = vi.fn();
    render(<ThemeSwitch value="light" onChange={onChange} />);
    const group = screen.getByRole('group', { name: 'Theme' });
    expect(group.className).toBe('tt-themes');
    expect(screen.getByRole('button', { name: 'Light' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Dark' }).getAttribute('aria-pressed')).toBe('false');
    await userEvent.click(screen.getByRole('button', { name: 'High contrast' }));
    expect(onChange).toHaveBeenCalledWith('contrast');
  });

  it('Lamp always shows its word; on/warn change only the class (Req 13.4)', () => {
    const { rerender } = render(<Lamp label="Idle" />);
    expect(screen.getByText('Idle')).toBeTruthy();
    rerender(<Lamp on label="Carrier" />);
    expect(screen.getByText('Carrier').closest('.tt-lamp')?.className).toBe('tt-lamp tt-lamp--on');
    rerender(<Lamp status label="Their turn" />);
    expect(screen.getByRole('status').textContent).toBe('Their turn');
  });
});
