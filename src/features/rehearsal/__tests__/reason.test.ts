import { describe, expect, it } from 'vitest';
import { REHEARSAL_REASON_REQUIRED, validateRehearsalReason } from '../reason';

describe('validateRehearsalReason', () => {
  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['only whitespace', ' \n\t '],
  ])('rejects a %s reason', (_label, value) => {
    expect(validateRehearsalReason(value)).toEqual({
      ok: false,
      error: REHEARSAL_REASON_REQUIRED,
    });
  });

  it.each([
    ['plain text', 'Andamento lento', 'Andamento lento'],
    ['surrounding spaces', '  Andamento lento  ', 'Andamento lento'],
    ['internal spaces', 'Entrada   atrasada', 'Entrada   atrasada'],
    ['internal newline', 'Refrão\nmais lento', 'Refrão\nmais lento'],
    ['long text', 'a'.repeat(1000), 'a'.repeat(1000)],
  ])('normalizes %s', (_label, value, reason) => {
    expect(validateRehearsalReason(value)).toEqual({ ok: true, reason });
  });
});
