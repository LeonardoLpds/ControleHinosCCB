import { useCallback, useRef, useState } from 'react';
import { useIdentity, useSessionActions } from '@/context/session-context';
import { toUserMessage } from '@/data/client';
import {
  initialInviteFlow,
  INVITE_REQUIRED_MESSAGE,
  reduceInviteFlow,
  redeemInvite,
} from '@/data/invites';
import type { InviteFlow, InviteFlowEvent, InviteRedemptionStatus } from '@/data/invites';
import { extractInviteCode } from '@/lib/invites';

export type InviteRedemption = {
  state: InviteRedemptionStatus;
  code: string;
  /** Redeems once per code; a repeated call for a redeemed code is a no-op. */
  redeem: (code: string, memberName: string) => Promise<boolean>;
};

/** Single owner of the invite redemption flow: state, RPC and repeated guard. */
export function useInviteRedemption(): InviteRedemption {
  const { session } = useIdentity();
  const { startAnonymous, setMessage, reloadSession } = useSessionActions();
  const flowRef = useRef<InviteFlow>(initialInviteFlow);
  const [flow, setFlow] = useState<InviteFlow>(initialInviteFlow);

  const transition = useCallback((event: InviteFlowEvent) => {
    const next = reduceInviteFlow(flowRef.current, event);
    flowRef.current = next;
    setFlow(next);
    return next;
  }, []);

  const redeem = useCallback(async (input: string, memberName: string) => {
    const code = extractInviteCode(input);
    const name = memberName.trim() || 'Participante';
    if (!code) {
      setMessage(INVITE_REQUIRED_MESSAGE);
      transition({ type: 'error', code: '' });
      return false;
    }

    const started = transition({ type: 'start', code });
    if (started.status !== 'redeeming') return started.status === 'done';

    if (!session && !(await startAnonymous(name))) {
      transition({ type: 'error', code });
      return false;
    }

    const result = await redeemInvite(code, name);
    if (!result.ok) {
      setMessage(toUserMessage(result.error));
      transition({ type: 'error', code });
      return false;
    }

    setMessage('Convite aceito.');
    // The invite changed the membership: reload before reporting done so the
    // screen can route by the new role.
    await reloadSession();
    transition({ type: 'success', code });
    return true;
  }, [reloadSession, session, setMessage, startAnonymous, transition]);

  return { state: flow.status, code: flow.code, redeem };
}
