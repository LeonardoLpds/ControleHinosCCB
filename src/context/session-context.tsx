import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import type { AppError, Result } from '@/data/client';
import { isSupabaseConfigured, db, toAppError, toUserMessage } from '@/data/client';
import { completeAuthRedirect } from '@/data/auth';
import { decideLoadOutcome } from '@/data/load-outcome';
import type { CongregationChangePayload } from '@/data/realtime';
import { subscribeToCongregation } from '@/data/realtime';
import { listMembers } from '@/data/members';
import { parseSong } from '@/domain/song';
import type { Position } from '@/domain/song';
import { planSubmission } from '@/domain/submission';
import { invokePerformanceSubmission } from '@/lib/performance-submission';
import type { PerformanceSubmission } from '@/lib/performance-submission';
import type { Role } from '@/domain/permissions';
import { capabilities } from '@/domain/permissions';
import type { MemberListItem, MemberRow, WriteRequestSummary } from '@/domain/membership';
import type { PerformanceSummary, ServiceSummary } from '@/domain/service';
import { isValidEmail, normalizeEmail } from '@/lib/email-validation';

function authRedirectUrl(): string {
  return Platform.OS === 'web' ? window.location.origin : Linking.createURL('auth/callback');
}

async function openOAuthUrl(url: string | null, redirectTo: string): Promise<Result<void>> {
  if (Platform.OS === 'web') return { ok: true, value: undefined };
  if (!url) return { ok: false, error: { code: 'auth', message: 'Não foi possível abrir o acesso.' } };
  const result = await WebBrowser.openAuthSessionAsync(url, redirectTo);
  if (result.type !== 'success' || !result.url) {
    return { ok: false, error: { code: 'auth', message: 'Acesso cancelado.' } };
  }
  return completeAuthRedirect(result.url);
}

/** Converts a Supabase `{ data, error }` response into a `Result`. */
function toResult<T>(response: { data: T; error: unknown }): Result<T> {
  return response.error
    ? { ok: false, error: toAppError(response.error) }
    : { ok: true, value: response.data };
}

// The session queries live outside the component so the initial load and the
// directed Realtime refreshes share the exact same statements.
function queryMembership(userId: string) {
  return db
    .from('memberships')
    .select('congregation_id,role,display_name')
    .eq('user_id', userId)
    .maybeSingle();
}

function queryCongregation(congregationId: string) {
  return db.from('congregations').select('id,name,city').eq('id', congregationId).maybeSingle();
}

function queryServices(congregationId: string) {
  return db
    .from('services')
    .select('id,service_date,service_type')
    .eq('congregation_id', congregationId)
    .order('service_date', { ascending: false })
    .limit(100);
}

function queryPerformances(serviceIds: string[]) {
  return db
    .from('performances')
    .select('id,service_id,kind,number,position,ordinal,created_by')
    .in('service_id', serviceIds)
    .order('ordinal');
}

async function queryMembers(): Promise<{ data: MemberListItem[] | null; error?: unknown }> {
  const result = await listMembers();
  return result.ok ? { data: result.value } : { data: null, error: result.error };
}

function queryRequests(congregationId: string) {
  return db
    .from('write_requests')
    .select('id,user_id,status,requested_role')
    .eq('congregation_id', congregationId)
    .eq('status', 'pending');
}

/**
 * `performances` has no congregation column, so its channel has no filter.
 * A change belongs to the congregation when it touches one of its services;
 * a DELETE payload carries only the primary key by default, and then there is
 * no safe way to rule the change out.
 */
function performanceTouchesServices(
  payload: CongregationChangePayload,
  services: readonly ServiceSummary[],
): boolean {
  if (payload.table !== 'performances') return true;
  const serviceIds = new Set(services.map((service) => service.id));
  const next = payload.new as { service_id?: string | null };
  const previous = payload.old as { service_id?: string | null };
  const changed = [next.service_id, previous.service_id].filter((id): id is string => Boolean(id));
  return changed.length === 0 || changed.some((id) => serviceIds.has(id));
}

