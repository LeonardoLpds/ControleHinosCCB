import { db, runQuery } from './client';
import type { Result } from './client';
import { extractInviteCode } from '../lib/invites';

/** Explicit states of the invite redemption flow. */
export type InviteRedemptionStatus = 'idle' | 'redeeming' | 'error' | 'done';

export type InviteFlow = { status: InviteRedemptionStatus; code: string };

export type InviteFlowEvent =
  | { type: 'start'; code: string }
  | { type: 'success'; code: string }
  | { type: 'error'; code: string };

export const initialInviteFlow: InviteFlow = { status: 'idle', code: '' };

export const INVITE_REQUIRED_MESSAGE = 'Informe o código do convite.';

/**
 * Pure transition of the redemption flow. A repeated start for the invite that
 * is already being redeemed or was already redeemed is ignored, so the same
 * invite is never redeemed twice.
 */
export function reduceInviteFlow(flow: InviteFlow, event: InviteFlowEvent): InviteFlow {
  switch (event.type) {
    case 'start':
      if (flow.status === 'redeeming') return flow;
      if (flow.status === 'done' && flow.code === event.code) return flow;
      return { status: 'redeeming', code: event.code };
    case 'success':
      return { status: 'done', code: event.code };
    case 'error':
      return { status: 'error', code: event.code };
  }
}

// The last invite a deep link opened. Module memory keeps it across screens and
// remounts, so the same deep link never reopens the invite it already opened.
let lastProcessedInvite = '';
const inviteMemoryListeners = new Set<() => void>();

function emitInviteMemory(): void {
  for (const listener of inviteMemoryListeners) listener();
}

/** Claims an invite for opening: true only the first time for that code. */
export function claimInvite(input: string): boolean {
  const code = extractInviteCode(input);
  if (!code || code === lastProcessedInvite) return false;
  lastProcessedInvite = code;
  emitInviteMemory();
  return true;
}

/** Snapshot for `useSyncExternalStore`: the invite a deep link already opened. */
export function getProcessedInvite(): string {
  return lastProcessedInvite;
}

/** Subscribes a component to the module memory. */
export function subscribeInviteMemory(listener: () => void): () => void {
  inviteMemoryListeners.add(listener);
  return () => {
    inviteMemoryListeners.delete(listener);
  };
}

/** Clears the module memory. Test-only: each test starts from a clean flow. */
export function resetInviteMemory(): void {
  lastProcessedInvite = '';
  emitInviteMemory();
}

/** Redeems a one-use invite through the existing RPC. */
export function redeemInvite(code: string, memberName = 'Participante'): Promise<Result<string | null>> {
  const inviteCode = extractInviteCode(code);
  if (!inviteCode) {
    return Promise.resolve({ ok: false, error: { code: 'invite', message: INVITE_REQUIRED_MESSAGE } });
  }
  return runQuery<string | null>(() => db.rpc('redeem_invitation', {
    invite_code: inviteCode,
    member_name: memberName.trim() || 'Participante',
  }));
}
