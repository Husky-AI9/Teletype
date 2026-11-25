// Commands typed on the TTY (Req 6). Pure: it maps a decoded turn to what
// Teletype prints and what the session should do. It never dials; calls are
// placed by the session through placeCall.

import { findContact, TELETYPE_TEXT } from './script';

export interface CommandState {
  callActive: boolean;
  /** The guard fired for this turn (the instruction is already printed). */
  guardFired: boolean;
}

export type Effect =
  | { type: 'sms-to-sam'; text: string }
  | { type: 'call'; target: string }
  | { type: 'end-call' }
  | { type: 'speak'; text: string };

export interface CommandResult {
  /** Teletype lines to send to the TTY, in order (without line breaks). */
  print: string[];
  effects: Effect[];
}

/**
 * What the relay speaks for a typed line: casing fixed, a final Q read as "?",
 * XXXX corrections removed with the mistyped word (tty-etiquette.md). Words are
 * never added, dropped or reordered otherwise.
 */
export function spokenText(body: string): string {
  let words = body.trim().split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (const w of words) {
    if (/^X{3,}$/.test(w)) { out.pop(); continue; }   // "PIL XXXX": drop PIL too
    if (/X{3,}$/.test(w)) continue;                    // "PILXXXX"
    out.push(w);
  }
  words = out;
  let s = words.join(' ').toLowerCase();
  s = s.replace(/(^|\s)q$/, '?').replace(/\s+\?$/, '?');
  if (s.length === 0) return s;
  s = s.replace(/\bi\b/g, 'I'); // the pronoun stays a capital
  s = s.charAt(0).toUpperCase() + s.slice(1);
  return /[.?!]$/.test(s) ? s : s + '.';
}

export function handleTurn(decoded: string, state: CommandState): CommandResult {
  const text = decoded.replace(/[\r\n]+/g, ' ').trim().replace(/\s+/g, ' ').toUpperCase();
  const body = text.replace(/(^|\s)GA$/, '').trim();
  const none: CommandResult = { print: [], effects: [] };
  if (text.length === 0) return none;

  if (/^(GA OR )?SK( SK)?$/.test(body)) {
    return { print: [TELETYPE_TEXT.goodbye], effects: state.callActive ? [{ type: 'end-call' }] : [] };
  }
  if (/^HELP\b/.test(body)) return { print: [TELETYPE_TEXT.help], effects: [] };
  if (body === 'MORE') return { print: [TELETYPE_TEXT.more], effects: [] };

  const to = /^TO (\S+)\s*(.*)$/.exec(body);
  if (to) {
    const contact = findContact(to[1]);
    if (!contact) return { print: [TELETYPE_TEXT.notOnList(to[1])], effects: [] };
    if (contact.can !== 'texts') return { print: [TELETYPE_TEXT.callsOnly(contact.name)], effects: [] };
    if (!to[2]) return { print: [TELETYPE_TEXT.emptyToSam], effects: [] };
    return { print: [TELETYPE_TEXT.sentToSam], effects: [{ type: 'sms-to-sam', text: to[2] }] };
  }

  const call = /^CALL\s+(.+)$/.exec(body);
  if (call) return { print: [], effects: [{ type: 'call', target: call[1] }] };

  if (state.callActive) return { print: [], effects: [{ type: 'speak', text: spokenText(body) }] };
  if (state.guardFired) return none;
  return { print: [TELETYPE_TEXT.unknown], effects: [] };
}