type ExecuteOptions = {
  successMessage?: string;
  /** Runs after a successful action, before `busy` is cleared. */
  afterSuccess?: () => Promise<void>;
  /** Action-specific user message for an error; defaults to `toUserMessage`. */
  errorMessage?: (error: AppError) => string;
};

export type Membership = Pick<MemberRow, 'congregation_id' | 'role' | 'display_name'>;
export type MembershipWithCongregation = Membership & { congregationName: string | null };

/** Who the user is and whether the session can be used. */
type IdentityContextValue = {
  configured: boolean;
  authReady: boolean;
  ready: boolean;
  session: Session | null;
  membership: MembershipWithCongregation | null;
  role: Role | null;
  congregationName: string;
  /** Last failed session load. Cleared by a successful load. */
  loadError: AppError | null;
  retryLoad: () => Promise<void>;
};

/** The congregation collections the session has loaded. */
type SessionDataContextValue = {
  services: ServiceSummary[];
  performances: PerformanceSummary[];
  members: MemberListItem[];
  requests: WriteRequestSummary[];
};

/** User feedback and every command the session exposes. */
type SessionActionsContextValue = {
  message: string;
  busy: boolean;
  setMessage: (message: string) => void;
  load: (targetUserId?: string) => Promise<boolean>;
  run: (action: () => PromiseLike<unknown>, success: string) => Promise<boolean>;
  startAnonymous: (displayName: string) => Promise<boolean>;
  sendEmailLink: (email: string, displayName?: string) => Promise<boolean>;
  signInWithPassword: (email: string, password: string) => Promise<boolean>;
  signInWithGoogle: () => Promise<boolean>;
  linkAccount: (email: string, password: string) => Promise<boolean>;
  linkGoogle: () => Promise<boolean>;
  createCongregation: (name: string, city: string | null, memberName: string, memberEmail: string) => Promise<boolean>;
  joinCongregation: (congregationId: string, memberName: string) => Promise<boolean>;
  redeemInvitation: (code: string, memberName: string) => Promise<boolean>;
  leaveCongregation: () => Promise<boolean>;
  requestAccess: (targetRole: 'write' | 'admin') => Promise<boolean>;
  issueInvitation: (inviteRole: Role) => Promise<string | null>;
  appendSong: (submission: PerformanceSubmission) => Promise<boolean>;
  saveCorrection: (id: string, value: string, position: Position) => Promise<boolean>;
};

