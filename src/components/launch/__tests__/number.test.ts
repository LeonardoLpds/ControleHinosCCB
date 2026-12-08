import { describe, expect, it } from 'vitest';
import { appendDigit, removeDigit, toDisplay } from '../number';

describe('toDisplay', () => {
  it('pads empty and short values to three slots', () => {
    expect(toDisplay('')).toEqual(['0', '0', '0']);
    expect(toDisplay('1')).toEqual(['0', '0', '1']);
    expect(toDisplay('20')).toEqual(['0', '2', '0']);
  });

  it('keeps a full value in order', () => {
    expect(toDisplay('123')).toEqual(['1', '2', '3']);
    expect(toDisplay('480')).toEqual(['4', '8', '0']);
  });
});

describe('appendDigit', () => {
  it('appends digits until the maximum length', () => {
    expect(appendDigit('', '1', 3)).toBe('1');
    expect(appendDigit('12', '3', 3)).toBe('123');
    expect(appendDigit('123', '4', 3)).toBe('123');
  });

  it('honours the chorus limit', () => {
    expect(appendDigit('', '6', 1)).toBe('6');
    expect(appendDigit('6', '1', 1)).toBe('6');
  });

  it('ignores anything that is not a single digit', () => {
    expect(appendDigit('1', 'a', 3)).toBe('1');
    expect(appendDigit('1', '12', 3)).toBe('1');
  });
});

describe('removeDigit', () => {
  it('removes the last digit and stops at empty', () => {
    expect(removeDigit('123')).toBe('12');
    expect(removeDigit('1')).toBe('');
    expect(removeDigit('')).toBe('');
  });
});
