import { describe, expect, it } from 'vitest';

import { runQuery, toAppError, toUserMessage } from '../client';

describe('runQuery', () => {
  it('wraps resolved data in a successful Result', async () => {
    await expect(runQuery<string>(() => Promise.resolve({ data: 'ok', error: null })))
      .resolves.toEqual({ ok: true, value: 'ok' });
  });

  it('normalizes a query error into a failed Result', async () => {
    const postgrest = { code: '42501', message: 'permission denied', details: '', hint: '' };

    const result = await runQuery(() => Promise.resolve({ data: null, error: postgrest }));

    expect(result).toMatchObject({ ok: false, error: { code: 'database', message: 'permission denied' } });
  });

  it('turns a rejected client call into a failed Result', async () => {
    const result = await runQuery(() => Promise.reject(new Error('Supabase não configurado.')));

    expect(result).toMatchObject({ ok: false, error: { code: 'unknown', message: 'Supabase não configurado.' } });
  });
});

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