const IdentityContext = createContext<IdentityContextValue | null>(null);
const SessionDataContext = createContext<SessionDataContextValue | null>(null);
const SessionActionsContext = createContext<SessionActionsContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, applySession] = useState<Session | null>(null);
  const [membership, setMembership] = useState<MembershipWithCongregation | null>(null);
  const [services, setServices] = useState<ServiceSummary[]>([]);
  const [performances, setPerformances] = useState<PerformanceSummary[]>([]);
  const [members, setMembers] = useState<MemberListItem[]>([]);
  const [requests, setRequests] = useState<WriteRequestSummary[]>([]);
  const [message, setMessage] = useState('');
  const [loadError, setLoadError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [loadedUserId, setLoadedUserId] = useState<string | null | undefined>(isSupabaseConfigured ? undefined : null);
  const loadSequence = useRef(0);
  const recoveryAttempted = useRef<string | null>(null);

  const userId = session?.user.id ?? null;
  const role = membership?.role ?? null;
  const dataReady = loadedUserId === userId;

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    db.auth.getSession().then(({ data }) => {
      if (!active) return;
      applySession(data.session);
      setAuthReady(true);
    });
    const { data: auth } = db.auth.onAuthStateChange((_event, next) => {
      applySession(next);
      setAuthReady(true);
    });
    return () => {
      active = false;
      auth.subscription.unsubscribe();
    };
  }, []);

  const membershipRef = useRef<MembershipWithCongregation | null>(null);
  const servicesRef = useRef<ServiceSummary[]>([]);

  useEffect(() => {
    membershipRef.current = membership;
  }, [membership]);

  useEffect(() => {
    servicesRef.current = services;
  }, [services]);

  // A failed load never writes empty collections over what is on screen: it
  // records `loadError` and leaves the previous data and `loadedUserId`
  // untouched. A refresh failure therefore keeps the list and shows the
  // message; a first load keeps `ready` false and shows the retry screen.
  const load = useCallback(async (targetUserId?: string) => {
    const activeUserId = targetUserId ?? userId;
    if (!activeUserId) return false;
    const sequence = ++loadSequence.current;
    const memberResult = await queryMembership(activeUserId);
    if (sequence !== loadSequence.current) return false;
    if (memberResult.error) {
      setLoadError(toAppError(memberResult.error));
      return false;
    }
    if (!memberResult.data) {
      setLoadError(null);
      setMembership(null);
      setServices([]);
      setPerformances([]);
      setMembers([]);
      setRequests([]);
      setLoadedUserId(activeUserId);
      return true;
    }

    const freshMember = memberResult.data as Membership;
    // Use the role from the freshly fetched membership, never a stale closure.
    const canManageMembers = capabilities.canManageMembers(freshMember.role);
    const [congregationResult, serviceResult, memberResultList, requestResult] = await Promise.all([
      queryCongregation(freshMember.congregation_id),
      queryServices(freshMember.congregation_id),
      canManageMembers ? queryMembers() : Promise.resolve({ data: [] as MemberListItem[] }),
      canManageMembers
        ? queryRequests(freshMember.congregation_id)
        : Promise.resolve({ data: [] as WriteRequestSummary[] }),
    ]);
    if (sequence !== loadSequence.current) return false;

    const outcome = decideLoadOutcome([congregationResult, serviceResult, memberResultList, requestResult] as const);
    if ('error' in outcome) {
      setLoadError(outcome.error);
      return false;
    }
    const [congregation, serviceRows, memberRows, requestRows] = outcome.data;

    let performanceRows: PerformanceSummary[] = [];
    if (serviceRows?.length) {
      const performanceResult = await queryPerformances(serviceRows.map((service) => service.id));
      if (sequence !== loadSequence.current) return false;
      if (performanceResult.error) {
        setLoadError(toAppError(performanceResult.error));
        return false;
      }
      performanceRows = (performanceResult.data ?? []) as PerformanceSummary[];
    }

    setLoadError(null);
    setMembership({ ...freshMember, congregationName: congregation?.name ?? null });
    setServices((serviceRows ?? []) as ServiceSummary[]);
    setMembers((memberRows ?? []) as MemberListItem[]);
    setRequests((requestRows ?? []) as WriteRequestSummary[]);
    setPerformances(performanceRows);
    setLoadedUserId(activeUserId);
    return true;
  }, [userId]);

  const reportRefreshError = useCallback((error: unknown) => {
    // A directed refresh failure keeps the collection on screen.
    setMessage(toUserMessage(toAppError(error)));
  }, []);

  const refreshServices = useCallback(async () => {
    const congregationId = membershipRef.current?.congregation_id;
    if (!congregationId) return;
    const { data, error } = await queryServices(congregationId);
    if (error) {
      reportRefreshError(error);
      return;
    }
    setServices((data ?? []) as ServiceSummary[]);
  }, [reportRefreshError]);

  const refreshPerformances = useCallback(async () => {
    const congregationId = membershipRef.current?.congregation_id;
    if (!congregationId) return;
    // Read the service ids from the database: a `services` event and a
    // `performances` event can arrive together, and the screen state may
    // still be the previous list.
    const serviceResult = await queryServices(congregationId);
    if (serviceResult.error) {
      reportRefreshError(serviceResult.error);
      return;
    }
    const serviceIds = (serviceResult.data ?? []).map((service) => service.id);
    if (serviceIds.length === 0) {
      setPerformances([]);
      return;
    }
    const { data, error } = await queryPerformances(serviceIds);
    if (error) {
      reportRefreshError(error);
      return;
    }
    setPerformances((data ?? []) as PerformanceSummary[]);
  }, [reportRefreshError]);

  const refreshMembership = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await queryMembership(userId);
    if (error) {
      reportRefreshError(error);
      return;
    }
    if (!data) {
      membershipRef.current = null;
      setMembership(null);
      setMembers([]);
      setRequests([]);
      return;
    }
    const fresh = data as Membership;
    const { data: congregation, error: congregationError } = await queryCongregation(fresh.congregation_id);
    if (congregationError) reportRefreshError(congregationError);
    // Keep the name already on screen when only the lookup failed.
    const congregationName = congregation?.name
      ?? (congregationError ? membershipRef.current?.congregationName : null)
      ?? null;
    const next = { ...fresh, congregationName };
    // Update the ref before the next collection handler runs: a role change
    // decides whether members and requests may still be read.
    membershipRef.current = next;
    setMembership(next);
  }, [reportRefreshError, userId]);

  const refreshMembers = useCallback(async () => {
    if (!capabilities.canManageMembers(membershipRef.current?.role ?? null)) {
      setMembers([]);
      return;
    }
    const { data, error } = await queryMembers();
    if (error) {
      reportRefreshError(error);
      return;
    }
    setMembers((data ?? []) as MemberListItem[]);
  }, [reportRefreshError]);

  const refreshRequests = useCallback(async () => {
    const current = membershipRef.current;
    if (!current || !capabilities.canManageMembers(current.role)) {
      setRequests([]);
      return;
    }
    const { data, error } = await queryRequests(current.congregation_id);
    if (error) {
      reportRefreshError(error);
      return;
    }
    setRequests((data ?? []) as WriteRequestSummary[]);
  }, [reportRefreshError]);

  const retryLoad = useCallback(async () => {
    await load();
  }, [load]);

  useEffect(() => {
    if (!authReady) return;
    const sync = async () => {
      if (!userId) {
        // Cancel any in-flight load so it cannot mark data for a signed-out user.
        loadSequence.current += 1;
        recoveryAttempted.current = null;
        setLoadError(null);
        setMembership(null);
        setServices([]);
        setPerformances([]);
        setMembers([]);
        setRequests([]);
        setLoadedUserId(null);
        return;
      }
      await load();
    };
    void sync();
  }, [authReady, userId, load]);

  // A verified sign-in (Magic Link, Google or password) on another device has
  // no membership yet: try to move the one stored under the same e-mail.
  useEffect(() => {
    if (!session || !userId) return;
    if (loadError) return;
    if (session.user.is_anonymous || !session.user.email_confirmed_at) return;
    if (loadedUserId !== userId || membership) return;
    if (recoveryAttempted.current === userId) return;
    recoveryAttempted.current = userId;
    let active = true;
    void (async () => {
      const { data, error } = await db.rpc('recover_membership_by_verified_email');
      if (!active) return;
      if (error) {
        setMessage(error.message);
        return;
      }
      if (data) {
        await load();
        if (active) setMessage('Conta recuperada. Seu histórico voltou.');
      }
    })();
    return () => { active = false; };
  }, [session, userId, loadedUserId, membership, load, loadError]);

  const congregationId = membership?.congregation_id;
  useEffect(() => {
    if (!congregationId || !userId) return;
    // One channel per congregation, owned by src/data/realtime. Each event
    // refreshes only the collections the changed table can invalidate.
    return subscribeToCongregation(congregationId, {
      services: () => refreshServices(),
      performances: (payload) => {
        if (!performanceTouchesServices(payload, servicesRef.current)) return;
        return refreshPerformances();
      },
      membership: () => refreshMembership(),
      members: () => refreshMembers(),
      requests: () => refreshRequests(),
    });
  }, [
    congregationId, userId,
    refreshServices, refreshPerformances, refreshMembership, refreshMembers, refreshRequests,
  ]);

  // The action may have just started a session (anonymous join/invite):
  // read the current user id so the reload never uses a stale closure.
  const reloadSession = useCallback(async () => {
    const { data } = await db.auth.getSession();
    await load(data.session?.user.id);
  }, [load]);

  /**
   * Single execution path for every mutating command: one busy flag, one
   * message slot, one normalized error and one `finally`.
   */
  const execute = useCallback(async <T,>(
    action: () => Promise<Result<T>>,
    options?: ExecuteOptions,
  ): Promise<Result<T>> => {
    setBusy(true);
    setMessage('');
    try {
      const result = await action();
      if (!result.ok) {
        setMessage(options?.errorMessage?.(result.error) ?? toUserMessage(result.error));
        return result;
      }
      if (options?.successMessage) setMessage(options.successMessage);
      await options?.afterSuccess?.();
      return result;
    } catch (error) {
      const appError = toAppError(error);
      setMessage(options?.errorMessage?.(appError) ?? toUserMessage(appError));
      return { ok: false, error: appError };
    } finally {
      setBusy(false);
    }
  }, []);

  const run = useCallback((action: () => PromiseLike<unknown>, success: string) => {
    return execute(async () => {
      const response = await action() as { error?: unknown; data?: unknown } | null | undefined;
      if (response?.error) return { ok: false, error: toAppError(response.error) };
      return { ok: true, value: response?.data };
    }, { successMessage: success, afterSuccess: reloadSession }).then((result) => result.ok);
  }, [execute, reloadSession]);

  const startAnonymous = useCallback(async (displayName: string) => {
    const result = await execute(async () => {
      const { data, error } = await db.auth.signInAnonymously({ options: { data: { display_name: displayName || 'Participante' } } });
      if (error) return { ok: false, error: toAppError(error) };
      applySession(data.session);
      return { ok: true, value: data.session };
    }, { successMessage: 'Sessão anônima iniciada.' });
    return result.ok;
  }, [execute]);

  const sendEmailLink = useCallback(async (email: string, displayName?: string) => {
    if (!isValidEmail(email)) {
      setMessage('Informe um e-mail válido.');
      return false;
    }
    const redirect = authRedirectUrl();
    const metadata = displayName ? { data: { display_name: displayName } } : {};
    const result = await execute(
      () => db.auth.signInWithOtp({ email: normalizeEmail(email), options: { emailRedirectTo: redirect, ...metadata } }).then(toResult),
      {
        successMessage: 'Link de acesso enviado. Confirme o e-mail para entrar.',
        afterSuccess: reloadSession,
      },
    );
    return result.ok;
  }, [execute, reloadSession]);

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    if (!isValidEmail(email)) {
      setMessage('Informe um e-mail válido.');
      return false;
    }
    if (!password) {
      setMessage('Informe a senha.');
      return false;
    }
    const result = await execute(async () => {
      const { data, error } = await db.auth.signInWithPassword({ email: normalizeEmail(email), password });
      if (error) return { ok: false, error: toAppError(error) };
      applySession(data.session);
      return { ok: true, value: data.session };
    }, { successMessage: 'Acesso confirmado.' });
    return result.ok;
  }, [execute]);

  const signInWithGoogle = useCallback(async () => {
    const result = await execute(async () => {
      const redirectTo = authRedirectUrl();
      const { data, error } = await db.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: Platform.OS !== 'web' },
      });
      if (error) return { ok: false, error: toAppError(error) };
      const oauth = await openOAuthUrl(data.url ?? null, redirectTo);
      if (!oauth.ok) return oauth;
      return { ok: true, value: undefined };
    }, { successMessage: 'Acesso com Google confirmado.' });
    return result.ok;
  }, [execute]);

  const linkAccount = useCallback(async (email: string, password: string) => {
    if (!session) return false;
    if (!isValidEmail(email)) {
      setMessage('Informe um e-mail válido.');
      return false;
    }
    if (!password) {
      setMessage('Defina uma senha.');
      return false;
    }
    const result = await execute(
      async () => {
        const { data, error } = await db.auth.updateUser(
          { email: normalizeEmail(email), password },
          { emailRedirectTo: authRedirectUrl() },
        );
        return error ? { ok: false, error: toAppError(error) } : { ok: true, value: data };
      },
      {
        successMessage: 'Confirme o e-mail para concluir o vínculo da conta.',
        afterSuccess: reloadSession,
      },
    );
    return result.ok;
  }, [execute, reloadSession, session]);

  const linkGoogle = useCallback(async () => {
    if (!session) return false;
    const result = await execute(async () => {
      const redirectTo = authRedirectUrl();
      const { data, error } = await db.auth.linkIdentity({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: Platform.OS !== 'web' },
      });
      if (error) return { ok: false, error: toAppError(error) };
      const oauth = await openOAuthUrl(data.url ?? null, redirectTo);
      if (!oauth.ok) return oauth;
      return { ok: true, value: undefined };
    }, { successMessage: 'Conta Google vinculada.' });
    return result.ok;
  }, [execute, session]);

  const createCongregation = useCallback(async (name: string, city: string | null, memberName: string, memberEmail: string) => {
    let activeUserId: string | undefined;
    const result = await execute(async () => {
      let activeSession = session;
      if (!activeSession) {
        const { data, error } = await db.auth.signInAnonymously({ options: { data: { display_name: memberName || 'Admin' } } });
        if (error) return { ok: false, error: toAppError(error) };
        activeSession = data.session;
        applySession(activeSession);
      }
      activeUserId = activeSession?.user.id;
      const { error } = await db.rpc('create_congregation', {
        congregation_name: name,
        congregation_city: city,
        member_name: memberName || 'Admin',
        member_email: normalizeEmail(memberEmail),
      });
      if (error) return { ok: false, error: toAppError(error) };
      return { ok: true, value: undefined };
    }, {
      successMessage: 'Comum Congregação criada.',
      afterSuccess: async () => { await load(activeUserId); },
    });
    return result.ok;
  }, [execute, load, session]);

  const joinCongregation = useCallback((congregationIdValue: string, memberName: string) => {
    return run(
      () => db.rpc('join_congregation', { target_congregation: congregationIdValue, member_name: memberName || 'Participante' }),
      'Entrada confirmada com acesso de leitura.',
    );
  }, [run]);

  const redeemInvitation = useCallback((code: string, memberName: string) => {
    return run(
      () => db.rpc('redeem_invitation', { invite_code: code.trim(), member_name: memberName || 'Participante' }),
      'Convite aceito.',
    );
  }, [run]);

  const leaveCongregation = useCallback(async () => {
    const result = await execute(
      async () => toResult(await db.rpc('leave_congregation')),
      {
        successMessage: 'Você saiu da Comum Congregação.',
        afterSuccess: async () => { await load(); },
        errorMessage: (error) => error.message.includes('transfer_last_confirmed_admin_first')
          ? 'Você é o último admin desta Comum Congregação. Promova outro membro a admin antes de sair.'
          : toUserMessage(error),
      },
    );
    return result.ok;
  }, [execute, load]);

  const requestAccess = useCallback((targetRole: 'write' | 'admin') => {
    return run(() => db.rpc('request_access', { target_role: targetRole }), 'Solicitação enviada ao Admin.');
  }, [run]);

  const issueInvitation = useCallback(async (inviteRole: Role) => {
    const result = await execute(
      async () => toResult(await db.rpc('issue_invitation', { invite_role: inviteRole })),
      { successMessage: 'Convite gerado. Compartilhe o código.' },
    );
    return result.ok ? result.value ?? null : null;
  }, [execute]);

  const appendSong = useCallback(async (submission: PerformanceSubmission) => {
    const song = parseSong(submission.value);
    if (!song) {
      setMessage('Use um Hino de 1 a 480 ou Coro no formato C1 a C6.');
      return false;
    }

    // One execution per liturgical position in a service: the pure planner
    // decides whether to append or to correct the existing row and drop the
    // duplicates left by the old append-only behavior.
    const plan = planSubmission(services, performances, submission);

    const result = await execute(async () => {
      if (plan.kind === 'replace') {
        const { error } = await db.rpc('update_performance', {
          target_id: plan.targetId,
          song_kind: song.kind,
          song_number: song.number,
          liturgical_position: submission.position,
        });
        if (error) return { ok: false, error: toAppError(error) };
        for (const duplicateId of plan.removeIds) {
          const { error: removeError } = await db.rpc('remove_performance', { target_id: duplicateId });
          if (removeError) return { ok: false, error: toAppError(removeError) };
        }
      } else {
        const { error } = await invokePerformanceSubmission(submission, (args) => db.rpc('append_performance', args));
        if (error) return { ok: false, error: toAppError(error) };
      }
      return { ok: true, value: undefined };
    }, {
      successMessage: plan.kind === 'replace' ? 'Execução corrigida.' : 'Execução registrada.',
      afterSuccess: async () => { await load(); },
      errorMessage: (error) => `Falha ao salvar. O rascunho foi mantido: ${error.message || 'erro de conexão'}`,
    });
    return result.ok;
  }, [execute, load, performances, services]);

  const saveCorrection = useCallback((id: string, value: string, position: Position) => {
    const parsed = parseSong(value);
    if (!parsed) {
      setMessage('Use um Hino de 1 a 480 ou Coro no formato C1 a C6.');
      return Promise.resolve(false);
    }
    return run(
      () => db.rpc('update_performance', { target_id: id, song_kind: parsed.kind, song_number: parsed.number, liturgical_position: position }),
      'Execução corrigida.',
    );
  }, [run]);

  const identity = useMemo<IdentityContextValue>(() => ({
    configured: isSupabaseConfigured,
    authReady,
    ready: authReady && dataReady,
    session,
    membership,
    role,
    congregationName: membership?.congregationName ?? 'Comum Congregação',
    loadError,
    retryLoad,
  }), [authReady, dataReady, session, membership, role, loadError, retryLoad]);

  const data = useMemo<SessionDataContextValue>(() => ({
    services,
    performances,
    members,
    requests,
  }), [services, performances, members, requests]);

  const actions = useMemo<SessionActionsContextValue>(() => ({
    message,
    busy,
    setMessage,
    load,
    run,
    startAnonymous,
    sendEmailLink,
    signInWithPassword,
    signInWithGoogle,
    linkAccount,
    linkGoogle,
    createCongregation,
    joinCongregation,
    redeemInvitation,
    leaveCongregation,
    requestAccess,
    issueInvitation,
    appendSong,
    saveCorrection,
  }), [
    message, busy, load, run, startAnonymous, sendEmailLink, signInWithPassword, signInWithGoogle,
    linkAccount, linkGoogle, createCongregation,
    joinCongregation, redeemInvitation, leaveCongregation, requestAccess, issueInvitation,
    appendSong, saveCorrection,
  ]);

  return (
    <IdentityContext.Provider value={identity}>
      <SessionDataContext.Provider value={data}>
        <SessionActionsContext.Provider value={actions}>
          {children}
        </SessionActionsContext.Provider>
      </SessionDataContext.Provider>
    </IdentityContext.Provider>
  );
}

export function useIdentity(): IdentityContextValue {
  const value = useContext(IdentityContext);
  if (!value) throw new Error('useIdentity must be used inside SessionProvider');
  return value;
}

export function useSessionData(): SessionDataContextValue {
  const value = useContext(SessionDataContext);
  if (!value) throw new Error('useSessionData must be used inside SessionProvider');
  return value;
}

export function useSessionActions(): SessionActionsContextValue {
  const value = useContext(SessionActionsContext);
  if (!value) throw new Error('useSessionActions must be used inside SessionProvider');
  return value;
}
