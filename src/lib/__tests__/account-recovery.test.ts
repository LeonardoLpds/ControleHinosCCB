import { afterEach, describe, expect, it } from 'vitest';
import { getAccountLinkLabel, isGoogleOAuthEnabled } from '../account-recovery';

const originalFlag = process.env.EXPO_PUBLIC_GOOGLE_OAUTH_ENABLED;

afterEach(() => {
  if (originalFlag === undefined) delete process.env.EXPO_PUBLIC_GOOGLE_OAUTH_ENABLED;
  else process.env.EXPO_PUBLIC_GOOGLE_OAUTH_ENABLED = originalFlag;
});

describe('isGoogleOAuthEnabled', () => {
  it('is enabled only when the public flag is exactly "true"', () => {
    process.env.EXPO_PUBLIC_GOOGLE_OAUTH_ENABLED = 'true';
    expect(isGoogleOAuthEnabled()).toBe(true);

    process.env.EXPO_PUBLIC_GOOGLE_OAUTH_ENABLED = 'false';
    expect(isGoogleOAuthEnabled()).toBe(false);

    process.env.EXPO_PUBLIC_GOOGLE_OAUTH_ENABLED = '1';
    expect(isGoogleOAuthEnabled()).toBe(false);

    delete process.env.EXPO_PUBLIC_GOOGLE_OAUTH_ENABLED;
    expect(isGoogleOAuthEnabled()).toBe(false);
  });
});

describe('getAccountLinkLabel', () => {
  it('offers to link the account once an e-mail exists', () => {
    expect(getAccountLinkLabel(true, true)).toBe('Vincular Conta');
    expect(getAccountLinkLabel(true, false)).toBe('Vincular Conta');
  });

  it('offers to create the account for an anonymous user without e-mail', () => {
    expect(getAccountLinkLabel(false, true)).toBe('Criar Conta');
  });

  it('offers to link a permanent account that still has no e-mail', () => {
    expect(getAccountLinkLabel(false, false)).toBe('Vincular Conta');
  });
});
