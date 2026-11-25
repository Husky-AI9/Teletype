// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { toTtyText, graphemes } from './graphemes';

describe('toTtyText (one ? per grapheme a TTY cannot print)', () => {
  it('keeps what a TTY can print, uppercase or not', () => {
    expect(toTtyText("See you Sunday! I'll bring the pie.")).toEqual({ text: "See you Sunday! I'll bring the pie.", replaced: 0 });
  });

  it('turns each emoji into one ?, however many code points it has', () => {
    expect(toTtyText('Love you ❤️').text).toBe('Love you ?');
    expect(toTtyText('👍🏽 ok').text).toBe('? ok');
    expect(toTtyText('👨‍👩‍👧').text).toBe('?');
    expect(toTtyText('🇺🇸').text).toBe('?');
  });

  it('turns an accented letter into one ?, precomposed or combining', () => {
    expect(toTtyText('café').text).toBe('caf?');
    expect(toTtyText('cafe\u0301').text).toBe('caf?');
  });

  it('counts the replacements', () => {
    expect(toTtyText('❤️ and 👍🏽').replaced).toBe(2);
  });

  it('keeps line breaks', () => {
    expect(toTtyText('HI\r\nGA').text).toBe('HI\r\nGA');
  });

  it('splits text into graphemes', () => {
    expect(graphemes('a❤️b')).toEqual(['a', '❤️', 'b']);
  });
});
