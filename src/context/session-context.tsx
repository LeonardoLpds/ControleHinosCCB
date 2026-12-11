import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { parseSong } from '@/domain/song';
import type { Position, ServiceType } from '@/domain/song';
import { invokePerformanceSubmission } from '@/lib/performance-submission';
import type { PerformanceSubmission } from '@/lib/performance-submission';
import type { Role } from '@/domain/permissions';
import { isValidEmail, normalizeEmail } from '@/lib/email-validation';

function authRedirectUrl(): string {
  return Platform.OS === 'web' ? window.location.origin : Linking.createURL('auth/callback');
}

/**
 * Reads the session out of the URL returned by the OAuth browser flow on
 * native, where Supabase cannot inspect the redirect by itself.
 */
async function completeOAuthRedirect(url: string): Promise<Error | null> {
  if (!supabase) return new Error('Supabase não configurado.');
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  const fragment = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const hashParams = new URLSearchParams(fragment);
  const queryParams = new URLSearchParams(query);
  const code = queryParams.get('code');
  const accessToken = hashParams.get('access_token') ?? queryParams.get('access_token');
  const refreshToken = hashParams.get('refresh_token') ?? queryParams.get('refresh_token');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return error ? new Error(error.message) : null;
  }
  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    return error ? new Error(error.message) : null;
  }
  return new Error('O acesso não retornou uma sessão válida.');
}

async function openOAuthUrl(url: string | null, redirectTo: string): Promise<Error | null> {
  if (Platform.OS === 'web') return null;
  if (!url) return new Error('Não foi possível abrir o acesso.');
  const result = await WebBrowser.openAuthSessionAsync(url, redirectTo);
  if (result.type !== 'success' || !result.url) return new Error('Acesso cancelado.');
  return completeOAuthRedirect(result.url);
}

export type Membership = { congregation_id: string; role: Role; display_name: string };
export type MembershipWithCongregation = Membership & { congregationName: string | null };
export type Service = { id: string; service_date: string; service_type: ServiceType };
export type Performance = { id: string; service_id: string; kind: 'hymn' | 'chorus'; number: number; position: Position; ordinal: number; created_by: string };
export type Member = { user_id: string; display_name: string; role: Role; identity_confirmed: boolean };
export type WriteRequest = { id: string; user_id: string; status: string; requested_role: 'write' | 'admin' };

