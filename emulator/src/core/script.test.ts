// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { encodeText } from '../../../server/modem/index.js';
import { createGuard } from '../../../server/guard/index.js';
import {
  CONTACTS, findContact, maskNumber, SAM_REPLIES, PHARMACY_LINES, TELETYPE_TEXT, RELAY_ANNOUNCEMENT,
} from './script';

describe('script and contacts', () => {
  it('masks numbers as ***-***-NNNN (Req 12.3)', () => {
    expect(maskNumber('+1 555 555 1234')).toBe('***-***-1234');
    expect(maskNumber('(555) 555-0190')).toBe('***-***-0190');
    for (const c of CONTACTS) expect(maskNumber(c.number)).toMatch(/^\*\*\*-\*\*\*-\d{4}$/);
  });

  it('has SAM (texts) and PHARMACY (calls), found by name in any case', () => {
    expect(CONTACTS.map(c => [c.name, c.can])).toEqual([['SAM', 'texts'], ['PHARMACY', 'calls']]);
    expect(findContact('sam')?.name).toBe('SAM');
    expect(findContact('GRANDMA')).toBeNull();
  });

  it('no contact number is an emergency number', () => {
    const guard = createGuard({ log: () => {} });
    for (const c of CONTACTS) expect(guard.checkDialTarget({ to: c.number, userId: 'test' }), c.name).toBe(false);
  });

  it('every scripted line encodes for a TTY with no substitutions', () => {
    const all = [...SAM_REPLIES, ...PHARMACY_LINES, ...Object.values(TELETYPE_TEXT).map(v => (typeof v === 'function' ? v('BOB') : v))];
    for (const line of all) {
      expect(encodeText(line).substitutions, line).toEqual([]);
    }
  });

  it('exactly one pharmacy line holds a word marked (?)', () => {
    expect(PHARMACY_LINES.filter(l => /\S \(\?\)/.test(l))).toHaveLength(1);
  });

  it('the relay announcement is the exact privacy.md text', () => {
    expect(RELAY_ANNOUNCEMENT).toBe('This is an automated text relay call for a deaf caller.');
  });

  it('the HELP list uses only characters a TTY can print', () => {
    expect(TELETYPE_TEXT.help).toBe('COMMANDS: TO SAM (MESSAGE) GA / CALL PHARMACY GA / HELP GA / SK');
    expect(encodeText(TELETYPE_TEXT.help).substitutions).toEqual([]);
  });

  it('the HELP list names the same commands as the "Try these" list, in the same order', () => {
    const tries = ['TO SAM HI ITS GRANDMA GA', 'CALL PHARMACY GA', 'HELP GA', 'SK'];
    const listed = TELETYPE_TEXT.help.replace(/^COMMANDS: /, '').split(' / ');
    expect(listed.map((c) => c.split(' ')[0])).toEqual(tries.map((c) => c.split(' ')[0]));
    expect(listed.map((c) => c.endsWith(' GA'))).toEqual(tries.map((c) => c.endsWith(' GA')));
  });
});
