import { describe, expect, it } from 'vitest';

import { toAppError, toUserMessage } from '../client';

describe('toAppError', () => {
  it('normalizes a PostgrestError-like object', () => {
    const postgrest = { code: '23505', message: 'duplicate key value', details: 'Key (id)=(1)', hint: '' };

    expect(toAppError(postgrest)).toMatchObject({
      code: 'database',
      message: 'duplicate key value',
      cause: postgrest,
    });
  });

  it('keeps an AppError untouched', () => {
    const appError = { code: 'not_configured', message: 'Supabase não configurado.' };

    expect(toAppError(appError)).toBe(appError);
  });

  it('normalizes an Error and flags network failures', () => {
    expect(toAppError(new Error('Failed to fetch'))).toMatchObject({ code: 'network', message: 'Failed to fetch' });
    expect(toAppError(new Error('boom'))).toMatchObject({ code: 'unknown', message: 'boom' });
  });

  it('normalizes a string', () => {
    expect(toAppError('falhou')).toEqual({ code: 'unknown', message: 'falhou', cause: 'falhou' });
  });

  it('falls back for unknown values', () => {
    const result = toAppError({ weird: true });

    expect(result.code).toBe('unknown');
    expect(result.message).toBe('Não foi possível concluir. Tente novamente.');
  });
});

describe('toUserMessage', () => {
  it('maps known codes', () => {
    expect(toUserMessage({ code: 'not_configured', message: 'raw' })).toContain('Supabase não configurado');
    expect(toUserMessage({ code: 'network', message: 'raw' })).toContain('Sem conexão');
  });

  it('falls back to the error message', () => {
    expect(toUserMessage({ code: 'other', message: 'Mensagem crua' })).toBe('Mensagem crua');
  });
});
