import { describe, expect, it } from 'vitest';

import { parseAuthRedirect } from '../auth';

describe('parseAuthRedirect', () => {
  const cases: { name: string; url: string; expected: ReturnType<typeof parseAuthRedirect> }[] = [
    {
      name: 'query com code (PKCE)',
      url: 'https://app.example/auth/callback?code=abc123',
      expected: { code: 'abc123' },
    },
    {
      name: 'fragment com tokens (implicit)',
      url: 'controlehinos://auth/callback#access_token=at-1&refresh_token=rt-1&expires_in=3600&token_type=bearer',
      expected: { accessToken: 'at-1', refreshToken: 'rt-1' },
    },
    {
      name: 'ambos: code na query e tokens no fragment',
      url: 'controlehinos://auth/callback?code=abc123#access_token=at-1&refresh_token=rt-1',
      expected: { code: 'abc123', accessToken: 'at-1', refreshToken: 'rt-1' },
    },
    {
      name: 'tokens na query (provider que devolve assim)',
      url: 'https://app.example/auth/callback?access_token=at-2&refresh_token=rt-2',
      expected: { accessToken: 'at-2', refreshToken: 'rt-2' },
    },
    {
      name: 'fragment vence a query para o mesmo token',
      url: 'https://app.example/auth/callback?access_token=query&refresh_token=query#access_token=fragment&refresh_token=fragment',
      expected: { accessToken: 'fragment', refreshToken: 'fragment' },
    },
    {
      name: 'nenhum parâmetro de auth',
      url: 'https://app.example/auth/callback',
      expected: {},
    },
    {
      name: 'URL inválida',
      url: 'não é uma url',
      expected: {},
    },
    {
      name: 'string vazia',
      url: '',
      expected: {},
    },
  ];

  it.each(cases)('$name', ({ url, expected }) => {
    expect(parseAuthRedirect(url)).toEqual(expected);
  });
});
