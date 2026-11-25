import { describe, it, expect } from 'vitest';
import { tokenize } from './normalize.js';
import { phraseKeys, containsEmergencyPhrase } from './phrases.js';
import { DEFAULT_EMERGENCY_PHRASES } from './defaults.js';

const DEFAULTS = phraseKeys();
const hits = (text: string, keys = DEFAULTS) => containsEmergencyPhrase(tokenize(text), keys);

describe('emergency language (defaults)', () => {
  it('matches every default phrase as written', () => {
    for (const p of DEFAULT_EMERGENCY_PHRASES) expect(hits(p), p).toBe(true);
  });

  it('matches case-insensitively, ignoring punctuation and repeated letters (Req 2.4)', () => {
    for (const s of [
      'help', 'Help!', 'HEEELP', 'h.e.l.p', 'H-E-L-P', '...help...', 'heart  attack',
      'HEART-ATTACK', 'chest pain!!', 'CHEST PAAAIN', 'i fell', 'I FELLL DOWN', 'fire?',
      'BLEEEDING', 'over dose', 'OVERDOSE', 'suicide', 'Stroke', 'call the police',
      'ambulance', 'emergency', 'i have fallen',
    ]) {
      expect(hits(s), s).toBe(true);
    }
  });

  it("matches CAN'T / CANNOT / CAN NOT BREATHE", () => {
    for (const s of ["I can't breathe", 'CANT BREATHE', 'cannot breathe', 'can not breathe', 'CAN NOT BREATHE GA']) {
      expect(hits(s), s).toBe(true);
    }
  });

  it('matches 911 as language too', () => {
    expect(hits('i need 911')).toBe(true);
  });

  it('matches whole words or phrases only: HELPFUL alone does not match HELP (Req 2.4)', () => {
    for (const s of [
      'HELPFUL', 'unhelpful', 'FIREWORKS', 'POLICEMAN', 'STROKES OF LUCK', 'FALLENS',
      'HEART', 'ATTACK', 'CHEST', 'PAIN', 'BREATHE', 'CAN', 'FELLOW', 'FIRED', '',
      'THANKS FOR THE HELPFUL TIP',
    ]) {
      expect(hits(s), s).toBe(false);
    }
  });

  it('finds a phrase inside a longer message', () => {
    expect(hits('TO SAM I FELL IN THE KITCHEN GA')).toBe(true);
    expect(hits('HELP GA')).toBe(true);
  });

  it('accepts known false positives (never-911.md rule 4)', () => {
    expect(hits('I FEEL FINE')).toBe(true);  // FEEL and FELL both read as FEL
    expect(hits('HE LP')).toBe(true);        // words joined into a phrase
  });
});

describe('emergency language from config', () => {
  it('adds extra phrases on top of the defaults (Req 3.2)', () => {
    const keys = phraseKeys(['GAS LEAK', 'Choking']);
    expect(hits('there is a gas leak', keys)).toBe(true);
    expect(hits('CHOKING', keys)).toBe(true);
    expect(hits('HELP', keys)).toBe(true);
  });

  it('ignores extras that are not strings or have no letters or digits', () => {
    const keys = phraseKeys(['', '...', 7 as unknown as string, undefined as unknown as string]);
    expect(keys.size).toBe(DEFAULTS.size);
  });
});
