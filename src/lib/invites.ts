const INVITE_PARAM = 'invite';

/** Builds the shareable invite link. Without an origin the link is relative (`?invite=CODE`). */
export function buildInviteUrl(code: string, origin?: string): string {
  const value = code.trim();
  if (!value) return '';
  const base = origin?.trim();
  const parameter = `${INVITE_PARAM}=${encodeURIComponent(value)}`;
  if (!base) return `?${parameter}`;
  return `${base}${base.includes('?') ? '&' : '?'}${parameter}`;
}

/**
 * Extracts an invite code from a raw code, an `invite=CODE` fragment or a full
 * URL/deep link. Returns an empty string when the input carries no code.
 */
export function extractInviteCode(input: string): string {
  const text = input?.trim() ?? '';
  if (!text) return '';
  const match = text.match(/[?&#]invite=([^&#\s]+)/i) ?? text.match(/^invite=([^&#\s]+)/i);
  const raw = match ? match[1] : text;
  if (!match && (raw.includes('://') || raw.startsWith('/'))) return '';
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

/** Copies the invite link and opens the native share sheet. */
export async function copyAndShareInvite(
  code: string,
  congregationName: string,
): Promise<{ copied: boolean; shared: boolean }> {
  const value = code.trim();
  if (!value) return { copied: false, shared: false };

  // Imported lazily so the pure parsing helpers stay testable outside a React Native runtime.
  const { Platform, Share } = await import('react-native');
  const origin = Platform.OS === 'web' && typeof window !== 'undefined'
    ? `${window.location.origin}/`
    : (await import('expo-linking')).createURL('/');
  const text = `Convite para ${congregationName || 'Comum Congregação'}: ${buildInviteUrl(value, origin)}\nCódigo: ${value}`;

  let copied = false;
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const Clipboard = await import('expo-clipboard');
      await Clipboard.setStringAsync(text);
    }
    copied = true;
  } catch {
    copied = false;
  }

  let shared = false;
  try {
    await Share.share({ message: text, title: 'Convite' });
    shared = true;
  } catch {
    shared = false;
  }

  return { copied, shared };
}
