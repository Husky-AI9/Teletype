// Scripted people for the local demo (design.md, Script). Nothing is really sent:
// Sam's replies and the pharmacy call are written here, and the site says so.

export interface Contact {
  name: string;
  /** Who this is, for the contact list. */
  label: string;
  /** What the contact can do with Grandma in this demo. */
  can: 'texts' | 'calls';
  /** A fictional 555 number. Shown only masked. */
  number: string;
}

export const CONTACTS: readonly Contact[] = Object.freeze([
  { name: 'SAM', label: 'Grandson', can: 'texts', number: '+1 555 555 1234' },
  { name: 'PHARMACY', label: 'Main Street Pharmacy', can: 'calls', number: '+1 555 555 0190' },
]);

export function findContact(name: string): Contact | null {
  const n = name.trim().toUpperCase();
  return CONTACTS.find(c => c.name === n) ?? null;
}

/** privacy.md: show only the last four digits, as ***-***-1234. */
export function maskNumber(number: string): string {
  const digits = number.replace(/\D/g, '');
  return `***-***-${digits.slice(-4).padStart(4, '*')}`;
}

/** Sam's replies, in order, then repeating. */
export const SAM_REPLIES: readonly string[] = Object.freeze([
  'Hi Gran! All good here. Coming Sunday?',
  'Yes, I will bring the pie.',
  'Love you too, Gran.',
]);

/** What the pharmacy says, in order; the last line repeats. One word is marked (?). */
export const PHARMACY_LINES: readonly string[] = Object.freeze([
  'Main Street Pharmacy, how can I help you?',
  'Your refill is ready for pickup after three (?).',
  'You are welcome. Goodbye.',
]);

/** Spoken at the start of every relayed call (privacy.md). */
export const RELAY_ANNOUNCEMENT = 'This is an automated text relay call for a deaf caller.';

/** Teletype's own messages to the TTY (Req 6). */
export const TELETYPE_TEXT = {
  sentToSam: 'SENT TO SAM GA',
  emptyToSam: 'WHAT SHOULD I SEND TO SAM Q GA',
  notOnList: (name: string) => `${name} IS NOT ON YOUR CONTACT LIST GA`,
  callOnlyPharmacy: 'IN THIS DEMO YOU CAN CALL PHARMACY GA',
  callsOnly: (name: string) => `${name} TAKES CALLS ONLY. TRY CALL ${name} GA`,
  callingPharmacy: 'CALLING PHARMACY. ANNOUNCING RELAY',
  // Matches the "Try these" list on the TTY page. SK alone hangs up; it takes no GA.
  help: 'COMMANDS: TO SAM (MESSAGE) GA / CALL PHARMACY GA / HELP GA / SK',
  more: 'NOTHING TO EXPAND. EVERYTHING ABOVE IS WORD FOR WORD GA',
  goodbye: 'GOODBYE SK SK',
  unknown: 'TRY: TO SAM HI GA OR CALL PHARMACY GA',
} as const;
