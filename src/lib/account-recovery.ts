/** Google OAuth stays hidden until its credentials are configured. */
export function isGoogleOAuthEnabled(): boolean {
  return process.env.EXPO_PUBLIC_GOOGLE_OAUTH_ENABLED === 'true';
}

/**
 * Drawer label for the account sheet: an anonymous user without e-mail is
 * creating an account; anyone with an e-mail (or a permanent account) is
 * linking one to the existing identity.
 */
export function getAccountLinkLabel(hasEmail: boolean, isAnonymous: boolean): 'Criar Conta' | 'Vincular Conta' {
  if (hasEmail) return 'Vincular Conta';
  return isAnonymous ? 'Criar Conta' : 'Vincular Conta';
}