type SessionContextValue = {
  configured: boolean;
  ready: boolean;
  session: Session | null;
  membership: MembershipWithCongregation | null;
  role: Role | null;
  congregationName: string;
  services: Service[];
  performances: Performance[];
  members: Member[];
  requests: WriteRequest[];
  message: string;
  busy: boolean;
  setMessage: (message: string) => void;
  load: () => Promise<void>;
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

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [membership, setMembership] = useState<MembershipWithCongregation | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [performances, setPerformances] = useState<Performance[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [requests, setRequests] = useState<WriteRequest[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [loadedUserId, setLoadedUserId] = useState<string | null | undefined>(isSupabaseConfigured ? undefined : null);
  const loadSequence = useRef(0);
  const recoveryAttempted = useRef<string | null>(null);

  const userId = session?.user.id ?? null;
  const role = membership?.role ?? null;
  const dataReady = loadedUserId === userId;

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: auth } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setAuthReady(true);
    });
    return () => {
      active = false;
      auth.subscription.unsubscribe();
    };
  }, []);

  const load = useCallback(async (targetUserId?: string) => {
    const activeUserId = targetUserId ?? userId;
    if (!supabase || !activeUserId) return;
    const sequence = ++loadSequence.current;
    const { data: member } = await supabase
      .from('memberships')
      .select('congregation_id,role,display_name')
      .eq('user_id', activeUserId)
      .maybeSingle();
    if (sequence !== loadSequence.current) return;
    if (!member) {
      setMembership(null);
      setServices([]);
      setPerformances([]);
      setMembers([]);
      setRequests([]);
      return;
    }

    const freshMember = member as Membership;
    // Use the role from the freshly fetched membership, never a stale closure.
    const isAdmin = freshMember.role === 'admin';
    const [congregationResult, serviceResult, memberResult, requestResult] = await Promise.all([
      supabase.from('congregations').select('id,name,city').eq('id', freshMember.congregation_id).maybeSingle(),
      supabase
        .from('services')
        .select('id,service_date,service_type')
        .eq('congregation_id', freshMember.congregation_id)
        .order('service_date', { ascending: false })
        .limit(100),
      isAdmin ? supabase.rpc('list_members') : Promise.resolve({ data: [] as Member[] }),
      isAdmin
        ? supabase.from('write_requests').select('id,user_id,status,requested_role').eq('congregation_id', freshMember.congregation_id).eq('status', 'pending')
        : Promise.resolve({ data: [] as WriteRequest[] }),
    ]);
    if (sequence !== loadSequence.current) return;

    setMembership({ ...freshMember, congregationName: congregationResult.data?.name ?? null });
    setServices((serviceResult.data ?? []) as Service[]);
    setMembers((memberResult.data ?? []) as Member[]);
    setRequests((requestResult.data ?? []) as WriteRequest[]);

    if (serviceResult.data?.length) {
      const ids = serviceResult.data.map((service) => service.id);
      const { data } = await supabase
        .from('performances')
        .select('id,service_id,kind,number,position,ordinal,created_by')
        .in('service_id', ids)
        .order('ordinal');
      if (sequence !== loadSequence.current) return;
      setPerformances((data ?? []) as Performance[]);
    } else setPerformances([]);
  }, [userId]);

  useEffect(() => {
    if (!authReady) return;
    let active = true;
    const sync = async () => {
      if (!userId) {
        recoveryAttempted.current = null;
        setMembership(null);
        setServices([]);
        setPerformances([]);
        setMembers([]);
        setRequests([]);
        if (active) setLoadedUserId(null);
        return;
      }
      await load();
      if (active) setLoadedUserId(userId);
    };
    void sync();
    return () => { active = false; };
  }, [authReady, userId, load]);

  // A verified sign-in (Magic Link, Google or password) on another device has
  // no membership yet: try to move the one stored under the same e-mail.
  useEffect(() => {
    if (!supabase || !session || !userId) return;
    if (session.user.is_anonymous || !session.user.email_confirmed_at) return;
    if (loadedUserId !== userId || membership) return;
    if (recoveryAttempted.current === userId) return;
    recoveryAttempted.current = userId;
    let active = true;
    void (async () => {
      const { data, error } = await supabase!.rpc('recover_membership_by_verified_email');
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
  }, [session, userId, loadedUserId, membership, load]);

  const congregationId = membership?.congregation_id;
  useEffect(() => {
    if (!congregationId || !userId || !supabase) return;
    const channel = supabase.channel(`congregation:${congregationId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'performances' }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'services', filter: `congregation_id=eq.${congregationId}` }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'memberships', filter: `congregation_id=eq.${congregationId}` }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'write_requests', filter: `congregation_id=eq.${congregationId}` }, () => { void load(); })
      .subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [congregationId, userId, load]);

  const run = useCallback(async (action: () => PromiseLike<unknown>, success: string) => {
    if (!supabase) return false;
    setBusy(true);
    setMessage('');
    try {
      const result = await action() as { error?: { message: string }; data?: unknown };
      if (result?.error) throw result.error;
      setMessage(success);
      // The action may have just started a session (anonymous join/invite):
      // read the current user id so the reload never uses a stale closure.
      const { data } = await supabase.auth.getSession();
      await load(data.session?.user.id);
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível concluir. Tente novamente.');
      return false;
    } finally {
      setBusy(false);
    }
  }, [load]);

  const startAnonymous = useCallback(async (displayName: string) => {
    if (!supabase) return false;
    const { data, error } = await supabase.auth.signInAnonymously({ options: { data: { display_name: displayName || 'Participante' } } });
    if (error) {
      setMessage(error.message);
      return false;
    }
    setSession(data.session);
    setMessage('Sessão anônima iniciada.');
    return true;
  }, []);

  const sendEmailLink = useCallback(async (email: string, displayName?: string) => {
    if (!supabase) return false;
    if (!isValidEmail(email)) {
      setMessage('Informe um e-mail válido.');
      return false;
    }
    const redirect = authRedirectUrl();
    const metadata = displayName ? { data: { display_name: displayName } } : {};
    return run(
      () => supabase!.auth.signInWithOtp({ email: normalizeEmail(email), options: { emailRedirectTo: redirect, ...metadata } }),
      'Link de acesso enviado. Confirme o e-mail para entrar.',
    );
  }, [run]);

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    if (!supabase) return false;
    if (!isValidEmail(email)) {
      setMessage('Informe um e-mail válido.');
      return false;
    }
    if (!password) {
      setMessage('Informe a senha.');
      return false;
    }
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
      if (error) throw error;
      setSession(data.session);
      setMessage('Acesso confirmado.');
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível entrar. Tente novamente.');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) return false;
    setBusy(true);
    setMessage('');
    try {
      const redirectTo = authRedirectUrl();
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: Platform.OS !== 'web' },
      });
      if (error) throw error;
      const oauthError = await openOAuthUrl(data.url ?? null, redirectTo);
      if (oauthError) throw oauthError;
      setMessage('Acesso com Google confirmado.');
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível entrar com Google.');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const linkAccount = useCallback(async (email: string, password: string) => {
    if (!supabase || !session) return false;
    if (!isValidEmail(email)) {
      setMessage('Informe um e-mail válido.');
      return false;
    }
    if (!password) {
      setMessage('Defina uma senha.');
      return false;
    }
    return run(
      () => supabase!.auth.updateUser({ email: normalizeEmail(email), password }, { emailRedirectTo: authRedirectUrl() }),
      'Confirme o e-mail para concluir o vínculo da conta.',
    );
  }, [run, session]);

  const linkGoogle = useCallback(async () => {
    if (!supabase || !session) return false;
    setBusy(true);
    setMessage('');
    try {
      const redirectTo = authRedirectUrl();
      const { data, error } = await supabase.auth.linkIdentity({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: Platform.OS !== 'web' },
      });
      if (error) throw error;
      const oauthError = await openOAuthUrl(data.url ?? null, redirectTo);
      if (oauthError) throw oauthError;
      setMessage('Conta Google vinculada.');
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível vincular o Google.');
      return false;
    } finally {
      setBusy(false);
    }
  }, [session]);

  const createCongregation = useCallback(async (name: string, city: string | null, memberName: string, memberEmail: string) => {
    if (!supabase) return false;
    setBusy(true);
    setMessage('');
    try {
      let activeSession = session;
      if (!activeSession) {
        const { data, error } = await supabase.auth.signInAnonymously({ options: { data: { display_name: memberName || 'Admin' } } });
        if (error) throw error;
        activeSession = data.session;
        setSession(activeSession);
      }
      const { error } = await supabase.rpc('create_congregation', {
        congregation_name: name,
        congregation_city: city,
        member_name: memberName || 'Admin',
        member_email: normalizeEmail(memberEmail),
      });
      if (error) throw error;
      setMessage('Comum Congregação criada.');
      await load(activeSession?.user.id);
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível concluir. Tente novamente.');
      return false;
    } finally {
      setBusy(false);
    }
  }, [load, session]);

  const joinCongregation = useCallback((congregationIdValue: string, memberName: string) => {
    if (!supabase) return Promise.resolve(false);
    return run(
      () => supabase!.rpc('join_congregation', { target_congregation: congregationIdValue, member_name: memberName || 'Participante' }),
      'Entrada confirmada com acesso de leitura.',
    );
  }, [run]);

  const redeemInvitation = useCallback((code: string, memberName: string) => {
    if (!supabase) return Promise.resolve(false);
    return run(
      () => supabase!.rpc('redeem_invitation', { invite_code: code.trim(), member_name: memberName || 'Participante' }),
      'Convite aceito.',
    );
  }, [run]);

  const leaveCongregation = useCallback(async () => {
    if (!supabase) return false;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.rpc('leave_congregation');
      if (error) throw error;
      setMessage('Você saiu da Comum Congregação.');
      await load();
      return true;
    } catch (error) {
      const detail = error instanceof Error
        ? error.message
        : typeof error === 'object' && error !== null && 'message' in error
          ? String(error.message)
          : '';
      setMessage(detail.includes('transfer_last_confirmed_admin_first')
        ? 'Você é o último admin desta Comum Congregação. Promova outro membro a admin antes de sair.'
        : detail || 'Não foi possível sair da Comum Congregação.');
      return false;
    } finally {
      setBusy(false);
    }
  }, [load]);

  const requestAccess = useCallback((targetRole: 'write' | 'admin') => {
    if (!supabase) return Promise.resolve(false);
    return run(() => supabase!.rpc('request_access', { target_role: targetRole }), 'Solicitação enviada ao Admin.');
  }, [run]);

  const issueInvitation = useCallback(async (inviteRole: Role) => {
    if (!supabase) return null;
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await supabase.rpc('issue_invitation', { invite_role: inviteRole });
      if (error) throw error;
      setMessage('Convite gerado. Compartilhe o código.');
      return (data as string | null) ?? null;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível gerar o convite.');
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const appendSong = useCallback(async (submission: PerformanceSubmission) => {
    const song = parseSong(submission.value);
    if (!song) {
      setMessage('Use um Hino de 1 a 480 ou Coro no formato C1 a C6.');
      return false;
    }
    if (!supabase) return false;

    // One execution per liturgical position in a service: relaunching the
    // same position corrects the existing row instead of appending another.
    const serviceIds = new Set(
      services
        .filter((service) =>
          service.service_date === submission.serviceDate
          && service.service_type === submission.serviceType)
        .map((service) => service.id),
    );
    const matching = performances.filter((performance) => serviceIds.has(performance.service_id)
      && performance.position === submission.position);
    // The most recent execution is the one the replacement keeps; any earlier
    // duplicates left by the old append-only behavior are removed below.
    const existing = matching.pop();

    setBusy(true);
    setMessage('');
    try {
      if (existing) {
        const { error } = await supabase.rpc('update_performance', {
          target_id: existing.id,
          song_kind: song.kind,
          song_number: song.number,
          liturgical_position: submission.position,
        });
        if (error) throw error;
        for (const duplicate of matching) {
          const { error: removeError } = await supabase.rpc('remove_performance', { target_id: duplicate.id });
          if (removeError) throw removeError;
        }
      } else {
        const { error } = await invokePerformanceSubmission(submission, (args) => supabase!.rpc('append_performance', args));
        if (error) throw error;
      }
    } catch (error) {
      setBusy(false);
      setMessage(`Falha ao salvar. O rascunho foi mantido: ${error instanceof Error ? error.message : 'erro de conexão'}`);
      return false;
    }
    setBusy(false);
    setMessage(existing ? 'Execução corrigida.' : 'Execução registrada.');
    await load();
    return true;
  }, [load, performances, services]);

  const saveCorrection = useCallback((id: string, value: string, position: Position) => {
    const parsed = parseSong(value);
    if (!parsed) {
      setMessage('Use um Hino de 1 a 480 ou Coro no formato C1 a C6.');
      return Promise.resolve(false);
    }
    if (!supabase) return Promise.resolve(false);
    return run(
      () => supabase!.rpc('update_performance', { target_id: id, song_kind: parsed.kind, song_number: parsed.number, liturgical_position: position }),
      'Execução corrigida.',
    );
  }, [run]);

  const value = useMemo<SessionContextValue>(() => ({
    configured: isSupabaseConfigured,
    ready: authReady && dataReady,
    session,
    membership,
    role,
    congregationName: membership?.congregationName ?? 'Comum Congregação',
    services,
    performances,
    members,
    requests,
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
    authReady, dataReady, session, membership, role, services, performances, members, requests,
    message, busy, load, run, startAnonymous, sendEmailLink, signInWithPassword, signInWithGoogle,
    linkAccount, linkGoogle, createCongregation,
    joinCongregation, redeemInvitation, leaveCongregation, requestAccess, issueInvitation,
    appendSong, saveCorrection,
  ]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
