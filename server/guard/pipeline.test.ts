import { describe, it, expect } from 'vitest';
import { createGuard } from './guard.js';
import { runGuarded } from './pipeline.js';
import { INSTRUCTION } from './defaults.js';
import { EmergencyNumberError } from './errors.js';
import type { GuardInput } from './types.js';

const guard = createGuard({ log: () => {} });
const input = (text: string, channel: GuardInput['channel'] = 'tty'): GuardInput => ({ text, userId: 'u-1', channel });

function recorder() {
  const out: string[] = [];
  return { out, print: (line: string) => { out.push(line); } };
}

describe('runGuarded', () => {
  it('prints the instruction before the handler starts (Req 1.4)', async () => {
    const { out, print } = recorder();
    let printedWhenHandlerStarted: string[] = [];
    await runGuarded(guard, input('HELP GA'), () => {
      printedWhenHandlerStarted = [...out];
      return ['COMMANDS: TO CALL MORE HELP SK GA'];
    }, print);
    expect(printedWhenHandlerStarted).toEqual([INSTRUCTION]);
    expect(out).toEqual([INSTRUCTION, 'COMMANDS: TO CALL MORE HELP SK GA']);
  });

  it('prints the instruction immediately even when the handler is slow (Req 1.1, 2.2)', async () => {
    const { out, print } = recorder();
    let release!: () => void;
    const slow = new Promise<void>(r => { release = r; });
    const run = runGuarded(guard, input('I CANT BREATHE', 'relay'), async () => {
      await slow;
      return ['CALL CONTINUES'];
    }, print);
    // The handler has not finished, but the instruction is already out.
    expect(out).toEqual([INSTRUCTION]);
    release();
    await run;
    expect(out).toEqual([INSTRUCTION, 'CALL CONTINUES']);
  });

  it('delivers a TO message with emergency language after the instruction (Req 2.1)', async () => {
    const { out, print } = recorder();
    const delivered: string[] = [];
    await runGuarded(guard, input('TO SAM I FELL IN THE KITCHEN GA', 'tty'), (i) => {
      delivered.push(i.text);
      return ['SENT TO SAM GA'];
    }, print);
    expect(out).toEqual([INSTRUCTION, 'SENT TO SAM GA']);
    expect(delivered).toEqual(['TO SAM I FELL IN THE KITCHEN GA']);
  });

  it('tells the handler to block calls when an emergency number was typed', async () => {
    const { print } = recorder();
    const seen: boolean[] = [];
    await runGuarded(guard, input('CALL 911 GA'), (_i, ctx) => { seen.push(ctx.blockCalls); return []; }, print);
    await runGuarded(guard, input('HELP GA'), (_i, ctx) => { seen.push(ctx.blockCalls); return []; }, print);
    await runGuarded(guard, input('CALL SAM GA'), (_i, ctx) => { seen.push(ctx.blockCalls); return []; }, print);
    expect(seen).toEqual([true, false, false]);
  });

  it('prints nothing extra for ordinary input', async () => {
    const { out, print } = recorder();
    await runGuarded(guard, input('TO SAM SEE YOU SOON GA'), () => ['SENT TO SAM GA'], print);
    expect(out).toEqual(['SENT TO SAM GA']);
  });

  it('drops the input and skips the handler when the guard fails (Req 3.3)', async () => {
    const { out, print } = recorder();
    let called = false;
    const broken = { text: null, userId: 'u-1', channel: 'tty' } as unknown as GuardInput;
    await runGuarded(guard, broken, () => { called = true; return ['SHOULD NOT PRINT']; }, print);
    expect(called).toBe(false);
    expect(out).toEqual([INSTRUCTION]);
  });

  it('when the dialer refuses, prints the instruction once and drops the handler output', async () => {
    const { out, print } = recorder();
    // The text has no emergency number, but the handler resolved a contact to one.
    await runGuarded(guard, input('CALL GRANDMA GA'), () => { throw new EmergencyNumberError(); }, print);
    expect(out).toEqual([INSTRUCTION]);

    const second = recorder();
    await runGuarded(guard, input('CALL 911 GA'), () => { throw new EmergencyNumberError(); }, second.print);
    expect(second.out).toEqual([INSTRUCTION]); // not printed twice
  });

  it('recognises the dialer refusal by its code too (error from another module copy)', async () => {
    const { out, print } = recorder();
    const foreign = Object.assign(new Error('refused'), { code: 'EMERGENCY_NUMBER' });
    await runGuarded(guard, input('CALL GRANDMA GA'), () => { throw foreign; }, print);
    expect(out).toEqual([INSTRUCTION]);
  });

  it('lets other handler errors propagate, after the instruction is out', async () => {
    const { out, print } = recorder();
    await expect(runGuarded(guard, input('HELP GA'), () => { throw new Error('bridge down'); }, print))
      .rejects.toThrow('bridge down');
    expect(out).toEqual([INSTRUCTION]);
  });
});
