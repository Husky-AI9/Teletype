// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { handleTurn, spokenText } from './commands';
import { TELETYPE_TEXT } from './script';

const idle = { callActive: false, guardFired: false };
const inCall = { callActive: true, guardFired: false };

describe('handleTurn', () => {
  it('TO SAM <message> GA sends the message verbatim and prints SENT TO SAM GA (Req 6.2)', () => {
    expect(handleTurn('TO SAM HI ITS GRANDMA GA\r\n', idle)).toEqual({
      print: [TELETYPE_TEXT.sentToSam],
      effects: [{ type: 'sms-to-sam', text: 'HI ITS GRANDMA' }],
    });
  });

  it('TO <name> not on the list, and an empty TO SAM (Req 6.3)', () => {
    expect(handleTurn('TO BOB HELLO GA', idle)).toEqual({ print: ['BOB IS NOT ON YOUR CONTACT LIST GA'], effects: [] });
    expect(handleTurn('TO SAM GA', idle)).toEqual({ print: [TELETYPE_TEXT.emptyToSam], effects: [] });
  });

  it('TO a contact who only takes calls says so', () => {
    expect(handleTurn('TO PHARMACY HI GA', idle)).toEqual({ print: [TELETYPE_TEXT.callsOnly('PHARMACY')], effects: [] });
  });

  it('CALL <target> asks the session to place the call; it prints nothing itself (Req 6.4, 6.6)', () => {
    expect(handleTurn('CALL PHARMACY GA', idle)).toEqual({ print: [], effects: [{ type: 'call', target: 'PHARMACY' }] });
    expect(handleTurn('CALL 555 1234 GA', idle)).toEqual({ print: [], effects: [{ type: 'call', target: '555 1234' }] });
  });

  it('during a call, any other turn is spoken for Grandma (Req 6.5)', () => {
    expect(handleTurn('WHEN CAN I PICK IT UP Q GA', inCall)).toEqual({
      print: [], effects: [{ type: 'speak', text: 'When can I pick it up?' }],
    });
  });

  it('HELP GA prints the command list (Req 6.7)', () => {
    expect(handleTurn('HELP GA', { ...idle, guardFired: true })).toEqual({ print: [TELETYPE_TEXT.help], effects: [] });
  });

  it('SK, SK SK and GA OR SK SK end any call and say goodbye (Req 6.8)', () => {
    for (const t of ['SK', 'SK SK', 'GA OR SK SK']) {
      expect(handleTurn(t + '\r\n', inCall), t).toEqual({ print: [TELETYPE_TEXT.goodbye], effects: [{ type: 'end-call' }] });
      expect(handleTurn(t, idle), t).toEqual({ print: [TELETYPE_TEXT.goodbye], effects: [] });
    }
  });

  it('MORE GA (Req 6.9)', () => {
    expect(handleTurn('MORE GA', idle)).toEqual({ print: [TELETYPE_TEXT.more], effects: [] });
  });

  it('anything else gets the TRY reply, unless the guard fired (Req 6.10)', () => {
    expect(handleTurn('HELLO THERE GA', idle)).toEqual({ print: [TELETYPE_TEXT.unknown], effects: [] });
    expect(handleTurn('I FELL GA', { ...idle, guardFired: true })).toEqual({ print: [], effects: [] });
  });

  it('commands are recognised whatever the case and spacing', () => {
    expect(handleTurn('  to   sam  hi  ga ', idle).effects).toEqual([{ type: 'sms-to-sam', text: 'HI' }]);
  });

  it('an empty turn does nothing', () => {
    expect(handleTurn('\r\n', idle)).toEqual({ print: [], effects: [] });
  });
});

describe('spokenText', () => {
  it('fixes only casing, turns a final Q into ?, and ends the sentence', () => {
    expect(spokenText('IS IT READY Q')).toBe('Is it ready?');
    expect(spokenText('THANK YOU')).toBe('Thank you.');
    expect(spokenText('OK!')).toBe('Ok!');
  });

  it('drops XXXX corrections and the mistyped word before them (tty-etiquette.md)', () => {
    expect(spokenText('I NEED MY PILXXXX PILLS')).toBe('I need my pills.');
    expect(spokenText('I NEED MY PIL XXXX PILLS')).toBe('I need my pills.');
  });
});
